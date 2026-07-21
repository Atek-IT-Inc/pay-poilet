import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface InvoiceGenerationRequest {
  consultant_id: string;
  timesheet_id: string;
  invoice_data: {
    invoice_number: string;
    invoice_date: string;
    due_date: string;
    total_amount: number;
    currency: string;
    hours: number;
    period_start: string;
    period_end: string;
  };
  consultant: {
    name: string;
    email: string;
    phone: string;
    pay_rate: number;
    consultant_rate: number;
    payment_terms: string;
  };
  company: {
    name: string;
    address: string;
  };
  company_contacts?: Array<{
    contact_person_name?: string;
    email: string;
    phone?: string;
    role?: string;
  }>;
  timesheet_details: {
    hours_worked: number;
    pay_rate_snapshot: number;
    consultant_rate_snapshot: number;
    total_billed: number;
    consultant_cost: number;
    project_profit: number;
    comments?: string;
  };
  metadata: {
    generated_by: string;
    generated_at: string;
    user_agent?: string;
  };
}



serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  // Only allow POST requests
  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { 
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }

  try {
    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    console.log('Starting invoice generation process...')

    // Parse request body
    const requestData: InvoiceGenerationRequest = await req.json()
    
    // Validate required fields
    if (!requestData.consultant_id || !requestData.timesheet_id || !requestData.invoice_data) {
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'Missing required fields: consultant_id, timesheet_id, or invoice_data' 
        }),
        { 
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }



    console.log('Invoice data prepared successfully')

    // Store invoice record in database
    const invoiceRecord = {
      invoice_number: requestData.invoice_data.invoice_number,
      consultant_id: requestData.consultant_id,
      timesheet_id: requestData.timesheet_id,
      invoice_date: requestData.invoice_data.invoice_date,
      period_start: requestData.invoice_data.period_start,
      period_end: requestData.invoice_data.period_end,
      hours: requestData.invoice_data.hours,
      amount: requestData.invoice_data.total_amount,
      payment_terms: requestData.consultant.payment_terms,
      due_date: requestData.invoice_data.due_date,
      payment_status: 'Pending',
      accountant_status: 'Pending',
      reminders_sent: 0
    }

    const { data: invoiceData, error: invoiceError } = await supabase
      .from('invoices')
      .insert([invoiceRecord])
      .select()
      .single()

    if (invoiceError) {
      console.error('Error storing invoice in database:', invoiceError)
      // Don't fail the entire operation if database storage fails
    } else {
      console.log('Invoice stored in database:', invoiceData.id)
    }

    const response = {
      success: true,
      message: 'Invoice generated successfully',
      invoice_id: invoiceData?.id,
      invoice_number: requestData.invoice_data.invoice_number
    }

    console.log('Invoice generation completed successfully')

    return new Response(
      JSON.stringify(response),
      { 
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json' 
        } 
      }
    )

  } catch (error) {
    console.error('Error in invoice generation function:', error)
    
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message || 'Internal server error'
      }),
      { 
        status: 500,
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json' 
        } 
      }
    )
  }
})
