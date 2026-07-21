import React, { useState, useEffect } from 'react';
import { X, Save, AlertCircle } from 'lucide-react';
import type { SubscriptionInvoice } from '../types/database';

interface EditInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: SubscriptionInvoice | null;
  onSave: (invoiceId: string, updates: Partial<SubscriptionInvoice>) => Promise<void>;
  isSaving?: boolean;
}

export default function EditInvoiceModal({
  isOpen,
  onClose,
  invoice,
  onSave,
  isSaving = false
}: EditInvoiceModalProps) {
  const [formData, setFormData] = useState<Partial<SubscriptionInvoice>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (invoice) {
      setFormData({
        total_amount: invoice.total_amount,
        amount_usd: invoice.amount_usd,
        amount_inr: invoice.amount_inr,
        currency: invoice.currency,
        status: invoice.status,
        due_date: invoice.due_date,
        billing_period_start: invoice.billing_period_start,
        billing_period_end: invoice.billing_period_end,
        notes: invoice.notes || '',
        discount_amount: invoice.discount_amount || 0,
        tax_amount: invoice.tax_amount || 0,
        tax_rate: invoice.tax_rate || 0,
        payment_method: invoice.payment_method || '',
        payment_reference: invoice.payment_reference || ''
      });
      setErrors({});
    }
  }, [invoice]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.total_amount || formData.total_amount <= 0) {
      newErrors.total_amount = 'Total amount must be greater than 0';
    }

    if (!formData.due_date) {
      newErrors.due_date = 'Due date is required';
    }

    if (!formData.billing_period_start) {
      newErrors.billing_period_start = 'Billing period start is required';
    }

    if (!formData.billing_period_end) {
      newErrors.billing_period_end = 'Billing period end is required';
    }

    if (formData.billing_period_start && formData.billing_period_end) {
      if (new Date(formData.billing_period_start) > new Date(formData.billing_period_end)) {
        newErrors.billing_period_end = 'End date must be after start date';
      }
    }

    if (formData.discount_amount && formData.discount_amount < 0) {
      newErrors.discount_amount = 'Discount cannot be negative';
    }

    if (formData.tax_amount && formData.tax_amount < 0) {
      newErrors.tax_amount = 'Tax amount cannot be negative';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!invoice || !validateForm()) {
      return;
    }

    try {
      await onSave(invoice.id, formData);
      onClose();
    } catch (error) {
      console.error('Error saving invoice:', error);
    }
  };

  const handleChange = (field: keyof SubscriptionInvoice, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error for this field when user starts typing
    if (errors[field]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  if (!isOpen || !invoice) return null;

  // Determine if invoice can be edited based on status
  const isEditable = invoice.status !== 'paid' && invoice.status !== 'refunded' && invoice.status !== 'cancelled';
  const isPaidInvoice = invoice.status === 'paid';

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Edit Invoice</h2>
            <p className="text-sm text-gray-600 mt-1">Invoice #{invoice.invoice_number}</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
            disabled={isSaving}
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Warning for paid invoices */}
        {isPaidInvoice && (
          <div className="mx-6 mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-start space-x-3">
            <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-900">Paid Invoice - Limited Editing</p>
              <p className="text-sm text-amber-700 mt-1">
                This invoice has been marked as paid. Only notes and reference fields can be edited.
              </p>
            </div>
          </div>
        )}

        {/* Warning for non-editable invoices */}
        {!isEditable && !isPaidInvoice && (
          <div className="mx-6 mt-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-3">
            <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-red-900">Invoice Cannot Be Edited</p>
              <p className="text-sm text-red-700 mt-1">
                Invoices with status "{invoice.status}" cannot be edited.
              </p>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Read-only fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4 border-b border-gray-200">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Invoice Number
              </label>
              <input
                type="text"
                value={invoice.invoice_number}
                disabled
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-600 cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Subscription ID
              </label>
              <input
                type="text"
                value={invoice.subscription_id.slice(0, 8) + '...'}
                disabled
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-600 cursor-not-allowed"
              />
            </div>
          </div>

          {/* Editable fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Status */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Status <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.status || ''}
                onChange={(e) => handleChange('status', e.target.value)}
                disabled={!isEditable || isSaving}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  !isEditable ? 'bg-gray-50 text-gray-600 cursor-not-allowed' : ''
                } ${errors.status ? 'border-red-500' : 'border-gray-300'}`}
              >
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
                <option value="viewed">Viewed</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
                <option value="cancelled">Cancelled</option>
                <option value="refunded">Refunded</option>
              </select>
              {errors.status && <p className="mt-1 text-sm text-red-600">{errors.status}</p>}
            </div>

            {/* Currency */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Currency <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.currency || ''}
                onChange={(e) => handleChange('currency', e.target.value)}
                disabled={!isEditable || isPaidInvoice || isSaving}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  !isEditable || isPaidInvoice ? 'bg-gray-50 text-gray-600 cursor-not-allowed' : ''
                } ${errors.currency ? 'border-red-500' : 'border-gray-300'}`}
              >
                <option value="USD">USD</option>
                <option value="INR">INR</option>
              </select>
              {errors.currency && <p className="mt-1 text-sm text-red-600">{errors.currency}</p>}
            </div>

            {/* Total Amount */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Total Amount <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.total_amount || ''}
                onChange={(e) => handleChange('total_amount', parseFloat(e.target.value))}
                disabled={!isEditable || isPaidInvoice || isSaving}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  !isEditable || isPaidInvoice ? 'bg-gray-50 text-gray-600 cursor-not-allowed' : ''
                } ${errors.total_amount ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.total_amount && <p className="mt-1 text-sm text-red-600">{errors.total_amount}</p>}
            </div>

            {/* Due Date */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Due Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.due_date?.split('T')[0] || ''}
                onChange={(e) => handleChange('due_date', e.target.value)}
                disabled={!isEditable || isPaidInvoice || isSaving}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  !isEditable || isPaidInvoice ? 'bg-gray-50 text-gray-600 cursor-not-allowed' : ''
                } ${errors.due_date ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.due_date && <p className="mt-1 text-sm text-red-600">{errors.due_date}</p>}
            </div>
          </div>

          {/* Billing Period */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Billing Period Start <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.billing_period_start?.split('T')[0] || ''}
                onChange={(e) => handleChange('billing_period_start', e.target.value)}
                disabled={!isEditable || isPaidInvoice || isSaving}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  !isEditable || isPaidInvoice ? 'bg-gray-50 text-gray-600 cursor-not-allowed' : ''
                } ${errors.billing_period_start ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.billing_period_start && <p className="mt-1 text-sm text-red-600">{errors.billing_period_start}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Billing Period End <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.billing_period_end?.split('T')[0] || ''}
                onChange={(e) => handleChange('billing_period_end', e.target.value)}
                disabled={!isEditable || isPaidInvoice || isSaving}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  !isEditable || isPaidInvoice ? 'bg-gray-50 text-gray-600 cursor-not-allowed' : ''
                } ${errors.billing_period_end ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.billing_period_end && <p className="mt-1 text-sm text-red-600">{errors.billing_period_end}</p>}
            </div>
          </div>

          {/* Additional amounts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Discount Amount
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.discount_amount || 0}
                onChange={(e) => handleChange('discount_amount', parseFloat(e.target.value) || 0)}
                disabled={!isEditable || isPaidInvoice || isSaving}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  !isEditable || isPaidInvoice ? 'bg-gray-50 text-gray-600 cursor-not-allowed' : ''
                } ${errors.discount_amount ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.discount_amount && <p className="mt-1 text-sm text-red-600">{errors.discount_amount}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tax Amount
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.tax_amount || 0}
                onChange={(e) => handleChange('tax_amount', parseFloat(e.target.value) || 0)}
                disabled={!isEditable || isPaidInvoice || isSaving}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  !isEditable || isPaidInvoice ? 'bg-gray-50 text-gray-600 cursor-not-allowed' : ''
                } ${errors.tax_amount ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.tax_amount && <p className="mt-1 text-sm text-red-600">{errors.tax_amount}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tax Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.tax_rate || 0}
                onChange={(e) => handleChange('tax_rate', parseFloat(e.target.value) || 0)}
                disabled={!isEditable || isPaidInvoice || isSaving}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  !isEditable || isPaidInvoice ? 'bg-gray-50 text-gray-600 cursor-not-allowed' : ''
                } ${errors.tax_rate ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.tax_rate && <p className="mt-1 text-sm text-red-600">{errors.tax_rate}</p>}
            </div>
          </div>

          {/* Payment details - always editable for record keeping */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Payment Method
              </label>
              <input
                type="text"
                value={formData.payment_method || ''}
                onChange={(e) => handleChange('payment_method', e.target.value)}
                disabled={isSaving}
                placeholder="e.g., Bank Transfer, Credit Card"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Payment Reference
              </label>
              <input
                type="text"
                value={formData.payment_reference || ''}
                onChange={(e) => handleChange('payment_reference', e.target.value)}
                disabled={isSaving}
                placeholder="e.g., Transaction ID, Check Number"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Notes - always editable */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes
            </label>
            <textarea
              value={formData.notes || ''}
              onChange={(e) => handleChange('notes', e.target.value)}
              disabled={isSaving}
              rows={3}
              placeholder="Add any additional notes or comments about this invoice..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !isEditable}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              <Save className="h-4 w-4" />
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

