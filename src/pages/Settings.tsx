import { useState, useEffect } from 'react';
import { Save, Mail, Building, CreditCard, Users, Globe, Eye, EyeOff } from 'lucide-react';
import UserManagement from '../components/UserManagement';
import ProjectSettings from '../components/ProjectSettings';
import { useRoleAccess } from '../components/RoleBasedRoute';
import { useProject } from '../context/ProjectContext';
import { settingsService } from '../services/utilityServices';
import { emailConfigService, EmailConfigInput } from '../services/emailConfigService';

export default function Settings() {
  const [activeTab, setActiveTab] = useState('project');
  const { canAccessUserManagement, isSuperAdmin } = useRoleAccess();
  const { currentProject } = useProject();

  // Payment settings state
  const [paymentSettings, setPaymentSettings] = useState({
    consultantTaxPercentage: '23',
    employeeTaxPercentage: '18',
    adpChargePercentage: '9'
  });

  // Email configuration state
  const [emailConfig, setEmailConfig] = useState<EmailConfigInput>({
    username: '',
    app_password: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [emailConfigLoading, setEmailConfigLoading] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Email template state
  const [emailTemplate, setEmailTemplate] = useState('');
  const [templateLoading, setTemplateLoading] = useState(false);
  const [templateSaving, setTemplateSaving] = useState(false);

  // Reminder email template state
  const [reminderEmailTemplate, setReminderEmailTemplate] = useState('');
  const [reminderTemplateLoading, setReminderTemplateLoading] = useState(false);
  const [reminderTemplateSaving, setReminderTemplateSaving] = useState(false);

  // Load settings on component mount
  useEffect(() => {
    loadPaymentSettings();
    loadEmailConfig();
    loadEmailTemplate();
    loadReminderEmailTemplate();
  }, []);

  const loadPaymentSettings = async () => {
    try {
      setIsLoading(true);

      const [consultantTax, employeeTax, adpCharge] = await Promise.all([
        settingsService.getValue('consultant_tax_percentage'),
        settingsService.getValue('employee_tax_percentage'),
        settingsService.getValue('adp_charge_percentage')
      ]);

      setPaymentSettings({
        consultantTaxPercentage: consultantTax || '23',
        employeeTaxPercentage: employeeTax || '18',
        adpChargePercentage: adpCharge || '9'
      });
    } catch (error) {
      console.error('Error loading payment settings:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const savePaymentSettings = async () => {
    try {
      setIsSaving(true);

      await Promise.all([
        settingsService.upsertByKey('consultant_tax_percentage', paymentSettings.consultantTaxPercentage, 'Default tax percentage for consultants'),
        settingsService.upsertByKey('employee_tax_percentage', paymentSettings.employeeTaxPercentage, 'Default tax percentage for employees'),
        settingsService.upsertByKey('adp_charge_percentage', paymentSettings.adpChargePercentage, 'Employer tax percentage of client pay rate')
      ]);

      alert('Payment settings saved successfully!');
    } catch (error) {
      console.error('Error saving payment settings:', error);
      alert('Failed to save payment settings. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const loadEmailConfig = async () => {
    try {
      setEmailConfigLoading(true);
      const config = await emailConfigService.getEmailConfig();
      if (config) {
        setEmailConfig({
          username: config.username,
          app_password: config.app_password
        });
      }
    } catch (error) {
      console.error('Error loading email config:', error);
    } finally {
      setEmailConfigLoading(false);
    }
  };

  const saveEmailConfig = async () => {
    try {
      setIsSaving(true);

      if (!emailConfig.username || !emailConfig.app_password) {
        alert('Please fill in both username and app password');
        return;
      }

      await emailConfigService.upsertEmailConfig(emailConfig);
      alert('Email configuration saved successfully!');
    } catch (error) {
      console.error('Error saving email config:', error);
      alert('Failed to save email configuration. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const loadEmailTemplate = async () => {
    try {
      setTemplateLoading(true);
      const template = await settingsService.getValue('invoice_email_template');
      if (template) {
        setEmailTemplate(template);
      } else {
        // Set default professional template if none exists
        const defaultTemplate = `Hello Team,

I hope this email finds you well. I wanted to kindly follow up regarding the {{Period}} invoice for {{ConsultantName}}, which had a due date that has now passed. As the payment is still pending, I would greatly appreciate it if you could process this at your earliest convenience.

If there are any issues or if further details are required to facilitate the payment, please don't hesitate to let us know.

📄 INVOICE PDF DOWNLOAD:
• Invoice PDF will be available for download

Note: The invoice PDF will be included when the email is sent.

Thank you for your understanding and support. I truly appreciate your attention to this.

Best regards,

Accounts | Atek IT Inc
M: +1 704.666.1681
Email: Accounts@atekit.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.`;
        setEmailTemplate(defaultTemplate);
      }
    } catch (error) {
      console.error('Error loading email template:', error);
    } finally {
      setTemplateLoading(false);
    }
  };

  const saveEmailTemplate = async () => {
    try {
      setTemplateSaving(true);
      await settingsService.upsertByKey('invoice_email_template', emailTemplate, 'Custom email template for invoice emails');
      alert('Email template saved successfully!');
    } catch (error) {
      console.error('Error saving email template:', error);
      alert('Failed to save email template. Please try again.');
    } finally {
      setTemplateSaving(false);
    }
  };

  const loadReminderEmailTemplate = async () => {
    try {
      setReminderTemplateLoading(true);
      const template = await settingsService.getValue('reminder_email_template');
      if (template) {
        setReminderEmailTemplate(template);
      } else {
        // Set default reminder template if none exists
        const defaultReminderTemplate = `📋 PAYMENT REMINDER

Dear Team,

This is a friendly reminder about the following invoice:

Invoice Details
Invoice Number: {{InvoiceNumber}}
Consultant: {{ConsultantName}}
Service Period: {{Period}}
Amount Due: {{InvoiceAmount}}
Due Date: {{DueDate}}
Payment Terms: Net 30
Status: {{DaysRemaining}} days remaining

Action Required: Please ensure payment is processed by the due date.

If payment has already been processed, please disregard this notice and send us confirmation.

If you have any questions or need additional information, please don't hesitate to contact us.

Best regards,

ATEK IT Inc.
tech.atekdev@gmail.com`;
        setReminderEmailTemplate(defaultReminderTemplate);
      }
    } catch (error) {
      console.error('Error loading reminder email template:', error);
    } finally {
      setReminderTemplateLoading(false);
    }
  };

  const saveReminderEmailTemplate = async () => {
    try {
      setReminderTemplateSaving(true);
      await settingsService.upsertByKey('reminder_email_template', reminderEmailTemplate, 'Custom email template for invoice reminder emails');
      alert('Reminder email template saved successfully!');
    } catch (error) {
      console.error('Error saving reminder email template:', error);
      alert('Failed to save reminder email template. Please try again.');
    } finally {
      setReminderTemplateSaving(false);
    }
  };

  const allTabs = [
    { id: 'project', name: 'Project Settings', icon: Building },
    { id: 'payment', name: 'Payment Settings', icon: CreditCard },
    { id: 'email', name: 'Email Configuration', icon: Mail },
    { id: 'users', name: 'User Management', icon: Users },
    { id: 'integration', name: 'Integrations', icon: Globe }
  ];

  // Filter tabs based on user role
  const tabs = allTabs.filter(tab => {
    if (tab.id === 'users') {
      return canAccessUserManagement;
    }
    if (tab.id === 'project') {
      return !isSuperAdmin; // Regular users see project settings, super admin manages projects elsewhere
    }
    return true;
  });

  const renderTabContent = () => {
    switch (activeTab) {
      case 'project':
        return currentProject ? (
          <ProjectSettings project={currentProject} />
        ) : (
          <div className="text-center py-8">
            <p className="text-gray-500">No project selected</p>
          </div>
        );
      case 'payment':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">Payment Configuration</h3>
              {isLoading ? (
                <div className="text-center py-4">Loading settings...</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Default Tax Percentage (Consultants)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={paymentSettings.consultantTaxPercentage}
                      onChange={(e) => setPaymentSettings(prev => ({ ...prev, consultantTaxPercentage: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Default Tax Percentage (Employees)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={paymentSettings.employeeTaxPercentage}
                      onChange={(e) => setPaymentSettings(prev => ({ ...prev, employeeTaxPercentage: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Employer Tax Percentage
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={paymentSettings.adpChargePercentage}
                      onChange={(e) => setPaymentSettings(prev => ({ ...prev, adpChargePercentage: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <p className="text-xs text-gray-500 mt-1">Percentage of client pay rate to calculate employer tax</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case 'email':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">Email Configuration</h3>
              {emailConfigLoading ? (
                <div className="text-center py-4">
                  <div className="text-gray-500">Loading email configuration...</div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Username (Email Address)
                    </label>
                    <input
                      type="email"
                      value={emailConfig.username}
                      onChange={(e) => setEmailConfig(prev => ({ ...prev, username: e.target.value }))}
                      placeholder="your-email@gmail.com"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      App Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={emailConfig.app_password}
                        onChange={(e) => setEmailConfig(prev => ({ ...prev, app_password: e.target.value }))}
                        placeholder="Enter Gmail app password"
                        className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4 text-gray-400" />
                        ) : (
                          <Eye className="h-4 w-4 text-gray-400" />
                        )}
                      </button>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Use Gmail app password for authentication.
                      <a href="https://support.google.com/accounts/answer/185833" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline ml-1">
                        Learn how to create one
                      </a>
                    </p>
                  </div>

                  <div className="flex space-x-3 pt-4">
                    <button
                      onClick={saveEmailConfig}
                      disabled={isSaving}
                      className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center space-x-2 transition-colors"
                    >
                      <Save className="h-4 w-4" />
                      <span>{isSaving ? 'Saving...' : 'Save Configuration'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Email Template Management */}
            <div className="border-t border-gray-200 pt-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Invoice Email Template</h3>
              {templateLoading ? (
                <div className="text-center py-4">
                  <div className="text-gray-500">Loading email template...</div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email Template
                    </label>
                    <p className="text-xs text-gray-500 mb-3">
                      Available placeholders: <code className="bg-gray-100 px-1 rounded">{'{{ConsultantName}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{Period}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{PeriodStart}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{PeriodEnd}}'}</code>
                    </p>
                    <textarea
                      value={emailTemplate}
                      onChange={(e) => setEmailTemplate(e.target.value)}
                      placeholder="Enter your custom email template..."
                      className="w-full px-3 py-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-sm leading-relaxed"
                      rows={15}
                      style={{
                        fontFamily: 'system-ui, -apple-system, sans-serif',
                        lineHeight: '1.6'
                      }}
                    />
                  </div>

                  <div className="flex space-x-3 pt-4">
                    <button
                      onClick={saveEmailTemplate}
                      disabled={templateSaving}
                      className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center space-x-2 transition-colors"
                    >
                      <Save className="h-4 w-4" />
                      <span>{templateSaving ? 'Saving...' : 'Save Invoice Template'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Reminder Email Template Management */}
            <div className="border-t border-gray-200 pt-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Reminder Email Template</h3>
              {reminderTemplateLoading ? (
                <div className="text-center py-4">
                  <div className="text-gray-500">Loading reminder email template...</div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Reminder Email Template
                    </label>
                    <p className="text-xs text-gray-500 mb-3">
                      Available placeholders: <code className="bg-gray-100 px-1 rounded">{'{{ConsultantName}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{Period}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{PeriodStart}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{PeriodEnd}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{InvoiceNumber}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{InvoiceAmount}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{DueDate}}'}</code>, <code className="bg-gray-100 px-1 rounded">{'{{DaysRemaining}}'}</code>
                    </p>
                    <textarea
                      value={reminderEmailTemplate}
                      onChange={(e) => setReminderEmailTemplate(e.target.value)}
                      placeholder="Enter your custom reminder email template..."
                      className="w-full px-3 py-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-sm leading-relaxed"
                      rows={15}
                      style={{
                        fontFamily: 'system-ui, -apple-system, sans-serif',
                        lineHeight: '1.6'
                      }}
                    />
                  </div>

                  <div className="flex space-x-3 pt-4">
                    <button
                      onClick={saveReminderEmailTemplate}
                      disabled={reminderTemplateSaving}
                      className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center space-x-2 transition-colors"
                    >
                      <Save className="h-4 w-4" />
                      <span>{reminderTemplateSaving ? 'Saving...' : 'Save Reminder Template'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );



      case 'integration':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">Advance Settings</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm font-medium text-gray-700">Auto-deduct Advances</label>
                    <p className="text-sm text-gray-500">Automatically deduct outstanding advances from payouts</p>
                  </div>
                  <input type="checkbox" defaultChecked className="rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm font-medium text-gray-700">Deduction Order</label>
                    <p className="text-sm text-gray-500">Deduct oldest advances first</p>
                  </div>
                  <select className="px-3 py-1 border border-gray-300 rounded-md text-sm">
                    <option value="oldest">Oldest First</option>
                    <option value="newest">Newest First</option>
                    <option value="largest">Largest First</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        );

      case 'users':
        return <UserManagement />;

      default:
        return (
          <div className="text-center py-12">
            <div className="text-gray-400 mb-4">
              <Building className="h-12 w-12 mx-auto" />
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">Settings Section</h3>
            <p className="text-gray-500">This settings section is under development.</p>
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-600">Configure your application preferences</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Settings Navigation */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow">
            <nav className="p-2">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full text-left px-4 py-3 rounded-lg mb-1 transition-colors ${
                    activeTab === tab.id
                      ? 'bg-blue-50 text-blue-700 border-l-4 border-blue-500'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center">
                    <tab.icon className="h-5 w-5 mr-3 flex-shrink-0" />
                    <span className="font-medium">{tab.name}</span>
                  </div>
                </button>
              ))}
            </nav>
          </div>
        </div>

        {/* Settings Content */}
        <div className="lg:col-span-3">
          <div className="bg-white rounded-lg shadow">
            <div className="p-6">
              {renderTabContent()}
            </div>
            {activeTab === 'payment' && (
              <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
                <button
                  onClick={savePaymentSettings}
                  disabled={isSaving}
                  className={`px-6 py-2 rounded-lg flex items-center space-x-2 transition-colors ${
                    isSaving
                      ? 'bg-gray-400 text-white cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  <Save className="h-4 w-4" />
                  <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}