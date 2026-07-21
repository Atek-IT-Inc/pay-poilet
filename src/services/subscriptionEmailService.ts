import { supabase } from '../lib/supabase';
import { BrowserSMTPService } from './browserSMTPService';
import { SubscriptionWithDetails } from '../types/database';
import { getPlanTierPriceAndCurrency } from '../context/CurrencyContext';
import { formatCurrency } from '../utils/dateFormatting';

export interface ReminderEmailData {
  subscription: SubscriptionWithDetails;
  customMessage?: string;
  urgencyLevel?: 'normal' | 'urgent' | 'critical';
  pdfUrl?: string;
  invoiceNumber?: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  content: string;
  template_type: 'renewal_reminder' | 'invoice' | 'suspension' | 'welcome';
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const subscriptionEmailService = {
  /**
   * Send enhanced reminder email with custom content
   */
  async sendEnhancedReminderEmail({ subscription, emailData }: {
    subscription: any;
    emailData: {
      to: string;
      cc?: string;
      subject: string;
      message: string;
      attachments?: File[];
    };
  }): Promise<{ success: boolean; error?: string }> {
    try {
      // Get Super Admin SMTP configuration
      const { data: smtpConfig, error: configError } = await supabase
        .from('super_admin_smtp_config')
        .select('*')
        .eq('is_active', true)
        .single();

      if (configError || !smtpConfig) {
        throw new Error('Super Admin SMTP configuration not found. Please configure SMTP settings first.');
      }

      // Prepare email recipients
      const recipients = [emailData.to];
      if (emailData.cc) {
        recipients.push(...emailData.cc.split(',').map(email => email.trim()).filter(email => email));
      }

      // Send email using Super Admin SMTP configuration
      const emailResult = await BrowserSMTPService.sendEmail({
        to: recipients,
        subject: emailData.subject,
        html: emailData.message,
        smtpConfig: {
          username: smtpConfig.username,
          password: smtpConfig.app_password,
          host: smtpConfig.smtp_host,
          port: smtpConfig.smtp_port,
          secure: smtpConfig.use_tls
        },
        fromName: smtpConfig.from_name
      });

      if (!emailResult.success) {
        throw new Error(emailResult.error || 'Failed to send email');
      }

      // Log the reminder
      await this.logReminder({
        subscription_id: subscription.id,
        email_type: 'enhanced_renewal_reminder',
        recipient_email: emailData.to,
        subject: emailData.subject,
        content: emailData.message,
        urgency_level: this.determineUrgencyLevel(subscription.days_remaining || 0),
        sent_via: 'super_admin_enhanced'
      });

      return { success: true };
    } catch (error) {
      console.error('Error sending enhanced reminder email:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  },

  /**
   * Determine urgency level based on days remaining
   */
  determineUrgencyLevel(daysRemaining: number): 'normal' | 'urgent' | 'critical' {
    if (daysRemaining < 0) {
      return 'critical'; // Overdue
    } else if (daysRemaining <= 3) {
      return 'critical';
    } else if (daysRemaining <= 7) {
      return 'urgent';
    }
    return 'normal';
  },
  /**
   * Send subscription renewal reminder email
   */
  async sendRenewalReminder(data: ReminderEmailData): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const { subscription, customMessage, urgencyLevel = 'normal', pdfUrl, invoiceNumber } = data;

      // Get email template for renewal reminders
      const template = await this.getEmailTemplate('renewal_reminder');
      if (!template) {
        throw new Error('Renewal reminder email template not found');
      }

      // Get project email configuration
      const projectEmail = subscription.client?.company_email;
      if (!projectEmail) {
        throw new Error('Project email not configured');
      }

      // Generate email content with PDF data
      const emailContent = this.generateRenewalReminderContent(
        subscription,
        template,
        customMessage,
        urgencyLevel,
        { pdfUrl, invoiceNumber }
      );

      // Send email using browser SMTP service with Super Admin SMTP config
      const result = await BrowserSMTPService.sendEmailWithoutPDF({
        to: projectEmail,
        subject: emailContent.subject,
        message: emailContent.html,
        projectId: subscription.project_id,
        // Use Super Admin SMTP for subscription reminders (same as invoice emails)
        fromEmail: undefined, // Will use Super Admin SMTP config
        fromName: 'PayPilot Team'
      });

      // Log the reminder
      if (result.success) {
        await this.logReminderSent(subscription.id, projectEmail, 'renewal_reminder');
      }

      return result;
    } catch (error) {
      console.error('Error sending renewal reminder:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to send renewal reminder'
      };
    }
  },

  /**
   * Generate renewal reminder email content
   */
  generateRenewalReminderContent(
    subscription: SubscriptionWithDetails,
    template: EmailTemplate,
    customMessage?: string,
    urgencyLevel: string = 'normal',
    data?: { pdfUrl?: string; invoiceNumber?: string }
  ): { subject: string; html: string; text: string } {
    const daysRemaining = subscription.days_remaining || 0;
    const isOverdue = daysRemaining < 0;
    const urgencyText = isOverdue ? 'OVERDUE' : urgencyLevel === 'critical' ? 'URGENT' : urgencyLevel === 'urgent' ? 'IMPORTANT' : '';

    // Format currency properly - use the same approach as invoice emails
    const formatPrice = () => {
      if (subscription.plan_tier) {
        const { price, currency } = getPlanTierPriceAndCurrency({
          price_usd: subscription.plan_tier.price_usd || 0,
          price_inr: subscription.plan_tier.price_inr || 0,
          currency: subscription.plan_tier.currency
        });
        console.log('🔍 [generateRenewalReminderContent] Formatted price:', formatCurrency(price, currency));
        return formatCurrency(price, currency);
      }
      return '$0.00';
    };

    // Get project/client name - use the same pattern as invoice emails
    // The subscription service adds client_name from client.display_name
    const projectName = subscription.client_name ||
                       (subscription as any).client?.display_name ||
                       'Unknown Project';

    console.log('🔍 [generateRenewalReminderContent] Project name:', projectName);
    console.log('🔍 [generateRenewalReminderContent] Plan tier:', subscription.plan_tier);

    // Replace placeholders in template subject
    let subject = template.subject
      .replace(/{{PROJECT_NAME}}/g, projectName)
      .replace(/{{ConsultantName}}/g, projectName)
      .replace(/{{ProjectName}}/g, projectName)
      .replace(/{{DAYS_REMAINING}}/g, Math.abs(daysRemaining).toString())
      .replace(/{{URGENCY}}/g, urgencyText)
      .replace(/{{PLAN_NAME}}/g, subscription.plan_tier?.name || 'Unknown Plan');

    // Format dates properly
    const formatDate = (dateStr: string) => {
      return new Date(dateStr).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      });
    };

    // Format period like invoice emails
    const period = `${formatDate(subscription.start_date)} - ${formatDate(subscription.end_date)}`;

    // Replace placeholders in template content - include ALL variables used in invoice emails
    let content = template.content
      .replace(/{{PROJECT_NAME}}/g, projectName)
      .replace(/{{ConsultantName}}/g, projectName)
      .replace(/{{ProjectName}}/g, projectName)
      .replace(/{{PLAN_NAME}}/g, subscription.plan_tier?.name || 'Unknown Plan')
      .replace(/{{PlanName}}/g, subscription.plan_tier?.name || 'Unknown Plan')
      .replace(/{{START_DATE}}/g, formatDate(subscription.start_date))
      .replace(/{{END_DATE}}/g, formatDate(subscription.end_date))
      .replace(/{{DueDate}}/g, formatDate(subscription.end_date))
      .replace(/{{Period}}/g, period)
      .replace(/{{DAYS_REMAINING}}/g, Math.abs(daysRemaining).toString())
      .replace(/{{STATUS}}/g, subscription.status.charAt(0).toUpperCase() + subscription.status.slice(1))
      .replace(/{{BILLING_PERIOD}}/g, (subscription.plan_tier?.billing_period || 'monthly').charAt(0).toUpperCase() + (subscription.plan_tier?.billing_period || 'monthly').slice(1))
      .replace(/{{PRICE}}/g, formatPrice())
      .replace(/{{Amount}}/g, formatPrice())
      .replace(/{{InvoiceAmount}}/g, formatPrice())
      .replace(/{{CURRENT_DATE}}/g, new Date().getFullYear().toString())
      .replace(/{{PDF_URL}}/g, data?.pdfUrl || '#')
      .replace(/{{INVOICE_NUMBER}}/g, data?.invoiceNumber || 'N/A')
      .replace(/{{InvoiceNumber}}/g, data?.invoiceNumber || 'N/A');

    // Add professional PDF download link if available
    const pdfDownloadLink = data?.pdfUrl ?
      `<div style="margin: 20px 0; padding: 15px; background-color: #f8f9fa; border: 1px solid #dee2e6; border-radius: 8px; text-align: center;">
         <p style="margin: 0 0 10px 0; font-weight: 600; color: #495057;">📄 Invoice PDF Available</p>
         <a href="${data.pdfUrl}" target="_blank" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: 500;">Download Invoice PDF</a>
         <p style="margin: 10px 0 0 0; font-size: 12px; color: #6c757d;">Invoice Number: ${data.invoiceNumber || 'N/A'}</p>
       </div>` : '';

    content = content.replace(/{{PDF_DOWNLOAD_LINK}}/g, pdfDownloadLink);

    // Add custom message with professional styling if provided
    if (customMessage) {
      const customMessageHtml = `<div class="custom-message">
        <p style="margin: 0; font-style: italic; color: #495057;">${customMessage}</p>
      </div>`;
      content = content.replace(/{{CUSTOM_MESSAGE}}/g, customMessageHtml);
    } else {
      content = content.replace(/{{CUSTOM_MESSAGE}}/g, '');
    }

    // Add urgency banner for overdue or critical reminders
    if (isOverdue || urgencyLevel === 'critical') {
      const urgencyBanner = `<div class="urgency-banner urgent">
        <h3 style="margin: 0; font-size: 16px;">⚠️ ${isOverdue ? 'OVERDUE SUBSCRIPTION' : 'URGENT RENEWAL REQUIRED'}</h3>
        <p style="margin: 5px 0 0 0; font-size: 14px;">Immediate action required to avoid service interruption</p>
      </div>`;

      // Insert urgency banner after the greeting
      content = content.replace(
        /<p>Dear {{PROJECT_NAME}} Team,<\/p>/g,
        `<p>Dear ${subscription.client_name} Team,</p>${urgencyBanner}`
      );
    }

    // Generate plain text version
    const textContent = content
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

    return {
      subject,
      html: content,
      text: textContent
    };
  },

