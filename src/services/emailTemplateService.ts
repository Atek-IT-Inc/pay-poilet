import type { SubscriptionWithDetails, SubscriptionInvoiceWithDetails } from '../types/database';

export interface EmailTemplateData {
  subscription: SubscriptionWithDetails;
  daysRemaining: number;
  clientName: string;
  planName: string;
  userUsage: string;
  expiryDate: string;
  renewalUrl?: string;
  customMessage?: string;
}

export interface InvoiceEmailTemplateData {
  invoice: SubscriptionInvoiceWithDetails;
  subscription: SubscriptionWithDetails;
  clientName: string;
  invoiceDate: string;
  dueDate: string;
  formattedAmount: string;
  paymentUrl?: string;
  customMessage?: string;
  pdfUrl?: string; // PDF download URL for the invoice
}

export const emailTemplateService = {
  
  /**
   * Format date as MM/DD/YYYY (US format)
   */
  formatDateUS(date: Date | string): string {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    const month = (dateObj.getMonth() + 1).toString().padStart(2, '0');
    const day = dateObj.getDate().toString().padStart(2, '0');
    const year = dateObj.getFullYear();
    return `${month}/${day}/${year}`;
  },

  /**
   * Format currency amount
   */
  formatCurrency(amount: number, currency: 'USD' | 'INR'): string {
    const formatter = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2
    });
    return formatter.format(amount);
  },

  /**
   * Generate subscription renewal reminder email template
   */
  generateRenewalReminderTemplate(data: EmailTemplateData): string {
    const urgencyClass = data.daysRemaining <= 3 ? 'urgent' : data.daysRemaining <= 7 ? 'warning' : 'info';
    const urgencyColor = data.daysRemaining <= 3 ? '#dc3545' : data.daysRemaining <= 7 ? '#fd7e14' : '#0d6efd';
    
    const customMessageSection = data.customMessage 
      ? `<div style="background-color: #e7f3ff; padding: 15px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #0d6efd;"><p style="margin: 0; font-style: italic;">${data.customMessage}</p></div>`
      : '';

    const renewalSection = data.renewalUrl 
      ? `<p style="margin: 20px 0;"><a href="${data.renewalUrl}" style="background-color: ${urgencyColor}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">Renew Subscription</a></p>`
      : '<p style="margin: 20px 0; color: #666;">Please contact us to renew your subscription.</p>';

    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: ${urgencyColor}; color: white; padding: 20px; text-align: center;">
          <h1 style="margin: 0; font-size: 24px;">Subscription Renewal Reminder</h1>
          <p style="margin: 10px 0 0 0; font-size: 16px;">Your PayPilot subscription expires soon</p>
        </div>
        
        <div style="padding: 30px;">
          <p>Dear ${data.clientName} Team,</p>
          
          <div style="background-color: #fff3cd; border: 1px solid #ffeaa7; border-radius: 5px; padding: 15px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #856404;">⏰ Subscription Expiring in ${data.daysRemaining} Day${data.daysRemaining !== 1 ? 's' : ''}</h3>
            <p style="margin-bottom: 0; color: #856404;">Your subscription will expire on <strong>${data.expiryDate}</strong></p>
          </div>
          
          <p>This is a friendly reminder that your PayPilot subscription is approaching its expiration date. To ensure uninterrupted access to your account and avoid service suspension, please renew your subscription before the expiry date.</p>
          
          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #333;">Current Subscription Details</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <tr><td style="padding: 5px 0; font-weight: bold;">Plan:</td><td style="padding: 5px 0;">${data.planName}</td></tr>
              <tr><td style="padding: 5px 0; font-weight: bold;">Current Usage:</td><td style="padding: 5px 0;">${data.userUsage}</td></tr>
              <tr><td style="padding: 5px 0; font-weight: bold;">Expires:</td><td style="padding: 5px 0; color: ${urgencyColor}; font-weight: bold;">${data.expiryDate}</td></tr>
            </table>
          </div>
          
          ${customMessageSection}
          
          <h3 style="color: #333;">What happens if I don't renew?</h3>
          <ul style="color: #666; line-height: 1.6;">
            <li>Your account will be suspended after the expiration date</li>
            <li>Users will lose access to the PayPilot system</li>
            <li>Data will be preserved for 30 days after suspension</li>
            <li>You can reactivate anytime by renewing your subscription</li>
          </ul>
          
          ${renewalSection}
          
          <p style="color: #666; font-size: 14px; margin-top: 30px;">
            If you have any questions about your subscription or need assistance with renewal, 
            please don't hesitate to contact our support team.
          </p>
          
          <p>Thank you for choosing PayPilot!</p>
          
          <p>Best regards,<br>The PayPilot Team</p>
        </div>
        
        <div style="background-color: #f8f9fa; padding: 20px; text-align: center; border-top: 1px solid #dee2e6;">
          <p style="margin: 0; font-size: 12px; color: #6c757d;">
            This is an automated reminder. Please do not reply to this email.<br>
            PayPilot - Streamlining your business operations
          </p>
        </div>
      </div>
    `;
  },

  /**
   * Generate subscription invoice email template
   */
  generateInvoiceTemplate(data: InvoiceEmailTemplateData): string {
    const tierSnapshot = data.invoice.tier_snapshot as any;
    
    const paymentSection = data.paymentUrl
      ? `<p style="margin: 20px 0;"><a href="${data.paymentUrl}" style="background-color: #28a745; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">Pay Invoice</a></p>`
      : '<p style="margin: 20px 0; color: #666;">Please contact us for payment instructions.</p>';

    const pdfDownloadSection = data.pdfUrl
      ? `<div style="margin-top: 20px; padding: 12px; background-color: #f0f9ff; border-left: 4px solid #2563eb; border-radius: 4px;">
           <span style="font-size: 16px;">📄</span>
           <a href="${data.pdfUrl}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: none; font-weight: 600; font-size: 15px; margin-left: 8px;">
             Download Invoice PDF (${data.invoice.invoice_number})
           </a>
         </div>`
      : '';

    const customMessageSection = data.customMessage
      ? `<div style="background-color: #e7f3ff; padding: 15px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #0d6efd;"><p style="margin: 0; font-style: italic;">${data.customMessage}</p></div>`
      : '';

    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #0d6efd; color: white; padding: 20px; text-align: center;">
          <h1 style="margin: 0; font-size: 24px;">Subscription Invoice</h1>
          <p style="margin: 10px 0 0 0; font-size: 16px;">Invoice ${data.invoice.invoice_no}</p>
        </div>
        
        <div style="padding: 30px;">
          <p>Dear ${data.clientName} Team,</p>
          
          <p>Please find your subscription invoice details below:</p>
          
          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #333;">Invoice Details</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <tr><td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #dee2e6;">Invoice Number:</td><td style="padding: 8px 0; border-bottom: 1px solid #dee2e6;">${data.invoice.invoice_no}</td></tr>
              <tr><td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #dee2e6;">Invoice Date:</td><td style="padding: 8px 0; border-bottom: 1px solid #dee2e6;">${data.invoiceDate}</td></tr>
              <tr><td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #dee2e6;">Due Date:</td><td style="padding: 8px 0; border-bottom: 1px solid #dee2e6; color: #dc3545; font-weight: bold;">${data.dueDate}</td></tr>
              <tr><td style="padding: 8px 0; font-weight: bold;">Amount Due:</td><td style="padding: 8px 0; font-size: 20px; color: #28a745; font-weight: bold;">${data.formattedAmount}</td></tr>
            </table>
          </div>
          
          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #333;">Subscription Details</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <tr><td style="padding: 5px 0; font-weight: bold;">Plan:</td><td style="padding: 5px 0;">${tierSnapshot?.tier_name || 'N/A'}</td></tr>
              <tr><td style="padding: 5px 0; font-weight: bold;">User Limit:</td><td style="padding: 5px 0;">${tierSnapshot?.max_users || 'N/A'} users</td></tr>
              <tr><td style="padding: 5px 0; font-weight: bold;">Current Usage:</td><td style="padding: 5px 0;">${data.invoice.user_count_snapshot} users</td></tr>
              <tr><td style="padding: 5px 0; font-weight: bold;">Currency:</td><td style="padding: 5px 0;">${data.invoice.currency}</td></tr>
              <tr><td style="padding: 5px 0; font-weight: bold;">Billing Period:</td><td style="padding: 5px 0;">Monthly</td></tr>
            </table>
          </div>
          
          ${customMessageSection}

          ${pdfDownloadSection}

          <div style="background-color: #fff3cd; border: 1px solid #ffeaa7; border-radius: 5px; padding: 15px; margin: 20px 0;">
            <h4 style="margin-top: 0; color: #856404;">⚠️ Important Payment Information</h4>
            <p style="margin-bottom: 0; color: #856404;">
              Please ensure payment is made by the due date to avoid service interruption.
              If payment is not received by <strong>${data.dueDate}</strong>, access to the system may be suspended.
            </p>
          </div>

          ${paymentSection}
          
          <h3 style="color: #333;">Payment Terms</h3>
          <ul style="color: #666; line-height: 1.6;">
            <li>Payment is due within 30 days of invoice date</li>
            <li>Late payments may result in service suspension</li>
            <li>Suspended accounts will be reactivated upon payment</li>
            <li>Contact us if you need to discuss payment arrangements</li>
          </ul>
          
          <p style="color: #666; font-size: 14px; margin-top: 30px;">
            If you have any questions about this invoice or need assistance with payment, 
            please contact our billing team at billing@paypilot.com.
          </p>
          
          <p>Thank you for your business!</p>
          
          <p>Best regards,<br>The PayPilot Billing Team</p>
        </div>
        
        <div style="background-color: #f8f9fa; padding: 20px; text-align: center; border-top: 1px solid #dee2e6;">
          <p style="margin: 0; font-size: 12px; color: #6c757d;">
            This is an automated invoice. Please do not reply to this email.<br>
            PayPilot - Streamlining your business operations
          </p>
        </div>
      </div>
    `;
  },

  /**
   * Generate suspension notification email template
   */
  generateSuspensionNotificationTemplate(data: EmailTemplateData): string {
    const reactivationSection = data.renewalUrl 
      ? `<p style="margin: 20px 0;"><a href="${data.renewalUrl}" style="background-color: #dc3545; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">Reactivate Subscription</a></p>`
      : '<p style="margin: 20px 0; color: #666;">Please contact us to reactivate your subscription.</p>';

    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #dc3545; color: white; padding: 20px; text-align: center;">
          <h1 style="margin: 0; font-size: 24px;">⚠️ Subscription Suspended</h1>
          <p style="margin: 10px 0 0 0; font-size: 16px;">Your PayPilot account has been suspended</p>
        </div>
        
        <div style="padding: 30px;">
          <p>Dear ${data.clientName} Team,</p>
          
          <div style="background-color: #f8d7da; border: 1px solid #f5c6cb; border-radius: 5px; padding: 15px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #721c24;">Account Suspended</h3>
            <p style="margin-bottom: 0; color: #721c24;">
              Your subscription expired on <strong>${data.expiryDate}</strong> and your account has been suspended due to non-payment.
            </p>
          </div>
          
          <p>Your PayPilot subscription has been suspended because payment was not received by the expiration date. This means:</p>
          
          <ul style="color: #666; line-height: 1.6;">
            <li><strong>All users have lost access</strong> to the PayPilot system</li>
            <li><strong>Data is preserved</strong> for 30 days from suspension date</li>
            <li><strong>No new operations</strong> can be performed</li>
            <li><strong>Existing data remains safe</strong> and will be restored upon reactivation</li>
          </ul>
          
          <div style="background-color: #d1ecf1; border: 1px solid #bee5eb; border-radius: 5px; padding: 15px; margin: 20px 0;">
            <h4 style="margin-top: 0; color: #0c5460;">💡 How to Reactivate</h4>
            <p style="margin-bottom: 0; color: #0c5460;">
              Simply renew your subscription and your account will be reactivated immediately. 
              All your data and settings will be restored exactly as they were.
            </p>
          </div>
          
          ${reactivationSection}
          
          <p style="color: #666; font-size: 14px; margin-top: 30px;">
            <strong>Data Retention Policy:</strong> Your data will be preserved for 30 days from the suspension date. 
            After this period, data may be permanently deleted. Please reactivate your subscription before then to avoid data loss.
          </p>
          
          <p>If you have any questions or need assistance, please contact our support team immediately.</p>
          
          <p>Best regards,<br>The PayPilot Team</p>
        </div>
        
        <div style="background-color: #f8f9fa; padding: 20px; text-align: center; border-top: 1px solid #dee2e6;">
          <p style="margin: 0; font-size: 12px; color: #6c757d;">
            This is an automated notification. Please contact support if you need assistance.<br>
            PayPilot - Streamlining your business operations
          </p>
        </div>
      </div>
    `;
  }
};
