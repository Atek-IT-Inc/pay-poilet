import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// UUID validation utility
const isValidUUID = (uuid: string): boolean => {
  if (!uuid || typeof uuid !== 'string') return false;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
};;
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-user-email, x-user-project-id, x-user-role',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400' // Cache preflight for 24 hours
};
serve(async (req)=>{
  // Declare variables outside try-catch to ensure they're accessible in catch block
  let requestId: string;
  let startTime: number;

  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    console.log('send-invoice-email: Handling CORS preflight request', {
      origin: req.headers.get('origin'),
      method: req.headers.get('access-control-request-method'),
      headers: req.headers.get('access-control-request-headers'),
      timestamp: new Date().toISOString()
    });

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
  try {
    requestId = crypto.randomUUID();
    startTime = Date.now();

    console.log('send-invoice-email: Starting email sending process', {
      requestId,
      method: req.method,
      origin: req.headers.get('origin'),
      userAgent: req.headers.get('user-agent'),
      timestamp: new Date().toISOString()
    });

    // Parse request body
    const emailData = await req.json();
    // Validate required fields
    if (!emailData.to || !emailData.subject || !emailData.message) {
      console.error('send-invoice-email: Missing required fields', {
        requestId,
        hasTo: !!emailData.to,
        hasSubject: !!emailData.subject,
        hasMessage: !!emailData.message,
        timestamp: new Date().toISOString()
      });
      return new Response(JSON.stringify({
        success: false,
        error: 'Missing required fields: to, subject, or message'
      }), {
        status: 400,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    console.log('send-invoice-email: Email data received and validated', {
      requestId,
      to: emailData.to,
      cc: emailData.cc,
      subject: emailData.subject,
      messageLength: emailData.message.length,
      timestamp: new Date().toISOString()
    });

    // Get project_id from headers first, then fallback to request body
    let projectId = req.headers.get('x-user-project-id') || req.headers.get('X-User-Project-Id');

    // Debug: Log all relevant headers and body data
    console.log('send-invoice-email: Project ID extraction debug', {
      headerProjectId: projectId,
      bodyProjectId: emailData.project_id,
      allHeaders: Object.fromEntries(req.headers.entries()),
      timestamp: new Date().toISOString()
    });

    // If not found in headers, check the request body
    if (!projectId && emailData.project_id) {
      projectId = emailData.project_id;
      console.log('send-invoice-email: Using project ID from request body', {
        projectId,
        timestamp: new Date().toISOString()
      });
    }

    if (!projectId) {
      console.error('send-invoice-email: No project ID provided in headers or request body', {
        headerProjectId: req.headers.get('x-user-project-id'),
        bodyProjectId: emailData.project_id,
        timestamp: new Date().toISOString()
      });
      return new Response(JSON.stringify({
        success: false,
        error: 'Project ID is required in headers or request body'
      }), {
        status: 400,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    // Handle case where project ID might be duplicated (e.g., "uuid1, uuid2" or ", uuid")
    if (projectId.includes(',')) {
      const parts = projectId.split(',').map(part => part.trim()).filter(part => part.length > 0);
      // Take the first non-empty part
      projectId = parts.length > 0 ? parts[0] : '';
      console.log('send-invoice-email: Cleaned up duplicated project ID', {
        original: req.headers.get('x-user-project-id'),
        parts: parts,
        selected: projectId,
        timestamp: new Date().toISOString()
      });
    }

    // Validate project ID format before proceeding
    if (!isValidUUID(projectId)) {
      console.error('send-invoice-email: Invalid project ID format', {
        projectId,
        isValidUUID: false,
        timestamp: new Date().toISOString()
      });
      return new Response(JSON.stringify({
        success: false,
        error: `Invalid project ID format: ${projectId}. Expected a valid UUID.`
      }), {
        status: 400,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    console.log('send-invoice-email: Using validated project ID', {
      projectId,
      timestamp: new Date().toISOString()
    });

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check if custom from email is provided (for Super Admin invitations)
    const customFromEmail = emailData.fromEmail;
    const customFromName = emailData.fromName;

    let emailConfigData, emailConfigError;

    if (customFromEmail) {
      // Use Super Admin SMTP configuration for custom from emails
      console.log('send-invoice-email: Using Super Admin SMTP for custom from email', {
        customFromEmail,
        customFromName,
        timestamp: new Date().toISOString()
      });

      const { data: superAdminConfig, error: superAdminError } = await supabase
        .from('super_admin_smtp_config')
        .select('username, app_password')
        .eq('is_active', true)
        .single();

      emailConfigData = superAdminConfig;
      emailConfigError = superAdminError;

    } else {
      // Get project-specific email configuration
      console.log('send-invoice-email: Fetching project email configuration', {
        projectId,
        timestamp: new Date().toISOString()
      });

      const { data: projectConfig, error: projectError } = await supabase
        .from('emailconfig')
        .select('username, app_password')
        .eq('project_id', projectId)
        .maybeSingle();

      emailConfigData = projectConfig;
      emailConfigError = projectError;
    }

    if (emailConfigError) {
      console.error('send-invoice-email: Database error fetching email config', {
        error: emailConfigError.message,
        code: emailConfigError.code,
        projectId,
        timestamp: new Date().toISOString()
      });
      return new Response(JSON.stringify({
        success: false,
        error: `Database error: ${emailConfigError.message}`
      }), {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    if (!emailConfigData) {
      console.error('send-invoice-email: No email configuration found', {
        projectId,
        timestamp: new Date().toISOString()
      });
      return new Response(JSON.stringify({
        success: false,
        error: 'Email configuration not found for this project. Please configure email settings in the Settings page.'
      }), {
        status: 404,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    // Validate email configuration completeness
    if (!emailConfigData.username || !emailConfigData.app_password) {
      console.error('send-invoice-email: Incomplete email configuration', {
        projectId,
        hasUsername: !!emailConfigData.username,
        hasPassword: !!emailConfigData.app_password,
        timestamp: new Date().toISOString()
      });
      return new Response(JSON.stringify({
        success: false,
        error: 'Email configuration is incomplete. Please ensure both username and app password are configured.'
      }), {
        status: 400,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    console.log('send-invoice-email: Email configuration validated successfully', {
      projectId,
      username: emailConfigData.username,
      timestamp: new Date().toISOString()
    });

    const emailUser = emailConfigData.username;
    const emailPassword = emailConfigData.app_password;

    // Set from email and name
    const fromEmail = customFromEmail || emailUser;
    const fromName = customFromName || 'PayPilot';

    console.log('Using Gmail SMTP with user:', emailUser);
    if (customFromEmail) {
      console.log('Using custom from email:', fromEmail, 'with name:', fromName);
    }

    // Validate that we have both username and password
    if (!emailUser || !emailPassword) {
      throw new Error('Email configuration is missing username or app password');
    }

    // Create SMTP client with Gmail configuration and enhanced settings
    const client = new SMTPClient({
      connection: {
        hostname: "smtp.gmail.com",
        port: 465,
        tls: true,
        auth: {
          username: emailUser,
          password: emailPassword
        }
      }
    });
    console.log('📡 Connecting to Gmail SMTP server...');
    // Prepare email content using denomailer's simple HTML structure
    console.log('📧 Preparing email content...');
    // Parse email addresses - denomailer expects arrays for multiple recipients
    const parseEmailAddresses = (emailString)=>{
      if (!emailString || !emailString.trim()) return [];
      return emailString.split(',').map((email)=>email.trim()).filter((email)=>email.length > 0 && email.includes('@'));
    };
    const toEmails = parseEmailAddresses(emailData.to);
    const ccEmails = emailData.cc ? parseEmailAddresses(emailData.cc) : [];
    console.log('📧 Parsed email addresses:', {
      to: toEmails,
      cc: ccEmails,
      toCount: toEmails.length,
      ccCount: ccEmails.length
    });
    // Validate that we have at least one valid TO email
    if (toEmails.length === 0) {
      throw new Error('No valid emails provided in TO field!');
    }
    // Convert HTML to plain text for email clients that don't support HTML
    //const htmlToText = (html: string): string => {
    //   return html
    //     .replace(/<br\s*\/?>/gi, '\n')
    //     .replace(/<\/p>/gi, '\n\n')
    //     .replace(/<p[^>]*>/gi, '')
    //     .replace(/<a[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/gi, '$2 ($1)')
    //     .replace(/<[^>]*>/g, '')
    //     .replace(/&nbsp;/g, ' ')
    //     .replace(/&amp;/g, '&')
    //     .replace(/&lt;/g, '<')
    //     .replace(/&gt;/g, '>')
    //     .replace(/&quot;/g, '"')
    //     .replace(/\n\s*\n\s*\n/g, '\n\n')
    //     .trim();
    // };
    const raw = emailData.message;

    // Check if the message is already HTML (contains HTML tags)
    const isHtmlContent = /<[a-z][\s\S]*>/i.test(raw);

    let htmlBody: string;
    if (isHtmlContent) {
      // If it's already HTML, use it as-is
      htmlBody = raw;
      console.log('📧 Using provided HTML content as-is');
    } else {
      // If it's plain text, convert to HTML by wrapping lines in <p> tags
      htmlBody = raw.split(/\r?\n/) // break on each newline
        .map((line) => `<p>${line}</p>`) // wrap in <p>…</p>
        .join('');
      console.log('📧 Converting plain text to HTML');
    }
    // Use denomailer with both HTML and text versions for better compatibility
    const emailContent = {
      from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
      to: toEmails.length === 1 ? toEmails[0] : toEmails,
      subject: emailData.subject,
      html: htmlBody,
      text: raw
    };
    // Add CC if provided and valid
    if (ccEmails.length > 0) {
      emailContent.cc = ccEmails.length === 1 ? ccEmails[0] : ccEmails; // Single string or array
    }
    console.log('📤 Sending HTML email via Gmail SMTP...');
    console.log('📋 Email details:', {
      to: emailContent.to,
      cc: emailContent.cc,
      subject: emailContent.subject,
      messageLength: emailData.message.length,
      contentType: 'text/html',
      toEmailCount: Array.isArray(emailContent.to) ? emailContent.to.length : 1,
      ccEmailCount: emailContent.cc ? Array.isArray(emailContent.cc) ? emailContent.cc.length : 1 : 0
    });
    // Send the email using denomailer
    try {
      console.log('📤 Attempting to send email via Gmail SMTP...');
      await client.send(emailContent);
      console.log('✅ Email sent successfully via Gmail SMTP!');
    } catch (smtpError) {
      console.error('❌ SMTP sending failed:', smtpError);

      // Enhanced error handling for common Gmail SMTP issues
      const errorMessage = smtpError.message || 'Unknown SMTP error';

      if (errorMessage.includes('535') && errorMessage.includes('Username and Password not accepted')) {
        throw new Error('Gmail authentication failed. Please verify that:\n1. The email address is correct\n2. App Password is valid (not regular password)\n3. 2-Factor Authentication is enabled\n4. App Password was generated recently');
      } else if (errorMessage.includes('534') && errorMessage.includes('Application-specific password required')) {
        throw new Error('Gmail requires an App Password. Please generate an App Password in your Google Account settings and use it instead of your regular password.');
      } else if (errorMessage.includes('530') && errorMessage.includes('Must issue a STARTTLS command first')) {
        throw new Error('SMTP TLS configuration error. Please contact support.');
      } else if (errorMessage.includes('550') && errorMessage.includes('recipient')) {
        throw new Error('Invalid recipient email address. Please check the email addresses and try again.');
      } else {
        throw new Error(`SMTP Error: ${errorMessage}`);
      }
    } finally{
      // Always close the SMTP connection
      try {
        await client.close();
        console.log('📡 SMTP connection closed');
      } catch (closeError) {
        console.warn('⚠️ Warning: Failed to close SMTP connection:', closeError);
      }
    }
    const response = {
      success: true,
      message: `HTML email sent successfully to ${toEmails.join(', ')}${ccEmails.length > 0 ? ` (CC: ${ccEmails.join(', ')})` : ''} via Gmail SMTP`,
      details: {
        to: toEmails,
        cc: ccEmails.length > 0 ? ccEmails : undefined,
        subject: emailData.subject,
        message_length: emailData.message.length,
        html_length: emailData.message.length,
        content_type: 'text/html',
        smtp_server: 'smtp.gmail.com:465',
        timestamp: new Date().toISOString(),
        method: 'denomailer_smtp_html_multiple',
        recipient_count: toEmails.length + ccEmails.length
      }
    };
    const processingTime = Date.now() - startTime;
    console.log('send-invoice-email: Email sending completed successfully', {
      requestId,
      processingTimeMs: processingTime,
      projectId,
      recipientCount: toEmails.length + ccEmails.length,
      timestamp: new Date().toISOString(),
      details: response.details
    });

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  } catch (error) {
    const processingTime = startTime ? Date.now() - startTime : 0;
    console.error('send-invoice-email: Error in email function', {
      requestId: requestId || 'unknown',
      processingTimeMs: processingTime,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: new Date().toISOString()
    });

    let errorMessage = 'Internal server error';
    let statusCode = 500;
    if (error instanceof Error) {
      // Handle specific SMTP errors with detailed logging
      if (error.message.includes('SMTP Error')) {
        errorMessage = error.message;
        statusCode = 502; // Bad Gateway - SMTP server issue
        console.error('send-invoice-email: SMTP server error', {
          requestId: requestId || 'unknown',
          error: error.message,
          timestamp: new Date().toISOString()
        });
      } else if (error.message.includes('authentication') || error.message.includes('Invalid login') || error.message.includes('Gmail authentication failed')) {
        errorMessage = error.message.includes('Gmail authentication failed') ? error.message : 'Email authentication failed. Please check Gmail credentials.';
        statusCode = 401; // Unauthorized
        console.error('send-invoice-email: Authentication error', {
          requestId: requestId || 'unknown',
          error: error.message,
          timestamp: new Date().toISOString()
        });
      } else if (error.message.includes('timeout') || error.message.includes('Connection timeout')) {
        errorMessage = 'Email server connection timeout. Please try again.';
        statusCode = 504; // Gateway Timeout
        console.error('send-invoice-email: Timeout error', {
          requestId: requestId || 'unknown',
          error: error.message,
          timestamp: new Date().toISOString()
        });
      } else if (error.message.includes('Network') || error.message.includes('ENOTFOUND')) {
        errorMessage = 'Network connection error. Please check internet connection.';
        statusCode = 503; // Service Unavailable
        console.error('send-invoice-email: Network error', {
          requestId: requestId || 'unknown',
          error: error.message,
          timestamp: new Date().toISOString()
        });
      } else if (error.message.includes('Invalid recipients') || error.message.includes('recipient')) {
        errorMessage = 'Invalid email address provided.';
        statusCode = 400; // Bad Request
        console.error('send-invoice-email: Invalid recipient error', {
          requestId: requestId || 'unknown',
          error: error.message,
          timestamp: new Date().toISOString()
        });
      } else {
        errorMessage = error.message;
        console.error('send-invoice-email: Unhandled error', {
          requestId: requestId || 'unknown',
          error: error.message,
          timestamp: new Date().toISOString()
        });
      }
    }
    return new Response(JSON.stringify({
      success: false,
      error: errorMessage,
      details: {
        original_error: error instanceof Error ? error.message : String(error),
        timestamp: new Date().toISOString(),
        function: 'send-invoice-email'
      }
    }), {
      status: statusCode,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  }
});
