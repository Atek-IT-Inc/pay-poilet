import React from 'react';
import { X, Building, Mail, Phone, MapPin, Calendar, CreditCard, Users } from 'lucide-react';
import type { Project } from '../types/database';
import { getPlanTierPriceAndCurrency, useCurrency } from '../context/CurrencyContext';

interface ProjectDetailsModalProps {
  project: Project & {
    suspended_at?: string | null;
    plan_tier_id?: string | null;
    suspension_reason?: string | null;
  };
  planTier?: {
    name?: string;
    price_usd?: number;
    price_inr?: number;
    currency?: string;
    billing_period?: string;
  } | null;
  adminCount?: number;
  onClose: () => void;
}

export default function ProjectDetailsModal({
  project,
  planTier,
  adminCount = 0,
  onClose
}: ProjectDetailsModalProps) {
  const { formatCurrency } = useCurrency();
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-2 md:p-4 m-0">
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-3 md:p-6 border-b border-gray-200 flex-shrink-0">
          <div className="flex items-center space-x-2 md:space-x-3">
            <div className="p-1.5 md:p-2 bg-blue-100 rounded-lg">
              <Building className="h-5 w-5 md:h-6 md:w-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-semibold text-gray-900">Project Details</h2>
              <p className="text-xs md:text-sm text-gray-500">Read-only view</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="h-5 w-5 md:h-6 md:w-6" />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 p-0 md:p-6">
          <div className="space-y-4 md:space-y-6">
            {/* Project Status */}
            <div className="bg-gray-50 rounded-lg p-0 md:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-1">Status</h3>
                  <span className={`inline-flex px-3 py-1 text-sm font-semibold rounded-full ${
                    project.is_active && !project.suspended_at
                      ? 'bg-green-100 text-green-800'
                      : 'bg-red-100 text-red-800'
                  }`}>
                    {project.is_active && !project.suspended_at ? 'Active' : 'Suspended'}
                  </span>
                </div>
                {project.suspended_at && project.suspension_reason && (
                  <div className="text-right">
                    <p className="text-xs text-gray-500">Suspension Reason:</p>
                    <p className="text-sm text-red-600 font-medium">{project.suspension_reason}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Basic Information */}
            {/* ------------------- */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Basic Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Display Name
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {project.name}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Project Name (Internal)
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {project.name}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Invoice Prefix
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {project.invoice_prefix || 'N/A'}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Users className="inline h-4 w-4 mr-1" />
                    Admin Users
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {adminCount} admin{adminCount !== 1 ? 's' : ''}
                  </div>
                </div>
              </div>
            </div>

            {/* Contact Information */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Contact Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Mail className="inline h-4 w-4 mr-1" />
                    Company Email
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {project.company_email || 'N/A'}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Phone className="inline h-4 w-4 mr-1" />
                    Company Phone
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {project.company_phone || 'N/A'}
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <MapPin className="inline h-4 w-4 mr-1" />
                    Company Address
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {project.company_address || 'N/A'}
                  </div>
                </div>
              </div>
            </div>

            {/* Subscription Information */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Subscription Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <CreditCard className="inline h-4 w-4 mr-1" />
                    Plan Tier
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {planTier?.name || 'No subscription'}
                  </div>
                </div>
                {planTier && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Pricing
                    </label>
                    <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                      {(() => {
                        const { price, currency } = getPlanTierPriceAndCurrency({
                          price_usd: planTier.price_usd || 0,
                          price_inr: planTier.price_inr || 0,
                          currency: planTier.currency
                        });
                        return `${formatCurrency(price, currency)}/${planTier.billing_period || 'month'}`;
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Logo */}
            {project.logo_url && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Project Logo</h3>
                <div className="flex items-center justify-center p-0 md:p-4 bg-gray-50 border border-gray-200 rounded-lg">
                  <img
                    src={project.logo_url}
                    alt={`${project.name} logo`}
                    className="max-h-24 object-contain"
                  />
                </div>
              </div>
            )}

            {/* Timestamps */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-4">System Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Calendar className="inline h-4 w-4 mr-1" />
                    Created At
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {project.created_at 
                      ? new Date(project.created_at).toLocaleString()
                      : 'N/A'}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Calendar className="inline h-4 w-4 mr-1" />
                    Last Updated
                  </label>
                  <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                    {project.updated_at 
                      ? new Date(project.updated_at).toLocaleString()
                      : 'N/A'}
                  </div>
                </div>
              </div>
            </div>

            {/* Description */}
            {project.description && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Description</h3>
                <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-900">
                  {project.description}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end p-0 md:p-6 border-t border-gray-200 flex-shrink-0">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

