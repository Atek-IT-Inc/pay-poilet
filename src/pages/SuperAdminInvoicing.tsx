import { useState, useEffect, useRef } from 'react';
import { Search, FileText, Mail, Download, Loader2, X, CheckCircle, AlertCircle, Eye, Edit } from 'lucide-react';
import { projectService } from '../services/projectService';
import { subscriptionService } from '../services/subscriptionService';
import { subscriptionInvoiceService } from '../services/subscriptionInvoiceService';
import { supabase } from '../lib/supabase';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import type { Project, SubscriptionWithDetails, SubscriptionInvoice } from '../types/database';

import { PDFStorageService } from '../services/pdfStorageService';
// PayPilot logo - you'll need to add this to your assets
import payPilotLogo from '../assets/logo.png'; // Replace with actual PayPilot logo
import { getPlanTierPriceAndCurrency, useCurrency } from '../context/CurrencyContext';
import EditInvoiceModal from '../components/EditInvoiceModal';
import { toastService } from '../services/toastService';

interface InvoiceData {
  project: Project;
  subscription: SubscriptionWithDetails;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
}

export default function SuperAdminInvoicing() {
  const { formatCurrency } = useCurrency();
  const [projects, setProjects] = useState<Project[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionWithDetails[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [selectedSubscription, setSelectedSubscription] = useState<SubscriptionWithDetails | null>(null);
  const [invoiceData, setInvoiceData] = useState<InvoiceData | null>(null);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const invoiceRef = useRef<HTMLDivElement>(null);

  // Email fields
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  // Helper: render invoice preview into a PDF Blob for storage
  const renderInvoicePdfBlob = async (): Promise<Blob> => {
    const invoiceElement = document.getElementById('invoice-preview') || invoiceRef.current;
    if (!invoiceElement) throw new Error('Invoice preview element not found');

    const parentElement = invoiceElement.parentElement;
    const originalParentDisplay = parentElement?.style.display || '';
    const originalDisplay = invoiceElement.style.display;
    const originalPosition = invoiceElement.style.position;
    const originalLeft = invoiceElement.style.left;
    const originalTop = invoiceElement.style.top;
    const originalZIndex = invoiceElement.style.zIndex;

    try {
      if (parentElement) parentElement.style.display = 'block';
      invoiceElement.style.display = 'block';
      invoiceElement.style.position = 'absolute';
      invoiceElement.style.left = '-9999px';
      invoiceElement.style.top = '0';
      invoiceElement.style.zIndex = '-1';

      await new Promise((resolve) => setTimeout(resolve, 300));

      const canvas = await html2canvas(invoiceElement, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        width: invoiceElement.scrollWidth,
        height: invoiceElement.scrollHeight,
      });
      if (!canvas || canvas.width === 0 || canvas.height === 0) throw new Error('Canvas rendering failed');

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

      // Return blob for storage
      return pdf.output('blob');
    } finally {
      if (parentElement) parentElement.style.display = originalParentDisplay;
      invoiceElement.style.display = originalDisplay;
      invoiceElement.style.position = originalPosition;
      invoiceElement.style.left = originalLeft;
      invoiceElement.style.top = originalTop;
      invoiceElement.style.zIndex = originalZIndex;
    }
  };

  // Invoice tracking state
  const [activeInvoice, setActiveInvoice] = useState<any | null>(null);
  const [canGenerate, setCanGenerate] = useState(true);

  // Edit invoice modal state
  const [showEditInvoiceModal, setShowEditInvoiceModal] = useState(false);
  const [invoiceToEdit, setInvoiceToEdit] = useState<SubscriptionInvoice | null>(null);
  const [isSavingInvoice, setIsSavingInvoice] = useState(false);

  // Billing period selection (auto-populated, editable)
  const [periodStart, setPeriodStart] = useState<string>('');
  const [periodEnd, setPeriodEnd] = useState<string>('');

  const fmtDateInput = (d: string | Date | null | undefined) => {
    if (!d) return '';
    const dt = typeof d === 'string' ? new Date(d) : d;
    if (isNaN(dt.getTime())) return '';
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // Reset invoice data when project changes; next invoice preview state
  const [nextInvoiceLoading, setNextInvoiceLoading] = useState<boolean>(false);

  const fetchNextInvoiceNumber = async () => {
    try {
      setNextInvoiceLoading(true);
      const invoiceDate = new Date().toISOString().split('T')[0];
      // Use preview function to avoid incrementing the counter
      const { error } = await supabase.rpc('preview_subscription_invoice_number', { invoice_date: invoiceDate });
      if (error) {
        console.error('Error fetching next invoice number:', error);
        return;
      }
      // Preview function result is not displayed in UI anymore
    } catch (e) {
      console.error('Error fetching next invoice number:', e);
    } finally {
      setNextInvoiceLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [projectsData, subscriptionsData] = await Promise.all([
        projectService.getAll(),
        subscriptionService.getAllSubscriptionsWithDetails()
      ]);
      setProjects(projectsData);
      setSubscriptions(subscriptionsData);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredProjects = projects.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleProjectSelect = async (project: Project) => {
    setSelectedProject(project);
    setInvoiceData(null); // reset session-based invoice data
    const sub = subscriptions.find(s => s.project_id === project.id);
    setSelectedSubscription(sub || null);

    // Pre-fill email
    setEmailTo(project.company_email || '');

    // Auto-populate billing period - prioritize subscription dates, fallback to project creation + plan tier calculation
    let start = '';
    let end = '';

    if (sub?.start_date && sub?.end_date) {
      // Use existing subscription dates
      start = fmtDateInput(sub.start_date);
      end = fmtDateInput(sub.end_date);
    } else if (project.created_at && sub?.plan_tier?.billing_period) {
      // Calculate from project creation date and plan tier billing period
      const projectCreationDate = new Date(project.created_at);
      start = fmtDateInput(projectCreationDate);

      // Calculate end date based on billing period
      const endDate = new Date(projectCreationDate);
      switch (sub.plan_tier.billing_period) {
        case 'monthly':
          endDate.setMonth(endDate.getMonth() + 1);
          break;
        case 'quarterly':
          endDate.setMonth(endDate.getMonth() + 3);
          break;
        case 'yearly':
          endDate.setFullYear(endDate.getFullYear() + 1);
          break;
        default:
          // Default to monthly
          endDate.setMonth(endDate.getMonth() + 1);
      }
      end = fmtDateInput(endDate);
    }

    setPeriodStart(start);
    setPeriodEnd(end);

    // Fetch invoice template from database
    await loadInvoiceTemplate(project, sub || null);

    // Refresh next invoice number preview
    await fetchNextInvoiceNumber();

    // Check for an active invoice for this subscription and selected period
    if (sub?.id) {
      await fetchActiveInvoice(sub.id, start, end);
    } else {
      // No subscription found for this project; prevent generating invoice
      setActiveInvoice(null);
      setCanGenerate(false);
      showToast('error', 'No subscription found for this project');
    }
  };

  const loadInvoiceTemplate = async (project: Project, subscription: SubscriptionWithDetails | null) => {
    try {
      // Fetch invoice template from database
      const { data: template, error } = await supabase
        .from('email_templates')
        .select('*')
        .eq('template_type', 'invoice')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error loading invoice template:', error);
      }

      if (template && subscription) {
        // Replace template variables
        const periodStart = new Date(subscription.start_date).toLocaleDateString();
        const periodEnd = new Date(subscription.end_date).toLocaleDateString();
        const period = `${periodStart} - ${periodEnd}`;

        const subject = template.subject
          .replace(/\{\{ConsultantName\}\}/g, project.name)
          .replace(/\{\{ProjectName\}\}/g, project.name)
          .replace(/\{\{Period\}\}/g, period);

        const message = template.content
          .replace(/\{\{ConsultantName\}\}/g, project.name)
          .replace(/\{\{ProjectName\}\}/g, project.name)
          .replace(/\{\{Period\}\}/g, period)
          .replace(/\{\{PlanName\}\}/g, subscription.plan_tier?.name || 'N/A')
          .replace(/\{\{Amount\}\}/g, (() => {
            if (subscription.plan_tier) {
              const { price, currency } = getPlanTierPriceAndCurrency({
                price_usd: subscription.plan_tier.price_usd || 0,
                price_inr: subscription.plan_tier.price_inr || 0,
                currency: subscription.plan_tier.currency
              });
              return formatCurrency(price, currency);
            }
            return '0';
          })())
          .replace(/\{\{InvoiceAmount\}\}/g, (() => {
            if (subscription.plan_tier) {
              const { price, currency } = getPlanTierPriceAndCurrency({
                price_usd: subscription.plan_tier.price_usd || 0,
                price_inr: subscription.plan_tier.price_inr || 0,
                currency: subscription.plan_tier.currency
              });
              return formatCurrency(price, currency);
            }
            return '0';
          })())
          .replace(/\{\{InvoiceNumber\}\}/g, 'Will be generated')
          .replace(/\{\{DueDate\}\}/g, subscription.end_date);

        setEmailSubject(subject);
        setEmailMessage(message);
      } else {
        // Fallback to default
        setEmailSubject(`Invoice for ${project.name} - Subscription Renewal`);
        setEmailMessage('');
      }
    } catch (error) {
      console.error('Error loading invoice template:', error);
      setEmailSubject(`Invoice for ${project.name} - Subscription Renewal`);
      setEmailMessage('');
    }
  };
  // Check if there is an active (non-expired, non-cancelled) invoice for this subscription and optional period
  const fetchActiveInvoice = async (subscriptionId: string, periodStartOpt?: string, periodEndOpt?: string) => {
    try {
      const nowIso = new Date().toISOString();
      let query = supabase
        .from('subscription_invoices')
        .select('*')
        .eq('subscription_id', subscriptionId)
        .neq('status', 'cancelled')
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`);

      // If both dates are provided, check for any overlap with existing invoice periods
      if (periodStartOpt && periodEndOpt) {
        query = query.lte('billing_period_start', periodEndOpt)
                     .gte('billing_period_end', periodStartOpt);
      } else {
        // If specific period not provided, leave it broad (project-level active invoice)
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) {
        console.error('Error checking active invoice:', error);
        setActiveInvoice(null);
        setCanGenerate(true);
        return;
      }

      if (data && data.length > 0) {
        setActiveInvoice(data[0]);
        setCanGenerate(false);
      } else {
        setActiveInvoice(null);
        setCanGenerate(true);
      }
    } catch (e) {
      console.error('Error checking active invoice:', e);
      setActiveInvoice(null);
      setCanGenerate(true);
    }
  };


  const generateInvoiceNumber = async (): Promise<string> => {
    try {
      const invoiceDate = new Date().toISOString().split('T')[0];

      // Call the database function to generate subscription invoice number
      const { data, error } = await supabase
        .rpc('generate_subscription_invoice_number', {
          invoice_date: invoiceDate
        });

      if (error) {
        console.error('Error generating invoice number:', error);
        throw error;
      }

      return data as string;
    } catch (error) {
      console.error('Error in generateInvoiceNumber:', error);
      // Fallback to manual generation if database function fails
      const date = new Date();
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
      return `PAYPILOT-INV-${year}${month}-${random}`;
    }
  };

  const handleGenerateInvoice = async () => {
    if (!selectedProject || !selectedSubscription) {
      showToast('error', 'Please select a project first');
      return;
    }

    // If active invoice exists, block and inform the user
    if (!canGenerate) {
      showToast('error', 'An active invoice already exists for this project and period. Please download or send the existing invoice via email.');
      return;
    }

    try {
      setGenerating(true);

      const invoiceDate = new Date().toISOString().split('T')[0];
      const billingStart = periodStart || fmtDateInput(selectedSubscription.start_date);
      const billingEnd = periodEnd || fmtDateInput(selectedSubscription.end_date);
      const dueDate = billingEnd; // default: due on period end (can be changed to +30 days if needed)
      const invoiceNumber = await generateInvoiceNumber();

      setInvoiceData({
        project: selectedProject,
        subscription: selectedSubscription,
        invoiceNumber,
        invoiceDate,
        dueDate
      });

      // Persist invoice in DB (idempotent-ish with retry on unique violation)
      const { price: planPrice, currency: planCurrency } = selectedSubscription.plan_tier
        ? getPlanTierPriceAndCurrency({
            price_usd: selectedSubscription.plan_tier.price_usd || 0,
            price_inr: selectedSubscription.plan_tier.price_inr || 0,
            currency: selectedSubscription.plan_tier.currency
          })
        : { price: 0, currency: 'USD' };
      let attempts = 0;
      let inserted: any = null;
      let currentNumber = invoiceNumber;

      while (attempts < 3 && !inserted) {
        const { data: ins, error: insertError } = await supabase
          .from('subscription_invoices')
          .insert({
            subscription_id: selectedSubscription.id,
            invoice_number: currentNumber,
            currency: planCurrency,
            amount_usd: planCurrency === 'USD' ? planPrice : 0,
            amount_inr: planCurrency === 'INR' ? planPrice : 0,
            total_amount: planPrice,
            billing_period_start: billingStart,
            billing_period_end: billingEnd,
            due_date: dueDate,
            status: 'draft'
          })
          .select()
          .single();

        if (!insertError) {
          inserted = ins;
          break;
        }

        // Unique violation -> regenerate a new number and retry
        if ((insertError as any).code === '23505') {
          attempts += 1;
          const fallback = await generateInvoiceNumber();
          currentNumber = fallback;
          continue;
        }

        throw insertError; // Other DB errors
      }

      if (inserted) {
        setActiveInvoice(inserted);
        setCanGenerate(false);

        // Generate and upload invoice PDF, then persist pdf_url
        try {
          const pdfBlob = await renderInvoicePdfBlob();
          const filename = `Invoice_${currentNumber}.pdf`;
          const upload = await PDFStorageService.uploadPDFAndGetUrl(pdfBlob, filename, { compress: true, replaceExisting: false });
          if (upload.success && upload.downloadUrl) {
            await supabase
              .from('subscription_invoices')
              .update({ pdf_url: upload.downloadUrl })
              .eq('id', inserted.id);
          } else {
            throw new Error(upload.error || 'PDF upload failed');
          }
        } catch (e) {
          console.warn('⚠️ Invoice created but PDF upload failed:', e);
        }
      }

      // Update email message with invoice number (support multiple variants)
      if (emailMessage) {
        const updatedMessage = emailMessage
          .replace(/\{\{InvoiceNumber\}\}/gi, currentNumber)
          .replace(/\{\{INVOICE_NUMBER\}\}/gi, currentNumber);
        setEmailMessage(updatedMessage);
      }

      // Update email subject with invoice number
      if (emailSubject) {
        const updatedSubject = emailSubject
          .replace(/\{\{InvoiceNumber\}\}/gi, currentNumber)
          .replace(/\{\{INVOICE_NUMBER\}\}/gi, currentNumber);
        setEmailSubject(updatedSubject);
      }

      showToast('success', 'Invoice generated and saved!');
    } catch (error) {
      console.error('Error generating invoice:', error);
      showToast('error', 'Failed to generate invoice');
    } finally {
      setGenerating(false);
    }
  };

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000); // Auto-hide after 5 seconds
  };

  // Handle edit invoice button click
  const handleEditInvoice = () => {
    if (activeInvoice) {
      setInvoiceToEdit(activeInvoice as SubscriptionInvoice);
      setShowEditInvoiceModal(true);
    }
  };

  // Handle save invoice changes
  const handleSaveInvoice = async (invoiceId: string, updates: Partial<SubscriptionInvoice>) => {
    setIsSavingInvoice(true);
    try {
      await subscriptionInvoiceService.updateInvoice(invoiceId, updates);

      toastService.success(
        'Invoice Updated',
        `Invoice #${activeInvoice?.invoice_number} has been updated successfully.`
      );

      // Refresh the active invoice data
      if (selectedSubscription) {
        await fetchActiveInvoice(selectedSubscription.id, periodStart, periodEnd);
      }

      setShowEditInvoiceModal(false);
      setInvoiceToEdit(null);
    } catch (error) {
      console.error('Error updating invoice:', error);
      toastService.error(
        'Update Failed',
        error instanceof Error ? error.message : 'Failed to update invoice. Please try again.'
      );
    } finally {
      setIsSavingInvoice(false);
    }
  };
  // Ensure invoiceData exists by deriving it from activeInvoice if needed (UI-only)
  const ensureInvoiceDataFromActive = async (): Promise<boolean> => {
    if (invoiceData) return true;
    if (activeInvoice && selectedProject && selectedSubscription) {
      const tmp = {
        project: selectedProject,
        subscription: selectedSubscription,
        invoiceNumber: activeInvoice.invoice_number || '',
        invoiceDate: (activeInvoice.created_at || activeInvoice.billing_period_start || new Date().toISOString())
          .toString()
          .split('T')[0],
        dueDate: (activeInvoice.due_date || activeInvoice.billing_period_end || '')
          .toString()
          .split('T')[0],
      } as any; // conforms to InvoiceData shape
      setInvoiceData(tmp);
      // Wait a frame so hidden preview DOM mounts
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return true;
    }
    return false;
  };



  const handlePreviewPDF = async () => {
    if (!invoiceData) {
      const ok = await ensureInvoiceDataFromActive();
      if (!ok) {
        showToast('error', 'Please generate an invoice first');
        return;
      }
    }
    setShowPreviewModal(true);
  };


  const handleDownloadPDF = async () => {
    if (!invoiceRef.current || !invoiceData) {
      showToast('error', 'Please generate an invoice first');
      return;
    }

    try {
      setGenerating(true);

      // Make the invoice visible temporarily for rendering
      const invoiceElement = invoiceRef.current;
      const parentElement = invoiceElement.parentElement;

      // Store original styles
      const originalParentDisplay = parentElement?.style.display || '';
      const originalDisplay = invoiceElement.style.display;
      const originalPosition = invoiceElement.style.position;
      const originalLeft = invoiceElement.style.left;
      const originalTop = invoiceElement.style.top;
      const originalZIndex = invoiceElement.style.zIndex;

      // Make parent visible
      if (parentElement) {
        parentElement.style.display = 'block';
      }

      // Position invoice off-screen but visible for rendering
      invoiceElement.style.display = 'block';
      invoiceElement.style.position = 'fixed';
      invoiceElement.style.left = '-9999px';
      invoiceElement.style.top = '0';
      invoiceElement.style.zIndex = '-1';

      // Wait for images and fonts to load
      await new Promise(resolve => setTimeout(resolve, 300));

      const canvas = await html2canvas(invoiceElement, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        width: invoiceElement.scrollWidth,
        height: invoiceElement.scrollHeight
      });

      // Restore original styles
      if (parentElement) {
        parentElement.style.display = originalParentDisplay;
      }
      invoiceElement.style.display = originalDisplay;
      invoiceElement.style.position = originalPosition;
      invoiceElement.style.left = originalLeft;
      invoiceElement.style.top = originalTop;
      invoiceElement.style.zIndex = originalZIndex;

      if (!canvas || canvas.width === 0 || canvas.height === 0) {
        throw new Error('Canvas rendering failed - invalid dimensions');
      }

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`${invoiceData.invoiceNumber}.pdf`);

      showToast('success', 'PDF downloaded successfully!');
    } catch (error: any) {
      console.error('Error generating PDF:', error);
      showToast('error', `Failed to generate PDF: ${error.message || 'Please try again'}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleSendEmail = async () => {
    if (!invoiceData || !emailTo || !emailMessage) {
      showToast('error', 'Please fill in email details');
      return;
    }

    try {
      setSending(true);

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailTo)) {
        showToast('error', 'Please enter a valid email address');
        return;
      }

      // Use the editable email message (plain text)
      const rawText = emailMessage.trim();

      // Validate content length (prevent overly large emails)
      if (rawText.length > 50000) {
        showToast('error', 'Email content is too long. Please reduce the message length.');
        return;
      }

      // Replace template variables in subject and body
      const invoiceNumber = invoiceData.invoiceNumber;
      const projectName = selectedProject?.name || '';

      const replacedSubject = (emailSubject || `Invoice ${invoiceNumber} - ${projectName}`)
        .replace(/\{\{INVOICE_NUMBER\}\}/gi, invoiceNumber)
        .replace(/\{\{InvoiceNumber\}\}/g, invoiceNumber)
        .replace(/\{\{PROJECT_NAME\}\}/gi, projectName)
        .replace(/\{\{ProjectName\}\}/g, projectName);

      const replacedText = rawText
        .replace(/\{\{INVOICE_NUMBER\}\}/gi, invoiceNumber)
        .replace(/\{\{InvoiceNumber\}\}/g, invoiceNumber)
        .replace(/\{\{PROJECT_NAME\}\}/gi, projectName)
        .replace(/\{\{ProjectName\}\}/g, projectName);

      // Fetch pdf_url for this specific invoice from DB
      let invoiceFileUrl: string | null = null;
      try {
        const subscriptionId = selectedSubscription?.id;
        if (subscriptionId && invoiceNumber) {
          const { data: rows, error: invFetchError } = await supabase
            .from('subscription_invoices')
            .select('pdf_url, invoice_file_url')
            .eq('subscription_id', subscriptionId)
            .eq('invoice_number', invoiceNumber)
            .order('created_at', { ascending: false })
            .limit(1);
          if (!invFetchError && rows && rows.length > 0) {
            // Prefer pdf_url, fallback to invoice_file_url
            invoiceFileUrl = rows[0].pdf_url || rows[0].invoice_file_url || null;
          }
        }
      } catch (err) {
        console.warn('Unable to fetch pdf_url for email link:', err);
      }

      // Sanitize email content to prevent encoding issues
      let sanitizedText = replacedText
        .replace(/[^\x00-\x7F]/g, '') // Remove non-ASCII characters
        .replace(/\r\n/g, '\n') // Normalize line endings
        .replace(/\r/g, '\n'); // Normalize line endings

      // Create PDF download button HTML (clean format)
      const pdfButtonHtml = invoiceFileUrl
        ? `<div style="margin: 20px 0; padding: 0; text-align: center;">
             <p style="margin: 10px 0 5px 0;"><a href="${invoiceFileUrl}" target="_blank" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: 500;">Download Invoice PDF</a></p>
             <p style="margin: 5px 0 0 0; color: #666; font-size: 12px;">Invoice Number: ${invoiceNumber}</p>
           </div>`
        : '';

      // Replace the PDF button placeholder in the template with actual button HTML
      const emailContentWithButton = sanitizedText.replace('[PDF_DOWNLOAD_BUTTON]', pdfButtonHtml);

      const emailHtml = `<!DOCTYPE html>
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
    ${emailContentWithButton.replace(/\n/g, '<br>')}
  </div>
</body>
</html>`;

      // Call the SuperAdmin invoice email Edge Function
      console.log('Calling send-superadmin-invoice Edge Function...');
      console.log('Email payload:', {
        to: emailTo,
        subject: replacedSubject,
        textLength: sanitizedText.length,
        htmlLength: emailHtml.length
      });

      // Get current project ID for headers
      const currentProjectId = selectedProject?.id;
      if (!currentProjectId) {
        throw new Error('No project selected. Please select a project first.');
      }

      // Use Supabase function invoke method for proper authentication and formatting
      const { data, error } = await supabase.functions.invoke('send-superadmin-invoice', {
        body: {
          to: emailTo,
          subject: replacedSubject,
          html: emailHtml,
          text: sanitizedText
        },
        headers: {
          'x-user-project-id': currentProjectId
        }
      });

      console.log('Edge Function response:', { data, error });

      if (error) {
        console.error('Edge Function error:', error);
        // Provide more detailed error message
        const errorMsg = error.message || error.toString() || 'Failed to send email';

        // Handle specific error types
        if (errorMsg.includes('InvalidContentType')) {
          throw new Error('Email content format error. Please try again or contact support.');
        } else if (errorMsg.includes('timeout')) {
          throw new Error('Email sending timed out. Please try again.');
        } else if (errorMsg.includes('authentication')) {
          throw new Error('Email authentication failed. Please contact support.');
        }

        throw new Error(`Email sending failed: ${errorMsg}`);
      }

      if (!data?.ok && !data?.success) {
        const errorMsg = data?.error || 'Email sending failed';
        console.error('Email sending failed:', errorMsg);
        throw new Error(errorMsg);
      }

      showToast('success', '✅ Invoice email sent successfully!');
      setShowEmailModal(false);
      setEmailTo('');
      setEmailSubject('');
    } catch (error: any) {
      console.error('Error sending email:', error);
      showToast('error', `❌ Failed to send email: ${error.message || 'Unknown error'}`);
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <span className="ml-2 text-gray-600">Loading...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Invoicing</h1>
        <p className="text-gray-600 mt-1">Generate and send subscription invoices to project owners</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Project Selection */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Select Project</h2>

          {/* Search */}
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Project List */}
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredProjects.map(project => {
              const sub = subscriptions.find(s => s.project_id === project.id);
              return (
                <button
                  key={project.id}
                  onClick={() => handleProjectSelect(project)}
                  className={`w-full text-left p-4 rounded-lg border transition-colors ${
                    selectedProject?.id === project.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  <div className="font-medium text-gray-900">{project.name}</div>
                  <div className="text-sm text-gray-600 mt-1">
                    {sub?.plan_tier?.name || 'No subscription'} - {(() => {
                      if (!sub?.plan_tier) return '';
                      const tier = sub.plan_tier;
                      const currency = tier.currency || 'USD';
                      const price = currency === 'INR' ? (tier.price_inr || 0) : (tier.price_usd || 0);
                      const symbol = currency === 'INR' ? '₹' : '$';
                      return `${symbol}${price}/${tier.billing_period || 'month'}`;
                    })()}
                  </div>
                  {sub && (
                    <div className="text-xs text-gray-500 mt-1">
                      Expires: {new Date(sub.end_date).toLocaleDateString()}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Invoice Actions */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Invoice Actions</h2>

          {selectedProject && selectedSubscription ? (
            <div className="space-y-4">
              {/* Project Details */}
              <div className="bg-gray-50 rounded-lg p-4">
                <h3 className="font-medium text-gray-900 mb-2">Selected Project</h3>
                <div className="text-sm space-y-1">
                  <div><span className="text-gray-600">Name:</span> {selectedProject.name}</div>
                  <div><span className="text-gray-600">Plan:</span> {selectedSubscription.plan_tier?.name}</div>
                  <div><span className="text-gray-600">Amount:</span> {(() => {
                    if (selectedSubscription.plan_tier) {
                      const { price, currency } = getPlanTierPriceAndCurrency({
                        price_usd: selectedSubscription.plan_tier.price_usd || 0,
                        price_inr: selectedSubscription.plan_tier.price_inr || 0,
                        currency: selectedSubscription.plan_tier.currency
                      });
                      return formatCurrency(price, currency);
                    }
                    return '$0';
                  })()}</div>
                  <div><span className="text-gray-600">Billing:</span> {selectedSubscription.plan_tier?.billing_period}</div>
                  <div><span className="text-gray-600">End Date:</span> {new Date(selectedSubscription.end_date).toLocaleDateString()}</div>
                </div>
              </div>
              {/* Billing Period Display (Read-Only) */}
              <div className="bg-gray-50 rounded-lg p-4">
                <h3 className="font-medium text-gray-900 mb-2">Billing Period</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Start Date</label>
                    <div className="w-full border border-gray-200 bg-gray-100 rounded-lg px-3 py-2 text-gray-700">
                      {periodStart ? new Date(periodStart).toLocaleDateString() : 'Auto-calculated from project creation'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">End Date</label>
                    <div className="w-full border border-gray-200 bg-gray-100 rounded-lg px-3 py-2 text-gray-700">
                      {periodEnd ? new Date(periodEnd).toLocaleDateString() : 'Auto-calculated from plan tier billing period'}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">Billing dates are automatically calculated from project creation date and plan tier billing period.</p>
              </div>


              {/* Action Buttons */}
              <div className="space-y-3">
                {/* Generate Invoice is always visible */}
                <button
                  onClick={handleGenerateInvoice}
                  disabled={generating || !canGenerate}
                  title={!canGenerate ? 'An active invoice already exists for this billing period' : 'Generate a new invoice'}
                  className={`w-full flex items-center justify-center space-x-2 px-4 py-3 text-white rounded-lg transition-colors ${!canGenerate ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
                >
                  <FileText className="h-5 w-5" />
                  <span>{!canGenerate ? 'Invoice Already Generated' : (generating ? 'Generating...' : 'Generate Invoice')}</span>
                </button>

                {/* Next invoice number preview (only when can generate) */}
                {canGenerate ? (
                  <div className="text-xs text-gray-500 text-center">
                    {nextInvoiceLoading ? 'Fetching next invoice number…' :''}
                  </div>
                ) : (
                  <div className="text-xs text-gray-500 text-center">
                    <div>An active invoice already exists for this billing period.</div>
                    {activeInvoice && (
                      <div className="mt-1">
                        <span className="font-medium">Invoice:</span> {activeInvoice.invoice_number || '—'} •
                        <span className="ml-1">Period: {activeInvoice.billing_period_start ? new Date(activeInvoice.billing_period_start).toLocaleDateString() : '—'} – {activeInvoice.billing_period_end ? new Date(activeInvoice.billing_period_end).toLocaleDateString() : '—'}</span>
                      </div>
                    )}
                  </div>
                )}

                <button
                  onClick={async () => {
                    if (!invoiceData) {
                      const ok = await ensureInvoiceDataFromActive();
                      if (!ok) {
                        showToast('error', 'Please generate an invoice first');
                        return;
                      }
                    }
                    handleDownloadPDF();
                  }}
                  disabled={!invoiceData && !activeInvoice}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:bg-gray-400"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>Generating PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-5 w-5" />
                      <span>Download Invoice</span>
                    </>
                  )}
                </button>

                <button
                  onClick={handlePreviewPDF}
                  disabled={!invoiceData && !activeInvoice}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400"
                >
                  <Eye className="h-5 w-5" />
                  <span>Preview Invoice</span>
                </button>

                <button
                  onClick={handleEditInvoice}
                  disabled={!activeInvoice}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:bg-gray-400"
                  title="Edit Invoice Details"
                >
                  <Edit className="h-5 w-5" />
                  <span>Edit Invoice</span>
                </button>

                <button
                  onClick={async () => {
                    if (!invoiceData) {
                      const ok = await ensureInvoiceDataFromActive();
                      if (!ok) {
                        showToast('error', 'Please generate an invoice first');
                        return;
                      }
                    }
                    const invNum = invoiceData?.invoiceNumber || activeInvoice?.invoice_number || '';
                    const projName = selectedProject?.name || '';
                    const defaultSubj = (emailSubject || `Invoice ${invNum} - ${projName}`)
                      .replace(/\{\{INVOICE_NUMBER\}\}/gi, invNum)
                      .replace(/\{\{InvoiceNumber\}\}/g, invNum)
                      .replace(/\{\{PROJECT_NAME\}\}/gi, projName)
                      .replace(/\{\{ProjectName\}\}/g, projName);
                    setEmailSubject(defaultSubj);
                    setShowEmailModal(true);
                  }}
                  disabled={!invoiceData && !activeInvoice}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:bg-gray-400"
                >
                  <Mail className="h-5 w-5" />
                  <span>Send Invoice Email</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center text-gray-500 py-12">
              <FileText className="h-12 w-12 mx-auto mb-3 text-gray-400" />
              <p>Select a project to generate invoice</p>
            </div>
          )}
        </div>
      </div>

      {/* Email Modal */}
      {showEmailModal && invoiceData && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4 m-0">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[80%]">
            <div className="flex items-center justify-between p-6 border-b">
              <h3 className="text-lg font-semibold text-gray-900">Send Invoice Email</h3>
              <button
                onClick={() => setShowEmailModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  To Email
                </label>
                <input
                  type="email"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="recipient@example.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Invoice subject"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Message
                </label>
                <p className="text-sm text-blue-600 mb-2 font-medium">
                  ℹ️ Email content is editable. Modify as needed before sending.
                </p>
                <textarea
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  rows={12}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  placeholder="Email message content..."
                />
              </div>

              <div className="bg-gray-50 rounded-lg p-4">
                <p className="text-sm text-gray-600">
                  <strong>Invoice:</strong> {invoiceData.invoiceNumber}<br />
                  <strong>Amount:</strong> {(() => {
                    if (invoiceData.subscription.plan_tier) {
                      const { price, currency } = getPlanTierPriceAndCurrency({
                        price_usd: invoiceData.subscription.plan_tier.price_usd || 0,
                        price_inr: invoiceData.subscription.plan_tier.price_inr || 0,
                        currency: invoiceData.subscription.plan_tier.currency
                      });
                      return formatCurrency(price, currency);
                    }
                    return '$0';
                  })()}<br />
                  <strong>Due Date:</strong> {new Date(invoiceData.dueDate).toLocaleDateString()}
                </p>
              </div>
            </div>

            <div className="flex justify-end space-x-3 p-6 border-t">
              <button
                onClick={() => setShowEmailModal(false)}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSendEmail}
                disabled={sending || !emailTo}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:bg-gray-400 flex items-center space-x-2"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" />
                    <span>Send Invoice Email</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF Preview Modal */}
      {showPreviewModal && invoiceData && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-2 md:p-4 m-0">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden">
            {/* Fixed Header */}
            <div className="flex items-center justify-between p-3 md:p-6 border-b bg-white rounded-t-lg flex-shrink-0">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">Invoice Preview</h3>
              <button
                onClick={() => setShowPreviewModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4 md:h-5 md:w-5" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-2 md:p-6">
              <div className="bg-white border border-gray-200 rounded-lg">
                {/* Invoice Content - Same as the hidden version but visible */}
                <div className="p-4 md:p-8 lg:p-12" style={{ width: '100%', minHeight: 'auto' }}>
                  {/* Header with PayPilot Logo */}
                  <div className="flex flex-col md:flex-row justify-between items-start mb-4 md:mb-8 gap-4">
                    <div className="flex items-center space-x-2 md:space-x-4">
                      <img
                        src={payPilotLogo}
                        alt="PayPilot Logo"
                        className="h-10 md:h-16 w-auto"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                      <div>
                        <h1 className="text-xl md:text-3xl font-bold text-gray-900">PayPilot</h1>
                        <p className="text-xs md:text-base text-gray-600">Subscription Management Platform</p>
                      </div>
                    </div>
                    <div className="text-left md:text-right">
                      <h2 className="text-lg md:text-2xl font-bold text-gray-900 mb-1 md:mb-2">INVOICE</h2>
                      <p className="text-sm md:text-base text-gray-600">#{invoiceData.invoiceNumber}</p>
                      <p className="text-sm md:text-base text-gray-600">{invoiceData.invoiceDate}</p>
                    </div>
                  </div>

                  {/* Bill To Section */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-8 mb-4 md:mb-8">
                    <div>
                      <h3 className="text-sm md:text-lg font-semibold text-gray-900 mb-2 md:mb-3">Bill To:</h3>
                      <div className="text-xs md:text-base text-gray-700">
                        <p className="font-medium">{invoiceData.project.name}</p>
                        <p>{invoiceData.project.company_email}</p>
                        {invoiceData.project.company_address && <p>{invoiceData.project.company_address}</p>}
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm md:text-lg font-semibold text-gray-900 mb-2 md:mb-3">Invoice Details:</h3>
                      <div className="text-xs md:text-base text-gray-700 space-y-1">
                        <p><span className="font-medium">Invoice Date:</span> {invoiceData.invoiceDate}</p>
                        <p><span className="font-medium">Due Date:</span> {invoiceData.dueDate}</p>
                        <p><span className="font-medium">Subscription Period:</span> {invoiceData.subscription.plan_tier.billing_period}</p>
                      </div>
                    </div>
                  </div>

                  {/* Invoice Items */}
                  <div className="mb-4 md:mb-8 overflow-x-auto">
                    <table className="w-full border-collapse border border-gray-300">
                      <thead>
                        <tr className="bg-gray-50">
                          <th className="border border-gray-300 px-2 md:px-4 py-2 md:py-3 text-left text-xs md:text-base font-semibold">Description</th>
                          <th className="border border-gray-300 px-2 md:px-4 py-2 md:py-3 text-right text-xs md:text-base font-semibold">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border border-gray-300 px-2 md:px-4 py-2 md:py-3">
                            <div>
                              <p className="text-xs md:text-base font-medium">{invoiceData.subscription.plan_tier.name} Plan</p>
                              <p className="text-xs md:text-sm text-gray-600">
                                Subscription for {invoiceData.subscription.plan_tier.billing_period} period
                              </p>
                              <p className="text-xs md:text-sm text-gray-600">
                                Max Users: {invoiceData.subscription.user_cap}
                              </p>
                            </div>
                          </td>
                          <td className="border border-gray-300 px-2 md:px-4 py-2 md:py-3 text-right text-xs md:text-base font-medium">
                            {(() => {
                              const { price, currency } = getPlanTierPriceAndCurrency({
                                price_usd: invoiceData.subscription.plan_tier.price_usd || 0,
                                price_inr: invoiceData.subscription.plan_tier.price_inr || 0,
                                currency: invoiceData.subscription.plan_tier.currency
                              });
                              return formatCurrency(price, currency);
                            })()}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Total */}
                  <div className="flex justify-end mb-8">
                    <div className="w-64">
                      <div className="flex justify-between py-2 border-t border-gray-300">
                        <span className="font-semibold">Subtotal:</span>
                        <span>{(() => {
                          const { price, currency } = getPlanTierPriceAndCurrency({
                            price_usd: invoiceData.subscription.plan_tier.price_usd || 0,
                            price_inr: invoiceData.subscription.plan_tier.price_inr || 0,
                            currency: invoiceData.subscription.plan_tier.currency
                          });
                          return formatCurrency(price, currency);
                        })()}</span>
                      </div>
                      <div className="flex justify-between py-2">
                        <span className="font-semibold">Tax:</span>
                        <span>{(() => {
                          const { currency } = getPlanTierPriceAndCurrency({
                            price_usd: invoiceData.subscription.plan_tier.price_usd || 0,
                            price_inr: invoiceData.subscription.plan_tier.price_inr || 0,
                            currency: invoiceData.subscription.plan_tier.currency
                          });
                          return formatCurrency(0, currency);
                        })()}</span>
                      </div>
                      <div className="flex justify-between py-3 border-t-2 border-gray-900 font-bold text-lg">
                        <span>Total:</span>
                        <span>{(() => {
                          const { price, currency } = getPlanTierPriceAndCurrency({
                            price_usd: invoiceData.subscription.plan_tier.price_usd || 0,
                            price_inr: invoiceData.subscription.plan_tier.price_inr || 0,
                            currency: invoiceData.subscription.plan_tier.currency
                          });
                          return formatCurrency(price, currency);
                        })()}</span>
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="text-center text-gray-600 text-sm">
                    <p>Thank you for your business!</p>
                    <p className="mt-2">For questions about this invoice, please contact support@paypilot.com</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Fixed Footer */}
            <div className="flex justify-end space-x-3 p-6 border-t bg-gray-50 rounded-b-lg flex-shrink-0">
              <button
                onClick={() => setShowPreviewModal(false)}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setShowPreviewModal(false);
                  handleDownloadPDF();
                }}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center space-x-2"
              >
                <Download className="h-4 w-4" />
                <span>Download Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 animate-slide-in">
          <div className={`flex items-center space-x-3 px-6 py-4 rounded-lg shadow-lg ${
            toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
          } text-white`}>
            {toast.type === 'success' ? (
              <CheckCircle className="h-5 w-5 flex-shrink-0" />
            ) : (
              <AlertCircle className="h-5 w-5 flex-shrink-0" />
            )}
            <span className="font-medium">{toast.message}</span>
            <button
              onClick={() => setToast(null)}
              className="ml-4 text-white hover:text-gray-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Invoice Preview (Hidden, used for PDF generation) */}
      {invoiceData && (
        <div style={{ display: 'none' }}>
          <div ref={invoiceRef} className="bg-white p-12" style={{ width: '210mm', minHeight: '297mm' }}>
            {/* Header with PayPilot Logo */}
            <div className="flex justify-between items-start mb-8">
              <div>
                <img src={payPilotLogo} alt="PayPilot" className="h-16 mb-4" />
                <div className="text-sm text-gray-600">
                  <div>PayPilot Inc.</div>
                  <div>123 Business Street</div>
                  <div>City, State 12345</div>
                  <div>contact@paypilot.com</div>
                </div>
              </div>
              <div className="text-right">
                <h1 className="text-3xl font-bold text-gray-900 mb-2">INVOICE</h1>
                <div className="text-sm space-y-1">
                  <div><span className="font-semibold">Invoice #:</span> {invoiceData.invoiceNumber}</div>
                  <div><span className="font-semibold">Date:</span> {new Date(invoiceData.invoiceDate).toLocaleDateString()}</div>
                  <div><span className="font-semibold">Due Date:</span> {new Date(invoiceData.dueDate).toLocaleDateString()}</div>
                </div>
              </div>
            </div>

            {/* Bill To */}
            <div className="mb-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-2">Bill To:</h2>
              <div className="text-sm text-gray-700">
                <div className="font-semibold">{invoiceData.project.name}</div>
                {invoiceData.project.company_address && <div>{invoiceData.project.company_address}</div>}
                {invoiceData.project.company_email && <div>{invoiceData.project.company_email}</div>}
                {invoiceData.project.company_phone && <div>{invoiceData.project.company_phone}</div>}
              </div>
            </div>

            {/* Invoice Items */}
            <table className="w-full mb-8">
              <thead>
                <tr className="border-b-2 border-gray-300">
                  <th className="text-left py-3 px-4 font-semibold text-gray-900">Description</th>
                  <th className="text-center py-3 px-4 font-semibold text-gray-900">Period</th>
                  <th className="text-right py-3 px-4 font-semibold text-gray-900">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-gray-200">
                  <td className="py-4 px-4">
                    <div className="font-medium">{invoiceData.subscription.plan_tier?.name} Plan</div>
                    <div className="text-sm text-gray-600">Subscription Service</div>
                  </td>
                  <td className="py-4 px-4 text-center text-sm">
                    {invoiceData.subscription.plan_tier?.billing_period}
                  </td>
                  <td className="py-4 px-4 text-right font-medium">
                    {(() => {
                      if (invoiceData.subscription.plan_tier) {
                        const { price, currency } = getPlanTierPriceAndCurrency({
                          price_usd: invoiceData.subscription.plan_tier.price_usd || 0,
                          price_inr: invoiceData.subscription.plan_tier.price_inr || 0,
                          currency: invoiceData.subscription.plan_tier.currency
                        });
                        return formatCurrency(price, currency);
                      }
                      return '$0.00';
                    })()}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Total */}
            <div className="flex justify-end mb-8">
              <div className="w-64">
                <div className="flex justify-between py-2 border-t border-gray-300">
                  <span className="font-semibold">Subtotal:</span>
                  <span>{(() => {
                    if (invoiceData.subscription.plan_tier) {
                      const { price, currency } = getPlanTierPriceAndCurrency({
                        price_usd: invoiceData.subscription.plan_tier.price_usd || 0,
                        price_inr: invoiceData.subscription.plan_tier.price_inr || 0,
                        currency: invoiceData.subscription.plan_tier.currency
                      });
                      return formatCurrency(price, currency);
                    }
                    return '$0.00';
                  })()}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="font-semibold">Tax:</span>
                  <span>{(() => {
                    if (invoiceData.subscription.plan_tier) {
                      const { currency } = getPlanTierPriceAndCurrency({
                        price_usd: invoiceData.subscription.plan_tier.price_usd || 0,
                        price_inr: invoiceData.subscription.plan_tier.price_inr || 0,
                        currency: invoiceData.subscription.plan_tier.currency
                      });
                      return formatCurrency(0, currency);
                    }
                    return '$0.00';
                  })()}</span>
                </div>
                <div className="flex justify-between py-3 border-t-2 border-gray-900 text-lg font-bold">
                  <span>Total:</span>
                  <span>{(() => {
                    if (invoiceData.subscription.plan_tier) {
                      const { price, currency } = getPlanTierPriceAndCurrency({
                        price_usd: invoiceData.subscription.plan_tier.price_usd || 0,
                        price_inr: invoiceData.subscription.plan_tier.price_inr || 0,
                        currency: invoiceData.subscription.plan_tier.currency
                      });
                      return formatCurrency(price, currency);
                    }
                    return '$0.00';
                  })()}</span>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="border-t border-gray-300 pt-6 text-sm text-gray-600">
              <p className="mb-2"><span className="font-semibold">Payment Terms:</span> Due upon receipt</p>
              <p className="mb-2"><span className="font-semibold">Notes:</span> Thank you for your business!</p>
              <p className="text-xs text-gray-500 mt-4">
                This is a computer-generated invoice. For questions, please contact support@paypilot.com
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Edit Invoice Modal */}
      <EditInvoiceModal
        isOpen={showEditInvoiceModal}
        onClose={() => {
          setShowEditInvoiceModal(false);
          setInvoiceToEdit(null);
        }}
        invoice={invoiceToEdit}
        onSave={handleSaveInvoice}
        isSaving={isSavingInvoice}
      />
    </div>
  );
}

