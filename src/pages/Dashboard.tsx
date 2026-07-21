import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Clock, FileText, AlertCircle, DollarSign, TrendingUp, CreditCard, ChevronRight } from 'lucide-react';
import { dashboardService } from '../services';
import { useProject } from '../context/ProjectContext';

interface DashboardStats {
  // Consultants
  activeConsultants: number;
  inactiveConsultants: number;

  // Timesheets
  totalTimesheets: number;
  timesheetsNeedingInvoicing: number;

  // Invoices
  receivedInvoices: number;
  receivedAmount: number;
  pendingInvoices: number;
  pendingAmount: number;
  overdueInvoices: number;
  overdueAmount: number;

  // Consultant Payouts
  paidConsultantPayouts: number;
  notPaidConsultantPayouts: number;

  // Advances
  paidAdvances: number;
  receivedAdvances: number;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { currentProject } = useProject();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (!currentProject) {
        setStats(null);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const dashboardStats = await dashboardService.getStats(currentProject.id);
        setStats(dashboardStats);
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
        setError('Failed to load dashboard data');
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [currentProject]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const formatINRCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(amount);
  };

  // Responsive number formatting for dashboard metrics
  const formatResponsiveCurrency = (amount: number, currency: 'USD' | 'INR' = 'USD') => {
    const absAmount = Math.abs(amount);
    const currencySymbol = currency === 'USD' ? '$' : '₹';

    if (absAmount >= 1000000000) {
      return `${currencySymbol}${(amount / 1000000000).toFixed(1)}B`;
    } else if (absAmount >= 1000000) {
      return `${currencySymbol}${(amount / 1000000).toFixed(1)}M`;
    } else if (absAmount >= 1000) {
      return `${currencySymbol}${(amount / 1000).toFixed(1)}K`;
    } else {
      return `${currencySymbol}${amount.toLocaleString()}`;
    }
  };

  // Get responsive font size based on number length
  const getResponsiveFontSize = (value: string) => {
    const length = value.length;
    if (length <= 6) return 'text-2xl';
    if (length <= 8) return 'text-xl';
    if (length <= 10) return 'text-lg';
    return 'text-base';
  };

