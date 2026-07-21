import React, { useState, useEffect } from 'react';
import type { SubscriptionInvoiceWithDetails } from '../types/database';
import {
  X, Mail, Send, Paperclip, User, Users, MessageSquare,
  AlertTriangle, CheckCircle, Upload, Trash2, Eye
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatDateForDisplay, formatCurrency } from '../utils/dateFormatting';
import { getPlanTierPriceAndCurrency } from '../context/CurrencyContext';

interface EmailReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
  subscription: any;
  invoice?: SubscriptionInvoiceWithDetails;
  onSend: (emailData: EmailData) => Promise<void>;
}

interface EmailData {
  to: string;
  cc: string;
  subject: string;
  message: string;
  attachments: File[];
}

interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  content: string;
  template_type: 'renewal_reminder' | 'invoice' | 'suspension' | 'welcome' | 'overdue' | 'reactivation';
}

export default function EnhancedEmailReminderModal({
  isOpen,
  onClose,
  subscription,
  invoice,
  onSend
}: EmailReminderModalProps) {
  const [emailData, setEmailData] = useState<EmailData>({
    to: '',
    cc: '',
    subject: '',
    message: '',
    attachments: []
  });

  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);


  useEffect(() => {
    if (isOpen && subscription) {
      initializeEmailData();
    }
  }, [isOpen, subscription]);

  const initializeEmailData = async () => {
    // Priority: admin_email first, then company_email
    const projectEmail = subscription?.project?.admin_email || subscription?.project?.company_email || '';

    const invoiceNumber = getInvoiceNumber();

    // Note: We'll proceed even without an invoice number, just won't have PDF download link
    console.log('📧 Invoice number found:', invoiceNumber || 'None (will proceed without PDF link)');

    console.log('🔍 EnhancedEmailReminderModal - Initializing email data');
    console.log('🔍 Subscription data:', subscription);
    console.log('🔍 Project email (admin_email):', subscription?.project?.admin_email);
    console.log('🔍 Project email (company_email):', subscription?.project?.company_email);
    console.log('🔍 Selected email:', projectEmail);

    // Use the improved subscription email service to generate professional content
    try {
      console.log('🔍 EnhancedEmailReminderModal - Starting template initialization');
      console.log('🔍 Subscription data:', subscription);
      console.log('🔍 Subscription client_name:', subscription?.client_name);
      console.log('🔍 Subscription project:', subscription?.project);
      console.log('🔍 Subscription plan_tier:', subscription?.plan_tier);
      console.log('🔍 Invoice data:', invoice);

      // Fetch subscription reminder template from database (same approach as invoice emails)
      const { data: template, error } = await supabase
        .from('email_templates')
        .select('*')
        .eq('template_type', 'renewal_reminder')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('❌ Error loading subscription reminder template:', error);
      }

      console.log('📧 Template retrieved:', template ? 'Found' : 'Not found');
      console.log('📧 Template details:', template ? {
        id: template.id,
        name: template.name,
        subject: template.subject,
        contentLength: template.content?.length || 0
      } : 'None');

      if (template && subscription) {
        // Get project/client name - use the same pattern as invoice emails
        const projectName = subscription.client_name ||
                           (subscription as any).client?.display_name ||
                           'Unknown Project';

        // Format dates properly
        const formatDate = (dateStr: string) => {
          return new Date(dateStr).toLocaleDateString('en-US', {
            year: 'numeric', month: 'long', day: 'numeric'
          });
        };

        // Format period like invoice emails
        const period = `${formatDate(subscription.start_date)} - ${formatDate(subscription.end_date)}`;

        // Format currency properly - use the same approach as invoice emails
        const formatPrice = () => {
          if (subscription.plan_tier) {
            const { price, currency } = getPlanTierPriceAndCurrency({
              price_usd: subscription.plan_tier.price_usd || 0,
              price_inr: subscription.plan_tier.price_inr || 0,
              currency: subscription.plan_tier.currency
            });
            return formatCurrency(price, currency);
          }
          return '$0.00';
        };

        // Replace template variables (same approach as invoice emails)
        const subject = template.subject
          .replace(/\{\{ConsultantName\}\}/g, projectName)
          .replace(/\{\{ProjectName\}\}/g, projectName)
          .replace(/\{\{Period\}\}/g, period)
          .replace(/\{\{InvoiceNumber\}\}/g, invoiceNumber || 'N/A');

        const message = template.content
          .replace(/\{\{ConsultantName\}\}/g, projectName)
          .replace(/\{\{ProjectName\}\}/g, projectName)
          .replace(/\{\{Period\}\}/g, period)
          .replace(/\{\{PlanName\}\}/g, subscription.plan_tier?.name || 'N/A')
          .replace(/\{\{Amount\}\}/g, formatPrice())
          .replace(/\{\{InvoiceAmount\}\}/g, formatPrice())
          .replace(/\{\{InvoiceNumber\}\}/g, invoiceNumber || 'N/A')
          .replace(/\{\{DueDate\}\}/g, formatDate(subscription.end_date))
          .replace(/\{\{DaysRemaining\}\}/g, Math.abs(subscription.days_remaining || 0).toString())
          .replace(/\{\{PDF_URL\}\}/g, (invoice as any)?.pdf_url || '#')
          .replace(/\{\{CURRENT_DATE\}\}/g, new Date().getFullYear().toString());

        console.log('📧 Template variables replaced successfully');
        console.log('📧 Final subject:', subject);
        console.log('📧 Final message length:', message.length);

        setEmailData({
          to: projectEmail,
          cc: '',
          subject: subject,
          message: message,
          attachments: []
        });

        console.log('✅ Email data set successfully with database template');
      } else {
        console.log('⚠️ No template found, using fallback');
        // Fallback to default with professional content
        const subj = `Subscription Renewal Reminder - ${subscription?.project?.display_name}`;
        const fallbackMessage = generateDefaultMessage(
          subscription?.project?.display_name || 'Project',
          subscription?.plan_tier?.name || 'Plan',
          subscription?.days_remaining || 0
        );

        setEmailData({
          to: projectEmail,
          cc: '',
          subject: subj,
          message: fallbackMessage,
          attachments: []
        });

        console.log('📧 Fallback email data set:', {
          subject: subj,
          messageLength: fallbackMessage.length
        });
      }
    } catch (err) {
      console.error('❌ Error initializing email data:', err);
      console.error('❌ Error details:', {
        message: err instanceof Error ? err.message : 'Unknown error',
        stack: err instanceof Error ? err.stack : undefined
      });

      // Fallback to default with some content
      const fallbackMessage = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2>Subscription Renewal Reminder</h2>
          <p>Dear ${subscription?.project?.display_name || 'Project'} Team,</p>
          <p>This is a reminder that your subscription is approaching its renewal date.</p>
          <p><strong>Plan:</strong> ${subscription?.plan_tier?.name || 'N/A'}</p>
          <p><strong>End Date:</strong> ${subscription?.end_date || 'N/A'}</p>
          <p>Please renew your subscription to avoid service interruption.</p>
          <p>Best regards,<br>PayPilot Team</p>
        </div>
      `;

      setEmailData({
        to: projectEmail,
        cc: '',
        subject: `Invoice ${invoiceNumber} - Subscription Renewal Reminder - ${subscription?.project?.display_name}`,
        message: fallbackMessage,
        attachments: []
      });
    }
  };

  const getInvoiceNumber = (): string => {
    const inv: any = invoice as any;
    return (inv?.invoice_no || inv?.invoice_number || '').toString();
  };

  const generateDefaultMessage = (projectName: string, planName: string, daysRemaining: number) => {
    const invoiceNumber = getInvoiceNumber();
    const period = `${subscription?.start_date ? new Date(subscription.start_date).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric'
    }) : 'N/A'} - ${subscription?.end_date ? new Date(subscription.end_date).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric'
    }) : 'N/A'}`;

    // Format currency properly - use the same approach as invoice emails
    const formatPrice = () => {
      if (subscription?.plan_tier) {
        const { price, currency } = getPlanTierPriceAndCurrency({
          price_usd: subscription.plan_tier.price_usd || 0,
          price_inr: subscription.plan_tier.price_inr || 0,
          currency: subscription.plan_tier.currency
        });
        return formatCurrency(price, currency);
      }
      return '$0.00';
    };

    const amount = formatPrice();

    // Generate professional HTML content
    let htmlContent = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Subscription Renewal Reminder</title>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background-color: #f8f9fa; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
    .header { text-align: center; padding: 20px 0; border-bottom: 2px solid #007bff; margin-bottom: 30px; }
    .header h1 { color: #007bff; margin: 0; font-size: 28px; }
    .details-box { background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #007bff; }
    .details-box h3 { margin-top: 0; color: #007bff; font-size: 18px; }
    .details-list { list-style: none; padding: 0; margin: 0; }
    .details-list li { padding: 8px 0; border-bottom: 1px solid #e9ecef; display: flex; justify-content: space-between; }
    .details-list li:last-child { border-bottom: none; }
    .details-list strong { color: #495057; }
    .action-section { text-align: center; margin: 30px 0; }
    .btn { display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: 500; }
    .btn:hover { background-color: #0056b3; color: white; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #eee; font-size: 12px; color: #666; text-align: center; }
    a { color: #007bff; text-decoration: none; }
    a:hover { color: #0056b3; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>PayPilot</h1>
      <p style="margin: 5px 0 0 0; color: #666;">Subscription Management</p>
    </div>

    <h2 style="color: #333; margin-bottom: 20px;">Subscription Renewal Reminder</h2>

    <p>Dear ${projectName} Team,</p>

    <p>This is a friendly reminder that your PayPilot subscription is approaching its renewal date. To ensure uninterrupted access to your account and avoid service suspension, please renew your subscription before the expiry date.</p>

    <div class="details-box">
      <h3>📋 Subscription Details</h3>
      <ul class="details-list">
        <li><strong>Plan:</strong> <span>${planName}</span></li>
        <li><strong>Service Period:</strong> <span>${period}</span></li>
        <li><strong>Amount:</strong> <span>${amount}</span></li>
        <li><strong>End Date:</strong> <span>${subscription?.end_date ? new Date(subscription.end_date).toLocaleDateString('en-US', {
          year: 'numeric', month: 'long', day: 'numeric'
        }) : 'N/A'}</span></li>
        <li><strong>Days Remaining:</strong> <span>${Math.abs(daysRemaining)}</span></li>
        <li><strong>Status:</strong> <span>${subscription?.status ? subscription.status.charAt(0).toUpperCase() + subscription.status.slice(1) : 'Active'}</span></li>
      </ul>
    </div>`;

    // Add PDF download link if available
    const pdfUrl = (invoice as any)?.pdf_url;
    const invoiceNum = (invoice as any)?.invoice_number || 'N/A';
    if (pdfUrl && invoiceNumber) {
      htmlContent += `
    <div style="margin: 20px 0; padding: 15px; background-color: #f8f9fa; border: 1px solid #dee2e6; border-radius: 8px; text-align: center;">
      <p style="margin: 0 0 10px 0; font-weight: 600; color: #495057;">📄 Invoice PDF Available</p>
      <a href="${pdfUrl}" target="_blank" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: 500;">Download Invoice PDF</a>
      <p style="margin: 10px 0 0 0; font-size: 12px; color: #6c757d;">Invoice Number: ${invoiceNum}</p>
    </div>`;
    }

    htmlContent += `
    <div class="action-section">
      <p style="margin-bottom: 20px; font-weight: 500;">To ensure uninterrupted service, please renew your subscription before the end date.</p>
      <a href="#" class="btn">Renew Subscription</a>
    </div>

    <p>If you have any questions or need assistance with your renewal, please don't hesitate to contact our support team. We're here to help!</p>

    <p>Best regards,<br>
    <strong>PayPilot Team</strong></p>

    <div class="footer">
      <p>This is an automated reminder from PayPilot. Please do not reply to this email.</p>
      <p>© ${new Date().getFullYear()} PayPilot. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`;

    return htmlContent;
  };

  // Helper function to create user-friendly download link
  const createMaskedDownloadLink = (url: string, invoiceNumber: string): string => {
    // Return HTML directly instead of using special markers
    return `<div style="margin-top: 20px; padding: 12px; background-color: #f0f9ff; border-left: 4px solid #2563eb; border-radius: 4px;">
      <span style="font-size: 16px;">📄</span>
      <a href="${url}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: none; font-weight: 600; font-size: 15px; margin-left: 8px;">
        Download Invoice PDF (${invoiceNumber})
      </a>
    </div>`;
  };

  // Helper function to strip HTML tags and convert to plain text
  const stripHtmlTags = (html: string): string => {
    // Create a temporary div element to parse HTML
    const temp = document.createElement('div');
    temp.innerHTML = html;

    // Get text content (this automatically strips HTML tags)
    let text = temp.textContent || temp.innerText || '';

    // Clean up extra whitespace
    text = text.replace(/\s+/g, ' ').trim();

    // Preserve line breaks by replacing <br> and </p> with newlines before stripping
    html = html.replace(/<br\s*\/?>/gi, '\n');
    html = html.replace(/<\/p>/gi, '\n\n');
    html = html.replace(/<\/div>/gi, '\n');
    html = html.replace(/<\/li>/gi, '\n');

    temp.innerHTML = html;
    text = temp.textContent || temp.innerText || '';

    // Clean up excessive newlines
    text = text.replace(/\n{3,}/g, '\n\n');

    return text.trim();
  };

  const processTemplate = (template: string) => {
    const invoiceNumber = getInvoiceNumber();

    // Get project/client name - handle different data structures
    const projectName = subscription?.client_name ||
                       subscription?.project?.display_name ||
                       (subscription as any)?.client?.display_name ||
                       'Project';

    // Format currency properly - use the same approach as invoice emails
    const formatPrice = () => {
      if (subscription?.plan_tier) {
        const { price, currency } = getPlanTierPriceAndCurrency({
          price_usd: subscription.plan_tier.price_usd || 0,
          price_inr: subscription.plan_tier.price_inr || 0,
          currency: subscription.plan_tier.currency
        });
        return formatCurrency(price, currency);
      }
      return '$0.00';
    };

    const variables = {
      // New variable names (preferred)
      ConsultantName: projectName,
      ProjectName: projectName,
      PlanName: subscription?.plan_tier?.name || 'Plan',
      BillingPeriod: (subscription?.plan_tier?.billing_period || 'monthly').charAt(0).toUpperCase() + (subscription?.plan_tier?.billing_period || 'monthly').slice(1),
      Amount: formatPrice(),
      InvoiceAmount: formatPrice(),
      InvoiceNumber: invoiceNumber,
      StartDate: subscription?.start_date ? new Date(subscription.start_date).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      }) : 'N/A',
      EndDate: subscription?.end_date ? new Date(subscription.end_date).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      }) : 'N/A',
      DueDate: subscription?.end_date ? new Date(subscription.end_date).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      }) : 'N/A',
      DaysRemaining: Math.abs(subscription?.days_remaining || 0).toString(),
      DaysOverdue: Math.abs(subscription?.days_remaining || 0).toString(),
      Status: subscription?.status ? subscription.status.charAt(0).toUpperCase() + subscription.status.slice(1) : 'N/A',
      CurrentDate: new Date().toLocaleDateString(),
      Period: `${subscription?.start_date ? new Date(subscription.start_date).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      }) : 'N/A'} - ${subscription?.end_date ? new Date(subscription.end_date).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      }) : 'N/A'}`,
      Reason: 'payment overdue',
      // Legacy support for old variable names
      PROJECT_NAME: projectName,
      PLAN_NAME: subscription?.plan_tier?.name || 'Plan',
      BILLING_PERIOD: (subscription?.plan_tier?.billing_period || 'monthly').charAt(0).toUpperCase() + (subscription?.plan_tier?.billing_period || 'monthly').slice(1),
      PRICE: formatPrice(),
      START_DATE: subscription?.start_date ? new Date(subscription.start_date).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      }) : 'N/A',
      END_DATE: subscription?.end_date ? new Date(subscription.end_date).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      }) : 'N/A',
      DAYS_REMAINING: Math.abs(subscription?.days_remaining || 0).toString(),
      STATUS: subscription?.status ? subscription.status.charAt(0).toUpperCase() + subscription.status.slice(1) : 'N/A',
      CURRENT_DATE: new Date().getFullYear().toString(),
      URGENCY: subscription?.days_remaining <= 3 ? 'URGENT' : subscription?.days_remaining <= 7 ? 'IMPORTANT' : 'NORMAL',
      AMOUNT: formatPrice(),
      DUE_DATE: subscription?.end_date ? new Date(subscription.end_date).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      }) : 'N/A',
      INVOICE_NUMBER: invoiceNumber
    };

    // Preserve HTML formatting - don't strip HTML tags for professional styling
    let processed = template;

    // Replace variables while preserving HTML structure
    Object.entries(variables).forEach(([key, value]) => {
      processed = processed.replace(new RegExp(`{{${key}}}`, 'g'), value);
    });

    return processed;
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    setEmailData(prev => ({
      ...prev,
      attachments: [...prev.attachments, ...files]
    }));
  };

  const removeAttachment = (index: number) => {
    setEmailData(prev => ({
      ...prev,
      attachments: prev.attachments.filter((_, i) => i !== index)
    }));
  };

  const handleSend = async () => {
    try {
      setSending(true);
      setError(null);

      // Validate required fields
      if (!emailData.to.trim()) {
        throw new Error('Recipient email is required');
      }
      if (!emailData.subject.trim()) {
        throw new Error('Subject is required');
      }
      if (!emailData.message.trim()) {
        throw new Error('Message is required');
      }

      await onSend(emailData);
      // Do not auto-close; show success banner and let user close manually
      setError(null);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send email');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-2 md:p-4 m-0">
      <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-3 md:px-6 py-3 md:py-4 flex justify-between items-center">
          <div className="flex items-center space-x-2 md:space-x-3">
            <div className="p-1.5 md:p-2 bg-blue-100 rounded-lg">
              <Mail className="h-4 w-4 md:h-5 md:w-5 text-blue-600" />
            </div>
            <div>
              <h3 className="text-base md:text-lg font-semibold text-gray-900">Send Subscription Reminder</h3>
              <p className="text-xs md:text-sm text-gray-600">
                {subscription?.project?.display_name} - {subscription?.plan_tier?.name}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 md:p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="h-4 w-4 md:h-5 md:w-5" />
          </button>
        </div>

        <div className="p-3 md:p-6 space-y-4 md:space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 md:p-4">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="h-5 w-5 text-red-600" />
                <span className="text-red-800">{error}</span>
          {sent && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 md:p-4">
              <div className="flex items-center space-x-2">
                <CheckCircle className="h-5 w-5 text-green-600" />
                <span className="text-green-800">Email sent successfully. You may close this dialog.</span>
              </div>
            </div>
          )}

              </div>
            </div>
          )}

          {/* Recipient (Pre-filled, non-editable) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <User className="inline h-4 w-4 mr-1" />
              To *
            </label>
            <input
              type="email"
              required
              value={emailData.to}
              readOnly
              className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700 cursor-not-allowed"
              placeholder="recipient@example.com"
            />
          </div>

          {/* CC */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Users className="inline h-4 w-4 mr-1" />
              CC (Optional)
            </label>
            <input
              type="email"
              value={emailData.cc}
              onChange={(e) => setEmailData(prev => ({ ...prev, cc: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="cc@example.com (separate multiple emails with commas)"
            />
          </div>

          {/* Subject */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <MessageSquare className="inline h-4 w-4 mr-1" />
              Subject *
            </label>
            <input
              type="text"
              required
              value={emailData.subject}
              onChange={(e) => setEmailData(prev => ({ ...prev, subject: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Enter email subject"
            />
          </div>

          {/* Message */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Message *
            </label>
            <p className="text-sm text-blue-600 mb-2 font-medium">
              ℹ️ Email content is editable. Modify as needed before sending.
            </p>
            <textarea
              required
              value={emailData.message}
              onChange={(e) => setEmailData(prev => ({ ...prev, message: e.target.value }))}
              rows={12}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
              placeholder="Enter your message (plain text)"
            />
          </div>

          {/* Attachments */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Paperclip className="inline h-4 w-4 mr-1" />
              Attachments (Optional)
            </label>

            <div className="space-y-3">
              <div className="flex items-center space-x-3">
                <input
                  type="file"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                  id="file-upload"
                />
                <label
                  htmlFor="file-upload"
                  className="cursor-pointer bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-lg border border-gray-300 flex items-center space-x-2 transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  <span>Choose Files</span>
                </label>
              </div>

              {emailData.attachments.length > 0 && (
                <div className="space-y-2">
                  {emailData.attachments.map((file, index) => (
                    <div key={index} className="flex items-center justify-between bg-gray-50 p-2 rounded border">
                      <span className="text-sm text-gray-700">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => removeAttachment(index)}
                        className="text-red-600 hover:text-red-800 p-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end space-x-3 pt-4 border-t">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={sending || !emailData.to.trim() || !emailData.subject.trim() || !emailData.message.trim()}
              className={`px-6 py-2 rounded-lg transition-colors flex items-center space-x-2 ${
                sending || !emailData.to.trim() || !emailData.subject.trim() || !emailData.message.trim()
                  ? 'bg-gray-400 text-white cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              <Send className={`h-4 w-4 ${sending ? 'animate-pulse' : ''}`} />
              <span>{sending ? 'Sending...' : 'Send Email'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
