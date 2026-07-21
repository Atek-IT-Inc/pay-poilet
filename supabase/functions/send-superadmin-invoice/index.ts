import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-user-email, x-user-project-id, x-user-role',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400'
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders
    });
  }

  // Only allow POST requests
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({
      error: 'Method not allowed'
    }), {
      status: 405,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  }

  let client: any = null;

  try {
    const requestId = crypto.randomUUID();
    const startTime = Date.now();

    console.log('send-superadmin-invoice: Starting email sending process', {
      requestId,
      timestamp: new Date().toISOString()
    });

    // Parse request body
    let emailData;
    try {
      emailData = await req.json();
    } catch (parseError: any) {
      console.error('send-superadmin-invoice: Failed to parse request body', {
        error: parseError.message
      });
      return new Response(JSON.stringify({
        success: false,
        error: 'Invalid JSON in request body'
      }), {
        status: 400,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    // Validate required fields
    if (!emailData.to || !emailData.subject || !emailData.html) {
      console.error('send-superadmin-invoice: Missing required fields', {
        requestId,
        hasTo: !!emailData.to,
        hasSubject: !!emailData.subject,
        hasHtml: !!emailData.html
      });
      return new Response(JSON.stringify({
        success: false,
        error: 'Missing required fields: to, subject, or html'
      }), {
        status: 400,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    console.log('send-superadmin-invoice: Email data validated', {
      requestId,
      to: emailData.to,
      subject: emailData.subject,
      htmlLength: emailData.html.length
    });

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch Super Admin SMTP configuration
    console.log('send-superadmin-invoice: Fetching Super Admin SMTP config');
    const { data: smtpConfig, error: configError } = await supabase
      .from('super_admin_smtp_config')
      .select('*')
      .eq('is_active', true)
      .single();

    if (configError || !smtpConfig) {
      console.error('send-superadmin-invoice: Failed to fetch SMTP config', {
        requestId,
        error: configError
      });
      return new Response(JSON.stringify({
        success: false,
        error: 'Super Admin SMTP configuration not found. Please configure SMTP settings first.'
      }), {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    console.log('send-superadmin-invoice: SMTP config loaded', {
      requestId,
      smtp_host: smtpConfig.smtp_host,
      smtp_port: smtpConfig.smtp_port,
      username: smtpConfig.username,
      from_name: smtpConfig.from_name
    });

    // Validate SMTP credentials
    if (!smtpConfig.username || !smtpConfig.app_password) {
      console.error('send-superadmin-invoice: Missing SMTP credentials');
      return new Response(JSON.stringify({
        success: false,
        error: 'SMTP configuration is missing username or app password'
      }), {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    // Create SMTP client with Gmail configuration (matching working send-invoice-email function)
    console.log('send-superadmin-invoice: Creating SMTP client');
    client = new SMTPClient({
      connection: {
        hostname: "smtp.gmail.com",
        port: 465,
        tls: true,
        auth: {
          username: smtpConfig.username,
          password: smtpConfig.app_password
        }
      }
    });

    // Prepare email content (matching working send-invoice-email function structure)
    const emailConfig = {
      from: smtpConfig.username,
      to: emailData.to,
      subject: emailData.subject,
      html: emailData.html,
      content: emailData.text || emailData.html.replace(/<\/?[^>]+(>|$)/g, "") // Strip HTML for text version
    };

    console.log('send-superadmin-invoice: Sending email', {
      requestId,
      from: emailConfig.from,
      to: emailConfig.to,
      subject: emailConfig.subject
    });

    // Send email
    await client.send(emailConfig);

    // Close SMTP connection
    await client.close();
    client = null;

    const duration = Date.now() - startTime;
    console.log('send-superadmin-invoice: Email sent successfully', {
      requestId,
      duration: `${duration}ms`,
      timestamp: new Date().toISOString()
    });

    return new Response(JSON.stringify({
      ok: true,
      success: true,
      message: `Email sent successfully to ${emailData.to}`
    }), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });

  } catch (error: any) {
    console.error('send-superadmin-invoice: Error sending email', {
      error: error.message,
      stack: error.stack,
      timestamp: new Date().toISOString()
    });

    // Ensure SMTP connection is closed
    if (client) {
      try {
        await client.close();
      } catch (closeError) {
        console.error('Error closing SMTP client:', closeError);
      }
    }

    return new Response(JSON.stringify({
      success: false,
      error: error.message || 'Failed to send email'
    }), {
      status: 500,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  }
});