  if (!currentProject) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600">No project selected. Please select a project to view dashboard data.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500">{currentProject.display_name}</p>
          <p className="text-gray-600">Loading dashboard data...</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(7)].map((_, i) => (
            <div key={i} className="bg-white rounded-lg shadow p-6 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
              <div className="h-8 bg-gray-200 rounded w-1/2 mb-1"></div>
              <div className="h-3 bg-gray-200 rounded w-2/3"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500">{currentProject.display_name}</p>
          <p className="text-red-600">{error}</p>
        </div>
      </div>
    );
  }

  const dashboardSections = stats ? [
    {
      title: 'Consultants',
      cards: [
        {
          name: 'Active',
          value: stats.activeConsultants.toString(),
          icon: Users,
          color: 'bg-green-500',
          link: '/consultants'
        },
        {
          name: 'Inactive',
          value: stats.inactiveConsultants.toString(),
          icon: Users,
          color: 'bg-gray-500',
          link: '/consultants'
        }
      ]
    },
    {
      title: 'Timesheets',
      cards: [
        {
          name: 'Total',
          value: stats.totalTimesheets.toString(),
          icon: FileText,
          color: 'bg-blue-500',
          link: '/timesheets'
        },
        {
          name: 'Need Invoicing',
          value: stats.timesheetsNeedingInvoicing.toString(),
          icon: FileText,
          color: 'bg-orange-500',
          link: '/timesheets'
        }
      ]
    },
    {
      title: 'Invoices',
      cards: [
        {
          name: 'Received',
          value: formatResponsiveCurrency(stats.receivedAmount),
          icon: FileText,
          color: 'bg-green-500',
          link: '/invoices/log'
        },
        {
          name: 'Pending',
          value: formatResponsiveCurrency(stats.pendingAmount),
          icon: FileText,
          color: 'bg-blue-500',
          link: '/invoices/log'
        },
        {
          name: 'Overdue',
          value: formatResponsiveCurrency(stats.overdueAmount),
          icon: AlertCircle,
          color: 'bg-red-500',
          link: '/invoices/log'
        }
      ]
    },
    {
      title: 'Consultant Payouts',
      cards: [
        {
          name: 'Paid',
          value: stats.paidConsultantPayouts.toString(),
          icon: DollarSign,
          color: 'bg-green-500',
          link: '/payments/consultants'
        },
        {
          name: 'Not Paid',
          value: stats.notPaidConsultantPayouts.toString(),
          icon: DollarSign,
          color: 'bg-red-500',
          link: '/payments/consultants'
        }
      ]
    },
    {
      title: 'Advances',
      cards: [
        {
          name: 'Paid',
          value: stats.paidAdvances.toString(),
          icon: CreditCard,
          color: 'bg-green-500',
          link: '/advances'
        },
        {
          name: 'Received',
          value: stats.receivedAdvances.toString(),
          icon: CreditCard,
          color: 'bg-blue-500',
          link: '/advances'
        }
      ]
    }
  ] : [];

  // Smart navigation with filters
  const navigateWithFilter = (path: string, filterParam?: string, filterValue?: string) => {
    if (filterParam && filterValue) {
      const searchParams = new URLSearchParams();
      searchParams.set(filterParam, filterValue);
      navigate(`${path}?${searchParams.toString()}`);
    } else {
      navigate(path);
    }
  };

  return (
    <div className="space-y-6">
      {/* Project Header
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-500">{currentProject.display_name}</p>
        <p className="text-gray-600">Overview of project operations and metrics</p>
      </div> */}

      {/* Unified 3x2 Grid Layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

        {/* Row 1, Col 1: Consultants Card */}
        {stats && (
          <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 hover:shadow-lg transition-all duration-300 transform hover:-translate-y-1">
            <div className="flex items-center mb-6">
              <div className="p-3 bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg">
                <Users className="h-6 w-6 text-white" />
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-gray-900">Consultants</h3>
                <p className="text-sm text-gray-500">Active workforce</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div
                className="cursor-pointer hover:bg-green-50 p-4 rounded-lg transition-all duration-200 border border-transparent hover:border-green-200"
                onClick={() => navigateWithFilter('/consultants', 'status', 'Active')}
              >
                <p className="text-sm font-medium text-gray-600">Active</p>
                <p className={`${getResponsiveFontSize(stats.activeConsultants.toString())} font-bold text-green-600 break-words`}>
                  {stats.activeConsultants}
                </p>
                <p className="text-xs text-gray-500 mt-1">Currently working</p>
              </div>
              <div
                className="cursor-pointer hover:bg-red-50 p-4 rounded-lg transition-all duration-200 border border-transparent hover:border-red-200"
                onClick={() => navigateWithFilter('/consultants', 'status', 'Inactive')}
              >
                <p className="text-sm font-medium text-gray-600">Inactive</p>
                <p className={`${getResponsiveFontSize(stats.inactiveConsultants.toString())} font-bold text-red-600 break-words`}>
                  {stats.inactiveConsultants}
                </p>
                <p className="text-xs text-gray-500 mt-1">Not active</p>
              </div>
            </div>
          </div>
        )}

        {/* Row 1, Col 2: Timesheets Card */}
        {stats && (
          <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 hover:shadow-lg transition-all duration-300 transform hover:-translate-y-1">
            <div className="flex items-center mb-6">
              <div className="p-3 bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg">
                <FileText className="h-6 w-6 text-white" />
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-gray-900">Timesheets</h3>
                <p className="text-sm text-gray-500">Time tracking</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div
                className="cursor-pointer hover:bg-blue-50 p-4 rounded-lg transition-all duration-200 border border-transparent hover:border-blue-200"
                onClick={() => navigate('/timesheets')}
              >
                <p className="text-sm font-medium text-gray-600">Total</p>
                <p className={`${getResponsiveFontSize(stats.totalTimesheets.toString())} font-bold text-blue-600 break-words`}>
                  {stats.totalTimesheets}
                </p>
                <p className="text-xs text-gray-500 mt-1">All timesheets</p>
              </div>
              <div
                className="cursor-pointer hover:bg-orange-50 p-4 rounded-lg transition-all duration-200 border border-transparent hover:border-orange-200"
                onClick={() => navigate('/timesheets')}
              >
                <p className="text-sm font-medium text-gray-600">Need Invoicing</p>
                <p className={`${getResponsiveFontSize(stats.timesheetsNeedingInvoicing.toString())} font-bold text-orange-600 break-words`}>
                  {stats.timesheetsNeedingInvoicing}
                </p>
                <p className="text-xs text-gray-500 mt-1">Pending invoices</p>
              </div>
            </div>
          </div>
        )}

        {/* Row 1, Col 3: Invoices Card */}
        {stats && (
          <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 hover:shadow-lg transition-all duration-300 transform hover:-translate-y-1">
            <div className="flex items-center mb-6">
              <div className="p-3 bg-gradient-to-r from-purple-500 to-purple-600 rounded-lg">
                <FileText className="h-6 w-6 text-white" />
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-gray-900">Invoices</h3>
                <p className="text-sm text-gray-500">Payment tracking</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div
                className="cursor-pointer hover:bg-green-50 p-3 rounded-lg transition-all duration-200 text-center border border-transparent hover:border-green-200"
                onClick={() => navigateWithFilter('/invoices/log', 'status', 'Received')}
              >
                <p className="text-xs font-medium text-gray-600">Received</p>
                <p
                  className={`${getResponsiveFontSize(formatResponsiveCurrency(stats.receivedAmount))} font-bold text-green-600 break-words`}
                  title={formatCurrency(stats.receivedAmount)}
                >
                  {formatResponsiveCurrency(stats.receivedAmount)}
                </p>
              </div>
              <div
                className="cursor-pointer hover:bg-blue-50 p-3 rounded-lg transition-all duration-200 text-center border border-transparent hover:border-blue-200"
                onClick={() => navigateWithFilter('/invoices/log', 'status', 'Pending')}
              >
                <p className="text-xs font-medium text-gray-600">Pending</p>
                <p
                  className={`${getResponsiveFontSize(formatResponsiveCurrency(stats.pendingAmount))} font-bold text-blue-600 break-words`}
                  title={formatCurrency(stats.pendingAmount)}
                >
                  {formatResponsiveCurrency(stats.pendingAmount)}
                </p>
              </div>
              <div
                className="cursor-pointer hover:bg-red-50 p-3 rounded-lg transition-all duration-200 text-center border border-transparent hover:border-red-200"
                onClick={() => navigateWithFilter('/invoices/log', 'status', 'Overdue')}
              >
                <p className="text-xs font-medium text-gray-600">Overdue</p>
                <p
                  className={`${getResponsiveFontSize(formatResponsiveCurrency(stats.overdueAmount))} font-bold text-red-600 break-words`}
                  title={formatCurrency(stats.overdueAmount)}
                >
                  {formatResponsiveCurrency(stats.overdueAmount)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Row 2, Col 1: Consultant Payouts Card */}
        {stats && (
          <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 hover:shadow-lg transition-all duration-300 transform hover:-translate-y-1">
            <div className="flex items-center mb-6">
              <div className="p-3 bg-gradient-to-r from-green-500 to-green-600 rounded-lg">
                <DollarSign className="h-6 w-6 text-white" />
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-gray-900">Consultant Payouts</h3>
                <p className="text-sm text-gray-500">Payment status</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div
                className="cursor-pointer hover:bg-green-50 p-4 rounded-lg transition-all duration-200 border border-transparent hover:border-green-200"
                onClick={() => navigateWithFilter('/payments/consultants', 'status', 'Paid')}
              >
                <p className="text-sm font-medium text-gray-600">Paid</p>
                <p className={`${getResponsiveFontSize(stats.paidConsultantPayouts.toString())} font-bold text-green-600 break-words`}>
                  {stats.paidConsultantPayouts}
                </p>
                <p className="text-xs text-gray-500 mt-1">Completed</p>
              </div>
              <div
                className="cursor-pointer hover:bg-red-50 p-4 rounded-lg transition-all duration-200 border border-transparent hover:border-red-200"
                onClick={() => navigateWithFilter('/payments/consultants', 'status', 'Pending')}
              >
                <p className="text-sm font-medium text-gray-600">Not Paid</p>
                <p className={`${getResponsiveFontSize(stats.notPaidConsultantPayouts.toString())} font-bold text-red-600 break-words`}>
                  {stats.notPaidConsultantPayouts}
                </p>
                <p className="text-xs text-gray-500 mt-1">Payment not made</p>
              </div>
            </div>
          </div>
        )}



        {/* Row 2, Col 2: Advances Card */}
        {stats && (
          <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 hover:shadow-lg transition-all duration-300 transform hover:-translate-y-1">
            <div className="flex items-center mb-6">
              <div className="p-3 bg-gradient-to-r from-orange-500 to-orange-600 rounded-lg">
                <TrendingUp className="h-6 w-6 text-white" />
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-gray-900">Advances</h3>
                <p className="text-sm text-gray-500">Cash advances</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div
                className="cursor-pointer hover:bg-green-50 p-4 rounded-lg transition-all duration-200 border border-transparent hover:border-green-200"
                onClick={() => navigateWithFilter('/advances', 'status', 'Paid')}
              >
                <p className="text-sm font-medium text-gray-600">Paid</p>
                <p className={`${getResponsiveFontSize(stats.paidAdvances.toString())} font-bold text-green-600 break-words`}>
                  {stats.paidAdvances}
                </p>
                <p className="text-xs text-gray-500 mt-1">Disbursed</p>
              </div>
              <div
                className="cursor-pointer hover:bg-blue-50 p-4 rounded-lg transition-all duration-200 border border-transparent hover:border-blue-200"
                onClick={() => navigateWithFilter('/advances', 'status', 'Received')}
              >
                <p className="text-sm font-medium text-gray-600">Received</p>
                <p className={`${getResponsiveFontSize(stats.receivedAdvances.toString())} font-bold text-blue-600 break-words`}>
                  {stats.receivedAdvances}
                </p>
                <p className="text-xs text-gray-500 mt-1">Recovered</p>
              </div>
            </div>
          </div>
        )}

        {/* Row 2, Col 3: Quick Summary Card */}
        {stats && (
          <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 hover:shadow-lg transition-all duration-300 transform hover:-translate-y-1">
            <div className="flex items-center mb-6">
              <div className="p-3 bg-gradient-to-r from-gray-600 to-gray-700 rounded-lg">
                <AlertCircle className="h-6 w-6 text-white" />
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-gray-900">Quick Summary</h3>
                <p className="text-sm text-gray-500">Key metrics</p>
              </div>
            </div>
            <div className="space-y-4">
              <div className="flex justify-between items-center p-3 bg-green-50 rounded-lg">
                <span className="text-sm font-medium text-gray-700">Total Active</span>
                <span className="text-lg font-bold text-green-600">{stats.activeConsultants + stats.receivedInvoices}</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
                <span className="text-sm font-medium text-gray-700">Active Items</span>
                <span className="text-lg font-bold text-blue-600">{stats.pendingInvoices + stats.notPaidConsultantPayouts}</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-red-50 rounded-lg">
                <span className="text-sm font-medium text-gray-700">Critical Items</span>
                <span className="text-lg font-bold text-red-600">{stats.overdueInvoices + stats.inactiveConsultants}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Enhanced Alert Section */}
      {stats && stats.overdueInvoices > 0 && (
        <div className="bg-gradient-to-r from-red-50 to-red-100 border border-red-200 rounded-xl p-6 shadow-lg">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <div className="p-2 bg-red-500 rounded-lg">
                <AlertCircle className="h-6 w-6 text-white" />
              </div>
            </div>
            <div className="ml-4 flex-1">
              <h3 className="text-lg font-semibold text-red-800 mb-2">Attention Required</h3>
              <p className="text-red-700 mb-4">
                You have <strong className="font-bold">{stats.overdueInvoices} overdue invoice{stats.overdueInvoices > 1 ? 's' : ''}</strong> that need immediate attention.
              </p>
              <button
                onClick={() => navigateWithFilter('/invoices/log', 'status', 'Overdue')}
                className="inline-flex items-center px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors duration-200 shadow-md hover:shadow-lg"
              >
                View Overdue Invoices
                <ChevronRight className="ml-2 h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}