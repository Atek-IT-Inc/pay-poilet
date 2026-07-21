import React, { useState, useEffect } from 'react';
import { Mail, Save } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface EmailTemplate {
  id: string;
  template_type: string;
  name: string;
  subject: string;
  content: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export default function SuperAdminEmailTemplates() {
  const [invoiceTemplate, setInvoiceTemplate] = useState('');
  const [invoiceSubject, setInvoiceSubject] = useState('');
  const [invoiceTemplateId, setInvoiceTemplateId] = useState<string | null>(null);
  const [reminderTemplate, setReminderTemplate] = useState('');
  const [reminderSubject, setReminderSubject] = useState('');
  const [reminderTemplateId, setReminderTemplateId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [invoiceSaving, setInvoiceSaving] = useState(false);
  const [reminderSaving, setReminderSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      setLoading(true);
      setError(null);

      // Load Invoice template
      const { data: invoiceData, error: invoiceError } = await supabase
        .from('email_templates')
        .select('*')
        .eq('template_type', 'invoice')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (invoiceData) {
        setInvoiceTemplate(invoiceData.content);
        setInvoiceSubject(invoiceData.subject);
        setInvoiceTemplateId(invoiceData.id);
      }

      // Load Reminder template (renewal_reminder type)
      const { data: reminderData, error: reminderError } = await supabase
        .from('email_templates')
        .select('*')
        .eq('template_type', 'renewal_reminder')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (reminderData) {
        setReminderTemplate(reminderData.content);
        setReminderSubject(reminderData.subject);
        setReminderTemplateId(reminderData.id);
      }

    } catch (error: any) {
      console.error('Error loading email templates:', error);
      setError(error.message || 'Failed to load email templates');
    } finally {
      setLoading(false);
    }
  };

  const saveInvoiceTemplate = async () => {
    try {
      setInvoiceSaving(true);
      setError(null);

      if (invoiceTemplateId) {
        // Update existing template
        const { error } = await supabase
          .from('email_templates')
          .update({
            subject: invoiceSubject,
            content: invoiceTemplate,
            updated_at: new Date().toISOString()
          })
          .eq('id', invoiceTemplateId);

        if (error) throw error;
      } else {
        // Create new template
        const { data, error } = await supabase
          .from('email_templates')
          .insert([{
            name: 'Invoice Email Template',
            template_type: 'invoice',
            subject: invoiceSubject,
            content: invoiceTemplate,
            is_active: true
          }])
          .select()
          .single();

        if (error) throw error;
        if (data) setInvoiceTemplateId(data.id);
      }

      alert('Invoice template saved successfully!');
    } catch (error: any) {
      console.error('Error saving invoice template:', error);
      setError(error.message || 'Failed to save invoice template');
      alert('Failed to save invoice template. Please try again.');
    } finally {
      setInvoiceSaving(false);
    }
  };

  const saveReminderTemplate = async () => {
    try {
      setReminderSaving(true);
      setError(null);

      if (reminderTemplateId) {
        // Update existing template
        const { error } = await supabase
          .from('email_templates')
          .update({
            subject: reminderSubject,
            content: reminderTemplate,
            updated_at: new Date().toISOString()
          })
          .eq('id', reminderTemplateId);

        if (error) throw error;
      } else {
        // Create new template
        const { data, error } = await supabase
          .from('email_templates')
          .insert([{
            name: 'Reminder Email Template',
            template_type: 'renewal_reminder',
            subject: reminderSubject,
            content: reminderTemplate,
            is_active: true
          }])
          .select()
          .single();

        if (error) throw error;
        if (data) setReminderTemplateId(data.id);
      }

      alert('Reminder template saved successfully!');
    } catch (error: any) {
      console.error('Error saving reminder template:', error);
      setError(error.message || 'Failed to save reminder template');
      alert('Failed to save reminder template. Please try again.');
    } finally {
      setReminderSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading email templates...</div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm p-6">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-blue-100 rounded-lg">
            <Mail className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Email Templates</h2>
            <p className="text-gray-600 mt-1">Manage invoice and reminder email templates</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      {/* Invoice Email Template */}
      <div className="bg-white rounded-lg shadow-sm p-6">
        <div className="border-b border-gray-200 pb-4 mb-6">
          <h3 className="text-lg font-medium text-gray-900">Invoice Email Template</h3>
          <p className="text-sm text-gray-500 mt-1">
            Template used when sending invoice emails from the Invoicing page
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Email Subject
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Available placeholders: <code className="bg-gray-100 px-1 rounded">{'{{ConsultantName}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{Period}}'}</code>
            </p>
            <input
              type="text"
              value={invoiceSubject}
              onChange={(e) => setInvoiceSubject(e.target.value)}
              placeholder="Invoice for {{ConsultantName}} - {{Period}}"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Email Content
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Available placeholders: <code className="bg-gray-100 px-1 rounded">{'{{ConsultantName}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{Period}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{PeriodStart}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{PeriodEnd}}'}</code>
            </p>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-3">
              <p className="text-sm text-blue-800">
                ℹ️ This content is editable. Use plain text format only.
              </p>
            </div>
            <textarea
              value={invoiceTemplate}
              onChange={(e) => setInvoiceTemplate(e.target.value)}
              placeholder="Enter your invoice email template..."
              className="w-full px-3 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-sm leading-relaxed"
              rows={15}
              style={{
                fontFamily: 'system-ui, -apple-system, sans-serif',
                lineHeight: '1.6'
              }}
            />
          </div>

          <div className="flex space-x-3 pt-4">
            <button
              onClick={saveInvoiceTemplate}
              disabled={invoiceSaving}
              className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center space-x-2 transition-colors"
            >
              <Save className="h-4 w-4" />
              <span>{invoiceSaving ? 'Saving...' : 'Save Invoice Template'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Reminder Email Template */}
      <div className="bg-white rounded-lg shadow-sm p-6">
        <div className="border-b border-gray-200 pb-4 mb-6">
          <h3 className="text-lg font-medium text-gray-900">Reminder Email Template</h3>
          <p className="text-sm text-gray-500 mt-1">
            Template used when sending payment reminder emails from the Subscriptions page
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Email Subject
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Available placeholders: <code className="bg-gray-100 px-1 rounded">{'{{ConsultantName}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{Period}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{InvoiceNumber}}'}</code>
            </p>
            <input
              type="text"
              value={reminderSubject}
              onChange={(e) => setReminderSubject(e.target.value)}
              placeholder="Payment Reminder - {{ConsultantName}} - {{Period}}"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Email Content
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Available placeholders: <code className="bg-gray-100 px-1 rounded">{'{{ConsultantName}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{Period}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{InvoiceNumber}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{InvoiceAmount}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{DueDate}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{DaysRemaining}}'}</code>
            </p>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-3">
              <p className="text-sm text-blue-800">
                ℹ️ This content is editable. Use plain text format only.
              </p>
            </div>
            <textarea
              value={reminderTemplate}
              onChange={(e) => setReminderTemplate(e.target.value)}
              placeholder="Enter your reminder email template..."
              className="w-full px-3 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-sm leading-relaxed"
              rows={15}
              style={{
                fontFamily: 'system-ui, -apple-system, sans-serif',
                lineHeight: '1.6'
              }}
            />
          </div>

          <div className="flex space-x-3 pt-4">
            <button
              onClick={saveReminderTemplate}
              disabled={reminderSaving}
              className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center space-x-2 transition-colors"
            >
              <Save className="h-4 w-4" />
              <span>{reminderSaving ? 'Saving...' : 'Save Reminder Template'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}