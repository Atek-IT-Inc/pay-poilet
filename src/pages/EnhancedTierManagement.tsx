import React, { useState, useEffect } from 'react';
import {
  Plus, Edit, Trash2, Save, X, DollarSign, Users, Building, Star,
  BarChart3, Settings, Eye, EyeOff, Calendar,
  Package, CheckCircle, AlertCircle, RefreshCw
} from 'lucide-react';
import { tierManagementService } from '../services/tierManagementService';
import { PlanTier, TierComparison } from '../types/database';

interface TierFormData {
  name: string;
  description: string;
  max_consultants: number;  // Maximum consultants allowed
  max_employees: number;    // Maximum employees allowed
  price_usd: number;
  price_inr: number;
  billing_period: 'monthly' | 'quarterly' | 'yearly';
  currency: 'USD' | 'INR';  // Primary currency selection
}

export default function EnhancedTierManagement() {
  const [tiers, setTiers] = useState<PlanTier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingTier, setEditingTier] = useState<PlanTier | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [tierComparisons, setTierComparisons] = useState<TierComparison[]>([]);
  const [selectedTiers, setSelectedTiers] = useState<string[]>([]);
  const [filterActive, setFilterActive] = useState<boolean | null>(null);
  
  const [formData, setFormData] = useState<TierFormData>({
    name: '',
    description: '',
    max_consultants: 1,
    max_employees: 1,
    price_usd: 0,
    price_inr: 0,
    billing_period: 'monthly',
    currency: 'USD'
  });



  useEffect(() => {
    loadTiers();
  }, [filterActive]);

  // Optional auto-refresh with user control (disabled by default)
  useEffect(() => {
    if (!autoRefreshEnabled) return;

    const refreshInterval = setInterval(() => {
      console.log('🔄 Auto-refresh enabled - refreshing tier management...');
      handleManualRefresh();
    }, 10 * 60 * 1000); // 10 minutes

    return () => {
      clearInterval(refreshInterval);
    };
  }, [autoRefreshEnabled]);

  // Form state preservation
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Track form changes
  useEffect(() => {
    if (showForm) {
      const initialFormData = {
        name: '',
        description: '',
        max_consultants: 1,
        max_employees: 1,
        price_usd: 0,
        price_inr: 0,
        billing_period: 'monthly' as const,
        currency: 'USD' as const
      };

      const currentFormData = editingTier ? {
        name: editingTier.name,
        description: editingTier.description || '',
        max_consultants: editingTier.max_consultants,
        max_employees: editingTier.max_employees,
        price_usd: editingTier.price_usd,
        price_inr: editingTier.price_inr,
        billing_period: editingTier.billing_period || 'monthly',
        currency: editingTier.price_usd > 0 ? 'USD' as const : 'INR' as const
      } : initialFormData;

      const hasChanges = JSON.stringify(formData) !== JSON.stringify(currentFormData);
      setHasUnsavedChanges(hasChanges);
    } else {
      setHasUnsavedChanges(false);
    }
  }, [formData, showForm, editingTier]);

  const loadTiers = async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }
      const data = await tierManagementService.getAllTiers({
        includeInactive: filterActive === null,
        onlyInactive: filterActive === false,
        sortBy: 'sort_order'
      });
      setTiers(data);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tiers');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  // Manual refresh function
  const handleManualRefresh = async () => {
    await loadTiers(true);
  };

  // Format last updated time
  const formatLastUpdated = (date: Date): string => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short'
    });
  };

  const loadTierComparisons = async () => {
    try {
      const comparisons = await tierManagementService.compareTiers();
      setTierComparisons(comparisons);
      setShowComparison(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tier comparisons');
    }
  };



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate that at least one price is set
    if (formData.price_usd <= 0 && formData.price_inr <= 0) {
      alert('Please set at least one price (USD or INR)');
      return;
    }

    try {
      // Transform form data to match database schema
      const { currency, ...tierDataWithoutCurrency } = formData;

      // Allow both USD and INR pricing
      const tierData = {
        ...tierDataWithoutCurrency,
        price_usd: formData.price_usd,
        price_inr: formData.price_inr,
        currency: formData.currency  // Store the primary currency preference
      };

      if (editingTier) {
        await tierManagementService.updateTier(editingTier.id, {
          ...tierData,
          metadata: { updated_reason: 'Manual update via UI' }
        });
      } else {
        await tierManagementService.createTier({
          ...tierData,
          is_active: true,
          features: [],  // Empty features array
          metadata: { created_via: 'Enhanced UI' }
        });
      }

      await loadTiers();
      resetForm();
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save tier');
    }
  };

  const handleCreate = () => {
    setEditingTier(null);
    resetForm();
    setShowForm(true);
  };

  const handleEdit = (tier: PlanTier) => {
    setEditingTier(tier);
    setFormData({
      name: tier.name,
      description: tier.description || '',
      max_consultants: tier.max_consultants,
      max_employees: tier.max_employees,
      price_usd: tier.price_usd,
      price_inr: tier.price_inr,
      billing_period: tier.billing_period,
      currency: tier.currency || getPrimaryCurrency(tier)  // Use stored currency or determine from prices
    });
    setShowForm(true);
  };

  const handleDelete = async (tier: PlanTier) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete the tier "${tier.name}"?\n\nThis action cannot be undone and will permanently remove the tier from the database.`
    );

    if (!confirmed) return;

    try {
      await tierManagementService.deleteTier(tier.id);
      await loadTiers();
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete tier');
    }
  };

  const handleToggleActive = async (tier: PlanTier) => {
    try {
      if (tier.is_active) {
        await tierManagementService.deactivateTier(tier.id);
      } else {
        await tierManagementService.reactivateTier(tier.id);
      }
      await loadTiers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle tier status');
    }
  };

  const handleBulkStatusUpdate = async (isActive: boolean) => {
    if (selectedTiers.length === 0) return;
    
    try {
      await tierManagementService.bulkUpdateTierStatus(selectedTiers, isActive);
      await loadTiers();
      setSelectedTiers([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update tier status');
    }
  };





  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      max_consultants: 1,
      max_employees: 1,
      price_usd: 0,
      price_inr: 0,
      billing_period: 'monthly',
      currency: 'USD'
    });
    setEditingTier(null);
    setShowForm(false);
    setHasUnsavedChanges(false);
  };

  const calculatePricingForPeriods = (tier: PlanTier) => {
    const monthly = tierManagementService.calculatePricingForPeriod(tier, 'monthly');
    const quarterly = tierManagementService.calculatePricingForPeriod(tier, 'quarterly');
    const yearly = tierManagementService.calculatePricingForPeriod(tier, 'yearly');
    
    return { monthly, quarterly, yearly };
  };

  const formatCurrency = (amount: number, currency: 'USD' | 'INR') => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(amount);
  };

  // Determine the primary currency for a plan tier
  const getPrimaryCurrency = (tier: PlanTier): 'USD' | 'INR' => {
    // If only one currency has a non-zero price, use that
    if (tier.price_usd > 0 && tier.price_inr === 0) {
      return 'USD';
    }
    if (tier.price_inr > 0 && tier.price_usd === 0) {
      return 'INR';
    }

    // If both currencies have prices, use USD as default
    // (This could be enhanced with a database field in the future)
    return 'USD';
  };

  // Format pricing display for a tier (shows only primary currency)
  const formatTierPricing = (tier: PlanTier) => {
    const primaryCurrency = getPrimaryCurrency(tier);
    const price = primaryCurrency === 'USD' ? tier.price_usd : tier.price_inr;
    return `${formatCurrency(price, primaryCurrency)} / ${tier.billing_period}`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center space-y-4 sm:space-y-0">
        <div className="text-sm text-gray-500">
          Last updated: {formatLastUpdated(lastUpdated)}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center space-y-2 sm:space-y-0 sm:space-x-3">
          {/* Auto-refresh toggle */}
          <div className="flex items-center space-x-2">
            <label className="flex items-center space-x-2 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={autoRefreshEnabled}
                onChange={(e) => setAutoRefreshEnabled(e.target.checked)}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Auto-refresh (10min)</span>
            </label>
          </div>

          {/* Manual refresh button */}
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className={`px-3 py-2 rounded-lg transition-colors flex items-center space-x-2 ${
              isRefreshing
                ? 'bg-gray-400 text-white cursor-not-allowed'
                : 'bg-gray-600 text-white hover:bg-gray-700'
            }`}
            title="Manually refresh tier data"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            {!isRefreshing && <span className="hidden sm:inline">Refresh</span>}
          </button>


          <button
            onClick={loadTierComparisons}
            className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors flex items-center space-x-2"
          >
            <BarChart3 className="h-4 w-4" />
            <span>Compare Tiers</span>
          </button>



          <button
            onClick={handleCreate}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
          >
            <Plus className="h-4 w-4" />
            <span>Create Tier</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex space-x-4 items-center">
        <div className="flex space-x-2">
          <button
            onClick={() => setFilterActive(null)}
            className={`px-3 py-1 rounded-lg text-sm ${filterActive === null ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            All Tiers
          </button>
          <button
            onClick={() => setFilterActive(true)}
            className={`px-3 py-1 rounded-lg text-sm ${filterActive === true ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            Active
          </button>
          <button
            onClick={() => setFilterActive(false)}
            className={`px-3 py-1 rounded-lg text-sm ${filterActive === false ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            Inactive
          </button>
        </div>
        
        {selectedTiers.length > 0 && (
          <div className="flex space-x-2 ml-auto">
            <span className="text-sm text-gray-600">{selectedTiers.length} selected</span>
            <button
              onClick={() => handleBulkStatusUpdate(true)}
              className="px-3 py-1 bg-green-100 text-green-700 rounded text-sm hover:bg-green-200"
            >
              Activate
            </button>
            <button
              onClick={() => handleBulkStatusUpdate(false)}
              className="px-3 py-1 bg-red-100 text-red-700 rounded text-sm hover:bg-red-200"
            >
              Deactivate
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center space-x-2">
            <AlertCircle className="h-5 w-5 text-red-600" />
            <span className="text-red-800">{error}</span>
            <button
              onClick={() => setError(null)}
              className="ml-auto text-red-600 hover:text-red-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Tier Table View */}
      <TierTable
        tiers={tiers}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onToggleActive={handleToggleActive}
        selectedTiers={selectedTiers}
        onSelectTier={(tierId, selected) => {
          if (selected) {
            setSelectedTiers(prev => [...prev, tierId]);
          } else {
            setSelectedTiers(prev => prev.filter(id => id !== tierId));
          }
        }}
        formatCurrency={formatCurrency}
        formatTierPricing={formatTierPricing}
        getPrimaryCurrency={getPrimaryCurrency}
        onCreate={handleCreate}
        filterActive={filterActive}
      />

      {/* Create/Edit Form Modal */}
      {showForm && (
        <TierFormModal
          formData={formData}
          setFormData={setFormData}
          editingTier={editingTier}
          onSubmit={handleSubmit}
          onCancel={resetForm}
        />
      )}

      {/* Tier Comparison Modal */}
      {showComparison && (
        <TierComparisonModal
          comparisons={tierComparisons}
          onClose={() => setShowComparison(false)}
          formatCurrency={formatCurrency}
          formatTierPricing={formatTierPricing}
          getPrimaryCurrency={getPrimaryCurrency}
        />
      )}


    </div>
  );
}

// Supporting Components





interface TierTableProps {
  tiers: PlanTier[];
  onEdit: (tier: PlanTier) => void;
  onDelete: (tier: PlanTier) => void;
  onToggleActive: (tier: PlanTier) => void;
  selectedTiers: string[];
  onSelectTier: (tierId: string, selected: boolean) => void;
  formatCurrency: (amount: number, currency: 'USD' | 'INR') => string;
  formatTierPricing: (tier: PlanTier) => string;
  getPrimaryCurrency: (tier: PlanTier) => 'USD' | 'INR';
  onCreate: () => void;
  filterActive: boolean | null;
}

function TierTable({
  tiers, onEdit, onDelete, onToggleActive,
  selectedTiers, onSelectTier, formatCurrency,
  formatTierPricing, getPrimaryCurrency, onCreate, filterActive
}: TierTableProps) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      {/* Mobile: Horizontal scroll wrapper */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              <input
                type="checkbox"
                checked={selectedTiers.length === tiers.length}
                onChange={(e) => {
                  if (e.target.checked) {
                    tiers.forEach(tier => onSelectTier(tier.id, true));
                  } else {
                    tiers.forEach(tier => onSelectTier(tier.id, false));
                  }
                }}
                className="rounded border-gray-300"
              />
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Tier
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Pricing
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Limits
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
          {tiers.map((tier) => (
            <tr key={tier.id} className={!tier.is_active ? 'opacity-60' : ''}>
              <td className="px-6 py-4 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={selectedTiers.includes(tier.id)}
                  onChange={(e) => onSelectTier(tier.id, e.target.checked)}
                  className="rounded border-gray-300"
                />
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <div className="flex items-center space-x-2">
                  <div>
                    <div className="text-sm font-medium text-gray-900 flex items-center space-x-1">
                      <span>{tier.name}</span>
                      {tier.is_featured && <Star className="h-4 w-4 text-yellow-500 fill-current" />}
                    </div>
                    <div className="text-sm text-gray-500">v{tier.version}</div>
                  </div>
                </div>
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <div className="text-sm text-gray-900">
                  {formatTierPricing(tier)}
                </div>
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <div className="text-sm text-gray-900">
                  {tier.max_consultants} consultants, {tier.max_employees} employees, {tier.max_consultants + tier.max_employees} total users
                </div>
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                  tier.is_active
                    ? 'bg-green-100 text-green-800'
                    : 'bg-red-100 text-red-800'
                }`}>
                  {tier.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                <button
                  onClick={() => onEdit(tier)}
                  className="text-blue-600 hover:text-blue-900"
                  title="Edit tier"
                >
                  <Edit className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onDelete(tier)}
                  className="text-red-600 hover:text-red-900"
                  title="Delete tier"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onToggleActive(tier)}
                  className={tier.is_active ? 'text-orange-600 hover:text-orange-900' : 'text-green-600 hover:text-green-900'}
                  title={tier.is_active ? 'Deactivate tier' : 'Activate tier'}
                >
                  {tier.is_active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      {/* Empty State */}
      {tiers.length === 0 && (
        <div className="text-center py-12">
          <Package className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">
            {filterActive === false ? 'No inactive tier plans' : 'No tier plans found'}
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            {filterActive === false
              ? 'No tier plans are currently inactive.'
              : 'Get started by creating your first tier plan.'
            }
          </p>
          {filterActive !== false && (
            <div className="mt-6">
              <button
                onClick={onCreate}
                className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                <Plus className="h-4 w-4 mr-2" />
                Create Tier Plan
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Form Modal Component
interface TierFormModalProps {
  formData: TierFormData;
  setFormData: React.Dispatch<React.SetStateAction<TierFormData>>;
  editingTier: PlanTier | null;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

function TierFormModal({
  formData, setFormData, editingTier,
  onSubmit, onCancel
}: TierFormModalProps) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 m-0">
      <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-gray-900">
            {editingTier ? 'Edit Tier' : 'Create New Tier'}
          </h2>
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-6">
          {/* Basic Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tier Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Billing Period
              </label>
              <select
                value={formData.billing_period}
                onChange={(e) => setFormData(prev => ({ ...prev, billing_period: e.target.value as any }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Description
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Currency and Pricing */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Primary Currency
              </label>
              <select
                value={formData.currency}
                onChange={(e) => setFormData(prev => ({ ...prev, currency: e.target.value as 'USD' | 'INR' }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
              </select>
              <p className="text-xs text-gray-500 mt-1">Select the primary currency for this plan tier</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Price (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.price_usd}
                  onChange={(e) => setFormData(prev => ({ ...prev, price_usd: parseFloat(e.target.value) || 0 }))}
                  disabled={formData.currency === 'INR'}
                  className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                    formData.currency === 'INR' ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : ''
                  }`}
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Price (INR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.price_inr}
                  onChange={(e) => setFormData(prev => ({ ...prev, price_inr: parseFloat(e.target.value) || 0 }))}
                  disabled={formData.currency === 'USD'}
                  className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                    formData.currency === 'USD' ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : ''
                  }`}
                  placeholder="0.00"
                />
              </div>
            </div>
          </div>

          {/* User Limits Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Max Consultants *
              </label>
              <input
                type="number"
                min="0"
                value={formData.max_consultants}
                onChange={(e) => setFormData(prev => ({ ...prev, max_consultants: parseInt(e.target.value) || 0 }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              />
              <p className="text-sm text-gray-600 mt-1">
                Maximum number of consultants allowed for this tier
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Max Employees *
              </label>
              <input
                type="number"
                min="0"
                value={formData.max_employees}
                onChange={(e) => setFormData(prev => ({ ...prev, max_employees: parseInt(e.target.value) || 0 }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              />
              <p className="text-sm text-gray-600 mt-1">
                Maximum number of employees allowed for this tier
              </p>
            </div>
          </div>



          {/* Actions */}
          <div className="flex justify-end space-x-3 pt-6 border-t">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
            >
              <Save className="h-4 w-4" />
              <span>{editingTier ? 'Update Tier' : 'Create Tier'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Comparison Modal Component
interface TierComparisonModalProps {
  comparisons: TierComparison[];
  onClose: () => void;
  formatCurrency: (amount: number, currency: 'USD' | 'INR') => string;
  formatTierPricing: (tier: PlanTier) => string;
  getPrimaryCurrency: (tier: PlanTier) => 'USD' | 'INR';
}

function TierComparisonModal({ comparisons, onClose, formatCurrency, formatTierPricing, getPrimaryCurrency }: TierComparisonModalProps) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 m-0">
      <div className="bg-white rounded-lg p-6 w-full max-w-6xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-gray-900">Tier Comparison</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {comparisons.map(({ tier, is_current, is_recommended, price_difference, feature_differences }) => (
            <div key={tier.id} className={`border-2 rounded-lg p-6 ${
              is_recommended ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
            } ${is_current ? 'ring-2 ring-green-500' : ''}`}>

              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">{tier.name}</h3>
                <div className="flex space-x-1">
                  {is_current && <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded">Current</span>}
                  {is_recommended && <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">Recommended</span>}
                </div>
              </div>

              <div className="mb-4">
                <div className="text-2xl font-bold">{formatTierPricing(tier)}</div>
                {price_difference !== undefined && (
                  <div className={`text-sm ${price_difference > 0 ? 'text-red-600' : 'text-green-600'}`}>
                    {price_difference > 0 ? '+' : ''}{formatCurrency(price_difference, 'USD')} difference
                  </div>
                )}
              </div>

              <div className="space-y-2 mb-4">
                <div className="flex items-center space-x-2">
                  <Building className="h-4 w-4 text-gray-400" />
                  <span className="text-sm">{tier.max_consultants} consultants</span>
                </div>
                <div className="flex items-center space-x-2">
                  <Users className="h-4 w-4 text-gray-400" />
                  <span className="text-sm">{tier.max_employees} employees</span>
                </div>
                <div className="flex items-center space-x-2">
                  <Users className="h-4 w-4 text-gray-400" />
                  <span className="text-sm font-medium">{tier.max_consultants + tier.max_employees} total users</span>
                </div>
              </div>

              {feature_differences && feature_differences.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium mb-2">Feature Changes</h4>
                  <ul className="space-y-1">
                    {feature_differences.map((diff, index) => (
                      <li key={index} className={`text-xs ${
                        diff.startsWith('+') ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {diff}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


