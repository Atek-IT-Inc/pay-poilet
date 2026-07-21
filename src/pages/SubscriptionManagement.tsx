import { useState, useEffect } from 'react';
import {
  Edit,
  DollarSign,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  AlertTriangle,
  Users
} from 'lucide-react';
import { subscriptionService } from '../services/subscriptionService';
import type {
  SubscriptionWithDetails
} from '../types/database';

export default function SubscriptionManagement() {
  const [subscriptions, setSubscriptions] = useState<SubscriptionWithDetails[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      const subscriptionsData = await subscriptionService.getAllSubscriptions();
      setSubscriptions(subscriptionsData);
    } catch (error) {
      console.error('❌ Error loading subscription data:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const formatDateUS = (dateString: string): string => {
    const date = new Date(dateString);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${month}/${day}/${year}`;
  };

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'active': return 'text-green-600 bg-green-100';
      case 'expiring': return 'text-yellow-600 bg-yellow-100';
      case 'expired': return 'text-red-600 bg-red-100';
      case 'suspended': return 'text-red-600 bg-red-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active': return <CheckCircle className="h-4 w-4" />;
      case 'expiring': return <Clock className="h-4 w-4" />;
      case 'expired': return <XCircle className="h-4 w-4" />;
      case 'suspended': return <XCircle className="h-4 w-4" />;
      default: return <AlertTriangle className="h-4 w-4" />;
    }
  };

  const getDaysRemainingColor = (days: number): string => {
    if (days <= 3) return 'text-red-600 font-bold';
    if (days <= 7) return 'text-orange-600 font-semibold';
    if (days <= 14) return 'text-yellow-600';
    return 'text-gray-600';
  };

  const getUserCapUtilization = (usersUsed: number, userCap: number): number => {
    if (userCap === 0) return 0;
    return Math.round((usersUsed / userCap) * 100);
  };

  const handleEditSubscription = (subscription: SubscriptionWithDetails) => {
    console.log('Edit subscription:', subscription);
    // TODO: Implement edit functionality
  };

  const handleCreateInvoice = (subscription: SubscriptionWithDetails) => {
    console.log('Create invoice for subscription:', subscription);
    // TODO: Implement invoice creation
  };

  const handleStatusChange = async (subscriptionId: string, newStatus: string) => {
    try {
      await subscriptionService.updateSubscription(subscriptionId, { 
        status: newStatus as any,
        updated_at: new Date().toISOString()
      });
      await loadData(true);
    } catch (error) {
      console.error('❌ Error updating subscription status:', error);
      alert('Failed to update subscription status. Please try again.');
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Loading subscription management...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Subscription Management</h1>
          <p className="text-gray-600">Manage client subscriptions and billing</p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={() => loadData(true)}
            disabled={isRefreshing}
            className={`px-4 py-2 rounded-lg transition-colors flex items-center space-x-2 ${
              isRefreshing
                ? 'bg-gray-400 text-white cursor-not-allowed'
                : 'bg-gray-600 text-white hover:bg-gray-700'
            }`}
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <Users className="h-8 w-8 text-blue-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Subscriptions</p>
              <p className="text-2xl font-bold text-gray-900">{subscriptions.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <CheckCircle className="h-8 w-8 text-green-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Active</p>
              <p className="text-2xl font-bold text-gray-900">
                {subscriptions.filter(s => s.status === 'active').length}
              </p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <Clock className="h-8 w-8 text-yellow-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Expiring Soon</p>
              <p className="text-2xl font-bold text-gray-900">
                {subscriptions.filter(s => s.status === 'expiring' || (s.days_remaining && s.days_remaining <= 30)).length}
              </p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <XCircle className="h-8 w-8 text-red-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Suspended</p>
              <p className="text-2xl font-bold text-gray-900">
                {subscriptions.filter(s => s.status === 'suspended').length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">All Subscriptions</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Client
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Plan & Pricing
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  User Usage
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Dates
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {subscriptions.map((subscription) => (
                <tr key={subscription.id}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{subscription.client_name}</div>
                    <div className="text-sm text-gray-500">ID: {subscription.id.slice(0, 8)}...</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{subscription.plan_tier.name}</div>
                    <div className="text-sm text-gray-500">
                      ${subscription.plan_tier.price_usd} USD / ₹{subscription.plan_tier.price_inr} INR
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {subscription.users_used}/{subscription.user_cap} users
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
                      <div
                        className={`h-2 rounded-full ${
                          getUserCapUtilization(subscription.users_used, subscription.user_cap) >= 90 ? 'bg-red-500' :
                          getUserCapUtilization(subscription.users_used, subscription.user_cap) >= 80 ? 'bg-yellow-500' : 'bg-green-500'
                        }`}
                        style={{ width: `${Math.min(getUserCapUtilization(subscription.users_used, subscription.user_cap), 100)}%` }}
                      ></div>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      {getUserCapUtilization(subscription.users_used, subscription.user_cap)}% used
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      <div>Start: {formatDateUS(subscription.start_date)}</div>
                      <div>Expires: {formatDateUS(subscription.end_date)}</div>
                      {subscription.days_remaining !== undefined && (
                        <div className={`text-xs ${getDaysRemainingColor(subscription.days_remaining)}`}>
                          {subscription.days_remaining > 0 ? `${subscription.days_remaining} days left` : 'Expired'}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center space-x-2">
                      <span className={`inline-flex items-center px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(subscription.status)}`}>
                        {getStatusIcon(subscription.status)}
                        <span className="ml-1 capitalize">{subscription.status}</span>
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                    <button
                      onClick={() => handleEditSubscription(subscription)}
                      className="text-blue-600 hover:text-blue-900"
                      title="Edit Subscription"
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleCreateInvoice(subscription)}
                      className="text-green-600 hover:text-green-900"
                      title="Create Invoice"
                    >
                      <DollarSign className="h-4 w-4" />
                    </button>
                    {subscription.status === 'suspended' && (
                      <button
                        onClick={() => handleStatusChange(subscription.id, 'active')}
                        className="text-green-600 hover:text-green-900"
                        title="Reactivate"
                      >
                        <CheckCircle className="h-4 w-4" />
                      </button>
                    )}
                    {subscription.status === 'active' && (
                      <button
                        onClick={() => handleStatusChange(subscription.id, 'suspended')}
                        className="text-red-600 hover:text-red-900"
                        title="Suspend"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals would go here - EditSubscriptionModal, CreateInvoiceModal */}
      {/* These would be separate components for better organization */}
    </div>
  );
}
