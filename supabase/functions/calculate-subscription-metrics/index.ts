import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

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
    // Create Supabase client with service role key
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    // Parse request body
    const { date } = await req.json().catch(() => ({}))
    const targetDate = date || new Date().toISOString().split('T')[0]

    console.log(`📊 Calculating subscription metrics for date: ${targetDate}`)

    // Call the database function to calculate metrics
    const { error: calcError } = await supabaseClient
      .rpc('calculate_subscription_metrics', { target_date: targetDate })

    if (calcError) {
      console.error('❌ Error calculating metrics:', calcError)
      throw calcError
    }

    console.log('✅ Metrics calculated successfully')

    // Fetch the calculated metrics to return
    const { data: metrics, error: fetchError } = await supabaseClient
      .from('subscription_metrics')
      .select('*')
      .eq('metric_date', targetDate)
      .eq('metric_type', 'daily')
      .single()

    if (fetchError && fetchError.code !== 'PGRST116') { // PGRST116 = no rows returned
      console.error('⚠️ Error fetching metrics:', fetchError)
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Subscription metrics calculated successfully',
        date: targetDate,
        metrics: metrics || null
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    )

  } catch (error) {
    console.error('❌ Function error:', error)
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message || 'An error occurred while calculating metrics'
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    )
  }
})

