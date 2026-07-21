import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface ExpiryProcessingResult {
  total_checked: number;
  expired_subscriptions: number;
  suspended_subscriptions: number;
  grace_period_subscriptions: number;
  reactivated_subscriptions: number;
  errors: number;
  details: Array<{
    subscription_id: string;
    client_name: string;
    action: string;
    status: 'success' | 'error';
    message?: string;
  }>;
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

    console.log('🔄 Starting enhanced subscription expiry enforcement...');

    // Get current EST/EDT time
    const now = new Date();
    const easternTime = getEasternTime(now);
    const currentHour = easternTime.getHours();
    
    // Run every hour during business hours, but also run critical checks outside hours
    const isBusinessHours = currentHour >= 9 && currentHour <= 17;
    const isCriticalHour = currentHour === 8 || currentHour === 18; // Before/after business hours
    
    if (!isBusinessHours && !isCriticalHour) {
      console.log(`⏰ Outside enforcement hours (${currentHour}:00 EST/EDT), skipping expiry job`);
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'Outside enforcement hours',
          current_time: easternTime.toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const result: ExpiryProcessingResult = {
      total_checked: 0,
      expired_subscriptions: 0,
      suspended_subscriptions: 0,
      grace_period_subscriptions: 0,
      reactivated_subscriptions: 0,
      errors: 0,
      details: []
    };

    // Process different expiry scenarios
    await processExpiredSubscriptions(supabaseClient, easternTime, result);
    await processGracePeriodSubscriptions(supabaseClient, easternTime, result);
    await processPaymentReceivedReactivations(supabaseClient, easternTime, result);
    await updateSubscriptionStatuses(supabaseClient, easternTime, result);

    console.log(`✅ Expiry enforcement completed: ${result.suspended_subscriptions} suspended, ${result.reactivated_subscriptions} reactivated`);

    return new Response(
      JSON.stringify({
        success: true,
        processed_at: easternTime.toISOString(),
        is_business_hours: isBusinessHours,
        summary: {
          total_checked: result.total_checked,
          expired_subscriptions: result.expired_subscriptions,
          suspended_subscriptions: result.suspended_subscriptions,
          grace_period_subscriptions: result.grace_period_subscriptions,
          reactivated_subscriptions: result.reactivated_subscriptions,
          errors: result.errors
        },
        details: result.details
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('❌ Expiry enforcement error:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message,
        timestamp: new Date().toISOString()
      }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});

async function processExpiredSubscriptions(supabaseClient: any, currentTime: Date, result: ExpiryProcessingResult) {
  const currentDateStr = currentTime.toISOString().split('T')[0];
  
  // Get subscriptions that expired today or earlier but are still active
  const { data: expiredSubscriptions, error } = await supabaseClient
    .from('subscriptions')
    .select(`
      *,
      client:projects(id, display_name, is_active),
      plan_tier:plan_tiers(name)
    `)
    .lte('end_date', currentDateStr)
    .eq('status', 'active');

  if (error) {
    console.error('Error fetching expired subscriptions:', error);
    result.errors++;
    return;
  }

  if (!expiredSubscriptions?.length) {
    console.log('No expired subscriptions found');
    return;
  }

  result.total_checked += expiredSubscriptions.length;

  for (const subscription of expiredSubscriptions) {
    try {
      const daysPastExpiry = Math.ceil(
        (currentTime.getTime() - new Date(subscription.end_date + 'T23:59:59').getTime()) / (1000 * 60 * 60 * 24)
      );

      // Check if subscription is within grace period
      const gracePeriodDays = subscription.grace_period_days || 3;
      const isInGracePeriod = daysPastExpiry <= gracePeriodDays;

      if (isInGracePeriod) {
        // Mark as expiring but don't suspend yet
        await supabaseClient
          .from('subscriptions')
          .update({ 
            status: 'expiring',
            updated_at: currentTime.toISOString()
          })
          .eq('id', subscription.id);

        result.grace_period_subscriptions++;
        result.details.push({
          subscription_id: subscription.id,
          client_name: subscription.client.display_name,
          action: `Grace period (${daysPastExpiry}/${gracePeriodDays} days)`,
          status: 'success'
        });

        console.log(`⏳ Subscription ${subscription.id} in grace period: ${daysPastExpiry}/${gracePeriodDays} days`);
      } else {
        // Check for unpaid invoices
        const { data: unpaidInvoices } = await supabaseClient
          .from('subscription_invoices')
          .select('id, status, total_amount, currency')
          .eq('subscription_id', subscription.id)
          .in('status', ['sent', 'viewed', 'overdue'])
          .order('created_at', { ascending: false })
          .limit(1);

        if (unpaidInvoices?.length > 0) {
          // Suspend subscription due to unpaid invoices
          await suspendSubscription(supabaseClient, subscription, 'Expired with unpaid invoices', currentTime);
          
          result.suspended_subscriptions++;
          result.details.push({
            subscription_id: subscription.id,
            client_name: subscription.client.display_name,
            action: 'Suspended - unpaid invoices',
            status: 'success'
          });

          console.log(`🚫 Suspended subscription ${subscription.id} - unpaid invoices`);
        } else {
          // Mark as expired but don't suspend (no outstanding invoices)
          await supabaseClient
            .from('subscriptions')
            .update({ 
              status: 'expired',
              updated_at: currentTime.toISOString()
            })
            .eq('id', subscription.id);

          result.expired_subscriptions++;
          result.details.push({
            subscription_id: subscription.id,
            client_name: subscription.client.display_name,
            action: 'Marked as expired',
            status: 'success'
          });

          console.log(`📅 Marked subscription ${subscription.id} as expired`);
        }
      }

      // Log audit event
      await logAuditEvent(supabaseClient, subscription.id, 'expiry_check', {
        days_past_expiry: daysPastExpiry,
        grace_period_days: gracePeriodDays,
        action_taken: isInGracePeriod ? 'grace_period' : 'expired_or_suspended'
      });

    } catch (error) {
      result.errors++;
      result.details.push({
        subscription_id: subscription.id,
        client_name: subscription.client?.display_name || 'Unknown',
        action: 'Error processing expiry',
        status: 'error',
        message: error.message
      });
      console.error(`❌ Error processing expired subscription ${subscription.id}:`, error);
    }
  }
}

async function processGracePeriodSubscriptions(supabaseClient: any, currentTime: Date, result: ExpiryProcessingResult) {
  // Get subscriptions in grace period that should now be suspended
  const { data: gracePeriodSubscriptions, error } = await supabaseClient
    .from('subscriptions')
    .select(`
      *,
      client:projects(id, display_name),
      plan_tier:plan_tiers(name)
    `)
    .eq('status', 'expiring')
    .lt('end_date', currentTime.toISOString().split('T')[0]);

  if (error || !gracePeriodSubscriptions?.length) {
    return;
  }

  for (const subscription of gracePeriodSubscriptions) {
    try {
      const daysPastExpiry = Math.ceil(
        (currentTime.getTime() - new Date(subscription.end_date + 'T23:59:59').getTime()) / (1000 * 60 * 60 * 24)
      );
      const gracePeriodDays = subscription.grace_period_days || 3;

      if (daysPastExpiry > gracePeriodDays) {
        // Grace period expired, check for payments
        const { data: recentPayments } = await supabaseClient
          .from('subscription_invoices')
          .select('id, status, paid_at')
          .eq('subscription_id', subscription.id)
          .eq('status', 'paid')
          .gte('paid_at', subscription.end_date)
          .order('paid_at', { ascending: false })
          .limit(1);

        if (recentPayments?.length > 0) {
          // Payment received, reactivate subscription
          await reactivateSubscription(supabaseClient, subscription, currentTime);
          result.reactivated_subscriptions++;
        } else {
          // No payment, suspend subscription
          await suspendSubscription(supabaseClient, subscription, 'Grace period expired without payment', currentTime);
          result.suspended_subscriptions++;
        }
      }
    } catch (error) {
      result.errors++;
      console.error(`Error processing grace period subscription ${subscription.id}:`, error);
    }
  }
}

async function processPaymentReceivedReactivations(supabaseClient: any, currentTime: Date, result: ExpiryProcessingResult) {
  // Get suspended subscriptions that have received recent payments
  const { data: suspendedSubscriptions, error } = await supabaseClient
    .from('subscriptions')
    .select(`
      *,
      client:projects(id, display_name),
      subscription_invoices!inner(id, status, paid_at, total_amount)
    `)
    .eq('status', 'suspended')
    .eq('subscription_invoices.status', 'paid')
    .gte('subscription_invoices.paid_at', new Date(currentTime.getTime() - 24 * 60 * 60 * 1000).toISOString()); // Last 24 hours

  if (error || !suspendedSubscriptions?.length) {
    return;
  }

  for (const subscription of suspendedSubscriptions) {
    try {
      await reactivateSubscription(supabaseClient, subscription, currentTime);
      result.reactivated_subscriptions++;
      
      result.details.push({
        subscription_id: subscription.id,
        client_name: subscription.client.display_name,
        action: 'Reactivated - payment received',
        status: 'success'
      });

      console.log(`✅ Reactivated subscription ${subscription.id} - payment received`);
    } catch (error) {
      result.errors++;
      console.error(`Error reactivating subscription ${subscription.id}:`, error);
    }
  }
}

async function updateSubscriptionStatuses(supabaseClient: any, currentTime: Date, result: ExpiryProcessingResult) {
  // Update subscription statuses based on end dates
  const currentDateStr = currentTime.toISOString().split('T')[0];
  const futureDate = new Date(currentTime);
  futureDate.setDate(futureDate.getDate() + 14);
  const futureDateStr = futureDate.toISOString().split('T')[0];

  // Mark subscriptions as expiring (within 14 days)
  const { error: expiringError } = await supabaseClient
    .from('subscriptions')
    .update({ status: 'expiring' })
    .eq('status', 'active')
    .gte('end_date', currentDateStr)
    .lte('end_date', futureDateStr);

  if (expiringError) {
    console.error('Error updating expiring subscriptions:', expiringError);
    result.errors++;
  }
}

async function suspendSubscription(supabaseClient: any, subscription: any, reason: string, currentTime: Date) {
  // Update subscription status
  await supabaseClient
    .from('subscriptions')
    .update({
      status: 'suspended',
      suspension_reason: reason,
      updated_at: currentTime.toISOString()
    })
    .eq('id', subscription.id);

  // Optionally suspend the project (disable access)
  await supabaseClient
    .from('projects')
    .update({
      is_active: false,
      updated_at: currentTime.toISOString()
    })
    .eq('id', subscription.client_id);

  // Send suspension notification
  await sendSuspensionNotification(subscription, reason);

  console.log(`🚫 Suspended subscription ${subscription.id}: ${reason}`);
}

async function reactivateSubscription(supabaseClient: any, subscription: any, currentTime: Date) {
  // Calculate new end date (extend by billing period)
  const newEndDate = new Date(subscription.end_date);
  newEndDate.setMonth(newEndDate.getMonth() + 1); // Assuming monthly billing

  // Update subscription
  await supabaseClient
    .from('subscriptions')
    .update({
      status: 'active',
      end_date: newEndDate.toISOString().split('T')[0],
      suspension_reason: null,
      updated_at: currentTime.toISOString()
    })
    .eq('id', subscription.id);

  // Reactivate project
  await supabaseClient
    .from('projects')
    .update({
      is_active: true,
      updated_at: currentTime.toISOString()
    })
    .eq('id', subscription.client_id);

  console.log(`✅ Reactivated subscription ${subscription.id}`);
}

async function logAuditEvent(supabaseClient: any, subscriptionId: string, action: string, metadata: any) {
  await supabaseClient
    .from('subscription_audit_log')
    .insert({
      subscription_id: subscriptionId,
      action,
      entity_type: 'subscription',
      new_values: metadata,
      performed_at: new Date().toISOString(),
      metadata: { automated: true, source: 'expiry_enforcement' }
    });
}

async function sendSuspensionNotification(subscription: any, reason: string) {
  // Implement suspension notification email
  console.log(`📧 Sending suspension notification for ${subscription.client.display_name}: ${reason}`);
  // In production, integrate with email service
}

function getEasternTime(date: Date): Date {
  const easternTime = new Date(date.toLocaleString("en-US", {timeZone: "America/New_York"}));
  return easternTime;
}
