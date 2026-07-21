import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface ReminderConfig {
  days_before: number;
  template_type: 'renewal' | 'expiry' | 'overdue' | 'suspension' | 'trial_ending';
  subject_template: string;
  escalation_level: 'normal' | 'urgent' | 'critical';
}

const REMINDER_CONFIGS: ReminderConfig[] = [
  {
    days_before: 30,
    template_type: 'renewal',
    subject_template: 'Subscription Renewal Notice - 30 Days',
    escalation_level: 'normal'
  },
  {
    days_before: 14,
    template_type: 'renewal',
    subject_template: 'Subscription Renewal Reminder - 2 Weeks',
    escalation_level: 'normal'
  },
  {
    days_before: 7,
    template_type: 'renewal',
    subject_template: 'Subscription Renewal Reminder - 1 Week',
    escalation_level: 'urgent'
  },
  {
    days_before: 3,
    template_type: 'expiry',
    subject_template: 'URGENT: Subscription Expires in 3 Days',
    escalation_level: 'critical'
  },
  {
    days_before: 1,
    template_type: 'expiry',
    subject_template: 'CRITICAL: Subscription Expires Tomorrow',
    escalation_level: 'critical'
  }
];

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    console.log('🔄 Starting enhanced subscription reminder job...');

    // Get current EST/EDT time
    const now = new Date();
    const easternTime = getEasternTime(now);
    const currentHour = easternTime.getHours();
    
    // Only run during business hours (9 AM - 5 PM EST/EDT)
    if (currentHour < 9 || currentHour > 17) {
      console.log(`⏰ Outside business hours (${currentHour}:00 EST/EDT), skipping reminder job`);
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'Outside business hours',
          current_time: easternTime.toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let totalReminders = 0;
    let successfulReminders = 0;
    let failedReminders = 0;
    const results = [];

    // Process each reminder configuration
    for (const config of REMINDER_CONFIGS) {
      console.log(`📧 Processing ${config.days_before}-day ${config.template_type} reminders...`);
      
      const result = await processReminders(supabaseClient, config, easternTime);
      results.push(result);
      
      totalReminders += result.total;
      successfulReminders += result.successful;
      failedReminders += result.failed;
    }

    // Process overdue subscriptions (expired with unpaid invoices)
    console.log('⚠️ Processing overdue subscription reminders...');
    const overdueResult = await processOverdueReminders(supabaseClient, easternTime);
    results.push(overdueResult);
    
    totalReminders += overdueResult.total;
    successfulReminders += overdueResult.successful;
    failedReminders += overdueResult.failed;

    console.log(`✅ Reminder job completed: ${successfulReminders}/${totalReminders} successful`);

    return new Response(
      JSON.stringify({
        success: true,
        summary: {
          total_reminders: totalReminders,
          successful_reminders: successfulReminders,
          failed_reminders: failedReminders,
          processed_at: easternTime.toISOString()
        },
        details: results
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('❌ Reminder job error:', error);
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

async function processReminders(supabaseClient: any, config: ReminderConfig, currentTime: Date) {
  const targetDate = new Date(currentTime);
  targetDate.setDate(targetDate.getDate() + config.days_before);
  const targetDateStr = targetDate.toISOString().split('T')[0];

  // Get subscriptions expiring on target date
  const { data: subscriptions, error: subError } = await supabaseClient
    .from('subscriptions')
    .select(`
      *,
      client:projects(id, display_name, company_email),
      plan_tier:plan_tiers(*)
    `)
    .eq('end_date', targetDateStr)
    .in('status', ['active', 'expiring'])
    .eq('auto_renew', true);

  if (subError) {
    console.error('Error fetching subscriptions:', subError);
    return { type: config.template_type, days_before: config.days_before, total: 0, successful: 0, failed: 1 };
  }

  if (!subscriptions || subscriptions.length === 0) {
    console.log(`No subscriptions found expiring in ${config.days_before} days`);
    return { type: config.template_type, days_before: config.days_before, total: 0, successful: 0, failed: 0 };
  }

  let successful = 0;
  let failed = 0;

  for (const subscription of subscriptions) {
    try {
      // Check if reminder already sent
      const { data: existingReminder } = await supabaseClient
        .from('reminder_logs')
        .select('id')
        .eq('subscription_id', subscription.id)
        .eq('days_before_expiry', config.days_before)
        .eq('reminder_type', config.template_type)
        .gte('sent_at', new Date(currentTime.getTime() - 24 * 60 * 60 * 1000).toISOString()) // Last 24 hours
        .single();

      if (existingReminder) {
        console.log(`Reminder already sent for subscription ${subscription.id}`);
        continue;
      }

      // Generate payment link
      const paymentLink = await generatePaymentLink(subscription, config.template_type);

      // Create email content
      const emailContent = generateEmailContent(subscription, config, paymentLink, currentTime);

      // Send email
      const emailResult = await sendReminderEmail(
        subscription.client.company_email || 'admin@example.com',
        emailContent.subject,
        emailContent.html,
        emailContent.text
      );

      // Log reminder
      await supabaseClient
        .from('reminder_logs')
        .insert({
          subscription_id: subscription.id,
          reminder_type: config.template_type,
          days_before_expiry: config.days_before,
          recipient_email: subscription.client.company_email,
          subject: emailContent.subject,
          template_used: `enhanced_${config.template_type}_${config.days_before}d`,
          delivery_status: emailResult.success ? 'sent' : 'failed',
          delivery_attempts: 1,
          last_attempt_at: currentTime.toISOString(),
          delivered_at: emailResult.success ? currentTime.toISOString() : null,
          error_message: emailResult.success ? null : emailResult.error,
          email_provider: 'smtp',
          metadata: {
            escalation_level: config.escalation_level,
            payment_link: paymentLink,
            subscription_details: {
              tier_name: subscription.plan_tier.name,
              end_date: subscription.end_date,
              currency: subscription.currency
            }
          }
        });

      if (emailResult.success) {
        successful++;
        console.log(`✅ Reminder sent for subscription ${subscription.id}`);
      } else {
        failed++;
        console.error(`❌ Failed to send reminder for subscription ${subscription.id}:`, emailResult.error);
      }

    } catch (error) {
      failed++;
      console.error(`❌ Error processing subscription ${subscription.id}:`, error);
    }
  }

  return {
    type: config.template_type,
    days_before: config.days_before,
    total: subscriptions.length,
    successful,
    failed
  };
}

async function processOverdueReminders(supabaseClient: any, currentTime: Date) {
  // Get expired subscriptions with unpaid invoices
  const { data: overdueSubscriptions, error } = await supabaseClient
    .from('subscriptions')
    .select(`
      *,
      client:projects(id, display_name, company_email),
      plan_tier:plan_tiers(*),
      subscription_invoices!inner(id, status, due_date, total_amount, currency)
    `)
    .eq('status', 'expired')
    .lt('end_date', currentTime.toISOString().split('T')[0])
    .in('subscription_invoices.status', ['sent', 'viewed', 'overdue']);

  if (error || !overdueSubscriptions?.length) {
    return { type: 'overdue', days_before: 0, total: 0, successful: 0, failed: 0 };
  }

  let successful = 0;
  let failed = 0;

  for (const subscription of overdueSubscriptions) {
    try {
      const daysPastDue = Math.ceil(
        (currentTime.getTime() - new Date(subscription.end_date).getTime()) / (1000 * 60 * 60 * 24)
      );

      // Send escalating overdue reminders
      const escalationLevel = daysPastDue <= 7 ? 'normal' : daysPastDue <= 14 ? 'urgent' : 'critical';
      
      const paymentLink = await generatePaymentLink(subscription, 'overdue');
      const emailContent = generateOverdueEmailContent(subscription, daysPastDue, paymentLink, escalationLevel);

      const emailResult = await sendReminderEmail(
        subscription.client.company_email || 'admin@example.com',
        emailContent.subject,
        emailContent.html,
        emailContent.text
      );

      // Log overdue reminder
      await supabaseClient
        .from('reminder_logs')
        .insert({
          subscription_id: subscription.id,
          reminder_type: 'overdue',
          days_before_expiry: -daysPastDue, // Negative for overdue
          recipient_email: subscription.client.company_email,
          subject: emailContent.subject,
          template_used: `overdue_${escalationLevel}`,
          delivery_status: emailResult.success ? 'sent' : 'failed',
          delivery_attempts: 1,
          last_attempt_at: currentTime.toISOString(),
          delivered_at: emailResult.success ? currentTime.toISOString() : null,
          error_message: emailResult.success ? null : emailResult.error,
          metadata: {
            days_past_due: daysPastDue,
            escalation_level: escalationLevel,
            payment_link: paymentLink
          }
        });

      if (emailResult.success) {
        successful++;
      } else {
        failed++;
      }

    } catch (error) {
      failed++;
      console.error(`Error processing overdue subscription ${subscription.id}:`, error);
    }
  }

  return {
    type: 'overdue',
    days_before: 0,
    total: overdueSubscriptions.length,
    successful,
    failed
  };
}

function getEasternTime(date: Date): Date {
  // Convert to Eastern Time (EST/EDT)
  const easternTime = new Date(date.toLocaleString("en-US", {timeZone: "America/New_York"}));
  return easternTime;
}

async function generatePaymentLink(subscription: any, reminderType: string): Promise<string> {
  // In production, integrate with payment providers (Stripe, PayPal, etc.)
  // For now, return a placeholder link
  const baseUrl = Deno.env.get('FRONTEND_URL') || 'https://app.paypilot.com';
  return `${baseUrl}/payment/${subscription.id}?type=${reminderType}&token=${generateSecureToken()}`;
}

function generateSecureToken(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

async function sendReminderEmail(to: string, subject: string, html: string, text: string): Promise<{success: boolean, error?: string}> {
  try {
    // Implement email sending logic here
    // This could use SendGrid, AWS SES, or other email providers
    console.log(`📧 Sending email to ${to}: ${subject}`);
    
    // Placeholder for actual email sending
    // In production, replace with actual email service
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

function generateEmailContent(subscription: any, config: ReminderConfig, paymentLink: string, currentTime: Date) {
  const clientName = subscription.client.display_name;
  const tierName = subscription.plan_tier.name;
  const expiryDate = new Date(subscription.end_date).toLocaleDateString('en-US');
  const amount = subscription.currency === 'USD' ? subscription.plan_tier.price_usd : subscription.plan_tier.price_inr;
  const currency = subscription.currency;

  const subject = `${config.subject_template} - ${clientName}`;
  
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1f2937;">PayPilot Subscription ${config.template_type === 'renewal' ? 'Renewal' : 'Expiry'} Notice</h2>
      
      <p>Dear ${clientName} Team,</p>
      
      <p>This is a ${config.escalation_level} reminder that your PayPilot subscription will expire in <strong>${config.days_before} days</strong>.</p>
      
      <div style="background: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0;">Subscription Details</h3>
        <p><strong>Plan:</strong> ${tierName}</p>
        <p><strong>Expiry Date:</strong> ${expiryDate}</p>
        <p><strong>Renewal Amount:</strong> ${currency} ${amount.toLocaleString()}</p>
      </div>
      
      <p>To ensure uninterrupted service, please renew your subscription by clicking the link below:</p>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${paymentLink}" style="background: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
          Renew Subscription
        </a>
      </div>
      
      <p style="color: #6b7280; font-size: 14px;">
        If you have any questions, please contact our support team.
      </p>
      
      <hr style="margin: 30px 0; border: none; border-top: 1px solid #e5e7eb;">
      <p style="color: #9ca3af; font-size: 12px;">
        This email was sent on ${currentTime.toLocaleDateString('en-US')} at ${currentTime.toLocaleTimeString('en-US', {timeZone: 'America/New_York'})} EST/EDT.
      </p>
    </div>
  `;

  const text = `
PayPilot Subscription ${config.template_type === 'renewal' ? 'Renewal' : 'Expiry'} Notice

Dear ${clientName} Team,

This is a ${config.escalation_level} reminder that your PayPilot subscription will expire in ${config.days_before} days.

Subscription Details:
- Plan: ${tierName}
- Expiry Date: ${expiryDate}
- Renewal Amount: ${currency} ${amount.toLocaleString()}

To ensure uninterrupted service, please renew your subscription using this link:
${paymentLink}

If you have any questions, please contact our support team.
  `;

  return { subject, html, text };
}

function generateOverdueEmailContent(subscription: any, daysPastDue: number, paymentLink: string, escalationLevel: string) {
  const clientName = subscription.client.display_name;
  const tierName = subscription.plan_tier.name;
  
  const subject = `${escalationLevel.toUpperCase()}: Overdue Payment - ${daysPastDue} days past due`;
  
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #dc2626;">PayPilot Subscription Overdue Notice</h2>
      
      <p>Dear ${clientName} Team,</p>
      
      <p style="color: #dc2626; font-weight: bold;">
        Your PayPilot subscription is now ${daysPastDue} days overdue.
      </p>
      
      <div style="background: #fef2f2; border: 1px solid #fecaca; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #dc2626;">Immediate Action Required</h3>
        <p>Plan: ${tierName}</p>
        <p>Days Past Due: ${daysPastDue}</p>
        <p>Status: Service may be suspended soon</p>
      </div>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${paymentLink}" style="background: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
          Pay Now to Restore Service
        </a>
      </div>
      
      <p style="color: #dc2626; font-weight: bold;">
        Please contact us immediately if you need assistance with payment.
      </p>
    </div>
  `;

  const text = `
PayPilot Subscription Overdue Notice

Dear ${clientName} Team,

Your PayPilot subscription is now ${daysPastDue} days overdue.

Immediate Action Required:
- Plan: ${tierName}
- Days Past Due: ${daysPastDue}
- Status: Service may be suspended soon

Please pay immediately using this link: ${paymentLink}

Contact us immediately if you need assistance with payment.
  `;

  return { subject, html, text };
}
