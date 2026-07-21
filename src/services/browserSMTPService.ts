// Browser-compatible email service using Supabase Edge Functions
// This service works in browser environments by using the send-invoice-email Edge Function (no attachments for performance)

export interface EmailAttachment {
  filename: string;
  contentBase64: string;
  mimeType: string;
}

export interface EmailData {
  to: string;
  cc?: string;
  subject: string;
  message: string;
  invoicePdfBase64: string;
  invoiceFilename: string;
  additionalAttachments?: EmailAttachment[];
  projectId: string;
}

export interface EmailResult {
  success: boolean;
  message?: string;
  error?: string;
}

// UUID validation utility
const isValidUUID = (uuid: string): boolean => {
  if (!uuid || typeof uuid !== 'string') return false;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
};

// Enhanced project ID retrieval with validation
const getValidProjectId = (): string | null => {
  const projectId = localStorage.getItem('currentProjectId');

  if (!projectId || projectId === '' || projectId === 'null' || projectId === 'undefined') {
    console.warn('BrowserSMTPService: Invalid project ID from localStorage:', projectId);
    return null;
  }

  if (!isValidUUID(projectId)) {
    console.warn('BrowserSMTPService: Project ID is not a valid UUID:', projectId);
    return null;
  }

  return projectId;
};

export class BrowserSMTPService {

