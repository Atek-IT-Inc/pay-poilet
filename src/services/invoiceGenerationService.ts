import { supabase } from '../lib/supabase';
import type { 
  ConsultantWithCompany, 
  TimesheetWithConsultant, 
  CompanyContact 
} from '../types/database';

export interface InvoiceGenerationData {
  consultant: ConsultantWithCompany;
  timesheet: TimesheetWithConsultant;
  companyContacts?: CompanyContact[];
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  currency?: string;
}

export interface InvoiceGenerationResponse {
  success: boolean;
  message?: string;
  error?: string;
  invoice_id?: string;
  invoice_number?: string;
  webhook_response?: any;
}

export interface InvoiceGenerationRequest {
  consultant_id: string;
  timesheet_id: string;
  project_id: string;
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

export const invoiceGenerationService = {
  /**
   * Generate an invoice by calling the Supabase Edge Function
   */
  async generateInvoice(data: InvoiceGenerationData, projectId: string): Promise<InvoiceGenerationResponse> {
    try {
      // Validate required data
      if (!data.consultant || !data.timesheet) {
        throw new Error('Consultant and timesheet data are required');
      }

      if (!data.consultant.company) {
        throw new Error('Consultant must be associated with a company');
      }

      // Calculate due date based on payment terms
      const invoiceDate = new Date(data.invoiceDate);
      const paymentTermsDays = this.getPaymentTermsDays(data.consultant.payment_terms);
      const dueDate = new Date(invoiceDate);
      dueDate.setDate(dueDate.getDate() + paymentTermsDays);

      // Prepare the request payload
      const requestPayload: InvoiceGenerationRequest = {
        consultant_id: data.consultant.id,
        timesheet_id: data.timesheet.id,
        project_id: projectId,
        invoice_data: {
          invoice_number: data.invoiceNumber,
          invoice_date: data.invoiceDate,
          due_date: data.dueDate || dueDate.toISOString().split('T')[0],
          total_amount: data.timesheet.total_billed,
          currency: data.currency || 'USD',
          hours: data.timesheet.hours_worked,
          period_start: data.timesheet.period_start,
          period_end: data.timesheet.period_end,
        },
        consultant: {
          name: data.consultant.name,
          email: data.consultant.email,
          phone: data.consultant.phone,
          pay_rate: data.consultant.pay_rate,
          consultant_rate: data.consultant.consultant_rate,
          payment_terms: data.consultant.payment_terms,
        },
        company: {
          name: data.consultant.company.name,
          address: data.consultant.company.address,
        },
        company_contacts: data.companyContacts?.map(contact => ({
          contact_person_name: contact.contact_person_name,
          email: contact.email,
          phone: contact.phone,
          role: contact.role,
        })),
        timesheet_details: {
          hours_worked: data.timesheet.hours_worked,
          pay_rate_snapshot: data.timesheet.pay_rate_snapshot,
          consultant_rate_snapshot: data.timesheet.consultant_rate_snapshot,
          total_billed: data.timesheet.total_billed,
          consultant_cost: data.timesheet.consultant_cost,
          project_profit: data.timesheet.project_profit,
          comments: data.timesheet.comments,
        },
        metadata: {
          generated_by: 'consultant-operations-system',
          generated_at: new Date().toISOString(),
          user_agent: navigator.userAgent,
        },
      };

      // Call the Supabase Edge Function
      const { data: response, error } = await supabase.functions.invoke('generate-invoice', {
        body: requestPayload,
      });

      if (error) {
        console.error('Error calling generate-invoice function:', error);
        throw new Error(error.message || 'Failed to generate invoice');
      }

      return response as InvoiceGenerationResponse;

    } catch (error) {
      console.error('Error in generateInvoice:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  },

  /**
   * Generate a preview of the next invoice number without incrementing the counter
   * @param projectId - The project ID for which to generate the invoice number
   * @param invoiceDate - The date for which to generate the invoice number (defaults to current date)
   */
  async generateInvoiceNumberPreview(projectId: string, invoiceDate?: string): Promise<string> {
    try {
      const targetDate = invoiceDate ? new Date(invoiceDate) : new Date();

      const { data, error } = await supabase
        .rpc('get_next_invoice_number_preview_for_project_date', {
          project_uuid: projectId,
          invoice_date: targetDate.toISOString().split('T')[0]
        });

      if (error) {
        console.error('Error generating preview invoice number:', error);
        // Fallback to showing the format
        const year = targetDate.getFullYear();
        const month = String(targetDate.getMonth() + 1).padStart(2, '0');
        return `ATEK-INV-${year}${month}-1500`;
      }

      return data;
    } catch (error) {
      console.error('Error calling invoice number preview function:', error);
      // Fallback to showing the format
      const targetDate = invoiceDate ? new Date(invoiceDate) : new Date();
      const year = targetDate.getFullYear();
      const month = String(targetDate.getMonth() + 1).padStart(2, '0');
      return `ATEK-INV-${year}${month}-1500`;
    }
  },

  /**
   * Generate a sequential invoice number using database function (increments counter)
   * @param projectId - The project ID for which to generate the invoice number
   * @param invoiceDate - The date for which to generate the invoice number (defaults to current date)
   */
  async generateInvoiceNumber(projectId: string, invoiceDate?: string): Promise<string> {
    try {
      const targetDate = invoiceDate ? new Date(invoiceDate) : new Date();

      const { data, error } = await supabase
        .rpc('get_next_invoice_number_for_project_date', {
          project_uuid: projectId,
          invoice_date: targetDate.toISOString().split('T')[0]
        });

      if (error) {
        console.error('Error generating sequential invoice number:', error);
        // Fallback to timestamp-based numbering if database function fails
        const year = targetDate.getFullYear();
        const month = String(targetDate.getMonth() + 1).padStart(2, '0');
        const timestamp = Date.now().toString().slice(-6);
        return `ATEK-INV-${year}${month}-${timestamp}`;
      }

      return data;
    } catch (error) {
      console.error('Error calling invoice number generation function:', error);
      // Fallback to timestamp-based numbering
      const targetDate = invoiceDate ? new Date(invoiceDate) : new Date();
      const year = targetDate.getFullYear();
      const month = String(targetDate.getMonth() + 1).padStart(2, '0');
      const timestamp = Date.now().toString().slice(-6);
      return `ATEK-INV-${year}${month}-${timestamp}`;
    }
  },

  /**
   * Get payment terms in days
   */
  getPaymentTermsDays(paymentTerms: string): number {
    switch (paymentTerms) {
      case 'Net 15':
        return 15;
      case 'Net 30':
        return 30;
      case 'Net 45':
        return 45;
      case 'Net 60':
        return 60;
      default:
        return 30; // Default to Net 30
    }
  },

  /**
   * Send invoice email with PDF download link (no attachments to avoid CPU timeout)
   */
  async sendInvoiceEmail(emailData: {
    to: string;
    cc?: string;
    subject: string;
    message: string;
    invoicePdfBase64: string;
    invoiceFilename: string;
    additionalAttachments?: Array<{
      filename: string;
      contentBase64: string;
      mimeType: string;
    }>;
  }): Promise<{ success: boolean; message?: string; error?: string; downloadUrl?: string }> {
    try {
      console.log('📧 Sending invoice email to:', emailData.to);
      console.log('📄 Invoice filename:', emailData.invoiceFilename);

      // Step 1: Upload PDF to Supabase Storage and get download URL
      const { PDFStorageService } = await import('./pdfStorageService');

      console.log('📤 Uploading PDF to storage...');
      const pdfBlob = PDFStorageService.base64ToBlob(emailData.invoicePdfBase64);
      const storageResult = await PDFStorageService.uploadPDFAndGetUrl(pdfBlob, emailData.invoiceFilename);

      if (!storageResult.success) {
        throw new Error(`Failed to upload PDF: ${storageResult.error}`);
      }

      console.log('✅ PDF uploaded successfully, download URL:', storageResult.downloadUrl);

      // Step 2: Update email message to include download link
      const emailWithDownloadLink = `${emailData.message}

📄 INVOICE PDF DOWNLOAD:
${storageResult.downloadUrl}

Note: Click the link above to download the invoice PDF.`;

      // Step 3: Send email without PDF attachment (only additional attachments if any)
      const { BrowserSMTPService } = await import('./browserSMTPService');

      const result = await BrowserSMTPService.sendEmailWithoutPDF({
        to: emailData.to,
        cc: emailData.cc,
        subject: emailData.subject,
        message: emailWithDownloadLink,
        additionalAttachments: emailData.additionalAttachments
      });

      if (result.success) {
        return {
          success: true,
          message: result.message,
          downloadUrl: storageResult.downloadUrl
        };
      } else {
        return result;
      }

    } catch (error) {
      console.error('❌ Error in sendInvoiceEmail:', error);

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  },

  /**
   * Validate invoice data before generation
   */
  validateInvoiceData(data: InvoiceGenerationData): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!data.consultant) {
      errors.push('Consultant information is required');
    } else {
      if (!data.consultant.name) errors.push('Consultant name is required');
      if (!data.consultant.email) errors.push('Consultant email is required');
      if (!data.consultant.company) errors.push('Consultant must be associated with a company');
    }

    if (!data.timesheet) {
      errors.push('Timesheet information is required');
    } else {
      if (data.timesheet.hours_worked <= 0) errors.push('Hours worked must be greater than 0');
      if (data.timesheet.total_billed <= 0) errors.push('Total billed amount must be greater than 0');
    }

    if (!data.invoiceNumber) {
      errors.push('Invoice number is required');
    }

    if (!data.invoiceDate) {
      errors.push('Invoice date is required');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  },
};
