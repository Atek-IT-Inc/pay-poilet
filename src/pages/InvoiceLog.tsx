import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Mail, Eye, Calendar, ArrowUpDown, ArrowUp, ArrowDown, X, TrendingUp, FileText } from 'lucide-react';
import { timesheetsService, consultantsService, settingsService, type InvoiceWithDetails } from '../services';
import { useProjectInvoices, useProjectAwareCRUD } from '../hooks/useProjectAwareData';
import { useProject } from '../context/ProjectContext';
import InvoicePreview from '../components/InvoicePreview';
import { toastService } from '../services/toastService';
import { csvExportService } from '../services/csvExportService';
import { supabase } from '../lib/supabase';
import { usePagination } from '../hooks/usePagination';
import Pagination from '../components/Pagination';

export default function InvoiceLog() {
  const [searchParams] = useSearchParams();
  const { currentProject } = useProject();

  // Use project-aware data hook
  const { data: invoices, isLoading: loading, error, refetch } = useProjectInvoices();
  const { update: updateInvoice } = useProjectAwareCRUD<InvoiceWithDetails>('invoices');

  // Invoice preview states
  const [showInvoicePreview, setShowInvoicePreview] = useState(false);
  const [selectedInvoiceForPreview, setSelectedInvoiceForPreview] = useState<InvoiceWithDetails | null>(null);

  const [selectedInvoices, setSelectedInvoices] = useState<string[]>([]);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceWithDetails | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);

  const [sendingReminder, setSendingReminder] = useState<string | null>(null);

  // State for Not Settled comment modal
  const [showCommentModal, setShowCommentModal] = useState(false);
  const [commentModalInvoiceId, setCommentModalInvoiceId] = useState<string | null>(null);

  // Email template preview states
  const [showEmailPreviewModal, setShowEmailPreviewModal] = useState(false);
  const [emailPreviewInvoice, setEmailPreviewInvoice] = useState<InvoiceWithDetails | null>(null);
  const [emailMessagePlainText, setEmailMessagePlainText] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailTo, setEmailTo] = useState('');
  const [emailCC, setEmailCC] = useState('');
  const [loadingTemplate, setLoadingTemplate] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [notSettledComment, setNotSettledComment] = useState('');
  const [notSettledPaidAmount, setNotSettledPaidAmount] = useState<number | ''>('');

  // Attachment functionality for reminder emails
  const [emailAttachments, setEmailAttachments] = useState<File[]>([]);
  const [uploadingAttachments, setUploadingAttachments] = useState(false);



  // Handler for updating invoice status
  const handleStatusUpdate = async (invoiceId: string, field: 'accountant_status', newValue: string) => {
    // If "Not Settled" is selected, show comment modal instead of directly updating
    if (newValue === 'Not Settled') {
      setCommentModalInvoiceId(invoiceId);
      setShowCommentModal(true);
      return;
    }

    try {
      const updateData: Partial<InvoiceWithDetails> = { [field]: newValue as any };

      // Invoice Log Status Synchronization: When accountant status changes,
      // automatically update the payment status accordingly
      if (field === 'accountant_status') {
        if (newValue === 'Received') {
          updateData.payment_status = 'Received';
        } else if (newValue === 'Overdue') {
          updateData.payment_status = 'Overdue';
        } else if (newValue === 'Pending') {
          updateData.payment_status = 'Pending';
        } else if (newValue === 'Not Settled') {
          updateData.payment_status = 'Not Settled';
        }
      }

      await updateInvoice(invoiceId, updateData);

      // Automated Status Synchronization: When accountant status changes,
      // automatically update the corresponding vendor payment status in the Timesheet page
      if (field === 'accountant_status') {
        try {
          // Find the invoice to get its timesheet_id
          const invoice = invoices.find(inv => inv.id === invoiceId);
          if (invoice && invoice.timesheet_id) {
            // Import timesheets service
            const { timesheetsService } = await import('../services');

            // Map accountant status to timesheet payment status
            let timesheetPaymentStatus: string;
            const updateData: any = {};

            switch (newValue) {
              case 'Received':
                timesheetPaymentStatus = 'Received';
                updateData.payment_received = timesheetPaymentStatus;
                updateData.vendor_payment_date = new Date().toISOString().split('T')[0];
                break;
              case 'Overdue':
                timesheetPaymentStatus = 'Not Received';
                updateData.payment_received = timesheetPaymentStatus;
                // Clear vendor payment date for overdue status
                updateData.vendor_payment_date = null;
                break;
              case 'Pending':
                timesheetPaymentStatus = 'Pending';
                updateData.payment_received = timesheetPaymentStatus;
                // Clear vendor payment date for pending status
                updateData.vendor_payment_date = null;
                break;
              case 'Not Settled':
                timesheetPaymentStatus = 'Not Settled';
                updateData.payment_received = timesheetPaymentStatus;
                // Clear vendor payment date for not settled status
                updateData.vendor_payment_date = null;
                break;
              default:
                timesheetPaymentStatus = 'Pending';
                updateData.payment_received = timesheetPaymentStatus;
                updateData.vendor_payment_date = null;
            }

            // Update the corresponding timesheet's vendor payment status
            await timesheetsService.update(invoice.timesheet_id, updateData);

            console.log(`✅ Automatically updated timesheet ${invoice.timesheet_id} vendor payment status to "${timesheetPaymentStatus}"`);
          }
        } catch (syncError) {
          console.error('Error synchronizing vendor payment status:', syncError);
          // Don't fail the main update if sync fails
        }
      }

      // Refresh data to show updated invoice
      await refetch();

    } catch (error) {
      console.error('Error updating invoice status:', error);
      toastService.error('Failed to update invoice status. Please try again.');
    }
  };

  // Handler for updating invoice to "Not Settled" status with comment
  const handleNotSettledUpdate = async () => {
    if (!commentModalInvoiceId || !notSettledComment.trim()) {
      toastService.error('Comment is required for Not Settled status.');
      return;
    }

    // Validate paid amount
    const currentInvoice = invoices.find(inv => inv.id === commentModalInvoiceId);
    if (!currentInvoice) {
      toastService.error('Invoice not found.');
      return;
    }

    const paidAmountValue = typeof notSettledPaidAmount === 'number' ? notSettledPaidAmount : 0;

    if (paidAmountValue < 0 || paidAmountValue > currentInvoice.amount) {
      toastService.error(`Paid amount must be between $0 and $${currentInvoice.amount.toLocaleString()}.`);
      return;
    }

    try {
      const updateData: Partial<InvoiceWithDetails> = {
        accountant_status: 'Not Settled',
        payment_status: 'Not Settled',
        comment: notSettledComment.trim(),
        not_settled_date: new Date().toISOString(),
        paid_amount: paidAmountValue
      };

      await updateInvoice(commentModalInvoiceId, updateData);

      // Automated Status Synchronization: Update corresponding timesheet
      try {
        const invoice = invoices.find(inv => inv.id === commentModalInvoiceId);
        if (invoice && invoice.timesheet_id) {
          const { timesheetsService } = await import('../services');

          await timesheetsService.update(invoice.timesheet_id, {
            payment_received: 'Not Settled',
            vendor_payment_date: null
          });

          console.log(`✅ Automatically updated timesheet ${invoice.timesheet_id} vendor payment status to "Not Settled"`);
        }
      } catch (syncError) {
        console.error('Error synchronizing vendor payment status:', syncError);
      }

      // Refresh data to show updated invoice
      await refetch();

      // Close modal and reset state
      setShowCommentModal(false);
      setCommentModalInvoiceId(null);
      setNotSettledComment('');
      setNotSettledPaidAmount('');

      toastService.success('Invoice status updated to Not Settled with comment.');

    } catch (error) {
      console.error('Error updating invoice to Not Settled:', error);
      toastService.error('Failed to update invoice status. Please try again.');
    }
  };

  // Handle invoice preview
  const handleViewInvoice = async (invoice: InvoiceWithDetails) => {
    try {
      // Get the consultant and timesheet data needed for the preview
      const [consultant, timesheet] = await Promise.all([
        consultantsService.getById(invoice.consultant_id),
        timesheetsService.getById(invoice.timesheet_id)
      ]);

      if (consultant && timesheet) {
        // Create the invoice data structure needed for preview
        const invoiceForPreview = {
          ...invoice,
          consultant,
          timesheet
        };
        setSelectedInvoiceForPreview(invoiceForPreview);
        setShowInvoicePreview(true);
      } else {
        alert('Unable to load invoice details. Please try again.');
      }
    } catch (error) {
      console.error('Error loading invoice details:', error);
      alert('Failed to load invoice details. Please try again.');
    }
  };

  // Handle sending individual reminder
  const handleSendReminder = async (invoice: InvoiceWithDetails) => {
    // Allow reminders for pending, not settled, and overdue invoices
    if (!['Pending', 'Not Settled', 'Overdue'].includes(invoice.payment_status)) {
      alert('Reminders can only be sent for invoices with "Pending", "Not Settled", or "Overdue" payment status.');
      return;
    }

    setSendingReminder(invoice.id);

    try {
      // Calculate days remaining/overdue
      const dueDate = new Date(invoice.due_date);
      const today = new Date();
      const diffTime = dueDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      const isOverdue = diffDays < 0;
      const daysText = isOverdue
        ? `${Math.abs(diffDays)} day${Math.abs(diffDays) !== 1 ? 's' : ''} overdue`
        : `${diffDays} day${diffDays !== 1 ? 's' : ''} remaining`;

      // Format dates and amounts
      const periodStart = new Date(invoice.period_start).toLocaleDateString();
      const periodEnd = new Date(invoice.period_end).toLocaleDateString();
      const dueDateFormatted = new Date(invoice.due_date).toLocaleDateString();
      const amount = `$${invoice.amount.toLocaleString()}`;

      // Create email subject
      const subject = isOverdue
        ? `OVERDUE: Invoice #${invoice.invoice_number} - ${Math.abs(diffDays)} Days Past Due`
        : `Payment Reminder: Invoice #${invoice.invoice_number} - Due in ${diffDays} Days`;

      // Create email content with professional formatting
      const emailContent = `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
<div style="background-color: ${isOverdue ? '#fef2f2' : '#f8f9fa'}; border-left: 4px solid ${isOverdue ? '#dc2626' : '#2563eb'}; padding: 15px; margin-bottom: 20px;">
<h2 style="color: ${isOverdue ? '#dc2626' : '#2563eb'}; margin: 0;">
${isOverdue ? '⚠️ OVERDUE PAYMENT NOTICE' : '📋 PAYMENT REMINDER'}
</h2>
</div>

<p>Dear Team,</p>

<p>This is a ${isOverdue ? 'notice that the following invoice is overdue' : 'friendly reminder about the following invoice'}:</p>

<div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
<h3 style="margin-top: 0; color: #1f2937;">Invoice Details</h3>
<p><strong>Invoice Number:</strong> ${invoice.invoice_number}</p>
<p><strong>Consultant:</strong> ${invoice.consultant_name || 'N/A'}</p>
<p><strong>Service Period:</strong> ${periodStart} - ${periodEnd}</p>
<p><strong>Amount Due:</strong> <span style="color: ${isOverdue ? '#dc2626' : '#1f2937'}; font-weight: bold;">${amount}</span></p>
<p><strong>Due Date:</strong> <span style="color: ${isOverdue ? '#dc2626' : '#1f2937'}; font-weight: bold;">${dueDateFormatted}</span></p>
<p><strong>Payment Terms:</strong> ${invoice.payment_terms}</p>
<p><strong>Status:</strong> <span style="color: ${isOverdue ? '#dc2626' : '#f59e0b'}; font-weight: bold;">${daysText}</span></p>
</div>

${isOverdue
  ? `<div style="background-color: #fee2e2; border: 2px solid #dc2626; padding: 15px; margin: 20px 0; border-radius: 8px;">
<p style="margin: 0; color: #dc2626; font-weight: bold;">⚠️ URGENT: This payment is overdue. Please process payment immediately to avoid late fees.</p>
</div>`
  : `<div style="background-color: #eff6ff; border-left: 4px solid #3b82f6; padding: 15px; margin: 20px 0;">
<p style="margin: 0;"><strong>Action Required:</strong> Please ensure payment is processed by the due date.</p>
</div>`
}

<p>If payment has already been processed, please disregard this notice and send us confirmation.</p>

<p>If you have any questions or need additional information, please don't hesitate to contact us.</p>

<div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
<p style="margin: 0;"><strong>Best regards,</strong></p>
<p style="margin: 5px 0 0 0;">ATEK IT Inc.</p>
<p style="margin: 5px 0 0 0; color: #6b7280;">tech.atekdev@gmail.com</p>
</div>
</div>`;

      // Get recipient email by fetching consultant and company contact data
      // This matches the pattern used in automated reminder functions
      const { supabase } = await import('../lib/supabase');

      const { data: invoiceWithContacts, error: fetchError } = await supabase
        .from('invoices')
        .select(`
          id,
          consultant:consultants!inner(
            name,
            email,
            companies!inner(
              name,
              company_contacts(email)
            )
          )
        `)
        .eq('id', invoice.id)
        .single();

      if (fetchError) {
        throw new Error(`Failed to fetch invoice contact details: ${fetchError.message}`);
      }

      // Get recipient email following the same logic as automated reminders
      const consultant = invoiceWithContacts.consultant;
      const company = consultant?.companies;
      const companyContacts = company?.company_contacts || [];

      // Priority: company contact email > consultant email
      const recipientEmail = companyContacts.length > 0
        ? companyContacts[0].email
        : consultant?.email;

      if (!recipientEmail) {
        throw new Error(`No email address found for invoice ${invoice.invoice_number}. Please ensure the consultant has an email address or the company has contact information.`);
      }

      console.log(`Sending manual reminder for invoice ${invoice.invoice_number} to ${recipientEmail}`);

      // Get current project ID for headers
      const currentProjectId = localStorage.getItem('currentProjectId');
      if (!currentProjectId) {
        throw new Error('No project context available. Please ensure you have a valid project selected.');
      }

      // Send email using the existing send-invoice-email Edge Function
      const { data, error } = await supabase.functions.invoke('send-invoice-email', {
        body: {
          to: recipientEmail,
          subject: subject,
          message: emailContent,
          project_id: currentProjectId  // Include project_id in request body
        }
        // Removed explicit x-user-project-id header to avoid duplication with global headers
      });

      if (error) {
        throw new Error(error.message || 'Failed to send reminder email');
      }

      if (!data || !data.success) {
        throw new Error(data?.error || 'Email sending failed');
      }

      // Update invoice to increment reminders_sent count
      await updateInvoice(invoice.id, {
        reminders_sent: (invoice.reminders_sent || 0) + 1,
        last_reminder_date: new Date().toISOString().split('T')[0]
      });

      // Refresh invoices list to show updated reminder count
      await refetch();

      toastService.success(
        'Reminder sent successfully!',
        `Invoice reminder sent to ${recipientEmail}`
      );

    } catch (error) {
      console.error('Error sending reminder:', error);
      toastService.error(
        'Failed to send reminder',
        error instanceof Error ? error.message : 'Unknown error'
      );
    } finally {
      setSendingReminder(null);
    }
  };

  // Helper function to convert HTML to plain text for editing
  const htmlToPlainText = (html: string): string => {
    return html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<p[^>]*>/gi, '')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .trim();
  };

  // Helper function to convert plain text to HTML
  const plainTextToHtml = (text: string): string => {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/\n/g, '<br>')
      .trim();
  };



  // Helper function to remove attachment
  const removeAttachment = (index: number) => {
    setEmailAttachments(prev => prev.filter((_, i) => i !== index));
  };

  // Load custom email template from settings
  const loadEmailTemplate = async (): Promise<string> => {
    try {
      setLoadingTemplate(true);
      const template = await settingsService.getValue('invoice_email_template');
      if (template) {
        return template;
      }
      return ''; // Return empty if no custom template
    } catch (error) {
      console.error('Error loading email template:', error);
      return '';
    } finally {
      setLoadingTemplate(false);
    }
  };

  // Generate email template for invoice reminders
  const generateReminderEmailTemplate = async (invoice: InvoiceWithDetails): Promise<string> => {
    try {
      // Get consultant data
      const consultant = await consultantsService.getById(invoice.consultant_id);
      const timesheet = await timesheetsService.getById(invoice.timesheet_id);

      if (!consultant || !timesheet) {
        throw new Error('Unable to load consultant or timesheet data');
      }

      // Calculate days remaining/overdue
      const dueDate = new Date(invoice.due_date);
      const today = new Date();
      const diffTime = dueDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      const isOverdue = diffDays < 0;
      const daysText = isOverdue
        ? `${Math.abs(diffDays)} day${Math.abs(diffDays) !== 1 ? 's' : ''} overdue`
        : `${diffDays} day${diffDays !== 1 ? 's' : ''} remaining`;

      // Format dates
      const periodStart = new Date(timesheet.period_start).toLocaleDateString();
      const periodEnd = new Date(timesheet.period_end).toLocaleDateString();
      const formattedDueDate = dueDate.toLocaleDateString();

      // Construct consultant name
      const consultantName = `${consultant.first_name || ''} ${consultant.last_name || ''}`.trim();

      // Handle payment breakdown for Not Settled invoices
      const isNotSettled = invoice.accountant_status === 'Not Settled';
      const totalAmount = invoice.amount;
      const paidAmount = invoice.paid_amount || 0;
      const remainingAmount = invoice.remaining_amount || (totalAmount - paidAmount);

      // Generate payment details section
      const paymentDetails = isNotSettled ? `
Payment Breakdown:
Total Amount: $${totalAmount.toLocaleString()}
Amount Paid: $${paidAmount.toLocaleString()}
Remaining Balance: $${remainingAmount.toLocaleString()}` : `Amount Due: $${totalAmount.toLocaleString()}`;

      // Get configurable reminder template from settings
      let template: string;
      try {
        const reminderTemplate = await settingsService.getValue('reminder_email_template');
        if (reminderTemplate) {
          template = reminderTemplate;
        } else {
          // Default template if none configured
          template = `📋 PAYMENT REMINDER

Dear Team,

This is a friendly reminder about the following invoice:

Invoice Details
Invoice Number: {{InvoiceNumber}}
Consultant: {{ConsultantName}}
Service Period: {{Period}}
Amount Due: {{InvoiceAmount}}
Due Date: {{DueDate}}
Payment Terms: Net 30
Status: {{DaysRemaining}} days remaining

Action Required: Please ensure payment is processed by the due date.

If payment has already been processed, please disregard this notice and send us confirmation.

If you have any questions or need additional information, please don't hesitate to contact us.

Best regards,

ATEK IT Inc.
tech.atekdev@gmail.com`;
        }
      } catch (error) {
        console.error('Error loading reminder template, using default:', error);
        // Fallback to default template
        template = `📋 PAYMENT REMINDER

Dear Team,

This is a friendly reminder about the following invoice:

Invoice Details
Invoice Number: {{InvoiceNumber}}
Consultant: {{ConsultantName}}
Service Period: {{Period}}
Amount Due: {{InvoiceAmount}}
Due Date: {{DueDate}}
Payment Terms: Net 30
Status: {{DaysRemaining}} days remaining

Action Required: Please ensure payment is processed by the due date.

If payment has already been processed, please disregard this notice and send us confirmation.

If you have any questions or need additional information, please don't hesitate to contact us.

Best regards,

ATEK IT Inc.
tech.atekdev@gmail.com`;
      }

      // Replace placeholders in template
      const processedTemplate = template
        .replace(/\{\{ConsultantName\}\}/g, consultantName)
        .replace(/\{\{Period\}\}/g, `${periodStart} - ${periodEnd}`)
        .replace(/\{\{PeriodStart\}\}/g, periodStart)
        .replace(/\{\{PeriodEnd\}\}/g, periodEnd)
        .replace(/\{\{InvoiceNumber\}\}/g, invoice.invoice_number)
        .replace(/\{\{InvoiceAmount\}\}/g, isNotSettled ? `$${remainingAmount.toLocaleString()} (Remaining Balance)` : `$${totalAmount.toLocaleString()}`)
        .replace(/\{\{DueDate\}\}/g, formattedDueDate)
        .replace(/\{\{DaysRemaining\}\}/g, diffDays.toString());

      return processedTemplate;
    } catch (error) {
      console.error('Error generating reminder email template:', error);
      // Return a basic template as fallback
      return `📋 PAYMENT REMINDER

Dear Team,

This is a friendly reminder about invoice ${invoice.invoice_number}.

Please ensure payment is processed by the due date.

Best regards,

ATEK IT Inc.
tech.atekdev@gmail.com`;
    }
  };

  // Handle opening email preview modal for Send Reminder
  const handleOpenEmailPreview = async (invoice: InvoiceWithDetails, type: 'reminder') => {
    try {
      // Allow for pending, not settled, and overdue invoices
      if (!['Pending', 'Not Settled', 'Overdue'].includes(invoice.payment_status)) {
        toastService.error('Reminders can only be sent for invoices with "Pending", "Not Settled", or "Overdue" payment status.');
        return;
      }

      setEmailPreviewInvoice(invoice);

      // Generate email template
      const template = await generateReminderEmailTemplate(invoice);
      setEmailMessagePlainText(template);

      // Set subject
      const consultantForSubject = await consultantsService.getById(invoice.consultant_id);
      const consultantName = consultantForSubject ? `${consultantForSubject.first_name || ''} ${consultantForSubject.last_name || ''}`.trim() : 'Consultant';
      setEmailSubject(`REMINDER: Invoice #${invoice.invoice_number} for ${consultantName}`);

      // Set recipient email using the same logic as the existing handleSendReminder function
      // This ensures we use the same email address that was previously used for this company
      try {
        const { data: invoiceWithContacts, error: fetchError } = await supabase
          .from('invoices')
          .select(`
            id,
            consultant:consultants!inner(
              name,
              email,
              companies!inner(
                name,
                company_contacts(email)
              )
            )
          `)
          .eq('id', invoice.id)
          .single();

        if (fetchError) {
          throw new Error(`Failed to fetch invoice contact details: ${fetchError.message}`);
        }

        // Get recipient email following the same logic as automated reminders
        const consultant = invoiceWithContacts.consultant;
        const company = consultant?.companies;
        const companyContacts = company?.company_contacts || [];

        // Priority: company contact email > consultant email
        const recipientEmail = companyContacts.length > 0
          ? companyContacts[0].email
          : consultant?.email;

        if (!recipientEmail) {
          toastService.error(`No email address found for invoice ${invoice.invoice_number}. Please ensure the consultant has an email address or the company has contact information.`);
          return;
        }

        setEmailTo(recipientEmail);

        // Leave CC field empty by default
        setEmailCC('');
      } catch (error) {
        console.error('Error loading recipient email:', error);
        toastService.error('Failed to load recipient email. Please try again.');
        return;
      }

      setShowEmailPreviewModal(true);
    } catch (error) {
      console.error('Error opening email preview:', error);
      toastService.error('Failed to load email template. Please try again.');
    }
  };

  // Handle sending email from preview modal
  const handleSendEmailFromPreview = async () => {
    if (!emailPreviewInvoice) return;

    // Validate email addresses
    const validateEmails = (emailString: string): boolean => {
      if (!emailString.trim()) return true; // Empty is okay for CC
      const emails = emailString.split(',').map(email => email.trim());
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return emails.every(email => emailRegex.test(email));
    };

    if (!emailTo || !validateEmails(emailTo)) {
      toastService.error('Please enter a valid email address in the To field.');
      return;
    }

    if (emailCC && !validateEmails(emailCC)) {
      toastService.error('Please enter valid email addresses in the CC field (separate multiple emails with commas).');
      return;
    }

    if (!emailSubject || !emailMessagePlainText) {
      toastService.error('Please fill in all required fields (Subject and Message).');
      return;
    }

    try {
      setSendingEmail(true);

      // Calculate days remaining/overdue for email content
      const dueDate = new Date(emailPreviewInvoice.due_date);
      const today = new Date();
      const diffTime = dueDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      const isOverdue = diffDays < 0;

      // Convert plain text to HTML for email sending
      let emailContent = plainTextToHtml(emailMessagePlainText);

      // Handle attachments by uploading to Supabase Storage and generating download URLs
      const additionalAttachmentUrls: Array<{filename: string, url: string}> = [];

      if (emailAttachments.length > 0) {
        setUploadingAttachments(true);
        console.log('📎 Uploading attachments to storage for reminder email...');

        // Import PDFStorageService for file uploads
        const { PDFStorageService } = await import('../services/pdfStorageService');

        for (const file of emailAttachments) {
          try {
            // Generate unique filename with timestamp
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const invoiceNumber = emailPreviewInvoice.invoice_number;
            const uniqueFilename = `${timestamp}_Reminder_${invoiceNumber}_${file.name}`;

            // Convert file to blob with correct MIME type
            const fileBlob = new Blob([file], { type: file.type });

            // Upload to Supabase Storage with correct MIME type
            const uploadResult = await PDFStorageService.uploadPDFAndGetUrl(fileBlob, uniqueFilename, {
              mimeType: file.type || 'application/octet-stream'
            });

            if (uploadResult.success && uploadResult.downloadUrl) {
              additionalAttachmentUrls.push({
                filename: file.name,
                url: uploadResult.downloadUrl
              });
              console.log(`✅ Uploaded attachment: ${file.name} -> ${uploadResult.downloadUrl}`);
            } else {
              console.error(`❌ Failed to upload attachment: ${file.name}`, uploadResult.error);
              throw new Error(`Failed to upload ${file.name}: ${uploadResult.error}`);
            }
          } catch (error) {
            console.error(`❌ Error uploading attachment ${file.name}:`, error);
            setUploadingAttachments(false);
            throw new Error(`Failed to upload attachment ${file.name}: ${error instanceof Error ? error.message : 'Unknown error'}`);
          }
        }

        // Add attachment download links to email content
        if (additionalAttachmentUrls.length > 0) {
          const attachmentLinks = additionalAttachmentUrls.map(attachment =>
            `• <a href="${attachment.url}" style="color: #2563eb; text-decoration: underline;">${attachment.filename}</a>`
          ).join('<br>');

          emailContent += `<br><br>📎 ADDITIONAL ATTACHMENTS:<br>${attachmentLinks}<br><br>Note: Click the links above to download the attached files. The links will be available for 7 days.`;
        }

        setUploadingAttachments(false);
      }

      // Get current project ID for headers
      const currentProjectId = localStorage.getItem('currentProjectId');
      if (!currentProjectId) {
        throw new Error('No project context available. Please ensure you have a valid project selected.');
      }

      // Send email using the existing send-invoice-email Edge Function
      const { data, error } = await supabase.functions.invoke('send-invoice-email', {
        body: {
          to: emailTo,
          cc: emailCC || undefined, // Include CC field if provided
          subject: emailSubject,
          message: emailContent,
          project_id: currentProjectId  // Include project_id in request body
          // No additionalAttachments - we're using download links in the email content instead
        }
        // Removed explicit x-user-project-id header to avoid duplication with global headers
      });

      if (error) {
        throw new Error(error.message || 'Failed to send email');
      }

      if (!data || !data.success) {
        throw new Error(data?.error || 'Email sending failed');
      }

      // Update invoice to increment reminders_sent count
      await updateInvoice(emailPreviewInvoice.id, {
        reminders_sent: (emailPreviewInvoice.reminders_sent || 0) + 1,
        last_reminder_date: new Date().toISOString().split('T')[0]
      });

      // Refresh invoices list to show updated reminder count
      await refetch();

      // Close modal and show success message
      setShowEmailPreviewModal(false);
      setEmailPreviewInvoice(null);
      setEmailCC(''); // Clear CC field
      setEmailAttachments([]); // Clear attachments

      const recipients = emailCC ? `${emailTo} (CC: ${emailCC})` : emailTo;
      toastService.success(
        'Reminder sent successfully!',
        `Invoice reminder sent to ${recipients}`
      );

    } catch (error) {
      console.error('Error sending reminder:', error);
      toastService.error(
        'Failed to send reminder',
        error instanceof Error ? error.message : 'Unknown error'
      );
    } finally {
      setSendingEmail(false);
    }
  };

  // Calculate days remaining for each invoice and format data
  const invoicesWithDays = invoices.map(invoice => {
    const dueDate = new Date(invoice.due_date);
    const today = new Date();
    const diffTime = dueDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    // Automatic Status Updates: Check if invoice should be marked as overdue
    let updatedInvoice = { ...invoice };
    const isOverdue = diffDays < 0;

    // If invoice is overdue and not already marked as overdue, update both statuses
    if (isOverdue && invoice.payment_status !== 'Overdue' && invoice.payment_status !== 'Received') {
      updatedInvoice.payment_status = 'Overdue';
      updatedInvoice.accountant_status = 'Overdue';

      // Update the invoice in the database asynchronously
      updateInvoice(invoice.id, {
        payment_status: 'Overdue',
        accountant_status: 'Overdue'
      }).catch(error => {
        console.error('Error updating overdue invoice status:', error);
      });
    }

    // For Not Settled invoices, show remaining amount instead of full amount
    const displayAmount = updatedInvoice.accountant_status === 'Not Settled'
      ? (invoice.remaining_amount || (invoice.amount - (invoice.paid_amount || 0)))
      : (invoice.amount || 0);

    return {
      ...updatedInvoice,
      days_pending: diffDays,
      formatted_invoice_date: new Date(invoice.invoice_date).toLocaleDateString(),
      formatted_due_date: new Date(invoice.due_date).toLocaleDateString(),
      consultant_client_name: `${invoice.consultant_name || 'Unknown'} - ${invoice.company_name || 'Unknown'}`,
      formatted_amount: `$${displayAmount.toLocaleString()}`,
      account_status: updatedInvoice.accountant_status || 'Pending'
    };
  });

  // Sorting function
  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  // Apply sorting
  const sortedInvoices = React.useMemo(() => {
    if (!sortConfig) return invoicesWithDays;

    return [...invoicesWithDays].sort((a, b) => {
      const aValue = a[sortConfig.key as keyof typeof a];
      const bValue = b[sortConfig.key as keyof typeof b];

      if (aValue === null || aValue === undefined) return 1;
      if (bValue === null || bValue === undefined) return -1;

      if (typeof aValue === 'string' && typeof bValue === 'string') {
        return sortConfig.direction === 'asc'
          ? aValue.localeCompare(bValue)
          : bValue.localeCompare(aValue);
      }

      if (typeof aValue === 'number' && typeof bValue === 'number') {
        return sortConfig.direction === 'asc' ? aValue - bValue : bValue - aValue;
      }

      return 0;
    });
  }, [invoicesWithDays, sortConfig]);

  // Apply filtering (removed date filter)
  const filteredInvoices = sortedInvoices.filter(invoice => {
    const matchesSearch =
      invoice.invoice_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (invoice.consultant_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (invoice.company_name || '').toLowerCase().includes(searchTerm.toLowerCase());

    // Fixed Filter Logic: Only show exact status matches
    // When "Pending" is selected, only show "Pending" invoices (not "Overdue")
    const matchesStatus = !statusFilter || invoice.payment_status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  // Pagination
  const {
    currentPage,
    totalPages,
    paginatedData: paginatedInvoices,
    setCurrentPage,
    totalItems,
    itemsPerPage
  } = usePagination({
    data: filteredInvoices,
    itemsPerPage: 15,
    storageKey: 'invoice_log'
  });

  // Calculate dashboard metrics from filtered data
  const dashboardMetrics = React.useMemo(() => {
    const totalInvoices = filteredInvoices.length;

    const receivedInvoices = filteredInvoices.filter(invoice => invoice.payment_status === 'Received');
    const receivedAmount = receivedInvoices.reduce((sum, invoice) => sum + (invoice.amount || 0), 0);

    const pendingInvoices = filteredInvoices.filter(invoice => invoice.payment_status === 'Pending');
    const pendingAmount = pendingInvoices.reduce((sum, invoice) => sum + (invoice.amount || 0), 0);

    // Calculate Not Settled invoices and their paid/remaining amounts
    const notSettledInvoices = filteredInvoices.filter(invoice => invoice.payment_status === 'Not Settled');
    const notSettledPaidAmount = notSettledInvoices.reduce((sum, invoice) => {
      return sum + (invoice.paid_amount || 0);
    }, 0);
    const notSettledRemainingAmount = notSettledInvoices.reduce((sum, invoice) => {
      return sum + (invoice.remaining_amount || (invoice.amount - (invoice.paid_amount || 0)));
    }, 0);

    // Calculate overdue invoices and amount
    const overdueInvoices = filteredInvoices.filter(invoice => invoice.payment_status === 'Overdue');
    const overdueAmount = overdueInvoices.reduce((sum, invoice) => sum + (invoice.amount || 0), 0);

    // Total pending = Pending amounts + Not Settled remaining amounts (NOT including overdue)
    const totalPendingAmount = pendingAmount + notSettledRemainingAmount;

    return {
      totalInvoices,
      receivedAmount: receivedAmount + notSettledPaidAmount, // Include paid amounts from Not Settled invoices
      pendingAmount: totalPendingAmount,
      overdueAmount
    };
  }, [filteredInvoices]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Invoice Log</h1>
          <p className="text-gray-600">Loading invoices...</p>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="animate-pulse space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-4 bg-gray-200 rounded w-full"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Invoice Log</h1>
          <p className="text-red-600">{error}</p>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    const colors = {
      Received: 'bg-green-100 text-green-800',
      Pending: 'bg-yellow-100 text-yellow-800',
      Overdue: 'bg-red-100 text-red-800'
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  const getDaysIndicator = (daysPending: number) => {
    if (daysPending < 0) {
      return {
        text: `${Math.abs(daysPending)} days overdue`,
        class: 'text-red-600 font-medium'
      };
    } else if (daysPending <= 7) {
      return {
        text: `${daysPending} days left`,
        class: 'text-yellow-600 font-medium'
      };
    } else {
      return {
        text: `${daysPending} days left`,
        class: 'text-gray-600'
      };
    }
  };

  const getSortIcon = (columnKey: string) => {
    if (!sortConfig || sortConfig.key !== columnKey) {
      return <ArrowUpDown className="h-4 w-4 text-gray-400" />;
    }
    return sortConfig.direction === 'asc'
      ? <ArrowUp className="h-4 w-4 text-blue-600" />
      : <ArrowDown className="h-4 w-4 text-blue-600" />;
  };

  const handleSelectInvoice = (invoiceId: string) => {
    setSelectedInvoices(prev =>
      prev.includes(invoiceId)
        ? prev.filter(id => id !== invoiceId)
        : [...prev, invoiceId]
    );
  };

  const handleRowClick = (invoice: InvoiceWithDetails) => {
    setSelectedInvoice(invoice);
  };

  // CSV Export function
  const handleExportCSV = () => {
    try {
      csvExportService.exportInvoiceLogCSV(invoicesWithDays);
      toastService.success('Invoice log exported to CSV successfully!');
    } catch (error) {
      console.error('Error exporting CSV:', error);
      toastService.error('Failed to export CSV. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          {/* Title and description now handled by Header component */}
        </div>
        <div className="flex space-x-2">
          {selectedInvoices.length > 0 && (
            <>
              <button
                onClick={() => setShowReminderModal(true)}
                className="bg-orange-600 text-white px-4 py-2 rounded-lg hover:bg-orange-700 flex items-center space-x-2 transition-colors"
              >
                <Mail className="h-4 w-4" />
                <span>Send Reminder ({selectedInvoices.length})</span>
              </button>
              <button className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors">
                Mark as Received
              </button>
            </>
          )}
          <button
            onClick={handleExportCSV}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Calendar className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-3">
              <p className="text-sm font-medium text-gray-600">Total Invoices</p>
              <p className="text-2xl font-bold text-gray-900">{dashboardMetrics.totalInvoices}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <Calendar className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-3">
              <p className="text-sm font-medium text-gray-600">Received</p>
              <p className="text-2xl font-bold text-gray-900">${dashboardMetrics.receivedAmount.toLocaleString()}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex items-center">
            <div className="p-2 bg-yellow-100 rounded-lg">
              <Calendar className="h-6 w-6 text-yellow-600" />
            </div>
            <div className="ml-3">
              <p className="text-sm font-medium text-gray-600">Pending</p>
              <p className="text-2xl font-bold text-gray-900">${dashboardMetrics.pendingAmount.toLocaleString()}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex items-center">
            <div className="p-2 bg-red-100 rounded-lg">
              <TrendingUp className="h-6 w-6 text-red-600" />
            </div>
            <div className="ml-3">
              <p className="text-sm font-medium text-gray-600">Overdue</p>
              <p className="text-2xl font-bold text-red-600">
                ${dashboardMetrics.overdueAmount.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <input
              type="text"
              placeholder="Search by invoice number or consultant..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">All Payment Status</option>
            <option value="Pending">Pending</option>
            <option value="Received">Received</option>
            <option value="Overdue">Overdue</option>
            <option value="Not Settled">Not Settled</option>
          </select>
        </div>
        <div className="mt-4 flex justify-between items-center">
          <p className="text-sm text-gray-600">
            Showing {filteredInvoices.length} of {invoices.length} invoices
          </p>
          <button
            onClick={() => {
              setSearchTerm('');
              setStatusFilter('');
              setSortConfig(null);
            }}
            className="px-4 py-2 text-gray-600 hover:text-gray-800 text-sm"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <input
                    type="checkbox"
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </th>
                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('invoice_number')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Invoice Number</span>
                    {getSortIcon('invoice_number')}
                  </div>
                </th>
                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('invoice_date')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Created Date</span>
                    {getSortIcon('invoice_date')}
                  </div>
                </th>
                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('consultant_client_name')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Consultant & Client</span>
                    {getSortIcon('consultant_client_name')}
                  </div>
                </th>
                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('amount')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Amount</span>
                    {getSortIcon('amount')}
                  </div>
                </th>
                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('payment_terms')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Terms</span>
                    {getSortIcon('payment_terms')}
                  </div>
                </th>
                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('due_date')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Due Date</span>
                    {getSortIcon('due_date')}
                  </div>
                </th>
                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('days_pending')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Days Pending</span>
                    {getSortIcon('days_pending')}
                  </div>
                </th>

                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('payment_status')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Payment Status</span>
                    {getSortIcon('payment_status')}
                  </div>
                </th>
                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('account_status')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Accountant Status</span>
                    {getSortIcon('account_status')}
                  </div>
                </th>
                <th
                  className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('reminders_sent')}
                >
                  <div className="flex items-center space-x-1">
                    <span>Reminders</span>
                    {getSortIcon('reminders_sent')}
                  </div>
                </th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginatedInvoices.map((invoice) => {
                const daysIndicator = getDaysIndicator(invoice.days_pending || 0);
                const isOverdue = (invoice.days_pending || 0) < 0;

                return (
                  <tr
                    key={invoice.id}
                    className={`hover:bg-gray-50 cursor-pointer ${isOverdue ? 'border-l-4 border-red-400 bg-red-50' : ''}`}
                    onClick={() => handleRowClick(invoice)}
                  >
                    <td className="px-3 py-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedInvoices.includes(invoice.id)}
                        onChange={() => handleSelectInvoice(invoice.id)}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-blue-600">
                        {invoice.invoice_number}
                      </div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {invoice.formatted_invoice_date}
                      </div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {invoice.consultant_client_name}
                      </div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {invoice.formatted_amount}
                      </div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {invoice.payment_terms}
                      </div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {invoice.formatted_due_date}
                      </div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <div className={`text-sm ${daysIndicator.class}`}>
                        {daysIndicator.text}
                      </div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(invoice.payment_status)}`}>
                        {invoice.payment_status}
                      </span>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={invoice.accountant_status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleStatusUpdate(invoice.id, 'accountant_status', e.target.value);
                        }}
                        className={`text-xs font-semibold rounded-full border-0 px-2 py-1 focus:ring-2 focus:ring-blue-500 ${
                          invoice.accountant_status === 'Received' ? 'bg-green-100 text-green-800' :
                          invoice.accountant_status === 'Pending' ? 'bg-yellow-100 text-yellow-800' :
                          invoice.accountant_status === 'Overdue' ? 'bg-red-100 text-red-800' :
                          invoice.accountant_status === 'Not Settled' ? 'bg-orange-100 text-orange-800' :
                          'bg-gray-100 text-gray-800'
                        }`}
                      >
                        <option value="Received">Received</option>
                        <option value="Pending">Pending</option>
                        <option value="Overdue">Overdue</option>
                        <option value="Not Settled">Not Settled</option>
                      </select>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {invoice.reminders_sent || 0} sent
                      </div>
                      {invoice.last_reminder_date && (
                        <div className="text-xs text-gray-500">
                          Last: {new Date(invoice.last_reminder_date).toLocaleDateString()}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap text-right text-sm font-medium" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setSelectedInvoice(invoice)}
                          className="text-blue-600 hover:text-blue-900"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {['Pending', 'Not Settled', 'Overdue'].includes(invoice.payment_status) && (
                          <button
                            onClick={() => handleOpenEmailPreview(invoice, 'reminder')}
                            className="text-orange-600 hover:text-orange-900"
                            title="Send Reminder"
                          >
                            <Mail className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredInvoices.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-6 py-12 text-center">
                    <div className="text-gray-500">
                      <Calendar className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                      <h3 className="text-lg font-medium text-gray-900 mb-2">No invoices found</h3>
                      <p className="text-sm">
                        {searchTerm || statusFilter
                          ? 'Try adjusting your filters to see more results.'
                          : 'No invoices have been created yet.'}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          className="border-t"
        />
      </div>

      {/* Invoice Details Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center p-6 border-b">
              <h2 className="text-xl font-semibold text-gray-900">Invoice Details</h2>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Invoice Header */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Invoice Information</h3>
                  <dl className="space-y-2">
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Invoice Number:</dt>
                      <dd className="text-sm text-gray-900">{selectedInvoice.invoice_number}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Created Date:</dt>
                      <dd className="text-sm text-gray-900">{selectedInvoice.formatted_invoice_date}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Due Date:</dt>
                      <dd className="text-sm text-gray-900">{selectedInvoice.formatted_due_date}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Payment Terms:</dt>
                      <dd className="text-sm text-gray-900">{selectedInvoice.payment_terms}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Amount:</dt>
                      <dd className="text-sm font-semibold text-gray-900">{selectedInvoice.formatted_amount}</dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Consultant & Work Details</h3>
                  <dl className="space-y-2">
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Consultant:</dt>
                      <dd className="text-sm text-gray-900">{selectedInvoice.consultant_name}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Client Company:</dt>
                      <dd className="text-sm text-gray-900">{selectedInvoice.company_name}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Pay Rate:</dt>
                      <dd className="text-sm text-gray-900">${(selectedInvoice.pay_rate || 0).toLocaleString()}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Hours Worked:</dt>
                      <dd className="text-sm text-gray-900">{selectedInvoice.hours_worked || selectedInvoice.hours || 0}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-sm font-medium text-gray-500">Accountant Status:</dt>
                      <dd className="text-sm">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          selectedInvoice.accountant_status === 'Received' ? 'bg-green-100 text-green-800' :
                          selectedInvoice.accountant_status === 'Pending' ? 'bg-yellow-100 text-yellow-800' :
                          selectedInvoice.accountant_status === 'Overdue' ? 'bg-red-100 text-red-800' :
                          selectedInvoice.accountant_status === 'Not Settled' ? 'bg-orange-100 text-orange-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {selectedInvoice.accountant_status}
                        </span>
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Status Information */}
              <div className="border-t pt-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Status & Reminders</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <dt className="text-sm font-medium text-gray-500 mb-1">Payment Status:</dt>
                    <dd>
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(selectedInvoice.payment_status)}`}>
                        {selectedInvoice.payment_status}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500 mb-1">Days Pending:</dt>
                    <dd className={`text-sm ${getDaysIndicator(selectedInvoice.days_pending || 0).class}`}>
                      {getDaysIndicator(selectedInvoice.days_pending || 0).text}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500 mb-1">Reminders Sent:</dt>
                    <dd className="text-sm text-gray-900">
                      {selectedInvoice.reminders_sent || 0} reminders
                      {selectedInvoice.last_reminder_date && (
                        <div className="text-xs text-gray-500 mt-1">
                          Last: {new Date(selectedInvoice.last_reminder_date).toLocaleDateString()}
                        </div>
                      )}
                    </dd>
                  </div>
                </div>
              </div>

              {/* Payment Breakdown Section */}
              {(selectedInvoice.accountant_status === 'Not Settled' || (selectedInvoice.paid_amount && selectedInvoice.paid_amount > 0)) && (
                <div className="border-t pt-6">
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Payment Breakdown</h3>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <dt className="text-sm font-medium text-gray-700 mb-1">Total Amount:</dt>
                        <dd className="text-lg font-semibold text-gray-900">${(selectedInvoice.amount || 0).toLocaleString()}</dd>
                      </div>
                      <div>
                        <dt className="text-sm font-medium text-gray-700 mb-1">Paid Amount:</dt>
                        <dd className="text-lg font-semibold text-green-600">${(selectedInvoice.paid_amount || 0).toLocaleString()}</dd>
                      </div>
                      <div>
                        <dt className="text-sm font-medium text-gray-700 mb-1">Remaining Amount:</dt>
                        <dd className={`text-lg font-bold ${
                          (selectedInvoice.remaining_amount || (selectedInvoice.amount - (selectedInvoice.paid_amount || 0))) > 0
                            ? 'text-orange-600'
                            : 'text-green-600'
                        }`}>
                          ${(selectedInvoice.remaining_amount || (selectedInvoice.amount - (selectedInvoice.paid_amount || 0))).toLocaleString()}
                        </dd>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Not Settled Comment Section */}
              {selectedInvoice.comment && (
                <div className="border-t pt-6">
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Not Settled Information</h3>
                  <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                    <div className="mb-3">
                      <dt className="text-sm font-medium text-gray-700 mb-1">Comment:</dt>
                      <dd className="text-sm text-gray-900 whitespace-pre-wrap">{selectedInvoice.comment}</dd>
                    </div>
                    {selectedInvoice.not_settled_date && (
                      <div>
                        <dt className="text-sm font-medium text-gray-700 mb-1">Not Settled Date:</dt>
                        <dd className="text-sm text-gray-900">
                          {new Date(selectedInvoice.not_settled_date).toLocaleDateString()} at {new Date(selectedInvoice.not_settled_date).toLocaleTimeString()}
                        </dd>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="border-t pt-6 flex justify-end space-x-3">
                <button
                  onClick={() => setSelectedInvoice(null)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Close
                </button>
                {['Pending', 'Not Settled', 'Overdue'].includes(selectedInvoice.payment_status) && (
                  <button
                    onClick={() => handleOpenEmailPreview(selectedInvoice, 'reminder')}
                    className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center space-x-2"
                  >
                    <Mail className="h-4 w-4" />
                    <span>Send Reminder</span>
                  </button>
                )}
                <button
                  onClick={() => handleViewInvoice(selectedInvoice)}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center space-x-2"
                >
                  <Eye className="h-4 w-4" />
                  <span>View Invoice</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reminder Modal */}
      {showReminderModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[9999]">
          <div className="bg-white rounded-lg max-w-2xl w-full">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">Send Payment Reminder</h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="bg-blue-50 p-3 rounded border border-blue-200">
                <p className="text-sm text-blue-800">
                  Sending reminder for {selectedInvoices.length} selected invoice(s)
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                <input
                  type="text"
                  value="Payment Reminder: Overdue Invoice"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Message</label>
                <textarea
                  rows={6}
                  defaultValue="Dear Client,

This is a friendly reminder that the following invoice(s) are now overdue:

We kindly request that you process payment at your earliest convenience. If you have any questions or concerns regarding this invoice, please don't hesitate to contact us.

Thank you for your prompt attention to this matter.

Best regards,
ATEK Team"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
              <button
                onClick={() => setShowReminderModal(false)}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button className="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 flex items-center space-x-2 transition-colors">
                <Mail className="h-4 w-4" />
                <span>Send Reminder</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Not Settled Comment Modal */}
      {showCommentModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[9999] m-0">
          <div className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-200 flex-shrink-0">
              <h3 className="text-lg font-medium text-gray-900">Not Settled Status</h3>
              <p className="text-sm text-gray-600 mt-1">Please provide a comment explaining why this invoice is not settled.</p>
            </div>
            {/* Content */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Comment *</label>
                <textarea
                  value={notSettledComment}
                  onChange={(e) => setNotSettledComment(e.target.value)}
                  placeholder="Enter reason for not settled status..."
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  autoFocus
                />
              </div>

              {/* Payment Information Section */}
              {commentModalInvoiceId && (() => {
                const currentInvoice = invoices.find(inv => inv.id === commentModalInvoiceId);
                const totalAmount = currentInvoice?.amount || 0;
                const paidAmountValue = typeof notSettledPaidAmount === 'number' ? notSettledPaidAmount : 0;
                const remainingAmount = totalAmount - paidAmountValue;

                return (
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <h4 className="text-sm font-medium text-gray-900 mb-3">Payment Information</h4>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <label className="block text-gray-600">Total Amount</label>
                        <p className="font-semibold text-gray-900">${totalAmount.toLocaleString()}</p>
                      </div>
                      <div>
                        <label className="block text-gray-600 mb-1">Paid Amount</label>
                        <input
                          type="number"
                          min="0"
                          max={totalAmount}
                          step="0.01"
                          value={notSettledPaidAmount}
                          onChange={(e) => {
                            const value = e.target.value;
                            if (value === '') {
                              setNotSettledPaidAmount('');
                            } else {
                              const numValue = parseFloat(value);
                              if (!isNaN(numValue)) {
                                setNotSettledPaidAmount(Math.max(0, Math.min(totalAmount, numValue)));
                              }
                            }
                          }}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          placeholder="0.00"
                        />
                      </div>
                      <div className="col-span-2 pt-2 border-t border-gray-200">
                        <label className="block text-gray-600">Remaining Amount</label>
                        <p className={`font-bold text-lg ${remainingAmount > 0 ? 'text-orange-600' : 'text-green-600'}`}>
                          ${remainingAmount.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3 flex-shrink-0">
              <button
                onClick={() => {
                  setShowCommentModal(false);
                  setCommentModalInvoiceId(null);
                  setNotSettledComment('');
                  setNotSettledPaidAmount('');
                }}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleNotSettledUpdate}
                disabled={!notSettledComment.trim()}
                className="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                Update Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Email Preview Modal */}
      {showEmailPreviewModal && emailPreviewInvoice && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[9999]">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
              <h3 className="text-lg font-medium text-gray-900">
                Send Invoice Reminder
              </h3>
              <button
                onClick={() => {
                  setShowEmailPreviewModal(false);
                  setEmailPreviewInvoice(null);
                  setEmailCC(''); // Clear CC field
                  setEmailAttachments([]); // Clear attachments
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="px-6 py-4 space-y-4">
              {/* Email To Field */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  To <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  placeholder="Enter recipient email address"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                />
              </div>

              {/* Email CC Field */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  CC
                  <span className="text-xs text-gray-500 ml-1"></span>
                </label>
                <input
                  type="email"
                  value={emailCC}
                  onChange={(e) => setEmailCC(e.target.value)}
                  placeholder="Add CC recipients if needed (separate with commas)"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Email Subject Field */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Subject <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                />
              </div>

              {/* Message Field - Inline Editable Preview */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Message <span className="text-red-500">*</span>
                </label>
                <div className="border border-gray-300 rounded-md">
                  {/* Email Preview Header */}
                  <div className="bg-gray-50 px-3 py-2 border-b border-gray-200 text-xs text-gray-600">
                    📧 Email Preview - Click to edit content directly
                  </div>

                  {/* Editable Email Content */}
                  <textarea
                    rows={15}
                    value={emailMessagePlainText}
                    onChange={(e) => setEmailMessagePlainText(e.target.value)}
                    placeholder="Enter email message content..."
                    className="w-full px-3 py-3 border-0 rounded-none rounded-b-md focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-sm leading-relaxed"
                    style={{
                      fontFamily: 'system-ui, -apple-system, sans-serif',
                      lineHeight: '1.6'
                    }}
                  />
                </div>
              </div>

              {/* File Upload for Additional Attachments */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Additional Attachments
                  <span className="text-xs text-gray-500 ml-1">(Optional - Max 5MB per file)</span>
                </label>

                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
                  <div className="text-center">
                    <FileText className="mx-auto h-12 w-12 text-gray-400" />
                    <div className="mt-4">
                      <label htmlFor="reminder-file-upload" className="cursor-pointer">
                        <span className="bg-white py-2 px-3 border border-gray-300 rounded-md shadow-sm text-sm leading-4 font-medium text-gray-700 hover:bg-gray-50">
                          Upload Additional Files
                        </span>
                        <input
                          id="reminder-file-upload"
                          name="reminder-file-upload"
                          type="file"
                          multiple
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.txt"
                          className="sr-only"
                          onChange={(e) => {
                            if (e.target.files) {
                              const files = Array.from(e.target.files);

                              // Validate file sizes (max 5MB each)
                              const maxSize = 5 * 1024 * 1024; // 5MB
                              const invalidFiles = files.filter(file => file.size > maxSize);

                              if (invalidFiles.length > 0) {
                                // Show toast notification for file size limit
                                toastService.error(
                                  'File size limit exceeded',
                                  `The following files exceed the 5MB limit: ${invalidFiles.map(f => f.name).join(', ')}. Please choose smaller files.`,
                                  6000
                                );
                                return;
                              }

                              // Add valid files to attachments
                              const validFiles = files.filter(file => file.size <= maxSize);
                              setEmailAttachments(prev => [...prev, ...validFiles]);

                              // Clear the input
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                      <p className="mt-2 text-xs text-gray-500">
                        PDF, DOC, XLS, CSV, JPG, PNG, TXT files up to 5MB each
                      </p>
                    </div>
                  </div>
                </div>

                {/* Display selected attachments */}
                {emailAttachments.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <h4 className="text-sm font-medium text-gray-700">Selected Files:</h4>
                    {emailAttachments.map((file, index) => (
                      <div key={index} className="flex items-center justify-between bg-gray-50 p-3 rounded-md">
                        <div className="flex items-center space-x-2">
                          <FileText className="h-4 w-4 text-gray-400" />
                          <span className="text-sm text-gray-700">{file.name}</span>
                          <span className="text-xs text-gray-500">
                            ({(file.size / 1024 / 1024).toFixed(2)} MB)
                          </span>
                        </div>
                        <button
                          onClick={() => removeAttachment(index)}
                          className="text-red-500 hover:text-red-700 transition-colors"
                          title="Remove attachment"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowEmailPreviewModal(false);
                  setEmailPreviewInvoice(null);
                  setEmailCC(''); // Clear CC field
                  setEmailAttachments([]); // Clear attachments
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSendEmailFromPreview}
                disabled={sendingEmail || uploadingAttachments || !emailTo.trim() || !emailSubject.trim() || !emailMessagePlainText.trim()}
                className={`px-4 py-2 rounded-lg flex items-center space-x-2 transition-colors ${
                  sendingEmail || uploadingAttachments || !emailTo.trim() || !emailSubject.trim() || !emailMessagePlainText.trim()
                    ? 'bg-gray-400 text-white cursor-not-allowed'
                    : 'bg-orange-600 text-white hover:bg-orange-700'
                }`}
              >
                {sendingEmail || uploadingAttachments ? (
                  <>
                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></div>
                    <span>{uploadingAttachments ? 'Processing Attachments...' : 'Sending...'}</span>
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" />
                    <span>Send Reminder</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Preview Modal */}
      {showInvoicePreview && selectedInvoiceForPreview && selectedInvoiceForPreview.consultant && selectedInvoiceForPreview.timesheet && (
        <InvoicePreview
          isOpen={showInvoicePreview}
          onClose={() => {
            setShowInvoicePreview(false);
            setSelectedInvoiceForPreview(null);
          }}
          consultant={selectedInvoiceForPreview.consultant}
          timesheet={selectedInvoiceForPreview.timesheet}
          invoiceNumber={selectedInvoiceForPreview.invoice_number}
          invoiceDate={selectedInvoiceForPreview.invoice_date}
        />
      )}
    </div>
  );
}