import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

interface SMTPConfig {
  username: string;
  app_password: string;
  smtp_host: string;
  smtp_port: number;
  use_tls: boolean;
  from_name: string;
}

interface TestEmailRequest {
  smtp_config: SMTPConfig;
  test_email: string;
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

    // Parse request body
    const { smtp_config, test_email }: TestEmailRequest = await req.json()

    console.log('🧪 Testing Super Admin SMTP configuration...')
    console.log(`📧 Test email will be sent to: ${test_email}`)

    // Validate SMTP configuration
    if (!smtp_config.username || !smtp_config.app_password) {
      throw new Error('Username and app password are required')
    }

    // Import denomailer for email sending
    const { SMTPClient } = await import('https://deno.land/x/denomailer@1.6.0/mod.ts')

    // Create SMTP client
    const client = new SMTPClient({
      connection: {
        hostname: smtp_config.smtp_host,
        port: smtp_config.smtp_port,
        tls: smtp_config.use_tls,
        auth: {
          username: smtp_config.username,
          password: smtp_config.app_password,
        },
      },
    })

    // Test email content
    const testSubject = 'PayPilot Super Admin SMTP Test'
    const testContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2563eb;">SMTP Configuration Test</h2>
        <p>This is a test email to verify your Super Admin SMTP configuration.</p>
        
        <div style="background-color: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <h3 style="margin-top: 0; color: #374151;">Configuration Details:</h3>
          <ul style="color: #6b7280;">
            <li><strong>SMTP Host:</strong> ${smtp_config.smtp_host}</li>
            <li><strong>SMTP Port:</strong> ${smtp_config.smtp_port}</li>
            <li><strong>TLS Enabled:</strong> ${smtp_config.use_tls ? 'Yes' : 'No'}</li>
            <li><strong>From Name:</strong> ${smtp_config.from_name}</li>
            <li><strong>Username:</strong> ${smtp_config.username}</li>
          </ul>
        </div>
        
        <div style="background-color: #dcfce7; border: 1px solid #16a34a; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0; color: #15803d;">
            <strong>✅ Success!</strong> If you received this email, your SMTP configuration is working correctly.
          </p>
        </div>
        
        <p style="color: #6b7280; font-size: 14px;">
          Test performed at: ${new Date().toISOString()}<br>
          PayPilot Super Admin Dashboard
        </p>
      </div>
    `

    // Send test email
    await client.send({
      from: `${smtp_config.from_name} <${smtp_config.username}>`,
      to: test_email,
      subject: testSubject,
      content: testContent,
      html: testContent,
    })

    // Close SMTP connection
    await client.close()

    console.log('✅ Test email sent successfully')

    return new Response(
      JSON.stringify({
        success: true,
        message: `Test email sent successfully to ${test_email}. Please check your inbox to confirm SMTP configuration is working.`,
        timestamp: new Date().toISOString()
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    )

  } catch (error) {
    console.error('❌ SMTP test failed:', error)

    // Determine error type and provide helpful message
    let errorMessage = 'Unknown error occurred'
    let errorCode = 'UNKNOWN_ERROR'

    if (error instanceof Error) {
      errorMessage = error.message
      
      // Categorize common SMTP errors
      if (errorMessage.includes('authentication') || errorMessage.includes('auth')) {
        errorCode = 'AUTH_ERROR'
        errorMessage = 'Authentication failed. Please check your username and app password.'
      } else if (errorMessage.includes('connection') || errorMessage.includes('connect')) {
        errorCode = 'CONNECTION_ERROR'
        errorMessage = 'Failed to connect to SMTP server. Please check your host and port settings.'
      } else if (errorMessage.includes('tls') || errorMessage.includes('ssl')) {
        errorCode = 'TLS_ERROR'
        errorMessage = 'TLS/SSL connection failed. Please check your encryption settings.'
      } else if (errorMessage.includes('timeout')) {
        errorCode = 'TIMEOUT_ERROR'
        errorMessage = 'Connection timeout. Please check your network connection and SMTP server settings.'
      }
    }

    return new Response(
      JSON.stringify({
        success: false,
        message: errorMessage,
        error_code: errorCode,
        timestamp: new Date().toISOString(),
        details: error instanceof Error ? error.stack : 'No additional details available'
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    )
  }
})