  /**
   * Send email using the existing Supabase Edge Function for invoice emails
   * This leverages the send-invoice-email Edge Function that handles SMTP (no attachments for performance)
   */
  static async sendEmail(emailData: EmailData): Promise<EmailResult> {
    try {
      console.log('🚀 Starting Edge Function email sending...');
      console.log('📧 To:', emailData.to);
      console.log('📄 Subject:', emailData.subject);
      console.log('📎 Invoice file:', emailData.invoiceFilename);
      console.log('📎 Additional attachments:', emailData.additionalAttachments?.length || 0);

      // Import supabase client to use existing Edge Function
      const { supabase } = await import('../lib/supabase');

      // Prepare email data for the Edge Function with PDF attachments
      const emailPayload = {
        to: emailData.to,
        cc: emailData.cc,
        subject: emailData.subject,
        message: emailData.message,
        invoicePdfBase64: emailData.invoicePdfBase64,
        invoiceFilename: emailData.invoiceFilename,
        additionalAttachments: emailData.additionalAttachments
      };

      console.log('📤 Calling Supabase Edge Function for email sending...');
      console.log('📋 Email payload prepared:', {
        to: emailPayload.to,
        cc: emailPayload.cc,
        subject: emailPayload.subject,
        messageLength: emailPayload.message.length,
        invoiceFilename: emailPayload.invoiceFilename,
        additionalAttachments: emailPayload.additionalAttachments?.length || 0
      });

      // Get current project ID for headers with enhanced validation
      const currentProjectId = getValidProjectId();
      if (!currentProjectId) {
        const rawProjectId = localStorage.getItem('currentProjectId');
        console.error('BrowserSMTPService.sendEmail: Invalid project context', {
          rawProjectId,
          isValidUUID: rawProjectId ? isValidUUID(rawProjectId) : false,
          timestamp: new Date().toISOString()
        });
        throw new Error('No valid project context available. Please ensure you have a valid project selected and try again.');
      }

      console.log('BrowserSMTPService.sendEmail: Using project ID', {
        projectId: currentProjectId,
        timestamp: new Date().toISOString()
      });

      // Call the Edge Function (project ID will be sent via global headers)
      const { data, error } = await supabase.functions.invoke('send-invoice-email', {
        body: emailPayload
        // Removed explicit x-user-project-id header to avoid duplication with global headers
      });

      if (error) {
        console.error('❌ Edge Function error:', error);
        throw new Error(error.message || 'Failed to send email via Edge Function');
      }

      if (!data || !data.success) {
        console.error('❌ Edge Function returned failure:', data);
        throw new Error(data?.error || 'Email sending failed');
      }

      console.log('✅ Email sent successfully via Edge Function!');
      console.log('📧 Response:', data);

      return {
        success: true,
        message: data.message || `Email sent successfully to ${emailData.to}`
      };

    } catch (error) {
      console.error('❌ Browser SMTP service error:', error);

      let errorMessage = 'Unknown error occurred';
      if (error instanceof Error) {
        errorMessage = error.message;

        // Handle specific errors
        if (error.message.includes('Function not found') || error.message.includes('send-invoice-email')) {
          errorMessage = 'Email service not available. The send-invoice-email Edge Function needs to be deployed.';
        } else if (error.message.includes('authentication') || error.message.includes('Invalid login')) {
          errorMessage = 'Email authentication failed. Please check email configuration.';
        } else if (error.message.includes('timeout')) {
          errorMessage = 'Email service timeout. Please try again.';
        } else if (error.message.includes('Network') || error.message.includes('fetch')) {
          errorMessage = 'Network connection error. Please check your internet connection.';
        }
      }

      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Send email without PDF attachment (only additional attachments if any)
   * This method is used when PDF is stored in Supabase Storage and sent as download link
   */
  static async sendEmailWithoutPDF(emailData: {
    to: string;
    cc?: string;
    subject: string;
    message: string;
    additionalAttachments?: EmailAttachment[];
    projectId?: string;
    fromEmail?: string;
    fromName?: string;
  }): Promise<EmailResult> {
    try {
      console.log('🚀 Starting email sending without PDF attachment...');
      console.log('📧 To:', emailData.to);
      console.log('📄 Subject:', emailData.subject);
      console.log('📎 Additional attachments:', emailData.additionalAttachments?.length || 0);

      // Import supabase client to use existing Edge Function
      const { supabase } = await import('../lib/supabase');

      // Enhanced project ID resolution with validation
      const explicitProjectId = emailData.projectId;
      const headerProjectId = getValidProjectId();
      const projectId = explicitProjectId && isValidUUID(explicitProjectId) ? explicitProjectId : headerProjectId;

      // Check if this is a Super Admin operation (custom fromEmail provided)
      const isCustomFromEmail = emailData.fromEmail && emailData.fromEmail.trim() !== '';

      if (!projectId && !isCustomFromEmail) {
        console.error('BrowserSMTPService.sendEmailWithoutAttachment: No valid project ID available', {
          explicitProjectId,
          headerProjectId,
          rawLocalStorage: localStorage.getItem('currentProjectId'),
          isCustomFromEmail,
          timestamp: new Date().toISOString()
        });
        throw new Error('No valid project context available. Please ensure you have a valid project selected and try again.');
      }

      console.log('BrowserSMTPService.sendEmailWithoutAttachment: Using project ID', {
        projectId,
        source: explicitProjectId === projectId ? 'explicit' : 'localStorage',
        isCustomFromEmail,
        timestamp: new Date().toISOString()
      });


      // Prepare email data for the Edge Function without PDF attachment
      const emailPayload = {
        to: emailData.to,
        cc: emailData.cc,
        subject: emailData.subject,
        message: emailData.message,
        // No PDF attachment - it's now a download link in the message
        additionalAttachments: emailData.additionalAttachments,
        project_id: projectId,
        fromEmail: emailData.fromEmail,
        fromName: emailData.fromName
      };

      console.log('📤 Calling Supabase Edge Function for email sending...');
      console.log('📋 Email payload prepared:', {
        to: emailPayload.to,
        cc: emailPayload.cc,
        subject: emailPayload.subject,
        messageLength: emailPayload.message.length,
        additionalAttachments: emailPayload.additionalAttachments?.length || 0
      });

      // Project context validation for security (skip for custom fromEmail operations like password resets)
      if (!isCustomFromEmail && projectId) {
        // Get current project ID for headers with validation (redundant check for safety)
        const currentProjectId = getValidProjectId();

        // Check if user is Super Admin (can send emails for any project)
        let isSuperAdmin = false;
        try {
          const sessionData = localStorage.getItem('consultant_ops_session');
          if (sessionData) {
            const session = JSON.parse(sessionData);
            isSuperAdmin = session.currentUser?.role === 'super_admin';
          }
        } catch (error) {
          console.warn('BrowserSMTPService: Could not check user role from session:', error);
        }

        // Super Admins can send emails for any project, regular users must match project context
        if (!isSuperAdmin && (!currentProjectId || currentProjectId !== projectId)) {
          console.error('BrowserSMTPService.sendEmailWithoutAttachment: Project ID mismatch', {
            currentProjectId,
            resolvedProjectId: projectId,
            isSuperAdmin,
            timestamp: new Date().toISOString()
          });
          throw new Error('Project context validation failed. Please refresh and try again.');
        }

        if (isSuperAdmin) {
          console.log('BrowserSMTPService.sendEmailWithoutAttachment: Super Admin sending email for project', {
            targetProjectId: projectId,
            currentProjectId,
            timestamp: new Date().toISOString()
          });
        }
      } else if (isCustomFromEmail) {
        console.log('BrowserSMTPService.sendEmailWithoutAttachment: Skipping project context validation for custom fromEmail operation', {
          fromEmail: emailData.fromEmail,
          fromName: emailData.fromName,
          projectId: projectId || 'none',
          timestamp: new Date().toISOString()
        });
      }

      // Call the Edge Function (project ID will be sent via global headers)
      const { data, error } = await supabase.functions.invoke('send-invoice-email', {
        body: emailPayload
        // Removed explicit x-user-project-id header to avoid duplication with global headers
      });

      if (error) {
        console.error('❌ Edge Function error:', error);
        throw new Error(error.message || 'Failed to send email via Edge Function');
      }

      if (!data || !data.success) {
        console.error('❌ Edge Function returned failure:', data);
        throw new Error(data?.error || 'Email sending failed');
      }

      console.log('✅ Email sent successfully via Edge Function!');
      console.log('📧 Response:', data);

      return {
        success: true,
        message: data.message || `Email sent successfully to ${emailData.to}`
      };

    } catch (error) {
      console.error('❌ Browser SMTP service error:', error);

      let errorMessage = 'Failed to send email';
      if (error instanceof Error) {
        errorMessage = error.message;

        // Handle specific errors
        if (error.message.includes('Function not found') || error.message.includes('send-invoice-email')) {
          errorMessage = 'Email service not available. The send-invoice-email Edge Function needs to be deployed.';
        } else if (error.message.includes('authentication') || error.message.includes('Invalid login')) {
          errorMessage = 'Email authentication failed. Please check email configuration.';
        } else if (error.message.includes('timeout')) {
          errorMessage = 'Email service timeout. Please try again.';
        } else if (error.message.includes('Network') || error.message.includes('fetch')) {
          errorMessage = 'Network connection error. Please check your internet connection.';
        }
      }

      return {
        success: false,
        error: errorMessage
      };
    }
  }

}
