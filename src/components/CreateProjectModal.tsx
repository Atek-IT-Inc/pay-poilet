import React, { useState, useEffect } from 'react';
import { X, Upload, Mail, Check, Loader2 } from 'lucide-react';
import { getPlanTierPriceAndCurrency, useCurrency } from '../context/CurrencyContext';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  formData: any;
  setFormData: (data: any) => void;
  availableTiers: any[];
  isUploadingLogo: boolean;
  onLogoUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onSubmit: () => void;
  isCreatingProject?: boolean;
}

export default function CreateProjectModal({
  isOpen,
  onClose,
  formData,
  setFormData,
  availableTiers,
  isUploadingLogo,
  onLogoUpload,
  onSubmit,
  isCreatingProject = false
}: CreateProjectModalProps) {
  const [invitationReady, setInvitationReady] = useState(false);
  const { formatCurrency } = useCurrency();

  useEffect(() => {
    // Check if admin email is provided to show invitation ready state
    setInvitationReady(!!formData.admin_email && formData.admin_email.includes('@'));
  }, [formData.admin_email]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-2 md:p-4 m-0">
      <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-3 md:p-6 border-b border-gray-200 flex-shrink-0">
          <h2 className="text-lg md:text-xl font-semibold text-gray-900">Create New Project</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-5 w-5 md:h-6 md:w-6" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 md:p-6 space-y-4 md:space-y-6">
          {/* Project Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-gray-900">Project Information</h3>
            
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Project Name *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData((prev: any) => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g., acme-corp"
                />
              </div>


            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData((prev: any) => ({ ...prev, description: e.target.value }))}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Brief description of the project"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Invoice Prefix
                </label>
                <input
                  type="text"
                  value={formData.invoice_prefix}
                  onChange={(e) => setFormData((prev: any) => ({ ...prev, invoice_prefix: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g., ACME"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Plan Tier
                </label>
                <select
                  value={formData.plan_tier_id}
                  onChange={(e) => setFormData((prev: any) => ({ ...prev, plan_tier_id: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  disabled={availableTiers.length === 0}
                >
                  <option value="">No subscription</option>
                  {availableTiers.length === 0 ? (
                    <option value="" disabled>No active subscription tiers available</option>
                  ) : (
                    availableTiers.map(tier => {
                      const { price, currency } = getPlanTierPriceAndCurrency({
                        price_usd: tier.price_usd || 0,
                        price_inr: tier.price_inr || 0,
                        currency: tier.currency
                      });
                      return (
                        <option key={tier.id} value={tier.id}>
                          {tier.name} - {formatCurrency(price, currency)}/{tier.billing_period}
                        </option>
                      );
                    })
                  )}
                </select>
                {availableTiers.length === 0 && (
                  <p className="mt-1 text-sm text-amber-600">
                    ⚠️ No active subscription tiers available. Projects can still be created without a subscription.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Company Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-gray-900">Company Information</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Company Email
                </label>
                <input
                  type="email"
                  value={formData.company_email}
                  onChange={(e) => setFormData((prev: any) => ({ ...prev, company_email: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="contact@company.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Company Phone
                </label>
                <input
                  type="tel"
                  value={formData.company_phone}
                  onChange={(e) => setFormData((prev: any) => ({ ...prev, company_phone: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="+1 (555) 123-4567"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Company Address
              </label>
              <textarea
                value={formData.company_address}
                onChange={(e) => setFormData((prev: any) => ({ ...prev, company_address: e.target.value }))}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Full company address"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Company Logo
              </label>
              {/* Vertical on mobile, horizontal on desktop */}
              <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
                <input
                  type="file"
                  accept="image/*"
                  onChange={onLogoUpload}
                  className="hidden"
                  id="logo-upload"
                  disabled={isUploadingLogo}
                />
                <label
                  htmlFor="logo-upload"
                  className={`flex items-center justify-center space-x-2 px-4 py-2 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50 w-full md:w-auto ${
                    isUploadingLogo ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                >
                  <Upload className="h-4 w-4" />
                  <span>{isUploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
                </label>
                {formData.logo_url && (
                  <img
                    src={formData.logo_url}
                    alt="Logo preview"
                    className="h-10 w-10 object-contain rounded"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Admin Credentials */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-gray-900">Admin Credentials</h3>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Admin Full Name *
              </label>
              <input
                type="text"
                value={formData.admin_full_name}
                onChange={(e) => setFormData((prev: any) => ({ ...prev, admin_full_name: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="John Doe"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Admin Email *
              </label>
              <input
                type="email"
                value={formData.admin_email}
                onChange={(e) => setFormData((prev: any) => ({ ...prev, admin_email: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="admin@company.com"
              />
            </div>

            {/* Admin Invitation System */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Admin Account Setup
                </label>
                <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <div className="flex items-start space-x-3">
                    <Mail className="h-5 w-5 text-blue-600 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-medium text-blue-800 mb-1">
                        Secure Invitation System
                      </h4>
                      <p className="text-sm text-blue-700 mb-2">
                        When you create this project, an invitation email will be automatically sent to the admin email address.
                      </p>
                      <ul className="text-xs text-blue-600 space-y-1">
                        <li>• Admin will receive a secure invitation link</li>
                        <li>• They can set their own password securely</li>
                        <li>• Invitation expires in 7 days</li>
                        <li>• No temporary passwords needed</li>
                      </ul>
                    </div>
                  </div>
                  {invitationReady && (
                    <div className="mt-3 flex items-center space-x-2 text-sm">
                      <Check className="h-4 w-4 text-green-600" />
                      <span className="text-green-700 font-medium">
                        Ready to send invitation to {formData.admin_email}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end space-x-3 p-6 border-t border-gray-200 flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onSubmit}
            disabled={isCreatingProject}
            className={`px-4 py-2 rounded-lg transition-colors flex items-center space-x-2 ${
              isCreatingProject
                ? 'bg-gray-400 text-white cursor-not-allowed'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            {isCreatingProject && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{isCreatingProject ? 'Creating Project...' : 'Create Project'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
