import { useState, useEffect } from 'react';
import {
  Mail, Clock, AlertTriangle, CheckCircle,
  RefreshCw, Search, Cog, XCircle,
  CreditCard, Building, DollarSign, PlusCircle
} from 'lucide-react';
import EnhancedEmailReminderModal from './EnhancedEmailReminderModal';
import { subscriptionInvoiceService } from '../services/subscriptionInvoiceService';
import type { SubscriptionInvoiceWithDetails } from '../types/database';
import { projectService } from '../services/projectService';
import RenewalReminderStatus from './RenewalReminderStatus';
import { subscriptionService } from '../services/subscriptionService';
import { SubscriptionWithDetails } from '../types/database';
import { formatDateForDisplay, formatDaysRemaining } from '../utils/dateFormatting';
import { useCurrency, getPlanTierPriceAndCurrency, isPlanTierInCurrency, Currency } from '../context/CurrencyContext';
import CompactCurrencyToggle, { useIndependentCurrency } from './CompactCurrencyToggle';
import CurrencyToggle from './CurrencyToggle';
import { supabase } from '../lib/supabase';

interface SubscriptionManagementPanelProps {
  onSendReminderEmail?: (subscription: SubscriptionWithDetails, emailData?: any) => void;
  onProjectSettings?: (subscription: SubscriptionWithDetails) => void;
  onRefresh?: () => void;
}

