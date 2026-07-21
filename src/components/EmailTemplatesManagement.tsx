import React, { useState, useEffect } from 'react';
import {
  Plus, Edit, Trash2, Save, X, Eye, Copy, Mail,
  AlertTriangle, CheckCircle, RefreshCw, Search, Filter
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { EmailTemplate } from '../services/subscriptionEmailService';

interface EmailTemplateFormData {
  name: string;
  subject: string;
  content: string;
  template_type: 'renewal_reminder' | 'invoice' | 'suspension' | 'welcome' | 'overdue' | 'reactivation';
  is_active: boolean;
}

export default function EmailTemplatesManagement() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<EmailTemplate | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [originalFormData, setOriginalFormData] = useState<EmailTemplateFormData | null>(null);

  const [formData, setFormData] = useState<EmailTemplateFormData>({
    name: '',
    subject: '',
    content: '',
    template_type: 'renewal_reminder',
    is_active: true
  });

  useEffect(() => {
    loadTemplates();
  }, []);

  // Track form changes to detect dirty state
  useEffect(() => {
    if (originalFormData) {
      const hasChanges = JSON.stringify(formData) !== JSON.stringify(originalFormData);
      setIsDirty(hasChanges);
    }
  }, [formData, originalFormData]);

  // Handle beforeunload event to warn about unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty && showCreateModal) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, showCreateModal]);

  const loadTemplates = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .order('template_type', { ascending: true })
        .order('created_at', { ascending: false });

      if (error) throw error;
      setTemplates(data || []);
    } catch (err) {
      console.error('Error loading email templates:', err);
      setError(err instanceof Error ? err.message : 'Failed to load email templates');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    loadTemplates(true);
  };

  const handleSave = async () => {
    try {
      if (editingTemplate) {
        // Update existing template
        const { error } = await supabase
          .from('email_templates')
          .update({
            ...formData,
            updated_at: new Date().toISOString()
          })
          .eq('id', editingTemplate.id);

        if (error) throw error;
      } else {
        // Create new template
        const { error } = await supabase
          .from('email_templates')
          .insert([formData]);

        if (error) throw error;
      }

      await loadTemplates();
      setIsDirty(false);
      resetForm();
      setError(null);
    } catch (err) {
      console.error('Error saving template:', err);
      setError(err instanceof Error ? err.message : 'Failed to save template');
    }
  };

  const handleEdit = (template: EmailTemplate) => {
    const templateFormData = {
      name: template.name,
      subject: template.subject,
      content: template.content,
      template_type: template.template_type,
      is_active: template.is_active
    };

    setEditingTemplate(template);
    setFormData(templateFormData);
    setOriginalFormData(templateFormData);
    setIsDirty(false);
    setShowCreateModal(true);
  };

  const handleDelete = async (template: EmailTemplate) => {
    if (!confirm(`Are you sure you want to delete the template "${template.name}"?`)) {
      return;
    }

    try {
      const { error } = await supabase
        .from('email_templates')
        .delete()
        .eq('id', template.id);

      if (error) throw error;
      await loadTemplates();
    } catch (err) {
      console.error('Error deleting template:', err);
      setError(err instanceof Error ? err.message : 'Failed to delete template');
    }
  };

  const handleDuplicate = async (template: EmailTemplate) => {
    const duplicateFormData = {
      name: `${template.name} (Copy)`,
      subject: template.subject,
      content: template.content,
      template_type: template.template_type,
      is_active: false // Start as inactive
    };

    setFormData(duplicateFormData);
    setOriginalFormData(duplicateFormData);
    setEditingTemplate(null);
    setIsDirty(false);
    setShowCreateModal(true);
  };

  const resetForm = () => {
    if (isDirty && showCreateModal) {
      setShowUnsavedWarning(true);
      return;
    }

    const defaultFormData = {
      name: '',
      subject: '',
      content: '',
      template_type: 'renewal_reminder' as const,
      is_active: true
    };

    setFormData(defaultFormData);
    setOriginalFormData(defaultFormData);
    setEditingTemplate(null);
    setShowCreateModal(false);
    setError(null);
    setIsDirty(false);
  };

  // Filter templates
  const filteredTemplates = templates.filter(template => {
    const matchesSearch = template.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         template.subject.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === 'all' || template.template_type === typeFilter;
    return matchesSearch && matchesType;
  });

  // Get template type badge styling
  const getTypeBadge = (type: string) => {
    const styles = {
      renewal_reminder: 'bg-blue-100 text-blue-800',
      invoice: 'bg-green-100 text-green-800',
      suspension: 'bg-red-100 text-red-800',
      welcome: 'bg-purple-100 text-purple-800',
      overdue: 'bg-orange-100 text-orange-800',
      reactivation: 'bg-teal-100 text-teal-800'
    };
    return styles[type as keyof typeof styles] || 'bg-gray-100 text-gray-800';
  };

  // Available template variables
  const templateVariables = [
    'PROJECT_NAME', 'PLAN_NAME', 'BILLING_PERIOD', 'PRICE', 'START_DATE',
    'END_DATE', 'DAYS_REMAINING', 'STATUS', 'CURRENT_DATE', 'URGENCY',
    'CUSTOM_MESSAGE', 'INVOICE_NUMBER', 'AMOUNT', 'DUE_DATE', 'PDF_URL', 'PDF_DOWNLOAD_LINK'
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="h-8 w-8 animate-spin text-blue-600" />
        <span className="ml-2 text-gray-600">Loading email templates...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center space-y-4 sm:space-y-0">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Email Templates</h2>
          <p className="text-gray-600">Manage subscription email templates</p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className={`px-4 py-2 rounded-lg transition-colors flex items-center space-x-2 ${
              refreshing
                ? 'bg-gray-400 text-white cursor-not-allowed'
                : 'bg-gray-600 text-white hover:bg-gray-700'
            }`}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            onClick={() => {
              const defaultFormData = {
                name: '',
                subject: '',
                content: '',
                template_type: 'renewal_reminder' as const,
                is_active: true
              };
              setFormData(defaultFormData);
              setOriginalFormData(defaultFormData);
              setEditingTemplate(null);
              setIsDirty(false);
              setShowCreateModal(true);
            }}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
          >
            <Plus className="h-4 w-4" />
            <span>Create Template</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="h-5 w-5 text-red-600" />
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

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex flex-col sm:flex-row space-y-4 sm:space-y-0 sm:space-x-4">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search templates..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
          <div className="sm:w-48">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All Types</option>
              <option value="renewal_reminder">Renewal Reminder</option>
              <option value="invoice">Invoice</option>
              <option value="suspension">Suspension</option>
              <option value="welcome">Welcome</option>
              <option value="overdue">Overdue</option>
              <option value="reactivation">Reactivation</option>
            </select>
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredTemplates.map((template) => (
          <div key={template.id} className="bg-white rounded-lg shadow border border-gray-200 hover:shadow-md transition-shadow">
            <div className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">{template.name}</h3>
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getTypeBadge(template.template_type)}`}>
                    {template.template_type.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex items-center space-x-1">
                  {template.is_active ? (
                    <CheckCircle className="h-5 w-5 text-green-600" title="Active" />
                  ) : (
                    <X className="h-5 w-5 text-gray-400" title="Inactive" />
                  )}
                </div>
              </div>
              
              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-2"><strong>Subject:</strong></p>
                <p className="text-sm text-gray-800 bg-gray-50 p-2 rounded">{template.subject}</p>
              </div>

              <div className="flex items-center justify-between text-xs text-gray-500 mb-4">
                <span>Created: {new Date(template.created_at).toLocaleDateString()}</span>
                <span>Updated: {new Date(template.updated_at).toLocaleDateString()}</span>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setPreviewTemplate(template)}
                  className="flex-1 text-blue-600 hover:text-blue-800 p-2 rounded hover:bg-blue-50 flex items-center justify-center space-x-1"
                  title="Preview"
                >
                  <Eye className="h-4 w-4" />
                  <span>Preview</span>
                </button>
                <button
                  onClick={() => handleEdit(template)}
                  className="text-gray-600 hover:text-gray-800 p-2 rounded hover:bg-gray-50"
                  title="Edit"
                >
                  <Edit className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleDuplicate(template)}
                  className="text-gray-600 hover:text-gray-800 p-2 rounded hover:bg-gray-50"
                  title="Duplicate"
                >
                  <Copy className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleDelete(template)}
                  className="text-red-600 hover:text-red-800 p-2 rounded hover:bg-red-50"
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredTemplates.length === 0 && (
        <div className="text-center py-12">
          <Mail className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">No templates found</h3>
          <p className="mt-1 text-sm text-gray-500">
            {searchTerm || typeFilter !== 'all' 
              ? 'Try adjusting your search or filter criteria.'
              : 'Get started by creating your first email template.'
            }
          </p>
        </div>
      )}

      {/* Create/Edit Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-gray-900">
                {editingTemplate ? 'Edit Email Template' : 'Create Email Template'}
              </h3>
              <button
                onClick={resetForm}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              {/* Basic Information */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Template Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Enter template name"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Template Type *
                  </label>
                  <select
                    required
                    value={formData.template_type}
                    onChange={(e) => setFormData({ ...formData, template_type: e.target.value as any })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="renewal_reminder">Renewal Reminder</option>
                    <option value="invoice">Invoice</option>
                    <option value="suspension">Suspension</option>
                    <option value="welcome">Welcome</option>
                    <option value="overdue">Overdue</option>
                    <option value="reactivation">Reactivation</option>
                  </select>
                </div>
              </div>

              {/* Subject */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Subject *
                </label>
                <input
                  type="text"
                  required
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Enter email subject (use {{VARIABLE}} for dynamic content)"
                />
              </div>

              {/* Available Variables */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-semibold text-blue-900 mb-2">Available Variables:</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {templateVariables.map((variable) => (
                    <button
                      key={variable}
                      type="button"
                      onClick={() => {
                        const textarea = document.getElementById('template-content') as HTMLTextAreaElement;
                        if (textarea) {
                          const start = textarea.selectionStart;
                          const end = textarea.selectionEnd;
                          const newContent = formData.content.substring(0, start) +
                                           `{{${variable}}}` +
                                           formData.content.substring(end);
                          setFormData({ ...formData, content: newContent });
                          setTimeout(() => {
                            textarea.focus();
                            textarea.setSelectionRange(start + variable.length + 4, start + variable.length + 4);
                          }, 0);
                        }
                      }}
                      className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded hover:bg-blue-200 transition-colors"
                    >
                      {`{{${variable}}}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* PDF Download Link Configuration */}
              {(formData.template_type === 'invoice' || formData.template_type === 'renewal_reminder') && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <h4 className="font-semibold text-green-900 mb-2">📄 PDF Download Link Configuration</h4>
                  <p className="text-sm text-green-700 mb-3">
                    For invoice and renewal reminder emails, you can include a styled PDF download link.
                  </p>
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => {
                        const pdfLinkHtml = `<div style="margin-top: 20px; padding: 12px; background-color: #f0f9ff; border-left: 4px solid #2563eb; border-radius: 4px;">
  <span style="font-size: 16px;">📄</span>
  <a href="{{PDF_URL}}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: none; font-weight: 600; font-size: 15px; margin-left: 8px;">
    Download Invoice PDF ({{INVOICE_NUMBER}})
  </a>
</div>`;
                        const textarea = document.getElementById('template-content') as HTMLTextAreaElement;
                        if (textarea) {
                          const start = textarea.selectionStart;
                          const end = textarea.selectionEnd;
                          const newContent = formData.content.substring(0, start) +
                                           pdfLinkHtml +
                                           formData.content.substring(end);
                          setFormData({ ...formData, content: newContent });
                        }
                      }}
                      className="w-full text-left bg-green-100 text-green-800 px-3 py-2 rounded hover:bg-green-200 transition-colors text-sm"
                    >
                      ➕ Insert Styled PDF Download Link
                    </button>
                    <div className="text-xs text-green-600">
                      <p><strong>Note:</strong> This will insert a properly styled PDF download section that automatically uses:</p>
                      <ul className="list-disc list-inside mt-1 space-y-1">
                        <li><code>{{PDF_URL}}</code> - Dynamic PDF download URL</li>
                        <li><code>{{INVOICE_NUMBER}}</code> - Invoice number for the link text</li>
                        <li>Professional blue styling with proper spacing</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Content */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Content *
                </label>
                <p className="text-sm text-blue-600 mb-2 font-medium">
                  ℹ️ This content is editable. Use plain text format only.
                </p>
                <textarea
                  id="template-content"
                  required
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  rows={15}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  placeholder="Enter plain text email content..."
                />
                <p className="text-xs text-gray-500 mt-1">
                  Use plain text format. Click variable buttons above to insert them at cursor position.
                </p>
              </div>

              {/* Status */}
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="is_active"
                  checked={formData.is_active}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label htmlFor="is_active" className="text-sm font-medium text-gray-700">
                  Active (template can be used for sending emails)
                </label>
              </div>

              {/* Actions */}
              <div className="flex justify-end space-x-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-6 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
                >
                  <Save className="h-4 w-4" />
                  <span>{editingTemplate ? 'Update Template' : 'Create Template'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg w-[80%] max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-gray-900">Preview: {previewTemplate.name}</h3>
              <button
                onClick={() => setPreviewTemplate(null)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <div className="p-6">
              <div className="mb-4">
                <h4 className="font-semibold text-gray-900 mb-2">Subject:</h4>
                <p className="text-gray-800 bg-gray-50 p-3 rounded">{previewTemplate.subject}</p>
              </div>
              
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Content:</h4>
                <div 
                  className="border border-gray-200 rounded p-4 bg-white"
                  dangerouslySetInnerHTML={{ __html: previewTemplate.content }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Warning Modal */}
      {showUnsavedWarning && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg w-full max-w-md">
            <div className="p-6">
              <div className="flex items-center space-x-3 mb-4">
                <AlertTriangle className="h-6 w-6 text-amber-600" />
                <h3 className="text-lg font-semibold text-gray-900">
                  Unsaved Changes
                </h3>
              </div>

              <p className="text-gray-700 mb-6">
                You have unsaved changes. Do you want to save or discard them?
              </p>

              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowUnsavedWarning(false)}
                  className="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    setShowUnsavedWarning(false);
                    setIsDirty(false);
                    const defaultFormData = {
                      name: '',
                      subject: '',
                      content: '',
                      template_type: 'renewal_reminder' as const,
                      is_active: true
                    };
                    setFormData(defaultFormData);
                    setOriginalFormData(defaultFormData);
                    setEditingTemplate(null);
                    setShowCreateModal(false);
                    setError(null);
                  }}
                  className="px-4 py-2 text-red-700 bg-red-100 rounded-lg hover:bg-red-200 transition-colors"
                >
                  Discard Changes
                </button>
                <button
                  onClick={async () => {
                    setShowUnsavedWarning(false);
                    await handleSave();
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
