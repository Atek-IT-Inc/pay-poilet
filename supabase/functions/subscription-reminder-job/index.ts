import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface SubscriptionReminderData {
  subscription_id: string;
  client_id: string;
  client_name: string;
  expires_at: string;
  days_remaining: number;
  billing_email: string;
  user_cap: number;
  users_used: number;
  plan_name: string;
  payment_link_url?: string;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    console.log('🔔 Starting subscription reminder job...')

    // Get current time in EST/EDT timezone
    const now = new Date()
    const estOffset = -5 * 60 // EST is UTC-5
    const edtOffset = -4 * 60 // EDT is UTC-4
    
    // Simple DST check (March 2nd Sunday to November 1st Sunday)
    const year = now.getFullYear()
    const marchSecondSunday = new Date(year, 2, 8 + (7 - new Date(year, 2, 8).getDay()) % 7)
    const novemberFirstSunday = new Date(year, 10, 1 + (7 - new Date(year, 10, 1).getDay()) % 7)
    
    const isDST = now >= marchSecondSunday && now < novemberFirstSunday
    const timezoneOffset = isDST ? edtOffset : estOffset
    
    const estTime = new Date(now.getTime() + (timezoneOffset * 60 * 1000))
    console.log(`🕐 Current EST/EDT time: ${estTime.toISOString()}`)

    // Only run during business hours (9 AM EST/EDT) to avoid spam
    const currentHour = estTime.getHours()
    if (currentHour < 9 || currentHour > 17) {
      console.log(`⏰ Skipping reminder job - outside business hours (current hour: ${currentHour} EST/EDT)`)
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'Skipped - outside business hours',
          current_hour_est: currentHour
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const results = {
      t10_reminders: 0,
      t5_reminders: 0,
      t3_reminders: 0,
      errors: 0,
      total_processed: 0
    }

    // Process T-10, T-5, and T-3 day reminders
    const reminderTypes = [
      { days: 10, kind: 'T-10' },
      { days: 5, kind: 'T-5' },
      { days: 3, kind: 'T-3' }
    ]

    for (const reminderType of reminderTypes) {
      try {
        console.log(`📅 Processing ${reminderType.kind} day reminders...`)

        // Get subscriptions expiring in exactly N days
        const { data: expiringSubscriptions, error: fetchError } = await supabase
          .rpc('get_expiring_subscriptions', { days_ahead: reminderType.days })

        if (fetchError) {
          console.error(`❌ Error fetching ${reminderType.kind} subscriptions:`, fetchError)
          results.errors++
          continue
        }

        if (!expiringSubscriptions || expiringSubscriptions.length === 0) {
          console.log(`✅ No subscriptions found for ${reminderType.kind} day reminders`)
          continue
        }

        // Filter subscriptions that expire in exactly N days (not N or fewer)
        const exactDaySubscriptions = expiringSubscriptions.filter((sub: SubscriptionReminderData) => 
          sub.days_remaining === reminderType.days
        )

        console.log(`📋 Found ${exactDaySubscriptions.length} subscriptions expiring in exactly ${reminderType.days} days`)

        for (const subscription of exactDaySubscriptions) {
          try {
            // Check if reminder already sent for this subscription and type
            const { data: existingReminder } = await supabase
              .from('reminder_logs')
              .select('id')
              .eq('subscription_id', subscription.subscription_id)
              .eq('kind', reminderType.kind)
              .gte('sent_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()) // Last 24 hours
              .single()

            if (existingReminder) {
              console.log(`⏭️ Reminder already sent for subscription ${subscription.subscription_id} (${reminderType.kind})`)
              continue
            }

            // Ensure an actual invoice exists for this subscription before sending
            const { data: inv, error: invErr } = await supabase
              .from('subscription_invoices')
              .select('invoice_no, invoice_number, id')
              .eq('subscription_id', subscription.subscription_id)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (invErr) {
              console.warn(`⚠️ Skipping ${reminderType.kind} reminder due to invoice lookup error for ${subscription.subscription_id}:`, invErr);
              continue;
            }
            if (!inv) {
              console.log(`⏭️ Skipping ${reminderType.kind} reminder for ${subscription.subscription_id}: no invoice found`);
              continue;
            }

            // Send reminder email with real invoice number
            const emailResult = await sendReminderEmail(subscription, reminderType.kind)

            if (emailResult.success) {
              // Log successful reminder
              await supabase
                .from('reminder_logs')
                .insert({
                  subscription_id: subscription.subscription_id,
                  kind: reminderType.kind,
                  email_to: subscription.billing_email,
                  delivery_status: 'sent'
                })

              results[`${reminderType.kind.toLowerCase().replace('-', '')}_reminders` as keyof typeof results]++
              results.total_processed++
              
              console.log(`✅ Sent ${reminderType.kind} reminder to ${subscription.billing_email} for ${subscription.client_name}`)
            } else {
              if (emailResult.error === 'NO_INVOICE') {
                console.log(`⏭️ Skipping ${reminderType.kind} reminder for ${subscription.subscription_id}: no invoice found`)
              } else {
                console.error(`❌ Failed to send ${reminderType.kind} reminder:`, emailResult.error)
                results.errors++
              }
            }

          } catch (error) {
            console.error(`❌ Error processing subscription ${subscription.subscription_id}:`, error)
            results.errors++
          }
        }

      } catch (error) {
        console.error(`❌ Error in ${reminderType.kind} reminder processing:`, error)
        results.errors++
      }
    }

    console.log('📊 Reminder job completed:', results)

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Subscription reminder job completed',
        results,
        timestamp: new Date().toISOString(),
        timezone: isDST ? 'EDT' : 'EST'
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('❌ Subscription reminder job failed:', error)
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
    )
  }
})

