import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface PaymentEmailRequest {
  consultant_email: string;
  consultant_name: string;
  company_name: string;
  period_month: string;
  gross_usd: number;
  fx_rate: number;
  gross_inr: number;
  tax_percentage: number;
  tax_amount: number;
  advance_deduction: number;
  net_inr: number;
  payment_date: string;
  pay_location: string;
  comments?: string;
}

const generateEmailTemplate = (paymentDetails: PaymentEmailRequest): string => {
  const formatCurrency = (amount: number, currency: string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Payment Confirmation</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #2563eb; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #f8fafc; padding: 30px; border-radius: 0 0 8px 8px; }
        .payment-details { background-color: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #10b981; }
        .detail-row { display: flex; justify-content: space-between; margin: 10px 0; padding: 8px 0; border-bottom: 1px solid #e5e7eb; }
        .detail-label { font-weight: bold; color: #374151; }
        .detail-value { color: #1f2937; }
        .highlight { background-color: #dcfce7; padding: 15px; border-radius: 6px; margin: 20px 0; }
        .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #d1d5db; color: #6b7280; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Payment Confirmation</h1>
        <p>Your payment has been processed successfully</p>
    </div>

    <div class="content">
        <p>Dear <strong>${paymentDetails.consultant_name}</strong>,</p>

        <p>We are pleased to confirm that your payment for the period <strong>${paymentDetails.period_month}</strong> has been processed successfully.</p>

        <div class="payment-details">
            <h3 style="margin-top: 0; color: #1f2937;">Payment Details</h3>

            <div class="detail-row">
                <span class="detail-label">Consultant:</span>
                <span class="detail-value">${paymentDetails.consultant_name}</span>
            </div>

            <div class="detail-row">
                <span class="detail-label">Company:</span>
                <span class="detail-value">${paymentDetails.company_name}</span>
            </div>

            <div class="detail-row">
                <span class="detail-label">Period:</span>
                <span class="detail-value">${paymentDetails.period_month}</span>
            </div>

            <div class="detail-row">
                <span class="detail-label">Gross Amount (USD):</span>
                <span class="detail-value">${formatCurrency(paymentDetails.gross_usd, 'USD')}</span>
            </div>

            <div class="detail-row">
                <span class="detail-label">Exchange Rate:</span>
                <span class="detail-value">${paymentDetails.fx_rate}</span>
            </div>

            <div class="detail-row">
                <span class="detail-label">Gross Amount (INR):</span>
                <span class="detail-value">${formatCurrency(paymentDetails.gross_inr, 'INR')}</span>
            </div>

            <div class="detail-row">
                <span class="detail-label">Tax Amount (${paymentDetails.tax_percentage}%):</span>
                <span class="detail-value">${formatCurrency(paymentDetails.tax_amount, 'INR')}</span>
            </div>

            ${paymentDetails.advance_deduction > 0 ? `
            <div class="detail-row">
                <span class="detail-label">Advance Deduction:</span>
                <span class="detail-value">${formatCurrency(paymentDetails.advance_deduction, 'INR')}</span>
            </div>
            ` : ''}

            <div class="detail-row" style="border-bottom: 2px solid #10b981; font-weight: bold; font-size: 1.1em;">
                <span class="detail-label">Net Amount (INR):</span>
                <span class="detail-value" style="color: #10b981;">${formatCurrency(paymentDetails.net_inr, 'INR')}</span>
            </div>

            <div class="detail-row">
                <span class="detail-label">Payment Date:</span>
                <span class="detail-value">${formatDate(paymentDetails.payment_date)}</span>
            </div>

            <div class="detail-row">
                <span class="detail-label">Payment Location:</span>
                <span class="detail-value">${paymentDetails.pay_location}</span>
            </div>
        </div>

        <div class="highlight">
            <p><strong>Payment Status: PAID ✓</strong></p>
            <p>The payment has been processed and should reflect in your account within 1-2 business days.</p>
        </div>

        ${paymentDetails.comments ? `
        <div style="background-color: #fef3c7; padding: 15px; border-radius: 6px; margin: 20px 0;">
            <p><strong>Additional Notes:</strong></p>
            <p>${paymentDetails.comments}</p>
        </div>
        ` : ''}

        <p>If you have any questions regarding this payment, please don't hesitate to contact us.</p>

        <p>Thank you for your continued partnership with us.</p>

        <p>Best regards,<br>
        <strong>ATEK Development Team</strong><br>
        Email: tech.atekdev@gmail.com</p>
    </div>

    <div class="footer">
        <p>This is an automated email. Please do not reply to this message.</p>
        <p>© ${new Date().getFullYear()} ATEK. All rights reserved.</p>
    </div>
</body>
</html>
  `.trim();
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  // Only allow POST requests
  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Method not allowed. Only POST requests are supported.'
      }),
      {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }

  try {
    console.log('Starting payment email notification process...')

    // Validate content type
    const contentType = req.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      console.error('Invalid content type:', contentType)
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Invalid content type. Expected application/json.'
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Parse request body with better error handling
    let paymentData: PaymentEmailRequest
    try {
      const body = await req.text()
      console.log('Raw request body:', body)

      if (!body || body.trim() === '') {
        throw new Error('Empty request body')
      }

      paymentData = JSON.parse(body)
    } catch (parseError) {
      console.error('Error parsing request body:', parseError)
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Invalid JSON in request body',
          details: parseError.message
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Validate required fields with detailed error messages
    const requiredFields = [
      { field: 'consultant_email', type: 'string', description: 'consultant email address' },
      { field: 'consultant_name', type: 'string', description: 'consultant name' },
      { field: 'company_name', type: 'string', description: 'company name' },
      { field: 'period_month', type: 'string', description: 'payment period' },
      { field: 'gross_usd', type: 'number', description: 'gross USD amount' },
      { field: 'fx_rate', type: 'number', description: 'exchange rate' },
      { field: 'gross_inr', type: 'number', description: 'gross INR amount' },
      { field: 'tax_percentage', type: 'number', description: 'tax percentage' },
      { field: 'tax_amount', type: 'number', description: 'tax amount' },
      { field: 'advance_deduction', type: 'number', description: 'advance deduction' },
      { field: 'net_inr', type: 'number', description: 'net INR amount' },
      { field: 'payment_date', type: 'string', description: 'payment date' },
      { field: 'pay_location', type: 'string', description: 'payment location' }
    ]

    for (const { field, type, description } of requiredFields) {
      const value = paymentData[field];

      if (value === undefined || value === null || value === '') {
        console.error(`Validation failed: Missing ${description} (${field})`);
        return new Response(
          JSON.stringify({
            success: false,
            error: `Missing required field: ${description} (${field})`,
            details: `The ${description} is required but was not provided in the request.`
          }),
          {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        )
      }

      // Type validation for numbers
      if (type === 'number' && (isNaN(Number(value)) || Number(value) < 0)) {
        console.error(`Validation failed: Invalid ${description} (${field}): ${value}`);
        return new Response(
          JSON.stringify({
            success: false,
            error: `Invalid ${description}: must be a positive number`,
            details: `The ${description} (${field}) must be a valid positive number, but received: ${value}`
          }),
          {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        )
      }

      // Email validation
      if (field === 'consultant_email' && !value.includes('@')) {
        console.error(`Validation failed: Invalid email format: ${value}`);
        return new Response(
          JSON.stringify({
            success: false,
            error: 'Invalid email format',
            details: `The consultant email address "${value}" is not in a valid format.`
          }),
          {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        )
      }
    }

    console.log('Payment data received successfully:', paymentData.consultant_name)

    // Get project_id from headers (handle potential duplicates from global and manual headers)
    let projectId = req.headers.get('x-user-project-id') || req.headers.get('X-User-Project-Id');
    if (!projectId) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Project ID is required in headers'
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Handle case where project ID might be duplicated (e.g., "uuid1, uuid2" or ", uuid")
    if (projectId.includes(',')) {
      const parts = projectId.split(',').map(part => part.trim()).filter(part => part.length > 0);
      // Take the first non-empty part
      projectId = parts.length > 0 ? parts[0] : '';
      console.log('send-payment-email: Cleaned up duplicated project ID', {
        original: req.headers.get('x-user-project-id'),
        parts: parts,
        selected: projectId,
        timestamp: new Date().toISOString()
      });
    }

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get email configuration from database
    console.log('Fetching email configuration for project:', projectId)
    const { data: emailConfigData, error: emailConfigError } = await supabase
      .from('emailconfig')
      .select('username, app_password')
      .eq('project_id', projectId)
      .single()

    if (emailConfigError || !emailConfigData) {
      console.error('Email configuration not found:', emailConfigError)
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Email configuration not found. Please configure email settings in the Settings page.'
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    const emailUser = emailConfigData.username
    const emailPassword = emailConfigData.app_password

    // Generate email content
    const emailHtml = generateEmailTemplate(paymentData)
    const emailSubject = `Payment Confirmation - ${paymentData.period_month} - ${formatCurrency(paymentData.net_inr, 'INR')}`

    console.log(`Sending email to: ${paymentData.consultant_email}`)
    console.log(`Email subject: ${emailSubject}`)
    console.log(`Email HTML length: ${emailHtml.length} characters`)

    // Validate email content
    if (!emailHtml || emailHtml.length === 0) {
      throw new Error('Generated email HTML is empty');
    }

    if (!paymentData.consultant_email || !paymentData.consultant_email.includes('@')) {
      throw new Error('Invalid recipient email address');
    }

    // Send email using direct SMTP via denomailer
    let client: SMTPClient | null = null;
    try {
      console.log('Attempting to send email via Gmail SMTP...');

      // Create SMTP client with proper Gmail configuration
      client = new SMTPClient({
        connection: {
          hostname: "smtp.gmail.com",
          port: 465,
          tls: true,
          auth: {
            username: emailUser,
            password: emailPassword,
          },
        },
      });

      // Create plain text version of the email
      const plainTextContent = emailHtml
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();

      // Prepare email configuration using denomailer's mimeContent to avoid MIME wrapper issues
      const emailConfig = {
        from: emailUser,
        to: paymentData.consultant_email,
        subject: emailSubject,
        mimeContent: [
          {
            mimeType: "text/html",
            content: emailHtml
          }
        ]
      };

      console.log('Email config:', {
        from: emailConfig.from,
        to: emailConfig.to,
        subject: emailConfig.subject,
        contentLength: emailConfig.content.length
      });

      // Send the email
      await client.send(emailConfig);

      // CRITICAL: Close the SMTP connection to prevent CPU timeout
      await client.close();
      client = null; // Mark as closed

      console.log('Email sent successfully via Gmail SMTP');

    } catch (emailError) {
      console.error('Email sending failed:', emailError.message);
      console.error('Email error details:', emailError);

      // Ensure SMTP connection is closed even on error
      if (client) {
        try {
          await client.close();
        } catch (closeError) {
          console.error('Error closing SMTP client:', closeError);
        }
      }

      throw new Error(`Email sending failed: ${emailError.message}`);
    }

    const response = {
      success: true,
      message: 'Payment confirmation email sent successfully',
      recipient: paymentData.consultant_email,
      consultant_name: paymentData.consultant_name,
      period: paymentData.period_month
    }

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
    console.error('Error in payment email function:', error)

    return new Response(
      JSON.stringify({
        success: false,
        error: 'Internal server error',
        details: error.message
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})

// Helper function for currency formatting (used in email template)
function formatCurrency(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 2
  }).format(amount);
}