  /**
   * Get email template by type
   */
  async getEmailTemplate(templateType: string): Promise<EmailTemplate | null> {
    try {
      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .eq('template_type', templateType)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No template found, return default
          return this.getDefaultTemplate(templateType);
        }
        throw error;
      }

      return data;
    } catch (error) {
      console.error('Error fetching email template:', error);
      return this.getDefaultTemplate(templateType);
    }
  },

  /**
   * Get default email template if none exists in database
   */
  getDefaultTemplate(templateType: string): EmailTemplate {
    const templates = {
      renewal_reminder: {
        id: 'default-renewal',
        name: 'Default Renewal Reminder',
        subject: '{{URGENCY}} Subscription Renewal - {{PROJECT_NAME}}',
        content: `<!DOCTYPE html>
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
    .urgency-banner { background-color: #fff3cd; border: 1px solid #ffeaa7; border-radius: 5px; padding: 15px; margin: 20px 0; text-align: center; }
    .urgency-banner.urgent { background-color: #f8d7da; border-color: #f5c6cb; color: #721c24; }
    .details-box { background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #007bff; }
    .details-box h3 { margin-top: 0; color: #007bff; font-size: 18px; }
    .details-list { list-style: none; padding: 0; margin: 0; }
    .details-list li { padding: 8px 0; border-bottom: 1px solid #e9ecef; display: flex; justify-content: space-between; }
    .details-list li:last-child { border-bottom: none; }
    .details-list strong { color: #495057; }
    .custom-message { background-color: #e7f3ff; padding: 15px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #0d6efd; }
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

    <p>Dear {{PROJECT_NAME}} Team,</p>

    <p>This is a friendly reminder that your PayPilot subscription is approaching its renewal date. To ensure uninterrupted access to your account and avoid service suspension, please renew your subscription before the expiry date.</p>

    <div class="details-box">
      <h3>📋 Subscription Details</h3>
      <ul class="details-list">
        <li><strong>Plan:</strong> <span>{{PLAN_NAME}}</span></li>
        <li><strong>Billing Period:</strong> <span>{{BILLING_PERIOD}}</span></li>
        <li><strong>Price:</strong> <span>{{PRICE}}</span></li>
        <li><strong>Start Date:</strong> <span>{{START_DATE}}</span></li>
        <li><strong>End Date:</strong> <span>{{END_DATE}}</span></li>
        <li><strong>Days Remaining:</strong> <span>{{DAYS_REMAINING}}</span></li>
        <li><strong>Status:</strong> <span>{{STATUS}}</span></li>
      </ul>
    </div>

    {{CUSTOM_MESSAGE}}

    {{PDF_DOWNLOAD_LINK}}

    <div class="action-section">
      <p style="margin-bottom: 20px; font-weight: 500;">To ensure uninterrupted service, please renew your subscription before the end date.</p>
      <a href="#" class="btn">Renew Subscription</a>
    </div>

    <p>If you have any questions or need assistance with your renewal, please don't hesitate to contact our support team. We're here to help!</p>

    <p>Best regards,<br>
    <strong>PayPilot Team</strong></p>

    <div class="footer">
      <p>This is an automated reminder from PayPilot. Please do not reply to this email.</p>
      <p>© {{CURRENT_DATE}} PayPilot. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`,
        template_type: 'renewal_reminder' as const,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    };

    return templates[templateType as keyof typeof templates] || templates.renewal_reminder;
  },

  /**
   * Log reminder email sent
   */
  async logReminderSent(subscriptionId: string, emailTo: string, reminderType: string): Promise<void> {
    try {
      await supabase
        .from('reminder_logs')
        .insert([{
          subscription_id: subscriptionId,
          kind: reminderType,
          email_to: emailTo,
          sent_at: new Date().toISOString(),
          delivery_status: 'sent'
        }]);
    } catch (error) {
      console.error('Error logging reminder:', error);
      // Don't throw error here as the email was sent successfully
    }
  },

  /**
   * Format currency with proper locale support
   */
  formatCurrency(amount: number, currency: string = 'USD'): string {
    if (currency === 'INR') {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR'
      }).format(amount);
    } else {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD'
      }).format(amount);
    }
  },

  /**
   * Get reminder history for a subscription
   */
  async getReminderHistory(subscriptionId: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('reminder_logs')
        .select('*')
        .eq('subscription_id', subscriptionId)
        .order('sent_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching reminder history:', error);
      return [];
    }
  }
};
