import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, stripe-signature, paypal-auth-algo, paypal-transmission-id, paypal-cert-id, paypal-transmission-time',
}

interface WebhookProcessingResult {
  webhook_id: string;
  provider: string;
  event_type: string;
  processed: boolean;
  subscription_id?: string;
  invoice_id?: string;
  action_taken?: string;
  error?: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // Determine payment provider from headers or URL
    const url = new URL(req.url);
    const provider = url.searchParams.get('provider') || detectProviderFromHeaders(req);
    
    if (!provider) {
      throw new Error('Unable to determine payment provider');
    }

    console.log(`🔄 Processing ${provider} webhook...`);

    // Get webhook payload
    const payload = await req.text();
    const headers = Object.fromEntries(req.headers.entries());

    // Verify webhook signature
    const isValid = await verifyWebhookSignature(provider, payload, headers);
    if (!isValid) {
      throw new Error('Invalid webhook signature');
    }

    // Parse webhook data
    const webhookData = JSON.parse(payload);
    const webhookId = generateWebhookId(provider, webhookData);

    // Check for duplicate webhook
    const { data: existingWebhook } = await supabaseClient
      .from('payment_webhooks')
      .select('id')
      .eq('webhook_id', webhookId)
      .single();

    if (existingWebhook) {
      console.log(`⚠️ Duplicate webhook ${webhookId}, skipping`);
      return new Response(
        JSON.stringify({ success: true, message: 'Duplicate webhook ignored' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Process webhook based on provider
    let result: WebhookProcessingResult;
    
    switch (provider) {
      case 'stripe':
        result = await processStripeWebhook(supabaseClient, webhookData, webhookId);
        break;
      case 'paypal':
        result = await processPayPalWebhook(supabaseClient, webhookData, webhookId);
        break;
      case 'razorpay':
        result = await processRazorpayWebhook(supabaseClient, webhookData, webhookId);
        break;
      default:
        throw new Error(`Unsupported payment provider: ${provider}`);
    }

    // Store webhook record
    await supabaseClient
      .from('payment_webhooks')
      .insert({
        webhook_id: webhookId,
        provider,
        event_type: result.event_type,
        subscription_id: result.subscription_id,
        invoice_id: result.invoice_id,
        payment_intent_id: extractPaymentIntentId(provider, webhookData),
        amount: extractAmount(provider, webhookData),
        currency: extractCurrency(provider, webhookData),
        status: extractStatus(provider, webhookData),
        raw_payload: webhookData,
        processed: result.processed,
        processed_at: result.processed ? new Date().toISOString() : null,
        error_message: result.error,
        retry_count: 0,
        metadata: {
          action_taken: result.action_taken,
          processing_time: Date.now()
        }
      });

    console.log(`✅ Webhook ${webhookId} processed successfully`);

    return new Response(
      JSON.stringify({
        success: true,
        webhook_id: webhookId,
        processed: result.processed,
        action_taken: result.action_taken
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('❌ Webhook processing error:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message,
        timestamp: new Date().toISOString()
      }),
      { 
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});

async function processStripeWebhook(supabaseClient: any, webhookData: any, webhookId: string): Promise<WebhookProcessingResult> {
  const eventType = webhookData.type;
  const paymentIntent = webhookData.data?.object;

  const result: WebhookProcessingResult = {
    webhook_id: webhookId,
    provider: 'stripe',
    event_type: eventType,
    processed: false
  };

  try {
    switch (eventType) {
      case 'payment_intent.succeeded':
        await handlePaymentSuccess(supabaseClient, {
          payment_reference: paymentIntent.id,
          amount: paymentIntent.amount / 100, // Stripe amounts are in cents
          currency: paymentIntent.currency.toUpperCase(),
          payment_method: paymentIntent.payment_method_types?.[0] || 'card',
          payment_gateway: 'stripe',
          payment_gateway_fee: calculateStripeFee(paymentIntent.amount / 100),
          metadata: paymentIntent.metadata
        });
        result.processed = true;
        result.action_taken = 'payment_processed';
        break;

      case 'payment_intent.payment_failed':
        await handlePaymentFailure(supabaseClient, {
          payment_reference: paymentIntent.id,
          failure_reason: paymentIntent.last_payment_error?.message || 'Payment failed',
          metadata: paymentIntent.metadata
        });
        result.processed = true;
        result.action_taken = 'payment_failure_recorded';
        break;

      case 'invoice.payment_succeeded':
        // Handle subscription invoice payments
        const invoice = webhookData.data.object;
        await handleSubscriptionPayment(supabaseClient, {
          stripe_invoice_id: invoice.id,
          subscription_id: invoice.subscription,
          amount: invoice.amount_paid / 100,
          currency: invoice.currency.toUpperCase()
        });
        result.processed = true;
        result.action_taken = 'subscription_payment_processed';
        break;

      default:
        console.log(`Unhandled Stripe event: ${eventType}`);
        result.processed = false;
        result.action_taken = 'event_ignored';
    }

  } catch (error) {
    result.error = error.message;
    console.error(`Error processing Stripe webhook ${eventType}:`, error);
  }

  return result;
}

async function processPayPalWebhook(supabaseClient: any, webhookData: any, webhookId: string): Promise<WebhookProcessingResult> {
  const eventType = webhookData.event_type;
  const resource = webhookData.resource;

  const result: WebhookProcessingResult = {
    webhook_id: webhookId,
    provider: 'paypal',
    event_type: eventType,
    processed: false
  };

  try {
    switch (eventType) {
      case 'PAYMENT.CAPTURE.COMPLETED':
        await handlePaymentSuccess(supabaseClient, {
          payment_reference: resource.id,
          amount: parseFloat(resource.amount.value),
          currency: resource.amount.currency_code,
          payment_method: 'paypal',
          payment_gateway: 'paypal',
          payment_gateway_fee: calculatePayPalFee(parseFloat(resource.amount.value)),
          metadata: resource.custom_id ? { invoice_id: resource.custom_id } : {}
        });
        result.processed = true;
        result.action_taken = 'payment_processed';
        break;

      case 'PAYMENT.CAPTURE.DENIED':
        await handlePaymentFailure(supabaseClient, {
          payment_reference: resource.id,
          failure_reason: resource.status_details?.reason || 'Payment denied',
          metadata: resource.custom_id ? { invoice_id: resource.custom_id } : {}
        });
        result.processed = true;
        result.action_taken = 'payment_failure_recorded';
        break;

      case 'BILLING.SUBSCRIPTION.PAYMENT.COMPLETED':
        await handleSubscriptionPayment(supabaseClient, {
          paypal_subscription_id: resource.billing_agreement_id,
          amount: parseFloat(resource.amount.value),
          currency: resource.amount.currency_code
        });
        result.processed = true;
        result.action_taken = 'subscription_payment_processed';
        break;

      default:
        console.log(`Unhandled PayPal event: ${eventType}`);
        result.processed = false;
        result.action_taken = 'event_ignored';
    }

  } catch (error) {
    result.error = error.message;
    console.error(`Error processing PayPal webhook ${eventType}:`, error);
  }

  return result;
}

async function processRazorpayWebhook(supabaseClient: any, webhookData: any, webhookId: string): Promise<WebhookProcessingResult> {
  const eventType = webhookData.event;
  const payment = webhookData.payload?.payment?.entity;

  const result: WebhookProcessingResult = {
    webhook_id: webhookId,
    provider: 'razorpay',
    event_type: eventType,
    processed: false
  };

  try {
    switch (eventType) {
      case 'payment.captured':
        await handlePaymentSuccess(supabaseClient, {
          payment_reference: payment.id,
          amount: payment.amount / 100, // Razorpay amounts are in paise
          currency: payment.currency,
          payment_method: payment.method,
          payment_gateway: 'razorpay',
          payment_gateway_fee: calculateRazorpayFee(payment.amount / 100),
          metadata: payment.notes || {}
        });
        result.processed = true;
        result.action_taken = 'payment_processed';
        break;

      case 'payment.failed':
        await handlePaymentFailure(supabaseClient, {
          payment_reference: payment.id,
          failure_reason: payment.error_description || 'Payment failed',
          metadata: payment.notes || {}
        });
        result.processed = true;
        result.action_taken = 'payment_failure_recorded';
        break;

      default:
        console.log(`Unhandled Razorpay event: ${eventType}`);
        result.processed = false;
        result.action_taken = 'event_ignored';
    }

  } catch (error) {
    result.error = error.message;
    console.error(`Error processing Razorpay webhook ${eventType}:`, error);
  }

  return result;
}

async function handlePaymentSuccess(supabaseClient: any, paymentData: {
  payment_reference: string;
  amount: number;
  currency: string;
  payment_method: string;
  payment_gateway: string;
  payment_gateway_fee: number;
  metadata: any;
}) {
  
  const { payment_reference, amount, currency, payment_method, payment_gateway, payment_gateway_fee, metadata } = paymentData;

  // Find invoice by payment reference or metadata
  let invoice_id = metadata.invoice_id;
  
  if (!invoice_id) {
    // Try to find invoice by amount and currency
    const { data: invoices } = await supabaseClient
      .from('subscription_invoices')
      .select('id')
      .eq('total_amount', amount)
      .eq('currency', currency)
      .in('status', ['sent', 'viewed', 'overdue'])
      .order('created_at', { ascending: false })
      .limit(1);

    if (invoices?.length > 0) {
      invoice_id = invoices[0].id;
    }
  }

  if (!invoice_id) {
    throw new Error('Unable to match payment to invoice');
  }

  // Update invoice status
  const { error } = await supabaseClient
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

  // Get subscription and extend if needed
  const { data: invoice } = await supabaseClient
    .from('subscription_invoices')
    .select('subscription_id, invoice_type')
    .eq('id', invoice_id)
    .single();

  if (invoice && invoice.invoice_type === 'subscription') {
    await extendSubscription(supabaseClient, invoice.subscription_id);
  }

  console.log(`✅ Payment processed for invoice ${invoice_id}: ${amount} ${currency}`);
}

async function handlePaymentFailure(supabaseClient: any, failureData: {
  payment_reference: string;
  failure_reason: string;
  metadata: any;
}) {
  
  const { payment_reference, failure_reason, metadata } = failureData;

  // Log payment failure
  console.log(`❌ Payment failed: ${payment_reference} - ${failure_reason}`);

  // Update invoice if found
  if (metadata.invoice_id) {
    await supabaseClient
      .from('subscription_invoices')
      .update({
        status: 'overdue',
        metadata: supabaseClient.raw(`metadata || '{"payment_failure": "${failure_reason}"}'::jsonb`)
      })
      .eq('id', metadata.invoice_id);
  }
}

async function handleSubscriptionPayment(supabaseClient: any, subscriptionData: any) {
  // Handle recurring subscription payments
  console.log('📅 Processing subscription payment:', subscriptionData);
  
  // Implementation would depend on how subscriptions are mapped to external provider IDs
  // This is a placeholder for subscription-specific payment handling
}

async function extendSubscription(supabaseClient: any, subscription_id: string) {
  // Get subscription details
  const { data: subscription } = await supabaseClient
    .from('subscriptions')
    .select('end_date, plan_tier:plan_tiers(billing_period)')
    .eq('id', subscription_id)
    .single();

  if (!subscription) return;

  // Calculate new end date
  const currentEndDate = new Date(subscription.end_date);
  const newEndDate = new Date(currentEndDate);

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

  // Update subscription
  await supabaseClient
    .from('subscriptions')
    .update({
      end_date: newEndDate.toISOString().split('T')[0],
      status: 'active'
    })
    .eq('id', subscription_id);

  console.log(`📅 Extended subscription ${subscription_id} to ${newEndDate.toISOString().split('T')[0]}`);
}

// Utility functions
function detectProviderFromHeaders(req: Request): string | null {
  const headers = req.headers;
  
  if (headers.get('stripe-signature')) return 'stripe';
  if (headers.get('paypal-auth-algo')) return 'paypal';
  if (headers.get('x-razorpay-signature')) return 'razorpay';
  
  return null;
}

async function verifyWebhookSignature(provider: string, payload: string, headers: any): Promise<boolean> {
  // In production, implement proper signature verification for each provider
  // For now, return true (SECURITY WARNING: Implement proper verification)
  console.log(`⚠️ Webhook signature verification not implemented for ${provider}`);
  return true;
}

function generateWebhookId(provider: string, webhookData: any): string {
  switch (provider) {
    case 'stripe':
      return webhookData.id;
    case 'paypal':
      return webhookData.id;
    case 'razorpay':
      return webhookData.payload?.payment?.entity?.id || `razorpay_${Date.now()}`;
    default:
      return `${provider}_${Date.now()}`;
  }
}

function extractPaymentIntentId(provider: string, webhookData: any): string | null {
  switch (provider) {
    case 'stripe':
      return webhookData.data?.object?.id;
    case 'paypal':
      return webhookData.resource?.id;
    case 'razorpay':
      return webhookData.payload?.payment?.entity?.id;
    default:
      return null;
  }
}

function extractAmount(provider: string, webhookData: any): number | null {
  switch (provider) {
    case 'stripe':
      return webhookData.data?.object?.amount ? webhookData.data.object.amount / 100 : null;
    case 'paypal':
      return webhookData.resource?.amount?.value ? parseFloat(webhookData.resource.amount.value) : null;
    case 'razorpay':
      return webhookData.payload?.payment?.entity?.amount ? webhookData.payload.payment.entity.amount / 100 : null;
    default:
      return null;
  }
}

function extractCurrency(provider: string, webhookData: any): string | null {
  switch (provider) {
    case 'stripe':
      return webhookData.data?.object?.currency?.toUpperCase();
    case 'paypal':
      return webhookData.resource?.amount?.currency_code;
    case 'razorpay':
      return webhookData.payload?.payment?.entity?.currency;
    default:
      return null;
  }
}

function extractStatus(provider: string, webhookData: any): string | null {
  switch (provider) {
    case 'stripe':
      return webhookData.data?.object?.status;
    case 'paypal':
      return webhookData.resource?.status;
    case 'razorpay':
      return webhookData.payload?.payment?.entity?.status;
    default:
      return null;
  }
}

function calculateStripeFee(amount: number): number {
  // Stripe fee: 2.9% + $0.30
  return (amount * 0.029) + 0.30;
}

function calculatePayPalFee(amount: number): number {
  // PayPal fee: 2.9% + $0.30
  return (amount * 0.029) + 0.30;
}

function calculateRazorpayFee(amount: number): number {
  // Razorpay fee: 2% (simplified)
  return amount * 0.02;
}
