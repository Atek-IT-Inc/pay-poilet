import React, { useState, useEffect } from 'react';
import { FileText, Download, Calendar, Filter, TrendingUp, DollarSign, AlertCircle, Users } from 'lucide-react';
import { subscriptionService } from '../services/subscriptionService';
import { projectService } from '../services/projectService';
import { formatDateForDisplay } from '../utils/dateFormatting';
import { useCurrency, getPlanTierPriceAndCurrency, isPlanTierInCurrency } from '../context/CurrencyContext';
import CurrencyToggle from '../components/CurrencyToggle';
import type { SubscriptionWithDetails, Project } from '../types/database';

type ReportType = 'active_subscriptions' | 'expiring_soon' | 'payment_status' | 'revenue_summary';

interface ReportData {
  projects: Project[];
  subscriptions: SubscriptionWithDetails[];
  filteredData: any[];
  summary: {
    totalProjects: number;
    totalRevenue: number;
    averageRevenue: number;
    count: number;
  };
}

export default function SuperAdminReports() {
  const { currency, formatCurrency } = useCurrency();
  const [selectedReport, setSelectedReport] = useState<ReportType>('active_subscriptions');
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [dateRange, setDateRange] = useState({
    startDate: new Date(new Date().setMonth(new Date().getMonth() - 1)).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });

  // Helper function to get display status - MUST match Dashboard and SubscriptionManagementPanel logic
  const getDisplayStatus = (subscription: any): 'active' | 'inactive' | 'expiring' | 'suspended' => {
    // Check subscription status first
    const status = subscription.status?.toLowerCase();

    // If subscription is suspended, always show as Suspended
    if (status === 'suspended') {
      return 'suspended';
    }

    // If payment status is unpaid, show as Inactive
    if (subscription.payment_status === 'unpaid' || subscription.payment_status === 'pending') {
      return 'inactive';
    }

    // Map other statuses to display statuses
    if (status === 'active') {
      return 'active';
    } else if (status === 'expiring') {
      return 'expiring';
    } else {
      // expired, cancelled all map to inactive
      return 'inactive';
    }
  };

  const reportTypes = [
    {
      id: 'active_subscriptions' as ReportType,
      name: 'Active Subscriptions',
      description: 'All projects with active subscriptions',
      icon: Users,
      color: 'bg-green-100 text-green-600'
    },
    {
      id: 'expiring_soon' as ReportType,
      name: 'Expiring Soon',
      description: 'Projects expiring within 30 days',
      icon: AlertCircle,
      color: 'bg-yellow-100 text-yellow-600'
    },
    {
      id: 'payment_status' as ReportType,
      name: 'Payment Status',
      description: 'Payment status breakdown',
      icon: DollarSign,
      color: 'bg-blue-100 text-blue-600'
    },
    {
      id: 'revenue_summary' as ReportType,
      name: 'Revenue Summary',
      description: 'Revenue analysis by tier and period',
      icon: TrendingUp,
      color: 'bg-purple-100 text-purple-600'
    }
  ];

  useEffect(() => {
    if (selectedReport) {
      generateReport(selectedReport);
    }
  }, [selectedReport, dateRange]);

  // CRITICAL: Regenerate report when currency changes
  useEffect(() => {
    generateReport(selectedReport);
  }, [currency]);

  // Handle URL parameters for auto-navigation
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const autoScroll = urlParams.get('scroll');

    if (autoScroll === 'revenue') {
      setSelectedReport('revenue_summary');
      // Scroll to revenue summary section after a short delay
      setTimeout(() => {
        const revenueSection = document.getElementById('revenue-summary-section');
        if (revenueSection) {
          revenueSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 500);
    }
  }, []);

  const generateReport = async (reportType: ReportType) => {
    try {
      setLoading(true);
      const [projects, subscriptions] = await Promise.all([
        projectService.getAll(),
        subscriptionService.getAllSubscriptionsWithDetails()
      ]);

      console.log(`🔄 Generating ${reportType} report for currency: ${currency}`);
      console.log(`📊 Total subscriptions loaded: ${subscriptions.length}`);

      let filteredData: any[] = [];
      let summary = {
        totalProjects: 0,
        totalRevenue: 0,
        averageRevenue: 0,
        count: 0
      };

      switch (reportType) {
        case 'active_subscriptions':
          filteredData = subscriptions
            .filter(s => {
              // Filter by active status using getDisplayStatus and currency
              if (getDisplayStatus(s) !== 'active') return false;
              if (!s.plan_tier) return false;

              return isPlanTierInCurrency({
                price_usd: s.plan_tier.price_usd || 0,
                price_inr: s.plan_tier.price_inr || 0,
                currency: s.plan_tier.currency
              }, currency);
            })
            .map(s => {
              const { price } = getPlanTierPriceAndCurrency({
                price_usd: s.plan_tier!.price_usd || 0,
                price_inr: s.plan_tier!.price_inr || 0,
                currency: s.plan_tier!.currency
              });

              return {
                projectName: s.client_name,
                planTier: s.plan_tier!.name || 'N/A',
                price,
                billingPeriod: s.plan_tier!.billing_period || 'N/A',
                startDate: formatDateForDisplay(s.start_date),
                endDate: formatDateForDisplay(s.end_date),
                daysRemaining: s.days_remaining || 0,
                status: s.status
              };
            });
          summary.count = filteredData.length;
          summary.totalRevenue = filteredData.reduce((sum, item) => sum + item.price, 0);
          summary.averageRevenue = summary.count > 0 ? summary.totalRevenue / summary.count : 0;
          console.log(`✅ Active subscriptions filtered: ${summary.count} for ${currency}, Total Revenue: ${summary.totalRevenue}`);
          break;

        case 'expiring_soon':
          filteredData = subscriptions
            .filter(s => {
              // Use getDisplayStatus to check if subscription is truly active (excluding unpaid)
              const displayStatus = getDisplayStatus(s);
              const daysRemaining = s.days_remaining || 0;
              const isExpiringSoon = daysRemaining > 0 && daysRemaining <= 30 && displayStatus === 'active';

              if (!isExpiringSoon || !s.plan_tier) return false;

              return isPlanTierInCurrency({
                price_usd: s.plan_tier.price_usd || 0,
                price_inr: s.plan_tier.price_inr || 0,
                currency: s.plan_tier.currency
              }, currency);
            })
            .sort((a, b) => (a.days_remaining || 0) - (b.days_remaining || 0))
            .map(s => {
              const { price } = getPlanTierPriceAndCurrency({
                price_usd: s.plan_tier!.price_usd || 0,
                price_inr: s.plan_tier!.price_inr || 0,
                currency: s.plan_tier!.currency
              });

              return {
                projectName: s.client_name,
                planTier: s.plan_tier!.name || 'N/A',
                price,
                endDate: formatDateForDisplay(s.end_date),
                daysRemaining: s.days_remaining || 0,
                paymentStatus: s.payment_status || 'unpaid',
                lastInvoiceSent: s.last_invoice_sent_date
                  ? formatDateForDisplay(s.last_invoice_sent_date)
                  : 'Not sent'
              };
            });
          summary.count = filteredData.length;
          summary.totalRevenue = filteredData.reduce((sum, item) => sum + item.price, 0);
          console.log(`⏰ Expiring soon filtered: ${summary.count} for ${currency}, Total Revenue: ${summary.totalRevenue}`);
          break;

        case 'payment_status':
          // Filter subscriptions by currency first
          const currencyFilteredSubscriptions = subscriptions.filter(s => {
            if (!s.plan_tier) return false;
            return isPlanTierInCurrency({
              price_usd: s.plan_tier.price_usd || 0,
              price_inr: s.plan_tier.price_inr || 0,
              currency: s.plan_tier.currency
            }, currency);
          });

          const paymentGroups = {
            paid: currencyFilteredSubscriptions.filter(s => s.payment_status === 'paid'),
            unpaid: currencyFilteredSubscriptions.filter(s => s.payment_status === 'unpaid' || !s.payment_status || s.payment_status === 'not_updated')
          };

          filteredData = Object.entries(paymentGroups).map(([status, subs]) => ({
            status: status.charAt(0).toUpperCase() + status.slice(1),
            count: subs.length,
            revenue: subs.reduce((sum, s) => {
              const { price } = getPlanTierPriceAndCurrency({
                price_usd: s.plan_tier!.price_usd || 0,
                price_inr: s.plan_tier!.price_inr || 0,
                currency: s.plan_tier!.currency
              });
              return sum + price;
            }, 0),
            projects: subs.map(s => s.client_name).join(', ')
          }));
          summary.count = currencyFilteredSubscriptions.length;
          summary.totalRevenue = currencyFilteredSubscriptions.reduce((sum, s) => {
            const { price } = getPlanTierPriceAndCurrency({
              price_usd: s.plan_tier!.price_usd || 0,
              price_inr: s.plan_tier!.price_inr || 0,
              currency: s.plan_tier!.currency
            });
            return sum + price;
          }, 0);
          break;

        case 'revenue_summary':
          const tierGroups = subscriptions
            .filter(s => {
              // Filter by active status using getDisplayStatus and currency
              if (getDisplayStatus(s) !== 'active' || !s.plan_tier) return false;

              return isPlanTierInCurrency({
                price_usd: s.plan_tier.price_usd || 0,
                price_inr: s.plan_tier.price_inr || 0,
                currency: s.plan_tier.currency
              }, currency);
            })
            .reduce((acc, s) => {
              const tierName = s.plan_tier!.name || 'Unknown';
              if (!acc[tierName]) {
                acc[tierName] = {
                  tierName,
                  count: 0,
                  revenue: 0,
                  billingPeriod: s.plan_tier!.billing_period || 'N/A'
                };
              }
              acc[tierName].count++;

              const { price } = getPlanTierPriceAndCurrency({
                price_usd: s.plan_tier!.price_usd || 0,
                price_inr: s.plan_tier!.price_inr || 0,
                currency: s.plan_tier!.currency
              });
              acc[tierName].revenue += price;
              return acc;
            }, {} as Record<string, any>);

          filteredData = Object.values(tierGroups);
          const activeCurrencySubscriptions = subscriptions.filter(s => {
            // Use getDisplayStatus to match dashboard logic
            if (getDisplayStatus(s) !== 'active' || !s.plan_tier) return false;
            return isPlanTierInCurrency({
              price_usd: s.plan_tier.price_usd || 0,
              price_inr: s.plan_tier.price_inr || 0,
              currency: s.plan_tier.currency
            }, currency);
          });
          summary.count = activeCurrencySubscriptions.length;
          summary.totalRevenue = filteredData.reduce((sum, item) => sum + item.revenue, 0);
          summary.averageRevenue = summary.count > 0 ? summary.totalRevenue / summary.count : 0;
          console.log(`💰 Revenue summary filtered: ${summary.count} for ${currency}, Total Revenue: ${summary.totalRevenue}`);
          break;
      }

      setReportData({
        projects,
        subscriptions,
        filteredData,
        summary
      });
    } catch (error) {
      console.error('Error generating report:', error);
    } finally {
      setLoading(false);
    }
  };

  // Convert camelCase to Title Case with spaces
  const camelCaseToTitleCase = (str: string): string => {
    // Handle snake_case first (convert to camelCase)
    const camelCase = str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

    // Insert space before capital letters and convert to Title Case
    const result = camelCase
      .replace(/([A-Z])/g, ' $1') // Add space before capital letters
      .trim() // Remove leading/trailing spaces
      .split(' ') // Split into words
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()) // Title case each word
      .join(' '); // Join with spaces

    return result;
  };

  const exportToCSV = () => {
    if (!reportData || !reportData.filteredData.length) return;

    const headerKeys = Object.keys(reportData.filteredData[0]);
    const headers = headerKeys.map(key => camelCaseToTitleCase(key)).join(',');
    const rows = reportData.filteredData.map(row =>
      Object.values(row).map(val => `"${val}"`).join(',')
    ).join('\n');

    const csv = `${headers}\n${rows}`;
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedReport}_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };



  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
          <p className="text-gray-600 mt-1">Generate and export subscription reports</p>
        </div>
        <div className="flex items-center space-x-3">
          <CurrencyToggle />
          {/* Desktop: Export CSV button at top */}
          <button
            onClick={exportToCSV}
            disabled={!reportData || reportData.filteredData.length === 0}
            className="hidden md:flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:bg-gray-400"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Report Type Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {reportTypes.map(report => (
          <button
            key={report.id}
            onClick={() => setSelectedReport(report.id)}
            className={`p-4 rounded-lg border-2 transition-all text-left ${
              selectedReport === report.id
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-200 hover:border-gray-300 bg-white'
            }`}
          >
            <div className={`inline-flex p-2 rounded-lg ${report.color} mb-3`}>
              <report.icon className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-gray-900 mb-1">{report.name}</h3>
            <p className="text-sm text-gray-600">{report.description}</p>
          </button>
        ))}
      </div>

      {/* Date Range Filter (for applicable reports) */}
      {(selectedReport === 'revenue_summary' || selectedReport === 'payment_status') && (
        <div className="bg-white rounded-lg shadow p-4">
          {/* Mobile: Horizontal layout, Desktop: Same */}
          <div className="flex flex-row gap-3 md:gap-4 items-end">
            <div className="flex-1">
              <label className="block text-xs md:text-sm font-medium text-gray-700 mb-1 md:mb-2">
                Start Date
              </label>
              <input
                type="date"
                value={dateRange.startDate}
                onChange={(e) => setDateRange({ ...dateRange, startDate: e.target.value })}
                className="w-full px-2 md:px-3 py-1.5 md:py-2 text-sm md:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs md:text-sm font-medium text-gray-700 mb-1 md:mb-2">
                End Date
              </label>
              <input
                type="date"
                value={dateRange.endDate}
                onChange={(e) => setDateRange({ ...dateRange, endDate: e.target.value })}
                className="w-full px-2 md:px-3 py-1.5 md:py-2 text-sm md:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      {reportData && (
        <div
          id={selectedReport === 'revenue_summary' ? 'revenue-summary-section' : undefined}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-sm text-gray-600 mb-1">Total Count</div>
            <div className="text-3xl font-bold text-gray-900">{reportData.summary.count}</div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-sm text-gray-600 mb-1">Total Revenue</div>
            <div className="text-3xl font-bold text-gray-900">
              {formatCurrency(reportData.summary.totalRevenue)}
            </div>
          </div>
          {reportData.summary.averageRevenue > 0 && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="text-sm text-gray-600 mb-1">Average Revenue</div>
              <div className="text-3xl font-bold text-gray-900">
                {formatCurrency(reportData.summary.averageRevenue)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Report Data Table */}
      {loading ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <p className="text-gray-600 mt-4">Generating report...</p>
        </div>
      ) : reportData && reportData.filteredData.length > 0 ? (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {Object.keys(reportData.filteredData[0]).map((key) => (
                    <th
                      key={key}
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                    >
                      {key.replace(/([A-Z])/g, ' $1').trim()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {reportData.filteredData.map((row, index) => (
                  <tr key={index} className="hover:bg-gray-50">
                    {Object.entries(row).map(([key, value], cellIndex) => (
                      <td key={cellIndex} className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {key.toLowerCase().includes('price') || key.toLowerCase().includes('revenue')
                          ? formatCurrency(value as number)
                          : key.toLowerCase().includes('status')
                          ? (
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              value === 'active' || value === 'Paid'
                                ? 'bg-green-100 text-green-800'
                                : value === 'expiring'
                                ? 'bg-yellow-100 text-yellow-800'
                                : value === 'Unpaid'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-gray-100 text-gray-800'
                            }`}>
                              {String(value)}
                            </span>
                          )
                          : key === 'daysRemaining'
                          ? (
                            <span className={`font-medium ${
                              (value as number) <= 3
                                ? 'text-red-600'
                                : (value as number) <= 7
                                ? 'text-orange-600'
                                : (value as number) <= 14
                                ? 'text-yellow-600'
                                : 'text-green-600'
                            }`}>
                              {value} days
                            </span>
                          )
                          : String(value)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
            <div className="text-sm text-gray-600">
              Showing {reportData.filteredData.length} result{reportData.filteredData.length !== 1 ? 's' : ''}
            </div>
          </div>

          {/* Mobile: Export CSV Button at bottom */}
          <div className="flex md:hidden justify-center p-4 border-t border-gray-200 bg-white">
            <button
              onClick={exportToCSV}
              disabled={!reportData || reportData.filteredData.length === 0}
              className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:bg-gray-400 w-full justify-center"
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <FileText className="h-12 w-12 mx-auto text-gray-400 mb-3" />
          <p className="text-gray-600">No data available for this report</p>
          <p className="text-sm text-gray-500 mt-2">Try selecting a different report type or date range</p>
        </div>
      )}
    </div>
  );
}

