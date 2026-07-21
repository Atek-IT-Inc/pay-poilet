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

    console.log('send-superadmin-reminder: Starting reminder email sending process', {
      requestId,
      timestamp: new Date().toISOString()
    });

    // Parse request body
    let emailData;
    try {
      emailData = await req.json();
    } catch (parseError: any) {
      console.error('send-superadmin-reminder: Failed to parse request body', {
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

    // Support two modes: manual (from UI) and automated (from scheduled jobs)
    const isManualMode = emailData.mode === 'manual' || (!emailData.mode && emailData.to);
    const isAutomatedMode = emailData.mode === 'automated';

    console.log('send-superadmin-reminder: Mode detected', {
      requestId,
      isManualMode,
      isAutomatedMode,
      mode: emailData.mode
    });

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch Super Admin SMTP configuration
    console.log('send-superadmin-reminder: Fetching Super Admin SMTP config');
    const { data: smtpConfig, error: configError } = await supabase
      .from('super_admin_smtp_config')
      .select('*')
      .eq('is_active', true)
      .single();

    if (configError || !smtpConfig) {
      console.error('send-superadmin-reminder: Failed to fetch SMTP config', {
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

    console.log('send-superadmin-reminder: SMTP config loaded', {
      requestId,
      smtp_host: smtpConfig.smtp_host,
      smtp_port: smtpConfig.smtp_port,
      username: smtpConfig.username,
      from_name: smtpConfig.from_name
    });

    // Validate SMTP credentials
    if (!smtpConfig.username || !smtpConfig.app_password) {
      console.error('send-superadmin-reminder: Missing SMTP credentials');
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

    // Prepare email content based on mode
    let emailConfig;

    if (isManualMode) {
      // Manual mode: UI provides to, subject, message
      if (!emailData.to || !emailData.subject || !emailData.message) {
        console.error('send-superadmin-reminder: Missing required fields for manual mode', {
          requestId,
          hasTo: !!emailData.to,
          hasSubject: !!emailData.subject,
          hasMessage: !!emailData.message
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

      // Fetch PDF URL for subscription reminder (same approach as invoice emails)
      let invoiceFileUrl: string | null = null;
      let invoiceNumber: string | null = null;

      try {
        // Extract subscription_id and invoice_number from the email data if provided
        const subscriptionId = emailData.subscription_id;
        const extractedInvoiceNumber = emailData.invoice_number;

        if (subscriptionId && extractedInvoiceNumber) {
          console.log('send-superadmin-reminder: Fetching PDF URL for subscription', {
            subscriptionId,
            invoiceNumber: extractedInvoiceNumber
          });

          const { data: rows, error: invFetchError } = await supabaseAdmin
            .from('subscription_invoices')
            .select('pdf_url, invoice_file_url, invoice_number')
            .eq('subscription_id', subscriptionId)
            .eq('invoice_number', extractedInvoiceNumber)
            .order('created_at', { ascending: false })
            .limit(1);

          if (!invFetchError && rows && rows.length > 0) {
            // Prefer pdf_url, fallback to invoice_file_url
            invoiceFileUrl = rows[0].pdf_url || rows[0].invoice_file_url || null;
            invoiceNumber = rows[0].invoice_number || extractedInvoiceNumber;
            console.log('send-superadmin-reminder: PDF URL found', {
              invoiceFileUrl: !!invoiceFileUrl,
              invoiceNumber
            });
          }
        }
      } catch (err) {
        console.warn('send-superadmin-reminder: Unable to fetch PDF URL for email link:', err);
      }

      // Convert plain text message to HTML if needed - improved HTML detection
      let raw = emailData.message;

      // Create PDF download button HTML (clean format, same as invoice emails)
      const pdfButtonHtml = invoiceFileUrl
        ? `<div style="margin: 20px 0; padding: 0; text-align: center;">
             <p style="margin: 10px 0 5px 0;"><a href="${invoiceFileUrl}" target="_blank" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: 500;">Download Invoice PDF</a></p>
             <p style="margin: 5px 0 0 0; color: #666; font-size: 12px;">Invoice Number: ${invoiceNumber || 'N/A'}</p>
           </div>`
        : '';

      // Replace the PDF button placeholder in the template with actual button HTML
      raw = raw.replace('[PDF_DOWNLOAD_BUTTON]', pdfButtonHtml);

      // Check if the message is already HTML (contains HTML tags)
      const isHtmlContent = /<[a-z][\s\S]*>/i.test(raw);

      let htmlContent: string;
      if (isHtmlContent) {
        // If it's already HTML, use it as-is (PDF button already embedded)
        htmlContent = raw;
        console.log('📧 Using provided HTML content with embedded PDF button for manual mode');
      } else {
        // If it's plain text, convert to HTML (PDF button already embedded in raw content)
        htmlContent = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; white-space: pre-wrap; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    a { color: #2563eb; text-decoration: underline; }
    a:hover { color: #1d4ed8; }
  </style>
</head>
<body>
  <div class="container">
    ${raw.replace(/\n/g, '<br>')}
  </div>
</body>
</html>`;
        console.log('📧 Converting plain text to HTML with embedded PDF button for manual mode');
      }

      emailConfig = {
        from: smtpConfig.username,
        to: emailData.to,
        subject: emailData.subject,
        html: htmlContent,
        content: raw.replace(/<\/?[^>]+(>|$)/g, "") // Strip HTML for text version
      };

      console.log('send-superadmin-reminder: Manual mode email prepared', {
        requestId,
        to: emailConfig.to,
        subject: emailConfig.subject,
        hasPdfLink: !!invoiceFileUrl
      });

    } else if (isAutomatedMode) {
      // Automated mode: subscription_id provided, fetch invoice and build email
      if (!emailData.subscription_id) {
        console.error('send-superadmin-reminder: Missing subscription_id for automated mode');
        return new Response(JSON.stringify({
          success: false,
          error: 'Missing subscription_id for automated mode'
        }), {
          status: 400,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json'
          }
        });
      }

      // Fetch subscription details
      const { data: subscription, error: subError } = await supabase
        .from('subscriptions')
        .select('*, project:projects(display_name, admin_email, company_email)')
        .eq('id', emailData.subscription_id)
        .single();

      if (subError || !subscription) {
        console.error('send-superadmin-reminder: Subscription not found', {
          requestId,
          subscription_id: emailData.subscription_id,
          error: subError
        });
        return new Response(JSON.stringify({
          success: false,
          error: 'Subscription not found'
        }), {
          status: 404,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json'
          }
        });
      }

      // Fetch invoice for this subscription
      const { data: invoices, error: invError } = await supabase
        .from('subscription_invoices')
        .select('*')
        .eq('subscription_id', emailData.subscription_id)
        .order('created_at', { ascending: false })
        .limit(1);

      if (invError || !invoices || invoices.length === 0) {
        console.warn('send-superadmin-reminder: No invoice found for subscription, skipping', {
          requestId,
          subscription_id: emailData.subscription_id
        });
        return new Response(JSON.stringify({
          success: false,
          error: 'No invoice found for this subscription. Reminder email not sent.',
          skipped: true
        }), {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json'
          }
        });
      }

      const invoice = invoices[0];
      const projectEmail = subscription.project?.admin_email || subscription.project?.company_email;
      const projectName = subscription.project?.display_name || 'Project';
      const invoiceNumber = invoice.invoice_number || 'N/A';
      const pdfUrl = invoice.pdf_url;

      if (!projectEmail) {
        console.error('send-superadmin-reminder: No email found for project');
        return new Response(JSON.stringify({
          success: false,
          error: 'No email address found for project'
        }), {
          status: 400,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json'
          }
        });
      }

      // Build automated reminder email
      const subject = `Subscription Renewal Reminder - Invoice ${invoiceNumber} - ${projectName}`;
      const pdfLink = pdfUrl ? `\n\n📄 Download Invoice PDF: Invoice ${invoiceNumber}\nClick here: ${pdfUrl}` : '';
      const message = `Dear ${projectName} Team,

This is an automated reminder about your upcoming subscription renewal.

Invoice Details:
- Invoice Number: ${invoiceNumber}
- Project: ${projectName}
- Due Date: ${invoice.due_date || 'N/A'}
- Amount: $${invoice.amount_usd || 'N/A'} USD

⚠️ Action Required: Please ensure payment is processed by the due date to avoid service interruption.${pdfLink}

If payment has already been processed, please disregard this notice.

If you have any questions, please contact us.

Best regards,
Super Admin Team`;

      // Create HTML version with styled PDF download button
      const pdfButtonHtml = pdfUrl
        ? `<div style="margin-top: 20px; padding: 12px; background-color: #f0f9ff; border-left: 4px solid #2563eb; border-radius: 4px;">
             <span style="font-size: 16px;">📄</span>
             <a href="${pdfUrl}" target="_blank" style="color: #2563eb; text-decoration: none; font-weight: 600; font-size: 15px;">
               Download Invoice PDF (${invoiceNumber})
             </a>
           </div>`
        : '';

      // Check if the message is already HTML (contains HTML tags) - automated mode
      const messageWithoutPdfLink = message.replace(pdfLink, '');
      const isHtmlContent = /<[a-z][\s\S]*>/i.test(messageWithoutPdfLink);

      let htmlContent: string;
      if (isHtmlContent) {
        // If it's already HTML, use it as-is and append PDF button
        htmlContent = `${messageWithoutPdfLink}${pdfButtonHtml}`;
        console.log('📧 Using provided HTML content as-is for automated mode');
      } else {
        // If it's plain text, convert to HTML
        htmlContent = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    a { color: #2563eb; text-decoration: underline; }
    a:hover { color: #1d4ed8; }
  </style>
</head>
<body>
  <div class="container">
    ${messageWithoutPdfLink.split(/\r?\n/)
      .map((line) => `<p>${line}</p>`)
      .join('')}
    ${pdfButtonHtml}
  </div>
</body>
</html>`;
        console.log('📧 Converting plain text to HTML for automated mode');
      }

      emailConfig = {
        from: smtpConfig.username,
        to: projectEmail,
        subject: subject,
        html: htmlContent,
        content: message
      };

      console.log('send-superadmin-reminder: Automated mode email prepared', {
        requestId,
        to: emailConfig.to,
        subject: emailConfig.subject,
        invoice_number: invoiceNumber
      });

    } else {
      console.error('send-superadmin-reminder: Invalid mode');
      return new Response(JSON.stringify({
        success: false,
        error: 'Invalid mode. Must be "manual" or "automated"'
      }), {
        status: 400,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }

    // Create SMTP client with Gmail configuration
    console.log('send-superadmin-reminder: Creating SMTP client');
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

    console.log('send-superadmin-reminder: Sending email', {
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
    console.log('send-superadmin-reminder: Email sent successfully', {
      requestId,
      duration: `${duration}ms`,
      timestamp: new Date().toISOString()
    });

    return new Response(JSON.stringify({
      ok: true,
      success: true,
      message: `Reminder email sent successfully to ${emailConfig.to}`
    }), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });

  } catch (error: any) {
    console.error('send-superadmin-reminder: Error sending email', {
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
      error: error.message || 'Failed to send reminder email'
    }), {
      status: 500,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  }
});

