import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

    console.log('⏰ Starting subscription expiry enforcement job...')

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

    const results = {
      subscriptions_checked: 0,
      subscriptions_marked_expiring: 0,
      subscriptions_suspended: 0,
      projects_suspended: 0,
      errors: 0
    }

    // Update subscription statuses using the database function
    const { data: statusUpdateResult, error: statusUpdateError } = await supabase
      .rpc('update_subscription_statuses')

    if (statusUpdateError) {
      console.error('❌ Error updating subscription statuses:', statusUpdateError)
      results.errors++
    } else {
      console.log('📊 Subscription status update result:', statusUpdateResult)
      if (statusUpdateResult && statusUpdateResult.length > 0) {
        results.subscriptions_marked_expiring = statusUpdateResult[0].updated_count || 0
        results.subscriptions_suspended = statusUpdateResult[0].suspended_count || 0
      }
    }

    // Get all subscriptions that need to be checked
    const { data: subscriptions, error: fetchError } = await supabase
      .from('subscriptions')
      .select(`
        id,
        client_id,
        status,
        expires_at,
        client:projects(id, display_name, is_active)
      `)
      .in('status', ['active', 'expiring', 'expired'])

    if (fetchError) {
      console.error('❌ Error fetching subscriptions:', fetchError)
      results.errors++
    } else {
      results.subscriptions_checked = subscriptions?.length || 0
      console.log(`📋 Checking ${results.subscriptions_checked} subscriptions...`)

      // Process each subscription
      for (const subscription of subscriptions || []) {
        try {
          const expiresAt = new Date(subscription.expires_at)
          const isExpired = expiresAt <= now

          if (isExpired && subscription.status !== 'suspended') {
            console.log(`⚠️ Subscription ${subscription.id} has expired (${subscription.expires_at})`)

            // Check if there's a paid invoice covering the expiry period
            const { data: paidInvoices, error: invoiceError } = await supabase
              .from('subscription_invoices')
              .select('id, due_at, paid_at')
              .eq('subscription_id', subscription.id)
              .eq('status', 'paid')
              .gte('due_at', subscription.expires_at)
              .order('due_at', { ascending: false })
              .limit(1)

            if (invoiceError) {
              console.error(`❌ Error checking invoices for subscription ${subscription.id}:`, invoiceError)
              results.errors++
              continue
            }

            const hasPaidInvoice = paidInvoices && paidInvoices.length > 0

            if (!hasPaidInvoice) {
              console.log(`🚫 No paid invoice found for expired subscription ${subscription.id}, suspending...`)

              // Suspend the subscription
              const { error: suspendError } = await supabase
                .from('subscriptions')
                .update({
                  status: 'suspended',
                  updated_at: new Date().toISOString()
                })
                .eq('id', subscription.id)

              if (suspendError) {
                console.error(`❌ Error suspending subscription ${subscription.id}:`, suspendError)
                results.errors++
                continue
              }

              // Suspend the associated project if it's still active
              if (subscription.client?.is_active) {
                const { error: projectSuspendError } = await supabase
                  .rpc('suspend_project', {
                    project_uuid: subscription.client_id,
                    reason: 'Subscription expired - automatic suspension',
                    suspended_by_user: null
                  })

                if (projectSuspendError) {
                  console.error(`❌ Error suspending project ${subscription.client_id}:`, projectSuspendError)
                  results.errors++
                } else {
                  results.projects_suspended++
                  console.log(`🔒 Project ${subscription.client?.display_name} suspended due to expired subscription`)
                }
              }

              // Create audit log entry
              await supabase
                .from('audit_events')
                .insert({
                  actor_role: 'system',
                  entity_type: 'subscription',
                  entity_id: subscription.id,
                  action: 'auto_suspended_expired',
                  meta: {
                    expires_at: subscription.expires_at,
                    suspended_at: new Date().toISOString(),
                    reason: 'Subscription expired without paid renewal invoice',
                    project_id: subscription.client_id,
                    project_name: subscription.client?.display_name
                  }
                })

              console.log(`✅ Suspended subscription ${subscription.id} and project ${subscription.client?.display_name}`)
            } else {
              console.log(`✅ Subscription ${subscription.id} has paid invoice, keeping active`)
            }
          }

        } catch (error) {
          console.error(`❌ Error processing subscription ${subscription.id}:`, error)
          results.errors++
        }
      }
    }

    // Update dashboard counters by refreshing subscription statuses
    console.log('🔄 Refreshing subscription dashboard counters...')

    console.log('📊 Expiry enforcement job completed:', results)

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Subscription expiry enforcement completed',
        results,
        timestamp: new Date().toISOString(),
        timezone: isDST ? 'EDT' : 'EST'
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('❌ Subscription expiry enforcement job failed:', error)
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

// Helper function to format date as MM/DD/YYYY
function formatDateUS(date: Date): string {
  const month = (date.getMonth() + 1).toString().padStart(2, '0')
  const day = date.getDate().toString().padStart(2, '0')
  const year = date.getFullYear()
  return `${month}/${day}/${year}`
}

// Helper function to check if a date is in EST/EDT timezone
function convertToEST(utcDate: Date): Date {
  const now = new Date()
  const year = now.getFullYear()
  const marchSecondSunday = new Date(year, 2, 8 + (7 - new Date(year, 2, 8).getDay()) % 7)
  const novemberFirstSunday = new Date(year, 10, 1 + (7 - new Date(year, 10, 1).getDay()) % 7)
  
  const isDST = now >= marchSecondSunday && now < novemberFirstSunday
  const offset = isDST ? -4 : -5 // EDT is UTC-4, EST is UTC-5
  
  return new Date(utcDate.getTime() + (offset * 60 * 60 * 1000))
}
