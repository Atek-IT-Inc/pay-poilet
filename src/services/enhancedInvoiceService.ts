import { supabase } from '../lib/supabase';
import { SubscriptionInvoice, DiscountCode, PlanTier, Subscription } from '../types/database';

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  tax_rate?: number;
  discount_percentage?: number;
}

export interface InvoiceCalculation {
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  line_items: InvoiceLineItem[];
}

export interface ProrationDetails {
  days_used: number;
  days_in_period: number;
  proration_percentage: number;
  prorated_amount: number;
}

export class EnhancedInvoiceService {

  // =====================================================
  // INVOICE CREATION AND MANAGEMENT
  // =====================================================

  /**
   * Create a comprehensive subscription invoice with advanced features
   */
  async createAdvancedInvoice(params: {
    subscription_id: string;
    invoice_type: 'subscription' | 'upgrade' | 'downgrade' | 'proration' | 'refund';
    billing_period_start: string;
    billing_period_end: string;
    currency: 'USD' | 'INR';
    discount_code?: string;
    tax_rate?: number;
    custom_line_items?: InvoiceLineItem[];
    notes?: string;
    due_days?: number;
  }): Promise<SubscriptionInvoice> {
    
    const {
      subscription_id,
      invoice_type,
      billing_period_start,
      billing_period_end,
      currency,
      discount_code,
      tax_rate = 0,
      custom_line_items = [],
      notes,
      due_days = 30
    } = params;

    // Get subscription and tier details
    const subscription = await this.getSubscriptionWithTier(subscription_id);
    if (!subscription) {
      throw new Error('Subscription not found');
    }

    // Generate invoice number
    const invoice_number = await this.generateInvoiceNumber();

    // Calculate exchange rate
    const exchange_rate = await this.getExchangeRate(currency);

    // Calculate invoice amounts
    const calculation = await this.calculateInvoiceAmounts({
      subscription,
      invoice_type,
      billing_period_start,
      billing_period_end,
      currency,
      discount_code,
      tax_rate,
      custom_line_items,
      exchange_rate
    });

    // Calculate due date
    const due_date = new Date();
    due_date.setDate(due_date.getDate() + due_days);

    // Create invoice
    const { data: invoice, error } = await supabase
      .from('subscription_invoices')
      .insert({
        subscription_id,
        invoice_number,
        invoice_type,
        amount_usd: calculation.subtotal,
        amount_inr: this.convertCurrency(calculation.subtotal, 'USD', 'INR', exchange_rate),
        currency,
        exchange_rate,
        subtotal: calculation.subtotal,
        discount_amount: calculation.discount_amount,
        tax_amount: calculation.tax_amount,
        tax_rate,
        total_amount: calculation.total_amount,
        status: 'draft',
        billing_period_start,
        billing_period_end,
        due_date: due_date.toISOString().split('T')[0],
        notes,
        tier_snapshot: subscription.plan_tier,
        client_snapshot: subscription.client,
        line_items: calculation.line_items,
        metadata: {
          created_via: 'enhanced_invoice_service',
          discount_code_used: discount_code,
          exchange_rate_at_creation: exchange_rate
        }
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to create invoice: ${error.message}`);
    }

    return invoice;
  }

  /**
   * Calculate prorated billing for tier changes
   */
  async calculateProration(params: {
    subscription_id: string;
    old_tier_id: string;
    new_tier_id: string;
    change_date: string;
    currency: 'USD' | 'INR';
  }): Promise<ProrationDetails & { invoice_amount: number }> {
    
    const { subscription_id, old_tier_id, new_tier_id, change_date, currency } = params;

    // Get subscription details
    const subscription = await this.getSubscriptionWithTier(subscription_id);
    if (!subscription) {
      throw new Error('Subscription not found');
    }

    // Get tier details
    const [oldTier, newTier] = await Promise.all([
      this.getTierById(old_tier_id),
      this.getTierById(new_tier_id)
    ]);

    if (!oldTier || !newTier) {
      throw new Error('Tier not found');
    }

    // Calculate proration
    const changeDate = new Date(change_date);
    const periodEnd = new Date(subscription.end_date);
    const periodStart = new Date(subscription.start_date);

    const daysInPeriod = Math.ceil((periodEnd.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24));
    const daysRemaining = Math.ceil((periodEnd.getTime() - changeDate.getTime()) / (1000 * 60 * 60 * 24));
    const daysUsed = daysInPeriod - daysRemaining;

    const prorationPercentage = daysRemaining / daysInPeriod;

    // Calculate price difference
    const oldPrice = currency === 'USD' ? oldTier.price_usd : oldTier.price_inr;
    const newPrice = currency === 'USD' ? newTier.price_usd : newTier.price_inr;
    const priceDifference = newPrice - oldPrice;

    const proratedAmount = priceDifference * prorationPercentage;

    return {
      days_used: daysUsed,
      days_in_period: daysInPeriod,
      proration_percentage: prorationPercentage,
      prorated_amount: proratedAmount,
      invoice_amount: Math.max(0, proratedAmount) // Only charge if upgrade
    };
  }

  /**
   * Apply discount code to invoice calculation
   */
  async applyDiscountCode(code: string, amount: number, tier_id?: string): Promise<{
    valid: boolean;
    discount_amount: number;
    discount_code?: DiscountCode;
    error?: string;
  }> {
    
    const { data: discountCode, error } = await supabase
      .from('discount_codes')
      .select('*')
      .eq('code', code.toUpperCase())
      .eq('is_active', true)
      .single();

    if (error || !discountCode) {
      return { valid: false, discount_amount: 0, error: 'Invalid discount code' };
    }

    // Validate expiry
    const now = new Date();
    const validFrom = new Date(discountCode.valid_from);
    const validUntil = new Date(discountCode.valid_until);

    if (now < validFrom || now > validUntil) {
      return { valid: false, discount_amount: 0, error: 'Discount code has expired' };
    }

    // Validate usage limits
    if (discountCode.max_uses && discountCode.current_uses >= discountCode.max_uses) {
      return { valid: false, discount_amount: 0, error: 'Discount code usage limit reached' };
    }

    // Validate tier applicability
    if (discountCode.applicable_tiers && tier_id && !discountCode.applicable_tiers.includes(tier_id)) {
      return { valid: false, discount_amount: 0, error: 'Discount code not applicable to this tier' };
    }

    // Validate minimum amount
    if (amount < discountCode.minimum_amount) {
      return { 
        valid: false, 
        discount_amount: 0, 
        error: `Minimum amount of ${discountCode.minimum_amount} required` 
      };
    }

    // Calculate discount amount
    let discountAmount = 0;
    if (discountCode.discount_type === 'percentage') {
      discountAmount = (amount * discountCode.discount_value) / 100;
    } else {
      discountAmount = discountCode.discount_value;
    }

    // Ensure discount doesn't exceed the amount
    discountAmount = Math.min(discountAmount, amount);

    return {
      valid: true,
      discount_amount: discountAmount,
      discount_code: discountCode
    };
  }

  /**
   * Calculate tax based on client location and tax rules
   */
  calculateTax(amount: number, tax_rate: number, client_location?: string): {
    tax_amount: number;
    tax_rate: number;
    tax_description: string;
  } {
    
    // In production, implement complex tax calculation based on location
    // For now, simple percentage calculation
    const tax_amount = (amount * tax_rate) / 100;
    
    let tax_description = 'Standard Tax';
    if (client_location) {
      // Add location-specific tax descriptions
      if (client_location.includes('CA')) {
        tax_description = 'California Sales Tax';
      } else if (client_location.includes('NY')) {
        tax_description = 'New York Sales Tax';
      } else if (client_location.includes('IN')) {
        tax_description = 'GST (India)';
      }
    }

    return {
      tax_amount,
      tax_rate,
      tax_description
    };
  }

  // =====================================================
  // INVOICE PROCESSING AND PAYMENT
  // =====================================================

  /**
   * Mark invoice as sent and track delivery
   */
  async sendInvoice(invoice_id: string, recipient_email: string, cc_emails?: string[]): Promise<{
    success: boolean;
    message_id?: string;
    error?: string;
  }> {
    
    try {
      // Get invoice details
      const invoice = await this.getInvoiceById(invoice_id);
      if (!invoice) {
        throw new Error('Invoice not found');
      }

      // Generate PDF (implement PDF generation)
      const pdfBuffer = await this.generateInvoicePDF(invoice);

      // Send email with PDF attachment
      const emailResult = await this.sendInvoiceEmail({
        to: recipient_email,
        cc: cc_emails,
        invoice,
        pdfAttachment: pdfBuffer
      });

      if (emailResult.success) {
        // Update invoice status
        await supabase
          .from('subscription_invoices')
          .update({
            status: 'sent',
            sent_at: new Date().toISOString()
          })
          .eq('id', invoice_id);

        return {
          success: true,
          message_id: emailResult.message_id
        };
      } else {
        return {
          success: false,
          error: emailResult.error
        };
      }

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to send invoice'
      };
    }
  }

  /**
   * Process payment and update invoice status
   */
  async processPayment(invoice_id: string, payment_details: {
    payment_method: string;
    payment_reference: string;
    payment_gateway: string;
    payment_gateway_fee?: number;
    paid_amount: number;
    currency: string;
  }): Promise<{ success: boolean; error?: string }> {
    
    try {
      const { 
        payment_method, 
        payment_reference, 
        payment_gateway, 
        payment_gateway_fee = 0,
        paid_amount,
        currency 
      } = payment_details;

      // Get invoice
      const invoice = await this.getInvoiceById(invoice_id);
      if (!invoice) {
        throw new Error('Invoice not found');
      }

      // Validate payment amount
      if (paid_amount < invoice.total_amount) {
        throw new Error('Insufficient payment amount');
      }

      // Update invoice
      const { error } = await supabase
        .from('subscription_invoices')
        .update({
          status: 'paid',
          paid_at: new Date().toISOString(),
          payment_method,
          payment_reference,
          payment_gateway,
          payment_gateway_fee
        })
        .eq('id', invoice_id);

      if (error) {
        throw new Error(`Failed to update invoice: ${error.message}`);
      }

      // Update subscription if needed
      if (invoice.invoice_type === 'subscription') {
        await this.extendSubscription(invoice.subscription_id);
      }

      // Update discount code usage if applicable
      if (invoice.metadata?.discount_code_used) {
        await this.incrementDiscountCodeUsage(invoice.metadata.discount_code_used);
      }

      return { success: true };

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Payment processing failed'
      };
    }
  }

  /**
   * Generate payment link for external payment providers
   */
  async generatePaymentLink(invoice_id: string, provider: 'stripe' | 'paypal' | 'razorpay'): Promise<{
    payment_url: string;
    expires_at: string;
  }> {
    
    const invoice = await this.getInvoiceById(invoice_id);
    if (!invoice) {
      throw new Error('Invoice not found');
    }

    // In production, integrate with actual payment providers
    // For now, return a mock payment URL
    const baseUrl = process.env.FRONTEND_URL || 'https://app.paypilot.com';
    const token = this.generateSecureToken();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // 24 hour expiry

    const payment_url = `${baseUrl}/payment/${invoice_id}?provider=${provider}&token=${token}`;

    return {
      payment_url,
      expires_at: expiresAt.toISOString()
    };
  }

  // =====================================================
  // UTILITY METHODS
  // =====================================================

  private async calculateInvoiceAmounts(params: {
    subscription: any;
    invoice_type: string;
    billing_period_start: string;
    billing_period_end: string;
    currency: 'USD' | 'INR';
    discount_code?: string;
    tax_rate: number;
    custom_line_items: InvoiceLineItem[];
    exchange_rate: number;
  }): Promise<InvoiceCalculation> {
    
    const { subscription, invoice_type, currency, discount_code, tax_rate, custom_line_items, exchange_rate } = params;

    let subtotal = 0;
    const line_items: InvoiceLineItem[] = [];

    // Add subscription line item
    if (invoice_type === 'subscription') {
      const price = currency === 'USD' ? subscription.plan_tier.price_usd : subscription.plan_tier.price_inr;
      subtotal += price;
      
      line_items.push({
        description: `${subscription.plan_tier.name} - ${subscription.plan_tier.billing_period} subscription`,
        quantity: 1,
        unit_price: price,
        total_price: price
      });
    }

    // Add custom line items
    for (const item of custom_line_items) {
      subtotal += item.total_price;
      line_items.push(item);
    }

    // Apply discount
    let discount_amount = 0;
    if (discount_code) {
      const discountResult = await this.applyDiscountCode(discount_code, subtotal, subscription.plan_tier_id);
      if (discountResult.valid) {
        discount_amount = discountResult.discount_amount;
      }
    }

    // Calculate tax
    const taxable_amount = subtotal - discount_amount;
    const tax_amount = (taxable_amount * tax_rate) / 100;

    // Calculate total
    const total_amount = subtotal - discount_amount + tax_amount;

    return {
      subtotal,
      discount_amount,
      tax_amount,
      total_amount,
      line_items
    };
  }

  private async generateInvoiceNumber(): Promise<string> {
    const { data, error } = await supabase.rpc('generate_subscription_invoice_number');
    
    if (error) {
      throw new Error(`Failed to generate invoice number: ${error.message}`);
    }
    
    return data;
  }

  private async getExchangeRate(currency: 'USD' | 'INR'): Promise<number> {
    if (currency === 'USD') return 1.0;
    
    // In production, fetch real-time exchange rates
    // For now, return a fixed rate
    return 83.0; // 1 USD = 83 INR
  }

  private convertCurrency(amount: number, from: 'USD' | 'INR', to: 'USD' | 'INR', rate: number): number {
    if (from === to) return amount;
    
    if (from === 'USD' && to === 'INR') {
      return amount * rate;
    } else if (from === 'INR' && to === 'USD') {
      return amount / rate;
    }
    
    return amount;
  }

  private async getSubscriptionWithTier(subscription_id: string): Promise<any> {
    const { data, error } = await supabase
      .from('subscriptions')
      .select(`
        *,
        plan_tier:plan_tiers(*),
        client:projects(*)
      `)
      .eq('id', subscription_id)
      .single();

    if (error) return null;
    return data;
  }

  private async getTierById(tier_id: string): Promise<PlanTier | null> {
    const { data, error } = await supabase
      .from('plan_tiers')
      .select('*')
      .eq('id', tier_id)
      .single();

    if (error) return null;
    return data;
  }

  private async getInvoiceById(invoice_id: string): Promise<SubscriptionInvoice | null> {
    const { data, error } = await supabase
      .from('subscription_invoices')
      .select('*')
      .eq('id', invoice_id)
      .single();

    if (error) return null;
    return data;
  }

  private async generateInvoicePDF(invoice: SubscriptionInvoice): Promise<Buffer> {
    // Implement PDF generation using libraries like jsPDF or Puppeteer
    // For now, return empty buffer
    return Buffer.from('PDF content would go here');
  }

  private async sendInvoiceEmail(params: {
    to: string;
    cc?: string[];
    invoice: SubscriptionInvoice;
    pdfAttachment: Buffer;
  }): Promise<{ success: boolean; message_id?: string; error?: string }> {
    
    // Implement email sending with attachment
    // For now, return success
    return {
      success: true,
      message_id: `msg_${Date.now()}`
    };
  }

  private async extendSubscription(subscription_id: string): Promise<void> {
    // Extend subscription end date by billing period
    const subscription = await this.getSubscriptionWithTier(subscription_id);
    if (!subscription) return;

    const newEndDate = new Date(subscription.end_date);
    
    // Add billing period
    switch (subscription.plan_tier.billing_period) {
      case 'monthly':
        newEndDate.setMonth(newEndDate.getMonth() + 1);
        break;
      case 'quarterly':
        newEndDate.setMonth(newEndDate.getMonth() + 3);
        break;
      case 'yearly':
        newEndDate.setFullYear(newEndDate.getFullYear() + 1);
        break;
    }

    await supabase
      .from('subscriptions')
      .update({
        end_date: newEndDate.toISOString().split('T')[0],
        status: 'active'
      })
      .eq('id', subscription_id);
  }

  private async incrementDiscountCodeUsage(code: string): Promise<void> {
    await supabase
      .from('discount_codes')
      .update({
        current_uses: supabase.raw('current_uses + 1')
      })
      .eq('code', code);
  }

  private generateSecureToken(): string {
    return crypto.randomUUID().replace(/-/g, '');
  }
}

export const enhancedInvoiceService = new EnhancedInvoiceService();