async function sendReminderEmail(subscription: SubscriptionReminderData, reminderType: string): Promise<{ success: boolean; error?: string }> {
  try {
    // Create a Supabase client to look up the latest invoice
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const sb = createClient(supabaseUrl, supabaseServiceKey)

    const { data: inv } = await sb
      .from('subscription_invoices')
      .select('invoice_no, invoice_number, payment_link_url, pdf_url')
      .eq('subscription_id', subscription.subscription_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const invoiceNumber = inv?.invoice_no || inv?.invoice_number;
    if (!invoiceNumber) {
      // No invoice found; do not send
      return { success: false, error: 'NO_INVOICE' }
    }

    // Format expiry date as MM/DD/YYYY
    const expiryDate = new Date(subscription.expires_at)
    const formattedDate = `${(expiryDate.getMonth() + 1).toString().padStart(2, '0')}/${expiryDate.getDate().toString().padStart(2, '0')}/${expiryDate.getFullYear()}`

    const baseHtml = generateReminderEmailTemplate(subscription, reminderType, formattedDate)
    const invoiceHtml = `<p><strong>Invoice Number:</strong> ${invoiceNumber}</p>`
    const linkHtml = inv?.pdf_url ? `<p><a href="${inv.pdf_url}" target="_blank" rel="noopener noreferrer">Download Invoice (PDF)</a></p>` : ''
    const html = `${invoiceHtml}${linkHtml}${baseHtml}`

    const emailData = {
      to: subscription.billing_email,
      subject: `Invoice ${invoiceNumber} - Your subscription expires in ${subscription.days_remaining} days`,
      html,
      from: 'noreply@paypilot.com'
    }

    // Here you would integrate with your email service (SendGrid, AWS SES, etc.)
    // For now, we'll simulate success
    console.log(`📧 Would send email to ${subscription.billing_email}:`, emailData.subject)

    return { success: true }
  } catch (error) {
    return { success: false, error: (error as Error).message }
  }
}

function generateReminderEmailTemplate(subscription: SubscriptionReminderData, reminderType: string, formattedDate: string): string {
  const paymentLinkSection = subscription.payment_link_url 
    ? `<p style="margin: 20px 0;"><a href="${subscription.payment_link_url}" style="background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block;">Renew Subscription</a></p>`
    : '<p style="margin: 20px 0; color: #666;">Please contact your account manager for renewal options.</p>'

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #333;">Subscription Renewal Reminder</h2>
      
      <p>Dear ${subscription.client_name} Team,</p>
      
      <p>This is a friendly reminder that your PayPilot subscription will expire in <strong>${subscription.days_remaining} days</strong> on <strong>${formattedDate}</strong>.</p>
      
      <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #333;">Subscription Details</h3>
        <ul style="list-style: none; padding: 0;">
          <li><strong>Plan:</strong> ${subscription.plan_name}</li>
          <li><strong>User Limit:</strong> ${subscription.user_cap} users</li>
          <li><strong>Current Usage:</strong> ${subscription.users_used} users</li>
          <li><strong>Expires:</strong> ${formattedDate}</li>
        </ul>
      </div>
      
      ${paymentLinkSection}
      
      <p style="color: #666; font-size: 14px;">
        To ensure uninterrupted service, please renew your subscription before the expiry date. 
        If your subscription expires, access to the system will be suspended until renewal.
      </p>
      
      <p>If you have any questions, please contact our support team.</p>
      
      <p>Best regards,<br>The PayPilot Team</p>
    </div>
  `
}
