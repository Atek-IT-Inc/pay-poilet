import React, { useState, useEffect } from 'react';
import {
  TrendingUp, Users, DollarSign, AlertTriangle,
  BarChart3, PieChart, RefreshCw, Download,
  ArrowUpRight, ArrowDownRight, Clock, XCircle,
  Target, Zap, Activity
} from 'lucide-react';
import EnhancedEmailReminderModal from '../components/EnhancedEmailReminderModal';
import { subscriptionInvoiceService } from '../services/subscriptionInvoiceService';
import type { SubscriptionInvoiceWithDetails } from '../types/database';
import { supabase } from '../lib/supabase';

import { subscriptionService } from '../services/subscriptionService';
import { tierManagementService } from '../services/tierManagementService';
import {
  SubscriptionDashboardSummary,
  SubscriptionMetrics,
  ExpiringSubscription,
  SubscriptionHealthScore
} from '../types/database';

interface DashboardData {
  summary: SubscriptionDashboardSummary | null;
  metrics: SubscriptionMetrics[];
  expiringSubscriptions: ExpiringSubscription[];
  analytics: any[];
  healthScores: SubscriptionHealthScore[];
  tierUsage: any[];
}

export default function EnhancedSubscriptionDashboard() {
  const [data, setData] = useState<DashboardData>({
    summary: null,
    metrics: [],
    expiringSubscriptions: [],
    analytics: [],
    healthScores: [],
    tierUsage: []
  });

  const [loading, setLoading] = useState(true);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<SubscriptionInvoiceWithDetails | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [modalSubscriptionObj, setModalSubscriptionObj] = useState<any>(null);

  const openReminderModal = async (row: ExpiringSubscription) => {
    try {
      setSelectedInvoice(null);
      setSelectedProjectId(null);

      // Fetch subscription to get project_id
      const { data: sub, error: subErr } = await supabase
        .from('subscriptions')
        .select('id, project_id')
        .eq('id', row.id)
        .maybeSingle();
      if (subErr) throw subErr;
      if (!sub) throw new Error('Subscription not found');

      setSelectedProjectId(sub.project_id);

      // Fetch project contact emails
      const { data: proj, error: projErr } = await supabase
        .from('projects')
        .select('display_name, admin_email, company_email')
        .eq('id', sub.project_id)
        .maybeSingle();
      if (projErr) throw projErr;

      // Ensure an invoice exists
      const invoices = await subscriptionInvoiceService.getInvoicesForSubscription(row.id);
      if (!invoices || invoices.length === 0) {
        alert('No invoice found for this subscription. Please generate an invoice first, then send a reminder.');
        return;
      }

      setSelectedInvoice(invoices[0]);
      setModalSubscriptionObj({ ...row, project: { display_name: proj?.display_name, admin_email: proj?.admin_email, company_email: proj?.company_email } });
      setShowEmailModal(true);
    } catch (e: any) {
      console.error('Failed to prepare reminder modal:', e);
      alert(e?.message || 'Failed to open reminder modal');
    }
  };

  const sendReminder = async (emailData: { to: string; cc?: string; subject: string; message: string; attachments?: File[]; }): Promise<void> => {
    if (!selectedProjectId) throw new Error('Project context missing');
    const { data, error } = await supabase.functions.invoke('send-invoice-email', {
      body: {
        to: emailData.to,
        cc: emailData.cc,
        subject: emailData.subject,
        message: emailData.message,
        project_id: selectedProjectId
      }
    });
    if (error) throw new Error(error.message || 'Failed to send reminder email');
    if (!data || !data.success) throw new Error(data?.error || 'Email sending failed');
  };

  const [error, setError] = useState<string | null>(null);
  const [selectedCurrency, setSelectedCurrency] = useState<'USD' | 'INR'>('USD');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | '1y'>('30d');
  const [refreshing, setRefreshing] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState<'revenue' | 'subscriptions' | 'churn'>('revenue');

  useEffect(() => {
    loadDashboardData();
  }, [selectedCurrency, dateRange]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Load all dashboard data in parallel
      const [
        summaryData,
        metricsData,
        expiringData,
        analyticsData,
        tierUsageData
      ] = await Promise.all([
        subscriptionService.getDashboardSummary(selectedCurrency),
        subscriptionService.getSubscriptionMetrics(getDateRangeFilter()),
        subscriptionService.getExpiringSubscriptions(30),
        subscriptionService.getSubscriptionAnalytics(),
        tierManagementService.getTierUsageStats()
      ]);

      const expiringTransformed: ExpiringSubscription[] = (expiringData || []).map((s: any) => ({
        id: s.id,
        client_id: s.project_id || s.client_id || '',
        client_name: s.client_name || 'Unknown',
        plan_tier_name: s.plan_tier?.name || s.plan_tier_name || 'Unknown',
        end_date: s.end_date,
        days_remaining: s.days_remaining || 0,
        status: s.status || 'active',
        user_cap: s.user_cap || s.plan_tier?.max_users || 0,
        users_used: s.users_used || 0,
        auto_renew: !!s.auto_renew
      }));

      setData({
        summary: summaryData,
        metrics: metricsData,
        expiringSubscriptions: expiringTransformed,
        analytics: analyticsData,
        healthScores: [], // Will be loaded separately for performance
        tierUsage: tierUsageData
      });

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const refreshDashboard = async () => {
    setRefreshing(true);
    await subscriptionService.refreshAnalytics();
    await loadDashboardData();
    setRefreshing(false);
  };

  const getDateRangeFilter = () => {
    const end = new Date().toISOString().split('T')[0];
    const start = new Date();

    switch (dateRange) {
      case '7d':
        start.setDate(start.getDate() - 7);
        break;
      case '30d':
        start.setDate(start.getDate() - 30);
        break;
      case '90d':
        start.setDate(start.getDate() - 90);
        break;
      case '1y':
        start.setFullYear(start.getFullYear() - 1);
        break;
    }

    return { start: start.toISOString().split('T')[0], end };
  };

  const formatCurrency = (amount: number, currency: 'USD' | 'INR' = selectedCurrency) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  };

  const formatPercentage = (value: number) => {
    return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
  };

  const getMetricTrend = (
    current: number,
    previous: number
  ): { trend: 'up' | 'down' | 'neutral'; percentage: number } => {
    if (previous === 0) return { trend: 'neutral', percentage: 0 };
    const percentage = ((current - previous) / previous) * 100;
    const trend: 'up' | 'down' | 'neutral' = percentage > 0 ? 'up' : percentage < 0 ? 'down' : 'neutral';
    return { trend, percentage };
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <div className="flex items-center space-x-2">
          <XCircle className="h-5 w-5 text-red-600" />
          <span className="text-red-800">{error}</span>
          <button
            onClick={loadDashboardData}
            className="ml-auto px-3 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200"
>
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Subscription Analytics Dashboard</h1>
          <p className="text-gray-600">Real-time insights and performance metrics</p>
        </div>

        <div className="flex items-center space-x-4">
          {/* Currency Filter */}
          <select
            value={selectedCurrency}
            onChange={(e) => setSelectedCurrency(e.target.value as 'USD' | 'INR')}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="USD">USD ($)</option>
            <option value="INR">INR (₹)</option>
          </select>

          {/* Date Range Filter */}
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as any)}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="1y">Last year</option>
          </select>

          {/* Refresh Button */}
          <button
            onClick={refreshDashboard}
            disabled={refreshing}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center space-x-2"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {/* Export Button */}
          <button className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 flex items-center space-x-2">
            <Download className="h-4 w-4" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <MetricCard
          title="Total Revenue"
          value={formatCurrency(data.summary?.total_revenue || 0)}
          trend={getMetricTrend(data.summary?.total_revenue || 0, 0)}
          icon={DollarSign}
          color="green"
        />

        <MetricCard
          title="Active Subscriptions"
          value={data.summary?.active_subscriptions?.toString() || '0'}
          trend={getMetricTrend(data.summary?.active_subscriptions || 0, 0)}
          icon={Users}
          color="blue"
        />

        <MetricCard
          title="Monthly Revenue"
          value={formatCurrency(data.summary?.monthly_revenue || 0)}
          trend={getMetricTrend(data.summary?.monthly_revenue || 0, 0)}
          icon={TrendingUp}
          color="purple"
        />

        <MetricCard
          title="Churn Rate"
          value={formatPercentage(data.summary?.churn_rate || 0)}
          trend={getMetricTrend(data.summary?.churn_rate || 0, 0)}
          icon={AlertTriangle}
          color="red"
          invertTrend={true}
        />
      </div>

      {/* Secondary Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Subscription Health</h3>
            <Activity className="h-5 w-5 text-gray-400" />
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Expiring Soon</span>
              <span className="text-sm font-medium text-orange-600">
                {data.summary?.expiring_soon_subscriptions || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Suspended</span>
              <span className="text-sm font-medium text-red-600">
                {data.summary?.suspended_subscriptions || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Trial</span>
              <span className="text-sm font-medium text-blue-600">
                {data.summary?.trial_subscriptions || 0}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Performance Metrics</h3>
            <Target className="h-5 w-5 text-gray-400" />
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">ARPU</span>
              <span className="text-sm font-medium text-gray-900">
                {formatCurrency(data.summary?.average_revenue_per_user || 0)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Growth Rate</span>
              <span className="text-sm font-medium text-green-600">
                {formatPercentage(data.summary?.growth_rate || 0)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Conversion</span>
              <span className="text-sm font-medium text-blue-600">
                85.2%
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Quick Actions</h3>
            <Zap className="h-5 w-5 text-gray-400" />
          </div>

          <div className="space-y-2">
            <button className="w-full text-left px-3 py-2 text-sm bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100">
              Send Renewal Reminders
            </button>
            <button className="w-full text-left px-3 py-2 text-sm bg-green-50 text-green-700 rounded-lg hover:bg-green-100">
              Process Payments
            </button>
            <button className="w-full text-left px-3 py-2 text-sm bg-orange-50 text-orange-700 rounded-lg hover:bg-orange-100">
              Review Expiring
            </button>
          </div>
        </div>
      </div>

      {/* Charts and Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Chart */}
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-gray-900">Revenue Trends</h3>
            <div className="flex space-x-2">
              <button
                onClick={() => setSelectedMetric('revenue')}
                className={`px-3 py-1 text-sm rounded ${
                  selectedMetric === 'revenue'
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                Revenue
              </button>
              <button
                onClick={() => setSelectedMetric('subscriptions')}
                className={`px-3 py-1 text-sm rounded ${
                  selectedMetric === 'subscriptions'
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                Subscriptions
              </button>
              <button
                onClick={() => setSelectedMetric('churn')}
                className={`px-3 py-1 text-sm rounded ${
                  selectedMetric === 'churn'
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                Churn
              </button>
            </div>
          </div>

          <div className="h-64 flex items-center justify-center bg-gray-50 rounded-lg">
            <div className="text-center">
              <BarChart3 className="h-12 w-12 text-gray-400 mx-auto mb-2" />
              <p className="text-gray-600">Chart visualization would go here</p>
              <p className="text-sm text-gray-500">Integration with Chart.js or D3.js</p>
            </div>
          </div>
        </div>

        {/* Tier Distribution */}
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-gray-900">Tier Distribution</h3>
            <PieChart className="h-5 w-5 text-gray-400" />
          </div>

          <div className="space-y-4">
            {data.tierUsage.map((tier, index) => (
              <div key={tier.tier_id} className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className={`w-3 h-3 rounded-full bg-${['blue', 'green', 'purple', 'orange'][index % 4]}-500`}></div>
                  <span className="text-sm font-medium text-gray-900">{tier.tier_name}</span>
                </div>
                <div className="text-right">
                  <div className="text-sm font-medium text-gray-900">{tier.active_subscriptions}</div>
                  <div className="text-xs text-gray-500">
                    {formatCurrency(tier.revenue_usd, 'USD')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Expiring Subscriptions Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Expiring Subscriptions</h3>
            <span className="text-sm text-gray-600">
              {data.expiringSubscriptions.length} subscriptions expiring in 30 days
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Client
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Plan
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Expires
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Usage
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Auto Renew
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {data.expiringSubscriptions.slice(0, 10).map((subscription) => (
                <tr key={subscription.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {subscription.client_name}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">{subscription.plan_tier_name}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {new Date(subscription.end_date).toLocaleDateString('en-US')}
                    </div>
                    <div className={`text-xs ${
                      subscription.days_remaining <= 3 ? 'text-red-600' :
                      subscription.days_remaining <= 7 ? 'text-orange-600' :
                      'text-gray-500'
                    }`}>
                      {subscription.days_remaining} days remaining
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {subscription.users_used}/{subscription.user_cap} users
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
                      <div
                        className={`h-2 rounded-full ${
                          (subscription.users_used / subscription.user_cap) > 0.8 ? 'bg-red-500' :
                          (subscription.users_used / subscription.user_cap) > 0.6 ? 'bg-orange-500' :
                          'bg-green-500'
                        }`}
                        style={{ width: `${(subscription.users_used / subscription.user_cap) * 100}%` }}
                      ></div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                      subscription.auto_renew
                        ? 'bg-green-100 text-green-800'
                        : 'bg-red-100 text-red-800'
                    }`}>
                      {subscription.auto_renew ? 'Enabled' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <button className="text-blue-600 hover:text-blue-900 mr-3" onClick={() => openReminderModal(subscription)}>
                      Send Reminder
                    </button>
                    <button className="text-green-600 hover:text-green-900">
                      Renew Now
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <EnhancedEmailReminderModal
        isOpen={showEmailModal}
        onClose={() => {
          setShowEmailModal(false);
          setSelectedInvoice(null);
          setModalSubscriptionObj(null);
        }}
        subscription={modalSubscriptionObj}
        invoice={selectedInvoice || undefined}
        onSend={sendReminder}
      />

    </div>
  );
}

// Metric Card Component
interface MetricCardProps {
  title: string;
  value: string;
  trend: { trend: 'up' | 'down' | 'neutral'; percentage: number };
  icon: React.ComponentType<any>;
  color: 'green' | 'blue' | 'purple' | 'red';
  invertTrend?: boolean;
}

function MetricCard({ title, value, trend, icon: Icon, color, invertTrend = false }: MetricCardProps) {
  const colorClasses = {
    green: 'bg-green-50 text-green-700',
    blue: 'bg-blue-50 text-blue-700',
    purple: 'bg-purple-50 text-purple-700',
    red: 'bg-red-50 text-red-700'
  };

  const getTrendColor = () => {
    if (trend.trend === 'neutral') return 'text-gray-500';

    const isPositive = invertTrend ? trend.trend === 'down' : trend.trend === 'up';
    return isPositive ? 'text-green-600' : 'text-red-600';
  };

  const TrendIcon = trend.trend === 'up' ? ArrowUpRight : trend.trend === 'down' ? ArrowDownRight : Clock;

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <div className="flex items-center justify-between">
        <div className={`p-2 rounded-lg ${colorClasses[color]}`}>
          <Icon className="h-6 w-6" />
        </div>
        <div className={`flex items-center space-x-1 ${getTrendColor()}`}>
          <TrendIcon className="h-4 w-4" />
          <span className="text-sm font-medium">
            {Math.abs(trend.percentage).toFixed(1)}%
          </span>
        </div>
      </div>

      <div className="mt-4">
        <h3 className="text-sm font-medium text-gray-600">{title}</h3>
        <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
      </div>
    </div>
  );
}
