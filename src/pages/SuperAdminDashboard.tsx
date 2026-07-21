import { useState, useEffect } from 'react';
import { Users, AlertCircle, Calendar, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { subscriptionService } from '../services/subscriptionService';
import { formatDateForDisplay, formatDaysRemaining, formatDateTimeUS } from '../utils/dateFormatting';
import { useCurrency, detectAvailableCurrencies, getPlanTierPriceAndCurrency, isPlanTierInCurrency } from '../context/CurrencyContext';
import CompactCurrencyToggle, { useIndependentCurrency } from '../components/CompactCurrencyToggle';
import type { SubscriptionWithDetails } from '../types/database';

interface DashboardMetrics {
  activeSubscriptions: number;
  expiringSoon: number;
  unpaidPayments: number;
  totalRevenue: number;
}

interface TierDistribution {
  tier_name: string;
  count: number;
  revenue: number;
}

export default function SuperAdminDashboard() {
  const navigate = useNavigate();
  const { currency, formatCurrency, setAvailableCurrencies } = useCurrency();

  // Independent currency states for different sections
  const { currency: revenueCurrency, setCurrency: setRevenueCurrency } = useIndependentCurrency('dashboard-revenue-currency', 'USD');
  const { currency: tierCurrency, setCurrency: setTierCurrency } = useIndependentCurrency('dashboard-tier-currency', 'USD');

  const [metrics, setMetrics] = useState<DashboardMetrics>({
    activeSubscriptions: 0,
    expiringSoon: 0,
    unpaidPayments: 0,
    totalRevenue: 0
  });
  const [revenueByCurrency, setRevenueByurrency] = useState<{ USD: number; INR: number }>({ USD: 0, INR: 0 });
  const [tierDistributionByurrency, setTierDistributionByCurrency] = useState<{ USD: TierDistribution[]; INR: TierDistribution[] }>({ USD: [], INR: [] });
  const [expiringSubscriptions, setExpiringSubscriptions] = useState<SubscriptionWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  useEffect(() => {
    loadDashboardData();
  }, []);

  // Reload data when currency changes
  useEffect(() => {
    loadDashboardData();
  }, [currency]);

  // Helper function to get display status - MUST match SubscriptionManagementPanel logic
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

  const loadDashboardData = async () => {
    try {
      setLoading(true);

      // Load all subscriptions
      const subscriptions = await subscriptionService.getAllSubscriptionsWithDetails();

      // Filter subscriptions by selected currency (based on plan tier currency)
      const currencyFilteredSubscriptions = subscriptions.filter(s => {
        if (!s.plan_tier) return false;
        return isPlanTierInCurrency({
          price_usd: s.plan_tier.price_usd || 0,
          price_inr: s.plan_tier.price_inr || 0,
          currency: s.plan_tier.currency
        }, currency);
      });

      // Calculate metrics for selected currency only - using getDisplayStatus to match list view
      const activeCount = currencyFilteredSubscriptions.filter(s => getDisplayStatus(s) === 'active').length;
      const expiringSoonCount = currencyFilteredSubscriptions.filter(s => getDisplayStatus(s) === 'expiring').length;

      // Get expiring subscriptions (top 10) - filtered by currency and using display status
      const expiring = currencyFilteredSubscriptions
        .filter(s => getDisplayStatus(s) === 'expiring')
        .sort((a, b) => (a.days_remaining || 0) - (b.days_remaining || 0))
        .slice(0, 10);

      setExpiringSubscriptions(expiring);

      // Calculate tier distribution for both currencies using getDisplayStatus
      const usdTierMap = new Map<string, { count: number; revenue: number }>();
      const inrTierMap = new Map<string, { count: number; revenue: number }>();

      subscriptions.forEach(sub => {
        // Use getDisplayStatus instead of raw status to match active count logic
        if (getDisplayStatus(sub) === 'active' && sub.plan_tier) {
          const { price, currency: planCurrency } = getPlanTierPriceAndCurrency({
            price_usd: sub.plan_tier.price_usd || 0,
            price_inr: sub.plan_tier.price_inr || 0,
            currency: sub.plan_tier.currency
          });

          const tierName = sub.plan_tier.name;

          if (planCurrency === 'USD') {
            const existing = usdTierMap.get(tierName) || { count: 0, revenue: 0 };
            usdTierMap.set(tierName, {
              count: existing.count + 1,
              revenue: existing.revenue + price
            });
          } else if (planCurrency === 'INR') {
            const existing = inrTierMap.get(tierName) || { count: 0, revenue: 0 };
            inrTierMap.set(tierName, {
              count: existing.count + 1,
              revenue: existing.revenue + price
            });
          }
        }
      });

      const usdTierDist = Array.from(usdTierMap.entries()).map(([tier_name, data]) => ({
        tier_name,
        count: data.count,
        revenue: data.revenue
      }));

      const inrTierDist = Array.from(inrTierMap.entries()).map(([tier_name, data]) => ({
        tier_name,
        count: data.count,
        revenue: data.revenue
      }));

      setTierDistributionByCurrency({ USD: usdTierDist, INR: inrTierDist });

      // Calculate unpaid payments for selected currency only
      const unpaidCount = currencyFilteredSubscriptions.filter(s =>
        s.payment_status === 'unpaid' || s.payment_status === 'pending'
      ).length;

      // Determine available currencies from active subscriptions with plan tiers using getDisplayStatus
      const activeSubscriptionsWithTiers = subscriptions.filter(s => getDisplayStatus(s) === 'active' && s.plan_tier);
      const availableCurrenciesArray = detectAvailableCurrencies(
        activeSubscriptionsWithTiers.map(s => ({
          price_usd: s.plan_tier?.price_usd || 0,
          price_inr: s.plan_tier?.price_inr || 0,
          currency: s.plan_tier?.currency
        }))
      );
      setAvailableCurrencies(availableCurrenciesArray);

      // Calculate total revenue for both currencies using getDisplayStatus
      let usdRevenue = 0;
      let inrRevenue = 0;

      subscriptions.forEach(s => {
        // Use getDisplayStatus instead of raw status to match active count logic
        if (getDisplayStatus(s) === 'active' && s.plan_tier) {
          const { price, currency: planCurrency } = getPlanTierPriceAndCurrency({
            price_usd: s.plan_tier.price_usd || 0,
            price_inr: s.plan_tier.price_inr || 0,
            currency: s.plan_tier.currency
          });

          if (planCurrency === 'USD') {
            usdRevenue += price;
          } else if (planCurrency === 'INR') {
            inrRevenue += price;
          }
        }
      });

      setRevenueByurrency({ USD: usdRevenue, INR: inrRevenue });

      // Set current total revenue based on global currency for backward compatibility
      const totalRev = currency === 'USD' ? usdRevenue : inrRevenue;

      setMetrics({
        activeSubscriptions: activeCount,
        expiringSoon: expiringSoonCount,
        unpaidPayments: unpaidCount,
        totalRevenue: totalRev
      });

      setLastUpdated(new Date());
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Navigation handlers for clickable metrics
  const handleActiveSubscriptionsClick = () => {
    navigate(`/super-admin/subscriptions?status=active&currency=${currency}`);
  };

  const handlePaymentStatusClick = () => {
    // Use 'unpaid_or_pending' to match the dashboard count logic (unpaid OR pending)
    navigate(`/super-admin/subscriptions?payment_status=unpaid_or_pending&currency=${currency}`);
  };

  const handleTotalRevenueClick = () => {
    navigate('/super-admin/reports?scroll=revenue');
  };

  const handleExpiringSoonClick = () => {
    navigate(`/super-admin/subscriptions?status=expiring&currency=${currency}`);
  };



  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="h-8 w-8 animate-spin text-blue-600" />
        <span className="ml-2 text-gray-600">Loading dashboard...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600 mt-1">Overview of your subscription management system</p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={loadDashboardData}
            className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Active Subscriptions - Clickable */}
        <button
          onClick={handleActiveSubscriptionsClick}
          className="bg-white rounded-lg shadow p-6 border-l-4 border-green-500 hover:shadow-lg transition-shadow cursor-pointer text-left w-full"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Active Subscriptions</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.activeSubscriptions}</p>
            </div>
            <div className="p-3 bg-green-100 rounded-lg">
              <Users className="h-6 w-6 text-green-600" />
            </div>
          </div>
        </button>

        {/* Expiring Soon - Clickable */}
        <button
          onClick={handleExpiringSoonClick}
          className="bg-white rounded-lg shadow p-6 border-l-4 border-yellow-500 hover:shadow-lg transition-shadow cursor-pointer text-left w-full"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Expiring Soon</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.expiringSoon}</p>
            </div>
            <div className="p-3 bg-yellow-100 rounded-lg">
              <AlertCircle className="h-6 w-6 text-yellow-600" />
            </div>
          </div>
        </button>

        {/* Payment Status - Unpaid - Clickable */}
        <button
          onClick={handlePaymentStatusClick}
          className="bg-white rounded-lg shadow p-6 border-l-4 border-red-500 hover:shadow-lg transition-shadow cursor-pointer text-left w-full"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Payment Status - Unpaid</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.unpaidPayments}</p>
            </div>
            <div className="p-3 bg-red-100 rounded-lg">
              <Calendar className="h-6 w-6 text-red-600" />
            </div>
          </div>
        </button>

        {/* Total Revenue - Clickable with Independent Currency Toggle */}
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-blue-500 relative">
          {/* Independent Currency Toggle for Revenue */}
          <div className="absolute top-4 right-4">
            <CompactCurrencyToggle
              currency={revenueCurrency}
              onCurrencyChange={setRevenueCurrency}
              size="xs"
              storageKey="dashboard-revenue-currency"
            />
          </div>

          <button
            onClick={handleTotalRevenueClick}
            className="w-full text-left hover:bg-gray-50 rounded-lg p-2 -m-2 transition-colors cursor-pointer"
          >
            <div>
              <p className="text-sm text-gray-600">Total Revenue (Active)</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">
                {formatCurrency(revenueByCurrency[revenueCurrency], revenueCurrency)}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Tier Distribution & Expiring Soon */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tier Distribution */}
        <div className="bg-white rounded-lg shadow p-6 relative">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Tier Distribution</h3>
            {/* Independent Currency Toggle for Tier Distribution */}
            <CompactCurrencyToggle
              currency={tierCurrency}
              onCurrencyChange={setTierCurrency}
              size="xs"
              storageKey="dashboard-tier-currency"
            />
          </div>

          <div className="space-y-3">
            {tierDistributionByurrency[tierCurrency].length === 0 ? (
              <p className="text-gray-500 text-center py-4">
                No active {tierCurrency} subscriptions
              </p>
            ) : (
              tierDistributionByurrency[tierCurrency].map((tier, index) => (
                <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium text-gray-900">{tier.tier_name}</p>
                    <p className="text-sm text-gray-600">{tier.count} subscription{tier.count !== 1 ? 's' : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-gray-900">{formatCurrency(tier.revenue, tierCurrency)}</p>
                    <p className="text-xs text-gray-500">revenue</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Expiring Soon List */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Expiring Soon</h3>
            <a href={`/super-admin/subscriptions?status=expiring&currency=${currency}`} className="text-sm text-blue-600 hover:text-blue-700">
              View All →
            </a>
          </div>
          <div className="space-y-3">
            {expiringSubscriptions.length === 0 ? (
              <p className="text-gray-500 text-center py-4">No subscriptions expiring soon</p>
            ) : (
              expiringSubscriptions.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div className="flex-1">
                    <p className="font-medium text-gray-900">{sub.client_name}</p>
                    <p className="text-sm text-gray-600">{sub.plan_tier?.name || 'N/A'}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-semibold ${
                      (sub.days_remaining || 0) <= 3 ? 'text-red-600' :
                      (sub.days_remaining || 0) <= 7 ? 'text-orange-600' :
                      'text-yellow-600'
                    }`}>
                      {formatDaysRemaining(sub.end_date)}
                    </p>
                    <p className="text-xs text-gray-500">{formatDateForDisplay(sub.end_date)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Last Updated */}
      <div className="text-center text-sm text-gray-500">
        Last updated: {formatDateTimeUS(lastUpdated)}
      </div>
    </div>
  );
}

