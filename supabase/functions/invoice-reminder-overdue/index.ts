import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface InvoiceReminderData {
  id: string;
  invoice_number: string;
  consultant_id: string;
  due_date: string;
  amount: number;
  payment_terms: string;
  consultant_name?: string;
  consultant_email?: string;
  company_name?: string;
  company_email?: string;
  period_start: string;
  period_end: string;
  reminders_sent: number;
  overdue_reminder_last_sent_date?: string;
  accountant_status?: string;
  paid_amount?: number;
  remaining_amount?: number;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    console.log('Starting overdue invoice reminder job...')

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get today's date
    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]

    console.log(`Looking for overdue invoices as of: ${todayStr}`)

    // Query overdue invoices that haven't been sent an overdue reminder today
    const { data: invoices, error: queryError } = await supabase
      .from('invoices')
      .select(`
        id,
        invoice_number,
        consultant_id,
        due_date,
        amount,
        payment_terms,
        period_start,
        period_end,
        reminders_sent,
        overdue_reminder_last_sent_date,
        accountant_status,
        paid_amount,
        remaining_amount,
        consultants!inner(
          name,
          email,
          companies!inner(
            name,
            company_contacts(email)
          )
        )
      `)
      .eq('payment_status', 'Pending')
      .lt('due_date', todayStr)
      .or(`overdue_reminder_last_sent_date.is.null,overdue_reminder_last_sent_date.neq.${todayStr}`)

    if (queryError) {
      throw new Error(`Database query error: ${queryError.message}`)
    }

    console.log(`Found ${invoices?.length || 0} overdue invoices requiring reminders`)

    if (!invoices || invoices.length === 0) {
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'No overdue invoices require reminders today',
          processed: 0
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Get email configuration and reminder templates from database for each project
    // We'll need to group invoices by project and get email config for each project
    const projectIds = [...new Set(invoices.map(invoice => invoice.project_id))]
    const emailConfigs = new Map()
    const reminderTemplates = new Map()
    let errors: string[] = []

    for (let projectId of projectIds) {
      // Handle case where project ID might be duplicated (e.g., "uuid1, uuid2")
      if (projectId.includes(',')) {
        projectId = projectId.split(',')[0].trim();
      }

      const { data: emailConfigData, error: emailConfigError } = await supabase
        .from('emailconfig')
        .select('username, app_password')
        .eq('project_id', projectId)
        .single()

      if (emailConfigError || !emailConfigData) {
        console.error(`Email configuration not found for project ${projectId}:`, emailConfigError)
        errors.push(`Email configuration not found for project ${projectId}`)
        continue
      }

      emailConfigs.set(projectId, {
        username: emailConfigData.username,
        password: emailConfigData.app_password
      })

      // Get reminder email template for this project
      const { data: templateData } = await supabase
        .from('settings')
        .select('value')
        .eq('key', 'reminder_email_template')
        .eq('project_id', projectId)
        .single()

      // Default reminder template if none configured
      const defaultTemplate = `Dear {{ConsultantName}},

This is an urgent notice that your invoice for the period {{Period}} ({{PeriodStart}} to {{PeriodEnd}}) is now overdue.

Invoice Details:
- Invoice Number: {{InvoiceNumber}}
- Amount: {{InvoiceAmount}}
- Due Date: {{DueDate}}

Please process payment immediately to avoid further late fees and potential service interruption.

If you have any questions or concerns regarding this invoice, please contact us immediately.

Thank you for your immediate attention to this matter.

Best regards,
Accounts | Atek IT Inc
M: +1 704.666.1681
Email: Accounts@atekit.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.`

      reminderTemplates.set(projectId, templateData?.value || defaultTemplate)
    }

    if (emailConfigs.size === 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'No valid email configurations found for any projects',
          processed: 0
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    let processedCount = 0

    // Process each overdue invoice
    for (const invoice of invoices) {
      try {
        const consultant = invoice.consultants
        const company = consultant?.companies
        const companyContacts = company?.company_contacts || []

        // Get recipient email (company contact or consultant email as fallback)
        const recipientEmail = companyContacts.length > 0 
          ? companyContacts[0].email 
          : consultant?.email

        if (!recipientEmail) {
          errors.push(`No email found for invoice ${invoice.invoice_number}`)
          continue
        }

        // Calculate days overdue
        const dueDate = new Date(invoice.due_date)
        const diffTime = today.getTime() - dueDate.getTime()
        const daysOverdue = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

        // Determine escalation level based on reminders sent and days overdue
        const isFirstOverdueReminder = !invoice.overdue_reminder_last_sent_date
        const totalReminders = invoice.reminders_sent || 0
        
        let escalationLevel = 'standard'
        if (daysOverdue > 30 || totalReminders > 5) {
          escalationLevel = 'final'
        } else if (daysOverdue > 15 || totalReminders > 3) {
          escalationLevel = 'urgent'
        }

        // Generate email content using configurable template
        const subject = escalationLevel === 'final'
          ? `FINAL NOTICE: Invoice #${invoice.invoice_number} - ${daysOverdue} Days Overdue`
          : escalationLevel === 'urgent'
          ? `URGENT: Invoice #${invoice.invoice_number} - ${daysOverdue} Days Overdue`
          : `OVERDUE NOTICE: Invoice #${invoice.invoice_number} - ${daysOverdue} Days Overdue`

        const periodStart = new Date(invoice.period_start).toLocaleDateString()
        const periodEnd = new Date(invoice.period_end).toLocaleDateString()
        const dueDateFormatted = new Date(invoice.due_date).toLocaleDateString()

        // Handle payment breakdown for Not Settled invoices
        const isNotSettled = invoice.accountant_status === 'Not Settled'
        const totalAmount = invoice.amount
        const paidAmount = invoice.paid_amount || 0
        const remainingAmount = invoice.remaining_amount || (totalAmount - paidAmount)

        // Construct consultant name
        const consultantName = consultant?.name || 'N/A'

        // Get the reminder template for this project
        const template = reminderTemplates.get(invoice.project_id) || reminderTemplates.values().next().value

        // Calculate days overdue (negative value for overdue invoices)
        const today = new Date()
        const dueDateObj = new Date(invoice.due_date)
        const diffTime = dueDateObj.getTime() - today.getTime()
        const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

        // Replace placeholders in template
        const emailContent = template
          .replace(/\{\{ConsultantName\}\}/g, consultantName)
          .replace(/\{\{Period\}\}/g, `${periodStart} - ${periodEnd}`)
          .replace(/\{\{PeriodStart\}\}/g, periodStart)
          .replace(/\{\{PeriodEnd\}\}/g, periodEnd)
          .replace(/\{\{InvoiceNumber\}\}/g, invoice.invoice_number)
          .replace(/\{\{InvoiceAmount\}\}/g, isNotSettled ? `$${remainingAmount.toLocaleString()} (Remaining Balance)` : `$${totalAmount.toLocaleString()}`)
          .replace(/\{\{DueDate\}\}/g, dueDateFormatted)
          .replace(/\{\{DaysRemaining\}\}/g, daysRemaining.toString())

        // Get email configuration for this invoice's project
        const emailConfig = emailConfigs.get(invoice.project_id)
        if (!emailConfig) {
          errors.push(`No email configuration found for invoice ${invoice.invoice_number} (project: ${invoice.project_id})`)
          continue
        }

        // Create SMTP client for this project's email configuration
        const client = new SMTPClient({
          connection: {
            hostname: "smtp.gmail.com",
            port: 465,
            tls: true,
            auth: {
              username: emailConfig.username,
              password: emailConfig.password,
            },
          },
        })

        // Send email
        console.log(`Sending overdue reminder for invoice ${invoice.invoice_number} (${daysOverdue} days overdue) to ${recipientEmail}`)

        await client.send({
          from: emailConfig.username,
          to: recipientEmail,
          subject: subject,
          content: emailContent
        })

        // First get current reminders_sent count
        const { data: currentInvoice } = await supabase
          .from('invoices')
          .select('reminders_sent')
          .eq('id', invoice.id)
          .single()

        // Update invoice to mark overdue reminder as sent today
        const { error: updateError } = await supabase
          .from('invoices')
          .update({
            overdue_reminder_last_sent_date: todayStr,
            reminders_sent: (currentInvoice?.reminders_sent || 0) + 1,
            last_reminder_date: todayStr,
            updated_at: new Date().toISOString()
          })
          .eq('id', invoice.id)

        if (updateError) {
          errors.push(`Failed to update invoice ${invoice.invoice_number}: ${updateError.message}`)
        } else {
          processedCount++
          console.log(`Successfully sent overdue reminder for invoice ${invoice.invoice_number}`)
        }

      } catch (error) {
        errors.push(`Error processing invoice ${invoice.invoice_number}: ${error.message}`)
        console.error(`Error processing invoice ${invoice.invoice_number}:`, error)
      }
    }

    const response = {
      success: true,
      message: `Overdue reminder job completed`,
      processed: processedCount,
      total_found: invoices.length,
      errors: errors.length > 0 ? errors : undefined,
      timestamp: new Date().toISOString()
    }

    console.log('Overdue reminder job completed:', response)

    return new Response(
      JSON.stringify(response),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Error in overdue reminder function:', error)
    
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