export default function SubscriptionManagementPanel({ onSendReminderEmail, onProjectSettings, onRefresh }: SubscriptionManagementPanelProps) {
  const { formatCurrency } = useCurrency();

  // Independent currency state for subscription management
  const { currency: subscriptionCurrency, setCurrency: setSubscriptionCurrency } = useIndependentCurrency('subscription-management-currency', 'USD');
  const [subscriptions, setSubscriptions] = useState<SubscriptionWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [selectedSubscription, setSelectedSubscription] = useState<SubscriptionWithDetails | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<SubscriptionInvoiceWithDetails | null>(null);
  const [showPaymentStatusModal, setShowPaymentStatusModal] = useState(false);
  const [updatingPaymentStatus, setUpdatingPaymentStatus] = useState(false);

  const [projects, setProjects] = useState<any[]>([]);
  const [tiers, setTiers] = useState<any[]>([]);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignProject, setAssignProject] = useState<{ id: string; name: string } | null>(null);
  const [assignForm, setAssignForm] = useState<{ tierId: string; startDate: string; endDate: string; paymentStatus: 'pending' | 'unpaid' | 'paid' }>(() => {
    const today = new Date().toISOString().split('T')[0];
    return { tierId: '', startDate: today, endDate: today, paymentStatus: 'pending' };
  });

  useEffect(() => {
    loadSubscriptions();

    // Check URL parameters for filters
    const urlParams = new URLSearchParams(window.location.search);
    const statusParam = urlParams.get('status');
    const paymentStatusParam = urlParams.get('payment_status');
    const currencyParam = urlParams.get('currency');

    if (statusParam && ['active', 'suspended', 'expiring'].includes(statusParam)) {
      setStatusFilter(statusParam);
    }

    if (paymentStatusParam && ['paid', 'unpaid', 'unpaid_or_pending', 'no_payment_status'].includes(paymentStatusParam)) {
      setPaymentStatusFilter(paymentStatusParam);
    }

    // Set currency from URL parameter if provided
    if (currencyParam && ['USD', 'INR'].includes(currencyParam.toUpperCase())) {
      setSubscriptionCurrency(currencyParam.toUpperCase() as Currency);
    }
  }, []);

  // Reload subscriptions when currency changes to update filtering
  useEffect(() => {
    loadSubscriptions();
  }, [subscriptionCurrency]);

  const loadSubscriptions = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      // Try direct database query first - fetch ALL subscriptions (not just active)
      const { data: directSubscriptions, error: subsError } = await supabase
        .from('subscriptions')
        .select(`
          *,
          project:projects(id, display_name, name, company_email, is_active, suspended_at, suspension_reason),
          plan_tier:plan_tiers(*)
        `)
        .order('created_at', { ascending: false });

      if (subsError) {
        console.error('❌ Direct subscriptions query error:', subsError);
        throw subsError;
      }

      console.log('📊 Direct subscriptions loaded:', directSubscriptions);

      // Filter to get only the most recent subscription per project
      const latestSubscriptionsMap = new Map<string, any>();

      (directSubscriptions || []).forEach((sub: any) => {
        const projectId = sub.project_id;
        const existing = latestSubscriptionsMap.get(projectId);

        // If no existing subscription for this project, or this one is newer, use it
        if (!existing || new Date(sub.created_at) > new Date(existing.created_at)) {
          latestSubscriptionsMap.set(projectId, sub);
        }
      });

      // Convert map to array of latest subscriptions only
      const latestSubscriptions = Array.from(latestSubscriptionsMap.values());

      console.log(`📊 Filtered to ${latestSubscriptions.length} latest subscriptions (from ${directSubscriptions?.length || 0} total)`);

      // Transform data to match expected format
      const transformedData = await Promise.all(latestSubscriptions.map(async (sub: any) => {
        // Get current user count for this project
        const { count: users_used } = await supabase
          .from('users')
          .select('*', { count: 'exact', head: true })
          .eq('project_id', sub.project_id)
          .neq('role', 'super_admin')
          .eq('is_active', true);

        // Get admin user email for this project
        const { data: adminUser } = await supabase
          .from('users')
          .select('email')
          .eq('project_id', sub.project_id)
          .eq('role', 'admin')
          .eq('is_active', true)
          .limit(1)
          .single();

        // Calculate days remaining
        const endDate = new Date(sub.end_date);
        const today = new Date();
        const diffTime = endDate.getTime() - today.getTime();
        const days_remaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        return {
          ...sub,
          client_name: sub.project?.name || sub.project?.display_name || 'Unknown Project',
          // Add admin_email to the project object
          project: {
            ...sub.project,
            admin_email: adminUser?.email || null
          },
          users_used: users_used || 0,
          user_cap: (sub.plan_tier?.max_consultants || 0) + (sub.plan_tier?.max_employees || 0),
          days_remaining
        };
      }));

      console.log('📊 Transformed subscriptions:', transformedData);
      setSubscriptions(transformedData);

      // Fetch all projects to include ones without subscriptions
      const { data: allProjects, error: projectsError } = await supabase
        .from('projects')
        .select('id, name, display_name, company_email');
      if (projectsError) {
        console.error('❌ Projects query error:', projectsError);
        throw projectsError;
      }
      setProjects(allProjects || []);

      // Fetch plan tiers for Assign Plan Tier modal
      const { data: allTiers, error: tiersError } = await supabase
        .from('plan_tiers')
        .select('*')
        .order('price_usd', { ascending: true });
      if (tiersError) {
        console.error('❌ Plan tiers query error:', tiersError);
      }
      setTiers(allTiers || []);

      // Also try the service method for comparison
      try {
        const serviceData = await subscriptionService.getAllSubscriptionsWithDetails();
        console.log('📊 Service subscriptions loaded:', serviceData);
      } catch (serviceError) {
        console.error('❌ Service subscriptions error:', serviceError);
      }
    } catch (err) {
      console.error('Error loading subscriptions:', err);
      setError(err instanceof Error ? err.message : 'Failed to load subscriptions');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    loadSubscriptions(true);
    if (onRefresh) {
      onRefresh();
    }
  };





  const handleSendReminder = async (subscription: SubscriptionWithDetails) => {
    try {
      // Only allow for Super Admin usage path; but safe for all
      const invoices = await subscriptionInvoiceService.getInvoicesForSubscription(subscription.id);
      if (!invoices || invoices.length === 0) {
        alert('No invoice found for this subscription. Please generate an invoice from the Invoicing module first, then return to Subscription Management to send reminder emails.');
        return;
      }
      const latestInvoice = invoices[0];
      setSelectedInvoice(latestInvoice);
      setSelectedSubscription(subscription);
      setShowEmailModal(true);
    } catch (e) {
      console.error('Failed to look up invoices for subscription:', e);
      alert('Could not verify invoices for this subscription. Please try again.');
    }
  };

  const handleEmailSend = async (emailData: any) => {
    if (onSendReminderEmail && selectedSubscription) {
      await onSendReminderEmail(selectedSubscription, emailData);
    }
    setShowEmailModal(false);
    setSelectedSubscription(null);
  };

  const handleProjectSettings = (subscription: SubscriptionWithDetails) => {
    if (onProjectSettings) {
      onProjectSettings(subscription);
    } else {
      console.log('Opening settings for subscription:', subscription.id);
    }
  };

  const handleChangePaymentStatus = (subscription: SubscriptionWithDetails) => {
    setSelectedSubscription(subscription);
    setShowPaymentStatusModal(true);
  };

  const handleUpdatePaymentStatus = async (status: 'paid' | 'unpaid') => {
    if (!selectedSubscription) return;

    try {
      setUpdatingPaymentStatus(true);

      const updates: any = {
        payment_status: status,
        last_payment_date: status === 'paid' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString()
      };

      // If marking as paid, also update subscription status to active and extend end date
      if (status === 'paid') {
        const billingPeriod = selectedSubscription.plan_tier?.billing_period || 'monthly';
        const currentEndDate = new Date(selectedSubscription.end_date);
        const newEndDate = new Date(currentEndDate);

        // Extend subscription based on billing period
        if (billingPeriod === 'monthly') {
          newEndDate.setMonth(newEndDate.getMonth() + 1);
        } else if (billingPeriod === 'quarterly') {
          newEndDate.setMonth(newEndDate.getMonth() + 3);
        } else if (billingPeriod === 'yearly') {
          newEndDate.setFullYear(newEndDate.getFullYear() + 1);
        }

        updates.end_date = newEndDate.toISOString().split('T')[0];
        updates.status = 'active';
      } else {
        // If marking as unpaid, set status to expiring (NOT expired)
        updates.status = 'expiring';
      }

      console.log('Updating subscription with:', updates);

      const { data: updatedData, error } = await supabase
        .from('subscriptions')
        .update(updates)
        .eq('id', selectedSubscription.id)
        .select()
        .single();

      if (error) throw error;

      console.log('Subscription updated successfully:', updatedData);

      // Show success message
      alert(`Payment status updated to ${status.toUpperCase()} successfully!\nSubscription status: ${updates.status}`);

      // Refresh subscriptions list
      await loadSubscriptions(true);

      // Close modal
      setShowPaymentStatusModal(false);
      setSelectedSubscription(null);
    } catch (error: any) {
      console.error('Error updating payment status:', error);
      alert(`Failed to update payment status: ${error.message}`);
    } finally {
      setUpdatingPaymentStatus(false);
    }
  };

  const handleToggleProjectStatus = async (subscription: SubscriptionWithDetails) => {
    try {
      const isSuspending = (subscription.status || '').toLowerCase() === 'active';

      if (isSuspending) {
        const input = prompt(
          `⚠️ SUSPEND PROJECT\n\nThis will immediately block login access for all users under this project.\n\nEnter reason for suspension (optional):`,
          'Administrative action'
        );

        // Check if user cancelled the prompt
        if (input === null) return;

        const reason = input.trim() || 'Administrative action';

        // Suspend project and reflect status in the current subscription
        await projectService.suspend(subscription.project_id, reason);
        try {
          await subscriptionService.updateSubscription(subscription.id, { status: 'suspended' });
        } catch (e) {
          console.warn('Could not update subscription status to suspended. It may be handled by DB function.', e);
        }

        // Show success message
        alert(`✅ Project "${subscription.client_name}" has been SUSPENDED.\n\nReason: ${reason}\n\nAll users under this project will be blocked from logging in.`);
      } else {
        const confirmActivate = window.confirm(
          `✅ ACTIVATE PROJECT\n\nThis will restore login access for all users under this project.\n\nProceed?`
        );
        if (!confirmActivate) return;

        // Activate project and reflect status in the current subscription if it was suspended
        await projectService.activate(subscription.project_id);
        try {
          if ((subscription.status || '').toLowerCase() === 'suspended') {
            await subscriptionService.updateSubscription(subscription.id, { status: 'active' });
          }
        } catch (e) {
          console.warn('Could not update subscription status to active. It may be handled by DB function.', e);
        }

        // Show success message
        alert(`✅ Project "${subscription.client_name}" has been ACTIVATED.\n\nAll users under this project can now log in.`);
      }

      // Reload and notify parent for cross-page refreshes
      await loadSubscriptions(true);
      if (onRefresh) onRefresh();
    } catch (error) {
      console.error('Error toggling project status:', error);
      alert('Failed to update project status. Please try again.');
    }
  };

  // Helper function to get display status (Active, Inactive, Expiring, Suspended)
  const getDisplayStatus = (subscription: SubscriptionWithDetails): 'active' | 'inactive' | 'expiring' | 'suspended' => {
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

  // Build combined rows (subscriptions + projects without subscriptions)
  const unsubscribedRows: SubscriptionWithDetails[] = projects
    .filter(p => !subscriptions.some(s => s.project_id === p.id))
    .map((p) => ({
      id: `no-sub-${p.id}`,
      project_id: p.id,
      plan_tier_id: '',
      status: 'pending',
      start_date: new Date().toISOString().split('T')[0],
      end_date: new Date().toISOString().split('T')[0],
      auto_renew: false,
      billing_cycle_day: 1,
      discount_percentage: 0,
      grace_period_days: 0,
      client_name: p.name || p.display_name || 'Untitled Project',
      // @ts-ignore allow minimal shape for UI-only row
      plan_tier: undefined,
      users_used: 0,
      user_cap: 0,
      days_remaining: undefined,
      metadata: {},
    } as any));
  const allRows: SubscriptionWithDetails[] = [...subscriptions, ...unsubscribedRows];
  const isUnsubscribedRow = (row: SubscriptionWithDetails) => row.id.startsWith('no-sub-');

  // Filter rows based on search, status, payment status, and currency
  const filteredRows = allRows.filter(sub => {
    const matchesSearch = sub.client_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (sub.plan_tier?.name?.toLowerCase() || '').includes(searchTerm.toLowerCase());

    // Status filter
    let matchesStatus = true;
    if (statusFilter !== 'all') {
      const displayStatus = getDisplayStatus(sub);
      matchesStatus = displayStatus === statusFilter;
    }

    // Payment status filter
    let matchesPaymentStatus = true;
    if (paymentStatusFilter !== 'all') {
      if (paymentStatusFilter === 'paid') {
        matchesPaymentStatus = sub.payment_status === 'paid';
      } else if (paymentStatusFilter === 'unpaid') {
        matchesPaymentStatus = sub.payment_status === 'unpaid';
      } else if (paymentStatusFilter === 'unpaid_or_pending') {
        // Match both unpaid and pending to align with dashboard count
        matchesPaymentStatus = sub.payment_status === 'unpaid' || sub.payment_status === 'pending';
      } else if (paymentStatusFilter === 'no_payment_status') {
        matchesPaymentStatus = !sub.payment_status || sub.payment_status === 'not_updated';
      }
    }

    // Currency filter - only show subscriptions with plan tiers matching selected currency
    let matchesCurrency = true;
    if (sub.plan_tier) {
      matchesCurrency = isPlanTierInCurrency({
        price_usd: sub.plan_tier.price_usd || 0,
        price_inr: sub.plan_tier.price_inr || 0,
        currency: sub.plan_tier.currency
      }, subscriptionCurrency);
    } else {
      // For unsubscribed projects, show them in all currency views
      matchesCurrency = true;
    }

    return matchesSearch && matchesStatus && matchesPaymentStatus && matchesCurrency;
  });

  // Get status badge styling based on display status
  const getStatusBadge = (subscription: SubscriptionWithDetails) => {
    const displayStatus = getDisplayStatus(subscription);

    const styles = {
      active: 'bg-green-100 text-green-800',
      expiring: 'bg-yellow-100 text-yellow-800',
      inactive: 'bg-red-100 text-red-800',
      suspended: 'bg-orange-100 text-orange-800'
    };

    return styles[displayStatus];
  };

  // Get status label
  const getStatusLabel = (subscription: SubscriptionWithDetails): string => {
    const displayStatus = getDisplayStatus(subscription);

    const labels = {
      active: 'Active',
      expiring: 'Expiring',
      inactive: 'Inactive',
      suspended: 'Suspended'
    };

    return labels[displayStatus];
  };

  // Get days remaining styling
  const getDaysRemainingStyle = (days: number) => {
    if (days < 0) return 'text-red-600 font-semibold';
    if (days <= 7) return 'text-orange-600 font-semibold';
    if (days <= 30) return 'text-yellow-600';
    return 'text-green-600';
  };

  // Get payment status based on payment status and days remaining
  const getPaymentStatus = (subscription: SubscriptionWithDetails): {
    status: 'paid' | 'unpaid' | 'invoice_sent' | 'expiring_soon';
    label: string;
    color: string;
    tooltip: string;
  } => {
    const daysRemaining = subscription.days_remaining || 0;
    const paymentStatus = subscription.payment_status;
    const lastInvoiceSent = subscription.last_invoice_sent_date;
    const endDate = new Date(subscription.end_date).toLocaleDateString();

    // If payment is marked as unpaid or pending, always show as Unpaid
    if (paymentStatus === 'unpaid' || paymentStatus === 'pending') {
      return {
        status: 'unpaid',
        label: 'Unpaid',
        color: 'bg-red-100 text-red-800 border-red-200',
        tooltip: `Payment status: ${paymentStatus}. Due date: ${endDate}`
      };
    }

    // If payment is marked as paid
    if (paymentStatus === 'paid') {
      return {
        status: 'paid',
        label: 'Paid',
        color: 'bg-green-100 text-green-800 border-green-200',
        tooltip: `Payment received. Expires: ${endDate}`
      };
    }

    // If expiring within 10 days
    if (daysRemaining > 0 && daysRemaining <= 10) {
      // Check if invoice was sent
      if (lastInvoiceSent) {
        const invoiceDate = new Date(lastInvoiceSent).toLocaleDateString();
        return {
          status: 'invoice_sent',
          label: 'Invoice Sent',
          color: 'bg-blue-100 text-blue-800 border-blue-200',
          tooltip: `Invoice sent: ${invoiceDate}. Due: ${endDate}. ${daysRemaining} days remaining`
        };
      }

      return {
        status: 'expiring_soon',
        label: 'Expiring Soon',
        color: 'bg-yellow-100 text-yellow-800 border-yellow-200',
        tooltip: `Expires in ${daysRemaining} days (${endDate}). Invoice not sent yet`
      };
    }

    // If already expired or overdue
    if (daysRemaining < 0) {
      return {
        status: 'unpaid',
        label: 'Unpaid',
        color: 'bg-red-100 text-red-800 border-red-200',
        tooltip: `Overdue by ${Math.abs(daysRemaining)} days. Due date: ${endDate}`
      };
    }

    // Default: Payment status not updated
    return {
      status: 'paid',
      label: 'Not Updated',
      color: 'bg-gray-100 text-gray-800 border-gray-200',
      tooltip: `Payment status not updated. Expires: ${endDate}`
    };
  };



  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="h-8 w-8 animate-spin text-blue-600" />
        <span className="ml-2 text-gray-600">Loading subscriptions...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <div className="flex items-center space-x-2">
          <AlertTriangle className="h-5 w-5 text-red-600" />
          <span className="text-red-800">{error}</span>
          <button
            onClick={() => loadSubscriptions()}
            className="ml-auto text-red-600 hover:text-red-800"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="flex justify-end items-center space-x-3">
        {/* Independent Currency Toggle for Subscription Management */}
        <CompactCurrencyToggle
          currency={subscriptionCurrency}
          onCurrencyChange={setSubscriptionCurrency}
          size="sm"
          storageKey="subscription-management-currency"
        />
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className={`px-4 py-2 rounded-lg transition-colors flex items-center space-x-2 ${
            refreshing
              ? 'bg-gray-400 text-white cursor-not-allowed'
              : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex flex-col sm:flex-row space-y-4 sm:space-y-0 sm:space-x-4">
          {/* Search */}
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search by project name or plan tier..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Status Filter */}
          <div className="sm:w-48">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="expiring">Expiring</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          {/* Payment Status Filter */}
          <div className="sm:w-48">
            <select
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All Payment Status</option>
              <option value="paid">Paid</option>
              <option value="unpaid">Unpaid</option>
              <option value="unpaid_or_pending">Unpaid or Pending</option>
              <option value="no_payment_status">No Payment Status</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary Stats - Using currency-filtered subscriptions and getDisplayStatus */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <Building className="h-8 w-8 text-blue-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Subscriptions ({subscriptionCurrency})</p>
              <p className="text-2xl font-bold text-gray-900">
                {subscriptions.filter(s => {
                  if (!s.plan_tier) return false;
                  return isPlanTierInCurrency({
                    price_usd: s.plan_tier.price_usd || 0,
                    price_inr: s.plan_tier.price_inr || 0,
                    currency: s.plan_tier.currency
                  }, subscriptionCurrency);
                }).length}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <CheckCircle className="h-8 w-8 text-green-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Active</p>
              <p className="text-2xl font-bold text-gray-900">
                {subscriptions.filter(s => {
                  // Apply currency filter
                  if (!s.plan_tier) return false;
                  const matchesCurrency = isPlanTierInCurrency({
                    price_usd: s.plan_tier.price_usd || 0,
                    price_inr: s.plan_tier.price_inr || 0,
                    currency: s.plan_tier.currency
                  }, subscriptionCurrency);
                  // Use getDisplayStatus to match dashboard logic
                  return matchesCurrency && getDisplayStatus(s) === 'active';
                }).length}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <AlertTriangle className="h-8 w-8 text-yellow-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Expiring Soon</p>
              <p className="text-2xl font-bold text-gray-900">
                {subscriptions.filter(s => {
                  // Apply currency filter
                  if (!s.plan_tier) return false;
                  const matchesCurrency = isPlanTierInCurrency({
                    price_usd: s.plan_tier.price_usd || 0,
                    price_inr: s.plan_tier.price_inr || 0,
                    currency: s.plan_tier.currency
                  }, subscriptionCurrency);
                  // Use getDisplayStatus to match dashboard logic
                  return matchesCurrency && getDisplayStatus(s) === 'expiring';
                }).length}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <Clock className="h-8 w-8 text-red-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Inactive</p>
              <p className="text-2xl font-bold text-gray-900">
                {subscriptions.filter(s => {
                  // Apply currency filter
                  if (!s.plan_tier) return false;
                  const matchesCurrency = isPlanTierInCurrency({
                    price_usd: s.plan_tier.price_usd || 0,
                    price_inr: s.plan_tier.price_inr || 0,
                    currency: s.plan_tier.currency
                  }, subscriptionCurrency);
                  // Use getDisplayStatus to match dashboard logic
                  return matchesCurrency && getDisplayStatus(s) === 'inactive';
                }).length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Project
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Plan Tier
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Start Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  End Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Days Until Renewal
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Payment Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Renewal Reminders
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredRows.map((subscription) => (
                <tr key={subscription.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <Building className="h-5 w-5 text-gray-400 mr-3" />
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {subscription.client_name}
                        </div>
                        <div className="text-sm text-gray-500">
                          {subscription.users_used}/{subscription.user_cap} users
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {isUnsubscribedRow(subscription) ? (
                      <>
                        <div className="text-sm text-gray-900">
                          <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800">No Subscription</span>
                        </div>
                        <div className="text-sm text-gray-500">—</div>
                      </>
                    ) : (
                      <>
                        <div className="text-sm text-gray-900">{subscription.plan_tier?.name || 'Unknown'}</div>
                        <div className="text-sm text-gray-500">
                          {(() => {
                            if (!subscription.plan_tier) return 'N/A';
                            const { price, currency: tierCurrency } = getPlanTierPriceAndCurrency({
                              price_usd: subscription.plan_tier.price_usd || 0,
                              price_inr: subscription.plan_tier.price_inr || 0,
                              currency: subscription.plan_tier.currency
                            });
                            return `${formatCurrency(price, tierCurrency)} / ${subscription.plan_tier.billing_period || 'month'}`;
                          })()}
                        </div>
                      </>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {isUnsubscribedRow(subscription) ? '—' : formatDateForDisplay(subscription.start_date)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {isUnsubscribedRow(subscription) ? '—' : formatDateForDisplay(subscription.end_date)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`text-sm ${getDaysRemainingStyle(subscription.days_remaining || 0)}`}>
                      {isUnsubscribedRow(subscription) ? 'N/A' : formatDaysRemaining(subscription.end_date)}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {isUnsubscribedRow(subscription) ? (
                      <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800">No Subscription</span>
                    ) : (
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(subscription)}`}>
                        {getStatusLabel(subscription)}
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {isUnsubscribedRow(subscription) ? (
                      <span className="text-sm text-gray-500">—</span>
                    ) : (
                      (() => {
                        const paymentInfo = getPaymentStatus(subscription);
                        return (
                          <div className="group relative inline-block">
                            <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full border ${paymentInfo.color}`}>
                              {paymentInfo.label}
                            </span>
                            {/* Tooltip */}
                            <div className="invisible group-hover:visible absolute z-10 w-64 px-3 py-2 text-xs text-white bg-gray-900 rounded-lg shadow-lg -top-2 left-full ml-2 transform -translate-y-full">
                              {paymentInfo.tooltip}
                              <div className="absolute top-1/2 right-full transform -translate-y-1/2">
                                <div className="border-8 border-transparent border-r-gray-900"></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {isUnsubscribedRow(subscription) ? (
                      <span className="text-sm text-gray-500">—</span>
                    ) : (
                      <RenewalReminderStatus
                        subscriptionId={subscription.id}
                        daysRemaining={subscription.days_remaining}
                      />
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex items-center space-x-2">
                      {isUnsubscribedRow(subscription) ? (
                        <button
                          onClick={() => {
                            const today = new Date().toISOString().split('T')[0];
                            setAssignProject({ id: subscription.project_id, name: subscription.client_name });
                            setAssignForm({ tierId: '', startDate: today, endDate: today, paymentStatus: 'pending' });
                            setShowAssignModal(true);
                          }}
                          className="px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700 text-xs flex items-center space-x-1"
                          title="Assign Plan Tier"
                        >
                          <PlusCircle className="h-4 w-4" />
                          <span>Assign Plan Tier</span>
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => handleSendReminder(subscription)}
                            className="text-blue-600 hover:text-blue-900 p-1 rounded hover:bg-blue-50"
                            title="Send Subscription Reminder"
                          >
                            <Mail className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleChangePaymentStatus(subscription)}
                            className="text-purple-600 hover:text-purple-900 p-1 rounded hover:bg-purple-50"
                            title="Change Payment Status"
                          >
                            <DollarSign className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleProjectSettings(subscription)}
                            className="text-blue-600 hover:text-blue-900 p-1 rounded hover:bg-blue-50"
                            title="Project Settings"
                          >
                            <Cog className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleToggleProjectStatus(subscription)}
                            className={`p-1 rounded hover:bg-gray-50 ${
                              subscription.status === 'active'
                                ? 'text-red-600 hover:text-red-900'
                                : 'text-green-600 hover:text-green-900'
                            }`}
                            title={subscription.status === 'active' ? 'Suspend Project' : 'Activate Project'}
                          >
                            {subscription.status === 'active' ? <XCircle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                          </button>
                        </>
                      )}
                    </div>

                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredRows.length === 0 && (
          <div className="text-center py-12">
            <CreditCard className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No subscriptions found</h3>
            <p className="mt-1 text-sm text-gray-500">
              {searchTerm || statusFilter !== 'all'
                ? 'Try adjusting your search or filter criteria.'
                : 'Get started by creating a new project with a plan tier.'
              }
            </p>
          </div>
        )}
      </div>

      {/* Enhanced Email Reminder Modal */}
      <EnhancedEmailReminderModal
        isOpen={showEmailModal}
        onClose={() => {
          setShowEmailModal(false);
          setSelectedSubscription(null);
          setSelectedInvoice(null);
        }}
        subscription={selectedSubscription}
        invoice={selectedInvoice || undefined}
        onSend={handleEmailSend}
      />

      {/* Payment Status Change Modal */}
      {showPaymentStatusModal && selectedSubscription && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Change Payment Status
                </h3>
                <button
                  onClick={() => {
                    setShowPaymentStatusModal(false);
                    setSelectedSubscription(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <XCircle className="h-5 w-5" />
                </button>
              </div>

              <div className="mb-6">
                <p className="text-sm text-gray-600 mb-2">
                  Project: <span className="font-semibold">{selectedSubscription.client_name || 'N/A'}</span>
                </p>
                <p className="text-sm text-gray-600 mb-2">
                  Plan: <span className="font-semibold">{selectedSubscription.plan_tier?.name || 'N/A'}</span>
                </p>
                <p className="text-sm text-gray-600">
                  Current Status: <span className={`font-semibold ${
                    selectedSubscription.payment_status === 'paid' ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {selectedSubscription.payment_status?.toUpperCase() || 'N/A'}
                  </span>
                </p>
              </div>

              <div className="space-y-3">
                <button
                  onClick={() => handleUpdatePaymentStatus('paid')}
                  disabled={updatingPaymentStatus}
                  className="w-full flex items-center justify-center px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <CheckCircle className="h-5 w-5 mr-2" />
                  {updatingPaymentStatus ? 'Updating...' : 'Mark as Paid (Renewed)'}
                </button>

                <button
                  onClick={() => handleUpdatePaymentStatus('unpaid')}
                  disabled={updatingPaymentStatus}
                  className="w-full flex items-center justify-center px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <AlertTriangle className="h-5 w-5 mr-2" />
                  {updatingPaymentStatus ? 'Updating...' : 'Mark as Unpaid (Not Renewed)'}
                </button>
              </div>

              <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                <p className="text-xs text-blue-800">
                  <strong>Note:</strong> Marking as "Paid" will extend the subscription end date and set status to Active.
                  Marking as "Unpaid" will set status to Expiring.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Assign Plan Tier Modal */}
      {showAssignModal && assignProject && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">Assign Plan Tier</h3>
                <button onClick={() => setShowAssignModal(false)} className="text-gray-400 hover:text-gray-600">
                  <XCircle className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Project</label>
                  <div className="text-sm text-gray-900">{assignProject.name}</div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Plan Tier</label>
                  <select
                    value={assignForm.tierId}
                    onChange={(e) => {
                      const tierId = e.target.value;
                      const tier = tiers.find(t => t.id === tierId);
                      let endDate = assignForm.endDate;
                      if (tier) {
                        // Parse date string as local date to avoid timezone issues
                        const [year, month, day] = assignForm.startDate.split('-').map(Number);
                        const sd = new Date(year, month - 1, day);
                        const ed = subscriptionService.calculateEndDate(sd, tier.billing_period);
                        // Format as YYYY-MM-DD
                        const edYear = ed.getFullYear();
                        const edMonth = String(ed.getMonth() + 1).padStart(2, '0');
                        const edDay = String(ed.getDate()).padStart(2, '0');
                        endDate = `${edYear}-${edMonth}-${edDay}`;
                      }
                      setAssignForm({ ...assignForm, tierId, endDate });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">Select a tier</option>
                    {tiers.map((t) => {
                      const { price, currency: tierCurrency } = getPlanTierPriceAndCurrency({
                        price_usd: t.price_usd || 0,
                        price_inr: t.price_inr || 0,
                        currency: t.currency
                      });
                      return (
                        <option key={t.id} value={t.id}>
                          {t.name} - {formatCurrency(price, tierCurrency)} / {t.billing_period}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                    <input
                      type="date"
                      value={assignForm.startDate}
                      onChange={(e) => {
                        const startDate = e.target.value;
                        const tier = tiers.find(t => t.id === assignForm.tierId);
                        let endDate = assignForm.endDate;
                        if (tier) {
                          // Parse date string as local date to avoid timezone issues
                          const [year, month, day] = startDate.split('-').map(Number);
                          const sd = new Date(year, month - 1, day);
                          const ed = subscriptionService.calculateEndDate(sd, tier.billing_period);
                          // Format as YYYY-MM-DD
                          const edYear = ed.getFullYear();
                          const edMonth = String(ed.getMonth() + 1).padStart(2, '0');
                          const edDay = String(ed.getDate()).padStart(2, '0');
                          endDate = `${edYear}-${edMonth}-${edDay}`;
                        }
                        setAssignForm({ ...assignForm, startDate, endDate });
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
                    <input
                      type="date"
                      value={assignForm.endDate}
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-600"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Initial Payment Status</label>
                  <select
                    value={assignForm.paymentStatus}
                    onChange={(e) => setAssignForm({ ...assignForm, paymentStatus: e.target.value as any })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="pending">Pending</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
                <div className="flex justify-end space-x-2 pt-2">
                  <button onClick={() => setShowAssignModal(false)} className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50">
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      if (!assignForm.tierId || !assignProject) {
                        alert('Please select a plan tier');
                        return;
                      }
                      try {
                        const sd = new Date(assignForm.startDate);
                        const newSub = await subscriptionService.createSubscriptionForProject(assignProject.id, assignForm.tierId, sd);
                        if (assignForm.paymentStatus) {
                          await subscriptionService.updateSubscription(newSub.id, { payment_status: assignForm.paymentStatus });
                        }

                        // Sync subscription caps with plan tier limits to ensure consistency
                        await subscriptionService.syncSubscriptionWithPlanTierLimits(newSub.id);

                        alert('Subscription created successfully with plan tier limits applied');
                        setShowAssignModal(false);
                        await loadSubscriptions(true);
                      } catch (e: any) {
                        console.error('Failed to create subscription:', e);
                        alert('Failed to create subscription: ' + e.message);
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                  >
                    Assign
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
