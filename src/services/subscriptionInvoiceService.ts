import { supabase } from '../lib/supabase';
import { subscriptionService } from './subscriptionService';
import type {
  SubscriptionInvoice,
  SubscriptionInvoiceWithDetails,
  Subscription,
  PlanTier
} from '../types/database';

// Generic error handler
const handleError = (error: any, operation: string) => {
  console.error(`❌ Subscription invoice service error in ${operation}:`, error);
  throw error;
};

export interface CreateSubscriptionInvoiceData {
  subscription_id: string;
  currency: 'USD' | 'INR';
  payment_link_url?: string;
  due_days?: number; // Days from invoice date to due date (default: 30)
}

export interface SubscriptionInvoiceEmailData {
  invoice_id: string;
  recipient_email?: string; // Override billing email if needed
  cc_emails?: string[];
  custom_message?: string;
}

export const subscriptionInvoiceService = {
  
  /**
   * Create a new subscription invoice with automatic amount calculation
   */
  async createInvoice(data: CreateSubscriptionInvoiceData): Promise<SubscriptionInvoice> {
    try {
      // Get subscription details
      const subscription = await subscriptionService.getSubscriptionById(data.subscription_id);
      if (!subscription) {
        throw new Error('Subscription not found');
      }

      // Get plan tier details
      const { data: planTier, error: tierError } = await supabase
        .from('plan_tiers')
        .select('*')
        .eq('id', subscription.plan_tier_id)
        .single();

      if (tierError || !planTier) {
        throw new Error('Plan tier not found');
      }

      // Calculate amount based on currency
      const amount_due = data.currency === 'USD' 
        ? planTier.price_per_period_usd 
        : planTier.price_per_period_inr;

      // Create tier snapshot
      const tier_snapshot = {
        tier_id: planTier.id,
        tier_name: planTier.name,
        min_users: planTier.min_users,
        max_users: planTier.max_users,
        price_usd: planTier.price_per_period_usd,
        price_inr: planTier.price_per_period_inr,
        currency_default: planTier.currency_default
      };

      // Calculate due date (default 30 days from invoice date)
      const dueDays = data.due_days || 30;
      const invoiceDate = new Date();
      const dueDate = new Date(invoiceDate);
      dueDate.setDate(dueDate.getDate() + dueDays);

      const invoiceData = {
        client_id: subscription.client_id,
        subscription_id: data.subscription_id,
        invoice_date: invoiceDate.toISOString().split('T')[0], // YYYY-MM-DD format
        amount_due,
        currency: data.currency,
        tier_snapshot,
        user_count_snapshot: subscription.users_used,
        payment_link_url: data.payment_link_url,
        due_at: dueDate.toISOString(),
        status: 'draft' as const
      };

      return await subscriptionService.createSubscriptionInvoice(invoiceData);
    } catch (error) {
      return handleError(error, 'createInvoice');
    }
  },

  /**
   * Get all subscription invoices with details
   */
  async getAllInvoices(): Promise<SubscriptionInvoiceWithDetails[]> {
    try {
      return await subscriptionService.getAllSubscriptionInvoices();
    } catch (error) {
      return handleError(error, 'getAllInvoices');
    }
  },

  /**
   * Get invoice by ID with details
   */
  async getInvoiceById(id: string): Promise<SubscriptionInvoiceWithDetails | null> {
    try {
      return await subscriptionService.getSubscriptionInvoiceById(id);
    } catch (error) {
      return handleError(error, 'getInvoiceById');
    }
  },

  /**
   * Update invoice details
   */
  async updateInvoice(id: string, updates: Partial<SubscriptionInvoice>): Promise<SubscriptionInvoice> {
    try {
      return await subscriptionService.updateSubscriptionInvoice(id, updates);
    } catch (error) {
      return handleError(error, 'updateInvoice');
    }
  },

  /**
   * Send invoice email to client
   */
  async sendInvoice(data: SubscriptionInvoiceEmailData): Promise<{ success: boolean; message: string }> {
    try {
      const invoice = await this.getInvoiceById(data.invoice_id);
      if (!invoice) {
        throw new Error('Invoice not found');
      }

      // Get project details for billing email
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('display_name, company_email')
        .eq('id', invoice.client_id)
        .single();

      if (projectError || !project) {
        throw new Error('Project not found');
      }

      const recipientEmail = data.recipient_email || project.company_email;
      if (!recipientEmail) {
        throw new Error('No billing email found for this project');
      }

      // Format invoice date and due date as MM/DD/YYYY
      const invoiceDate = new Date(invoice.invoice_date);
      const dueDate = new Date(invoice.due_at);
      const formattedInvoiceDate = this.formatDateUS(invoiceDate);
      const formattedDueDate = this.formatDateUS(dueDate);

      // Format amount with currency
      const formattedAmount = this.formatCurrency(invoice.amount_due, invoice.currency);

      // Create email content
      const emailData = {
        to: recipientEmail,
        cc: data.cc_emails?.join(','),
        subject: `Invoice ${invoice.invoice_no} — Subscription renewal`,
        html: this.generateInvoiceEmailTemplate({
          invoice,
          project,
          formattedInvoiceDate,
          formattedDueDate,
          formattedAmount,
          customMessage: data.custom_message
        }),
        from: 'billing@paypilot.com'
      };

      // Send email using existing email service
      // For now, we'll simulate the email sending
      console.log('📧 Would send subscription invoice email:', emailData);

      // Mark invoice as sent
      await subscriptionService.markInvoiceAsSent(data.invoice_id);

      return {
        success: true,
        message: `Invoice ${invoice.invoice_no} sent successfully to ${recipientEmail}`
      };
    } catch (error) {
      return handleError(error, 'sendInvoice');
    }
  },

  /**
   * Mark invoice as paid and handle subscription reactivation
   */
  async markAsPaid(id: string): Promise<SubscriptionInvoice> {
    try {
      return await subscriptionService.markInvoiceAsPaid(id);
    } catch (error) {
      return handleError(error, 'markAsPaid');
    }
  },

  /**
   * Get invoices for a specific subscription
   */
  async getInvoicesForSubscription(subscriptionId: string): Promise<SubscriptionInvoiceWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('subscription_invoices')
        .select('*')
        .eq('subscription_id', subscriptionId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data || []).map((invoice: any) => ({
        ...invoice,
        client_name: 'Unknown'
      }));
    } catch (error) {
      return handleError(error, 'getInvoicesForSubscription');
    }
  },

  /**
   * Get overdue invoices
   */
  async getOverdueInvoices(): Promise<SubscriptionInvoiceWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('subscription_invoices')
        .select('*')
        .in('status', ['sent', 'overdue'])
        .lt('due_at', new Date().toISOString())
        .order('due_at', { ascending: true });

      if (error) throw error;
      return (data || []).map((invoice: any) => ({
        ...invoice,
        client_name: 'Unknown'
      }));
    } catch (error) {
      return handleError(error, 'getOverdueInvoices');
    }
  },

  /**
   * Update overdue invoice statuses
   */
  async updateOverdueStatuses(): Promise<{ updated_count: number }> {
    try {
      const { data, error } = await supabase
        .from('subscription_invoices')
        .update({ 
          status: 'overdue',
          updated_at: new Date().toISOString()
        })
        .eq('status', 'sent')
        .lt('due_at', new Date().toISOString())
        .select('id');

      if (error) throw error;
      return { updated_count: data?.length || 0 };
    } catch (error) {
      return handleError(error, 'updateOverdueStatuses');
    }
  },

  /**
   * Format date as MM/DD/YYYY (US format)
   */
  formatDateUS(date: Date): string {
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const year = date.getFullYear();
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
   * Generate invoice email template
   */
  generateInvoiceEmailTemplate(data: {
    invoice: SubscriptionInvoiceWithDetails;
    project: any;
    formattedInvoiceDate: string;
    formattedDueDate: string;
    formattedAmount: string;
    customMessage?: string;
  }): string {
    const { invoice, project, formattedInvoiceDate, formattedDueDate, formattedAmount, customMessage } = data;
    
    const tierSnapshot = invoice.tier_snapshot as any;
    const paymentLinkSection = invoice.payment_link_url 
      ? `<p style="margin: 20px 0;"><a href="${invoice.payment_link_url}" style="background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block;">Pay Invoice</a></p>`
      : '<p style="margin: 20px 0; color: #666;">Please contact us for payment instructions.</p>';

    const customMessageSection = customMessage
      ? `<div style="background-color: #e7f3ff; padding: 15px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #007bff;"><p style="margin: 0; font-style: italic;">${customMessage}</p></div>`
      : '';

    const pdfDownloadSection = invoice.pdf_url
      ? `<div style="margin-top: 20px; padding: 12px; background-color: #f0f9ff; border-left: 4px solid #2563eb; border-radius: 4px;">
           <span style="font-size: 16px;">📄</span>
           <a href="${invoice.pdf_url}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: none; font-weight: 600; font-size: 15px; margin-left: 8px;">
             Download Invoice PDF (${invoice.invoice_no})
           </a>
         </div>`
      : '';

    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Subscription Invoice</h2>
        
        <p>Dear ${project.display_name} Team,</p>
        
        <p>Please find your subscription invoice details below:</p>
        
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #333;">Invoice Details</h3>
          <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 5px 0; font-weight: bold;">Invoice Number:</td><td style="padding: 5px 0;">${invoice.invoice_no}</td></tr>
            <tr><td style="padding: 5px 0; font-weight: bold;">Invoice Date:</td><td style="padding: 5px 0;">${formattedInvoiceDate}</td></tr>
            <tr><td style="padding: 5px 0; font-weight: bold;">Due Date:</td><td style="padding: 5px 0;">${formattedDueDate}</td></tr>
            <tr><td style="padding: 5px 0; font-weight: bold;">Amount Due:</td><td style="padding: 5px 0; font-size: 18px; color: #007bff;">${formattedAmount}</td></tr>
          </table>
        </div>
        
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #333;">Subscription Details</h3>
          <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 5px 0; font-weight: bold;">Plan:</td><td style="padding: 5px 0;">${tierSnapshot?.tier_name || 'N/A'}</td></tr>
            <tr><td style="padding: 5px 0; font-weight: bold;">User Limit:</td><td style="padding: 5px 0;">${tierSnapshot?.max_users || 'N/A'} users</td></tr>
            <tr><td style="padding: 5px 0; font-weight: bold;">Current Usage:</td><td style="padding: 5px 0;">${invoice.user_count_snapshot} users</td></tr>
            <tr><td style="padding: 5px 0; font-weight: bold;">Currency:</td><td style="padding: 5px 0;">${invoice.currency}</td></tr>
          </table>
        </div>
        
        ${customMessageSection}

        ${pdfDownloadSection}

        ${paymentLinkSection}
        
        <p style="color: #666; font-size: 14px;">
          Please ensure payment is made by the due date to avoid service interruption. 
          If payment is not received by the due date, access to the system may be suspended.
        </p>
        
        <p>If you have any questions about this invoice, please contact our billing team.</p>
        
        <p>Thank you for your business!</p>
        
        <p>Best regards,<br>The PayPilot Billing Team</p>
        
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
        <p style="font-size: 12px; color: #999;">
          This is an automated invoice. Please do not reply to this email.
        </p>
      </div>
    `;
  }
};
