import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
}

interface AuthUser {
  id: string;
  role: string;
  project_id?: string;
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

    // Get authorization header
    const authHeader = req.headers.get('authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Authorization header required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Verify user authentication and get user details
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''))
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid authentication' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Get user role and project context
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('id, role, project_id')
      .eq('id', user.id)
      .single()

    if (userError || !userData) {
      return new Response(
        JSON.stringify({ error: 'User not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Only super_admin can access subscription APIs
    if (userData.role !== 'super_admin') {
      return new Response(
        JSON.stringify({ error: 'Insufficient permissions. Super admin access required.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const url = new URL(req.url)
    const pathSegments = url.pathname.split('/').filter(Boolean)
    const method = req.method

    // Route handling
    if (pathSegments.length >= 2 && pathSegments[1] === 'subscription-api') {
      const resource = pathSegments[2] // subscriptions, plan-tiers, invoices, dashboard, etc.
      const resourceId = pathSegments[3]
      const action = pathSegments[4]

      switch (resource) {
        case 'dashboard':
          return await handleDashboard(supabase, method, url.searchParams)
        
        case 'subscriptions':
          return await handleSubscriptions(supabase, method, resourceId, action, req)
        
        case 'plan-tiers':
          return await handlePlanTiers(supabase, method, resourceId, req)
        
        case 'invoices':
          return await handleInvoices(supabase, method, resourceId, action, req)
        
        case 'reminder-logs':
          return await handleReminderLogs(supabase, method, url.searchParams)
        
        default:
          return new Response(
            JSON.stringify({ error: 'Resource not found' }),
            { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
      }
    }

    return new Response(
      JSON.stringify({ error: 'Invalid API endpoint' }),
      { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('❌ Subscription API error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})

// Dashboard endpoints
async function handleDashboard(supabase: any, method: string, searchParams: URLSearchParams) {
  if (method !== 'GET') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  const currency = searchParams.get('currency') || 'USD'
  
  try {
    const { data, error } = await supabase
      .rpc('get_subscription_dashboard_summary', { currency_filter: currency })

    if (error) throw error

    return new Response(
      JSON.stringify({ success: true, data: data[0] || {} }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
}

// Subscription endpoints
async function handleSubscriptions(supabase: any, method: string, resourceId?: string, action?: string, req?: Request) {
  try {
    switch (method) {
      case 'GET':
        if (resourceId && action === 'access-check') {
          // Check subscription access for a project
          const { data, error } = await supabase
            .rpc('check_subscription_access', { project_uuid: resourceId })
          
          if (error) throw error
          return new Response(
            JSON.stringify({ success: true, data: data[0] || {} }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        } else if (resourceId) {
          // Get specific subscription
          const { data, error } = await supabase
            .from('subscriptions')
            .select(`
              *,
              client:projects(display_name),
              plan_tier:plan_tiers(*)
            `)
            .eq('id', resourceId)
            .single()

          if (error) throw error
          return new Response(
            JSON.stringify({ success: true, data }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        } else {
          // Get all subscriptions
          const { data, error } = await supabase
            .from('subscriptions')
            .select(`
              *,
              client:projects(display_name),
              plan_tier:plan_tiers(*)
            `)
            .order('created_at', { ascending: false })

          if (error) throw error
          return new Response(
            JSON.stringify({ success: true, data }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

      case 'POST':
        const createData = await req!.json()
        const { data: newSubscription, error: createError } = await supabase
          .from('subscriptions')
          .insert([createData])
          .select()
          .single()

        if (createError) throw createError
        return new Response(
          JSON.stringify({ success: true, data: newSubscription }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

      case 'PATCH':
        if (!resourceId) {
          return new Response(
            JSON.stringify({ error: 'Subscription ID required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const updateData = await req!.json()
        const { data: updatedSubscription, error: updateError } = await supabase
          .from('subscriptions')
          .update({ ...updateData, updated_at: new Date().toISOString() })
          .eq('id', resourceId)
          .select()
          .single()

        if (updateError) throw updateError
        return new Response(
          JSON.stringify({ success: true, data: updatedSubscription }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

      default:
        return new Response(
          JSON.stringify({ error: 'Method not allowed' }),
          { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
}

// Plan Tiers endpoints
async function handlePlanTiers(supabase: any, method: string, resourceId?: string, req?: Request) {
  try {
    switch (method) {
      case 'GET':
        if (resourceId) {
          const { data, error } = await supabase
            .from('plan_tiers')
            .select('*')
            .eq('id', resourceId)
            .single()

          if (error) throw error
          return new Response(
            JSON.stringify({ success: true, data }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        } else {
          const { data, error } = await supabase
            .from('plan_tiers')
            .select('*')
            .order('min_users', { ascending: true })

          if (error) throw error
          return new Response(
            JSON.stringify({ success: true, data }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

      case 'POST':
        const createData = await req!.json()
        const { data: newTier, error: createError } = await supabase
          .from('plan_tiers')
          .insert([createData])
          .select()
          .single()

        if (createError) throw createError
        return new Response(
          JSON.stringify({ success: true, data: newTier }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

      case 'PATCH':
        if (!resourceId) {
          return new Response(
            JSON.stringify({ error: 'Plan tier ID required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const updateData = await req!.json()
        const { data: updatedTier, error: updateError } = await supabase
          .from('plan_tiers')
          .update({ ...updateData, updated_at: new Date().toISOString() })
          .eq('id', resourceId)
          .select()
          .single()

        if (updateError) throw updateError
        return new Response(
          JSON.stringify({ success: true, data: updatedTier }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

      default:
        return new Response(
          JSON.stringify({ error: 'Method not allowed' }),
          { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
}

// Invoice endpoints
async function handleInvoices(supabase: any, method: string, resourceId?: string, action?: string, req?: Request) {
  try {
    switch (method) {
      case 'GET':
        if (resourceId) {
          const { data, error } = await supabase
            .from('subscription_invoices')
            .select(`
              *,
              client:projects(display_name),
              subscription:subscriptions(*)
            `)
            .eq('id', resourceId)
            .single()

          if (error) throw error
          return new Response(
            JSON.stringify({ success: true, data }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        } else {
          const { data, error } = await supabase
            .from('subscription_invoices')
            .select(`
              *,
              client:projects(display_name),
              subscription:subscriptions(*)
            `)
            .order('created_at', { ascending: false })

          if (error) throw error
          return new Response(
            JSON.stringify({ success: true, data }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

      case 'POST':
        if (resourceId && action === 'send') {
          // Send invoice
          const { data: invoice, error: fetchError } = await supabase
            .from('subscription_invoices')
            .select('*')
            .eq('id', resourceId)
            .single()

          if (fetchError) throw fetchError

          const { data: updatedInvoice, error: updateError } = await supabase
            .from('subscription_invoices')
            .update({
              status: 'sent',
              sent_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            })
            .eq('id', resourceId)
            .select()
            .single()

          if (updateError) throw updateError

          return new Response(
            JSON.stringify({ success: true, data: updatedInvoice, message: 'Invoice sent successfully' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        } else if (resourceId && action === 'mark-paid') {
          // Mark invoice as paid
          const { data: updatedInvoice, error: updateError } = await supabase
            .from('subscription_invoices')
            .update({
              status: 'paid',
              paid_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            })
            .eq('id', resourceId)
            .select()
            .single()

          if (updateError) throw updateError

          // Check if we need to unsuspend the subscription
          if (updatedInvoice) {
            const { data: subscription } = await supabase
              .from('subscriptions')
              .select('status')
              .eq('id', updatedInvoice.subscription_id)
              .single()

            if (subscription && subscription.status === 'suspended') {
              await supabase
                .from('subscriptions')
                .update({ status: 'active', updated_at: new Date().toISOString() })
                .eq('id', updatedInvoice.subscription_id)
            }
          }

          return new Response(
            JSON.stringify({ success: true, data: updatedInvoice, message: 'Invoice marked as paid' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        } else {
          // Create new invoice
          const createData = await req!.json()

          // Generate invoice number
          const { data: invoiceNumber, error: numberError } = await supabase
            .rpc('generate_subscription_invoice_number')

          if (numberError) throw numberError

          const { data: newInvoice, error: createError } = await supabase
            .from('subscription_invoices')
            .insert([{
              ...createData,
              invoice_no: invoiceNumber
            }])
            .select()
            .single()

          if (createError) throw createError
          return new Response(
            JSON.stringify({ success: true, data: newInvoice }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

      case 'PATCH':
        if (!resourceId) {
          return new Response(
            JSON.stringify({ error: 'Invoice ID required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const updateData = await req!.json()
        const { data: updatedInvoice, error: updateError } = await supabase
          .from('subscription_invoices')
          .update({ ...updateData, updated_at: new Date().toISOString() })
          .eq('id', resourceId)
          .select()
          .single()

        if (updateError) throw updateError
        return new Response(
          JSON.stringify({ success: true, data: updatedInvoice }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

      default:
        return new Response(
          JSON.stringify({ error: 'Method not allowed' }),
          { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
}

// Reminder Logs endpoints
async function handleReminderLogs(supabase: any, method: string, searchParams: URLSearchParams) {
  if (method !== 'GET') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  try {
    const subscriptionId = searchParams.get('subscription_id')

    let query = supabase
      .from('reminder_logs')
      .select(`
        *,
        subscription:subscriptions(
          *,
          client:projects(display_name),
          plan_tier:plan_tiers(*)
        )
      `)
      .order('sent_at', { ascending: false })

    if (subscriptionId) {
      query = query.eq('subscription_id', subscriptionId)
    }

    const { data, error } = await query

    if (error) throw error

    return new Response(
      JSON.stringify({ success: true, data }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
}
