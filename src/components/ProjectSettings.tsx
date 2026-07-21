import React, { useState, useEffect } from 'react';
import { Save, Upload, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { projectService } from '../services/projectService';
import { userService } from '../services/userService';
import { subscriptionService } from '../services/subscriptionService';
import { tierManagementService } from '../services/tierManagementService';
import { useProject } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import { getPlanTierPriceAndCurrency, useCurrency } from '../context/CurrencyContext';
import { PDFStorageService } from '../services/pdfStorageService';
import { supabase } from '../lib/supabase';
import type { Project, UserWithoutPassword } from '../types/database';

interface ProjectSettingsProps {
  project: Project | { id: string; name?: string; display_name?: string; [key: string]: any };
  onUpdate?: (project: Project) => void;
  onClose?: () => void;
  isModal?: boolean;
  hideSubscriptionSection?: boolean;
}

export default function ProjectSettings({ project, onUpdate, onClose, hideSubscriptionSection = false }: ProjectSettingsProps) {
  const { refreshProjects } = useProject();
  const { currentUser } = useAuth();
  const { formatCurrency } = useCurrency();
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [projectAdmin, setProjectAdmin] = useState<UserWithoutPassword | null>(null);

  const [availableTiers, setAvailableTiers] = useState<any[]>([]);
  const [currentSubscription, setCurrentSubscription] = useState<any>(null);
  const [selectedTierId, setSelectedTierId] = useState<string>('');


  // Project basic info state
  const [projectData, setProjectData] = useState({
    name: project.name || project.display_name || '',
    description: project.description || '',
    invoice_prefix: project.invoice_prefix,
    company_address: project.company_address || '',
    company_email: project.company_email || '',
    company_phone: project.company_phone || '',
    logo_url: project.logo_url || ''
  });

  // Load project admin, plan tiers, and subscription on component mount
  useEffect(() => {
    const loadProjectData = async () => {
      try {
        // Load full project data if only partial data provided
        let projectToUse = project;
        if (!project.name || !project.invoice_prefix) {
          const fullProjectData = await projectService.getById(project.id);
          if (fullProjectData) {
            projectToUse = fullProjectData;
            // Update project data state with full data
            setProjectData({
              name: fullProjectData.name || fullProjectData.display_name || '',
              description: fullProjectData.description || '',
              invoice_prefix: fullProjectData.invoice_prefix,
              company_address: fullProjectData.company_address || '',
              company_email: fullProjectData.company_email || '',
              company_phone: fullProjectData.company_phone || '',
              logo_url: fullProjectData.logo_url || ''
            });
          }
        }

        // Load project admin
        const users = await userService.getAll();
        const admin = users.find(user =>
          user.project_id === projectToUse.id && user.role === 'admin'
        );
        setProjectAdmin(admin || null);

        // Load available plan tiers with direct database query
        const { data: directTiers, error: tiersError } = await supabase
          .from('plan_tiers')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true });

        if (tiersError) {
          console.error('❌ ProjectSettings - Direct tiers query error:', tiersError);
        }

        console.log('🔍 ProjectSettings - Direct tiers loaded:', directTiers);
        setAvailableTiers(directTiers || []);

        // Also try the service method for comparison
        try {
          const serviceTiers = await tierManagementService.getAllTiers();
          console.log('🔍 ProjectSettings - Service tiers loaded:', serviceTiers);
        } catch (serviceError) {
          console.error('❌ ProjectSettings - Service tiers error:', serviceError);
        }

        // Load current subscription with direct database query
        const { data: directSubscriptions, error: subsError } = await supabase
          .from('subscriptions')
          .select(`
            *,
            plan_tier:plan_tiers(*)
          `)
          .eq('project_id', projectToUse.id);

        if (subsError) {
          console.error('❌ ProjectSettings - Direct subscription query error:', subsError);
        }

        console.log('🔍 ProjectSettings - Direct subscriptions for project:', directSubscriptions);
        const currentSub = directSubscriptions?.[0] || null;
        console.log('🔍 ProjectSettings - Found subscription:', currentSub);

        setCurrentSubscription(currentSub);
        if (currentSub?.plan_tier_id) {
          setSelectedTierId(currentSub.plan_tier_id);
          console.log('🔍 ProjectSettings - Set tier ID:', currentSub.plan_tier_id);
        }

        // Also try the service method for comparison
        try {
          const serviceSubscriptions = await subscriptionService.getAllSubscriptionsWithDetails();
          const serviceSub = serviceSubscriptions.find(sub => sub.project_id === projectToUse.id);
          console.log('🔍 ProjectSettings - Service subscription:', serviceSub);
        } catch (serviceError) {
          console.error('❌ ProjectSettings - Service subscription error:', serviceError);
        }
      } catch (error) {
        console.error('Error loading project data:', error);
      }
    };

    loadProjectData();
  }, [project.id]);

  // Handle plan tier change with confirmation and single-tier constraint
  const handlePlanTierChange = async (newTierId: string) => {
    if (!newTierId || currentUser?.role !== 'super_admin') return;

    const currentId = currentSubscription?.plan_tier_id || '';
    if (currentId && newTierId !== currentId) {
      const currentTier = availableTiers.find(t => t.id === currentId);
      const newTier = availableTiers.find(t => t.id === newTierId);
      const currentName = currentTier?.name || 'Current';
      const newName = newTier?.name || 'New';

      const confirmed = window.confirm(
        `⚠️ Change Plan Tier\n\n` +
        `This project currently has the "${currentName}" plan assigned.\n\n` +
        `Changing to "${newName}" will:\n` +
        `• Remove the existing plan tier assignment\n` +
        `• Apply the new plan tier immediately\n` +
        `• This action cannot be undone\n\n` +
        `Are you sure you want to proceed?`
      );

      if (!confirmed) {
        // Revert selection in UI
        setSelectedTierId(currentId);
        return;
      }
    }

    try {
      // Single-tier constraint enforced by updating subscription to the new tier
      const newSubscription = await subscriptionService.updateProjectPlanTier(project.id, newTierId);

      // Update local state
      setCurrentSubscription(newSubscription);
      setSelectedTierId(newTierId);

      alert('Plan tier updated successfully! The subscription has been updated.');
    } catch (error) {
      console.error('Error updating plan tier:', error);
      alert('Failed to update plan tier. Please try again.');
    }
  };

  // Note: Payment status update is now handled in SubscriptionManagementPanel

  const handleSaveProject = async () => {
    try {
      setIsSaving(true);

      // Prepare payload ensuring backward compatibility: display_name mirrors name
      const payload = {
        ...projectData,
        display_name: projectData.name
      };

      // Update project
      const updatedProject = await projectService.update(project.id, payload);

      await refreshProjects();
      if (onUpdate) {
        onUpdate(updatedProject);
      }

      alert('Project settings saved successfully!');

      // Close the modal after successful save
      if (onClose) {
        onClose();
      }
    } catch (error) {
      console.error('Error saving project settings:', error);
      alert('Failed to save project settings. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, etc.)');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('File size must be less than 5MB');
      return;
    }

    try {
      setIsUploading(true);

      // Generate unique filename
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileExtension = file.name.split('.').pop() || 'png';
      const projectName = project.name || project.display_name || 'project';
      const filename = `logo_${projectName.replace(/\s+/g, '_')}_${timestamp}.${fileExtension}`;

      // Upload to Supabase Storage
      const uploadResult = await PDFStorageService.uploadPDFAndGetUrl(
        file,
        filename,
        {
          mimeType: file.type,
          replaceExisting: true
        }
      );

      if (uploadResult.success && uploadResult.downloadUrl) {
        // Update the logo URL in the form state
        setProjectData(prev => ({
          ...prev,
          logo_url: uploadResult.downloadUrl!
        }));

        alert('Logo uploaded successfully! Don\'t forget to save your settings.');
      } else {
        throw new Error(uploadResult.error || 'Upload failed');
      }
    } catch (error) {
      console.error('Error uploading logo:', error);
      alert('Failed to upload logo. Please try again.');
    } finally {
      setIsUploading(false);
      // Clear the file input
      event.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Project Basic Information */}
      <div className="bg-white p-0 md:p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Project Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Project Name *
            </label>
            <input
              type="text"
              required
              value={projectData.name}
              onChange={(e) => setProjectData({ ...projectData, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Invoice Prefix *
            </label>
            <input
              type="text"
              required
              value={projectData.invoice_prefix}
              onChange={(e) => setProjectData({ ...projectData, invoice_prefix: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              maxLength={10}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <textarea
              value={projectData.description}
              onChange={(e) => setProjectData({ ...projectData, description: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              rows={3}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Company Email
            </label>
            <input
              type="email"
              value={projectData.company_email}
              onChange={(e) => setProjectData({ ...projectData, company_email: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Company Phone
            </label>
            <input
              type="tel"
              value={projectData.company_phone}
              onChange={(e) => setProjectData({ ...projectData, company_phone: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Company Address
            </label>
            <textarea
              value={projectData.company_address}
              onChange={(e) => setProjectData({ ...projectData, company_address: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              rows={3}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Logo URL
            </label>
            {/* Vertical on mobile, horizontal on desktop */}
            <div className="flex flex-col md:flex-row gap-2 md:gap-2">
              <input
                type="url"
                value={projectData.logo_url}
                onChange={(e) => setProjectData({ ...projectData, logo_url: e.target.value })}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 w-full"
                placeholder="https://example.com/logo.png"
              />
              <label className={`px-4 py-2 rounded-lg transition-colors cursor-pointer flex items-center justify-center space-x-2 w-full md:w-auto ${
                isUploading
                  ? 'bg-gray-400 text-white cursor-not-allowed'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}>
                <Upload className="h-4 w-4" />
                <span>{isUploading ? 'Uploading...' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  disabled={isUploading}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Plan Tier Management */}
      {!hideSubscriptionSection && (
      <div className="bg-white p-0 md:p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Subscription Plan</h3>

        {/* Current Subscription Display */}
        {currentSubscription ? (
          <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
            <h4 className="text-sm font-medium text-green-800 mb-2">Current Subscription</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div>
                <span className="text-green-700 font-medium">Plan:</span>
                <p className="text-green-900">{currentSubscription.plan_tier?.name || 'Unknown'}</p>
              </div>
              <div>
                <span className="text-green-700 font-medium">Billing:</span>
                <p className="text-green-900">{currentSubscription.plan_tier?.billing_period || 'N/A'}</p>
              </div>
              <div>
                <span className="text-green-700 font-medium">Price:</span>
                <p className="text-green-900">
                  {(() => {
                    if (!currentSubscription.plan_tier) return '$0';
                    const { price, currency } = getPlanTierPriceAndCurrency({
                      price_usd: currentSubscription.plan_tier.price_usd || 0,
                      price_inr: currentSubscription.plan_tier.price_inr || 0,
                      currency: currentSubscription.plan_tier.currency
                    });
                    return formatCurrency(price, currency);
                  })()}
                </p>
              </div>
              <div>
                <span className="text-green-700 font-medium">Status:</span>
                <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                  currentSubscription.status === 'active' ? 'bg-green-100 text-green-800' :
                  currentSubscription.status === 'expiring' ? 'bg-yellow-100 text-yellow-800' :
                  currentSubscription.status === 'expired' ? 'bg-red-100 text-red-800' :
                  'bg-gray-100 text-gray-800'
                }`}>
                  {currentSubscription.status || 'Unknown'}
                </span>
              </div>
              <div>
                <span className="text-green-700 font-medium">Start Date:</span>
                <p className="text-green-900">{currentSubscription.start_date || 'N/A'}</p>
              </div>
              <div>
                <span className="text-green-700 font-medium">End Date:</span>
                <p className="text-green-900">{currentSubscription.end_date || 'N/A'}</p>
              </div>
              <div>
                <span className="text-green-700 font-medium">Payment Status:</span>
                <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                  currentSubscription.payment_status === 'paid' ? 'bg-green-100 text-green-800' :
                  currentSubscription.payment_status === 'unpaid' ? 'bg-red-100 text-red-800' :
                  currentSubscription.payment_status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                  'bg-gray-100 text-gray-800'
                }`}>
                  {currentSubscription.payment_status || 'N/A'}
                </span>
              </div>
              {currentSubscription.last_payment_date && (
                <div>
                  <span className="text-green-700 font-medium">Last Payment:</span>
                  <p className="text-green-900">{new Date(currentSubscription.last_payment_date).toLocaleDateString()}</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <p className="text-sm text-yellow-800">
              <strong>⚠️ No Active Subscription:</strong> This project does not have an active subscription plan.
            </p>
          </div>
        )}



        {/* Plan Tier Change (Super Admin Only) */}
        {currentUser?.role === 'super_admin' && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Change Plan Tier
              </label>
              <select
                value={selectedTierId}
                onChange={(e) => setSelectedTierId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select a plan tier...</option>
                {availableTiers.map((tier) => {
                  const { price, currency } = getPlanTierPriceAndCurrency({
                    price_usd: tier.price_usd || 0,
                    price_inr: tier.price_inr || 0,
                    currency: tier.currency
                  });
                  return (
                    <option key={tier.id} value={tier.id}>
                      {tier.name} - {tier.billing_period} - {formatCurrency(price, currency)}
                    </option>
                  );
                })}
              </select>
              <p className="text-xs text-gray-500 mt-1">
                Changing the plan tier will create a new subscription record with the selected plan.
              </p>
            </div>

            {selectedTierId && selectedTierId !== currentSubscription?.plan_tier_id && (
              <button
                onClick={() => handlePlanTierChange(selectedTierId)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
              >
                Update Plan Tier
              </button>
            )}
          </div>
        )}

        {/* Information for non-super admin users */}
        {currentUser?.role !== 'super_admin' && (
          <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm text-blue-700">
              <strong>ℹ️ Note:</strong> Plan tier changes can only be made by Super Admin users from the Super Admin dashboard.
            </p>
          </div>
        )}
      </div>
      )}

      {/* Project Admin Credentials Management */}
      <div className="bg-white p-0 md:p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Project Administrator Credentials</h3>
        {projectAdmin ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Admin Name
                </label>
                <input
                  type="text"
                  value={projectAdmin.full_name}
                  readOnly
                  disabled={currentUser?.role !== 'super_admin'}
                  className={`w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-700 ${
                    currentUser?.role !== 'super_admin' ? 'bg-gray-50 cursor-not-allowed' : 'bg-gray-50'
                  }`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Admin Email
                </label>
                <input
                  type="email"
                  value={projectAdmin.email}
                  readOnly
                  disabled={currentUser?.role !== 'super_admin'}
                  className={`w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-700 ${
                    currentUser?.role !== 'super_admin' ? 'bg-gray-50 cursor-not-allowed' : 'bg-gray-50'
                  }`}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-gray-500 mb-4">No admin user found for this project.</p>
            <p className="text-sm text-gray-400">
              Admin users can only be created during project creation from the Super Admin portal.
            </p>
          </div>
        )}
      </div>

      {/* Save Button */}
      <div className="flex justify-end">
        <button
          onClick={handleSaveProject}
          disabled={isSaving || isUploading}
          className={`px-6 py-2 rounded-lg flex items-center space-x-2 transition-colors ${
            isSaving || isUploading
              ? 'bg-gray-400 text-white cursor-not-allowed'
              : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
        >
          <Save className="h-4 w-4" />
          <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
        </button>
      </div>
    </div>
  );
}
