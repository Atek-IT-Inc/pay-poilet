import { PDFStorageService, type FileGenerationOptions } from './pdfStorageService';
import type { EmployeeSalary, ConsultantPayment, Invoice, Advance } from '../types/database';
import { generateLogoHTML, convertImageToDataUrlWithFallback } from '../utils/pdfUtils';
import logoImage from '../assets/logo.png';

export class AutoPDFService {
  /**
   * Generate HTML content for employee salary PDF
   */
  static async generateEmployeeSalaryHTML(salary: EmployeeSalary, projectLogoUrl?: string): Promise<string> {
    // Convert logo to data URL for embedding - use project logo with proper validation and fallback
    const { getLogoUrlForPDF } = await import('../utils/pdfUtils');
    const logoUrl = getLogoUrlForPDF(projectLogoUrl, logoImage);
    const logoDataUrl = await convertImageToDataUrlWithFallback(logoUrl, logoImage); // Remove optimization to fix logo display issue
    return `
      <div style="font-family: Arial, sans-serif; color: #1f2937; max-width: 800px; margin: 0 auto;">
        <!-- Header Section -->
        <div style="text-align: center; margin-bottom: 40px; border-bottom: 2px solid #e5e7eb; padding-bottom: 20px;">
          ${generateLogoHTML(logoDataUrl)}
          <p style="font-size: 16px; color: #6b7280; margin: 0;">Employee Salary Details</p>
        </div>

        <!-- Employee Information -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 20px; font-weight: bold; margin: 0 0 16px 0; color: #374151;">Employee Information</h2>
          <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px;">
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
              <div>
                <strong>Employee Name:</strong> ${salary.employee_name || 'N/A'}
              </div>
              <div>
                <strong>Period:</strong> ${salary.month || 'N/A'}
              </div>
              <div>
                <strong>Payment Date:</strong> ${salary.payment_date ? new Date(salary.payment_date).toLocaleDateString() : 'N/A'}
              </div>
              <div>
                <strong>Location:</strong> ${salary.place || 'N/A'}
              </div>
            </div>
          </div>
        </div>

        <!-- Salary Breakdown -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 20px; font-weight: bold; margin: 0 0 16px 0; color: #374151;">Salary Breakdown</h2>
          <table style="width: 100%; border-collapse: collapse; border: 1px solid #e5e7eb;">
            <thead>
              <tr style="background-color: #f9fafb;">
                <th style="padding: 12px; text-align: left; border: 1px solid #e5e7eb; font-weight: 600;">Description</th>
                <th style="padding: 12px; text-align: right; border: 1px solid #e5e7eb; font-weight: 600;">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Gross USD</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">$${salary.gross_usd?.toFixed(2) || '0.00'}</td>
              </tr>
              ${salary.tax_percentage && salary.tax_percentage > 0 ? `
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Tax (%)</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">${salary.tax_percentage.toFixed(2)}%</td>
              </tr>
              ` : ''}
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Net USD</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">$${salary.net_usd?.toFixed(2) || '0.00'}</td>
              </tr>
              ${salary.place === 'India' ? `
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">FX Rate</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">${salary.fx_rate?.toFixed(4) || '0.0000'}</td>
              </tr>
              <tr style="background-color: #f9fafb; font-weight: 600;">
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Gross INR</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">₹${salary.gross_inr?.toFixed(2) || '0.00'}</td>
              </tr>
              ` : ''}
            </tbody>
          </table>
        </div>

        <!-- Status and Comments -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 20px; font-weight: bold; margin: 0 0 16px 0; color: #374151;">Additional Information</h2>
          <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px;">
            <div style="margin-bottom: 12px;">
              <strong>Status:</strong> 
              <span style="display: inline-block; padding: 4px 12px; border-radius: 16px; font-size: 12px; font-weight: 600; ${
                salary.status === 'Paid' 
                  ? 'background-color: #d1fae5; color: #065f46;' 
                  : 'background-color: #fef3c7; color: #92400e;'
              }">
                ${salary.status || 'N/A'}
              </span>
            </div>
            ${salary.comments ? `
              <div>
                <strong>Comments:</strong><br>
                <div style="margin-top: 8px; padding: 12px; background-color: white; border-radius: 4px; border-left: 4px solid #3b82f6;">
                  ${salary.comments}
                </div>
              </div>
            ` : ''}
          </div>
        </div>

        <!-- Footer -->
        <div style="text-align: center; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: 14px;">
          <p style="margin: 0;">Generated on ${new Date().toLocaleDateString()}</p>
          <p style="margin: 8px 0 0 0;">Atek IT Inc - Employee Salary Statement</p>
        </div>
      </div>
    `;
  }

  /**
   * Generate HTML content for consultant payment PDF
   */
  static async generateConsultantPaymentHTML(payment: ConsultantPayment, consultantName?: string, projectLogoUrl?: string): Promise<string> {
    // Convert logo to data URL for embedding - use project logo with proper validation and fallback
    const { getLogoUrlForPDF } = await import('../utils/pdfUtils');
    const logoUrl = getLogoUrlForPDF(projectLogoUrl, logoImage);
    const logoDataUrl = await convertImageToDataUrlWithFallback(logoUrl, logoImage); // Remove optimization to fix logo display issue
    return `
      <div style="font-family: Arial, sans-serif; color: #1f2937; max-width: 800px; margin: 0 auto;">
        <!-- Header Section -->
        <div style="text-align: center; margin-bottom: 40px; border-bottom: 2px solid #e5e7eb; padding-bottom: 20px;">
          ${generateLogoHTML(logoDataUrl)}
          <p style="font-size: 16px; color: #6b7280; margin: 0;">Consultant Payment Details</p>
        </div>

        <!-- Consultant Information -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 20px; font-weight: bold; margin: 0 0 16px 0; color: #374151;">Consultant Information</h2>
          <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px;">
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
              <div>
                <strong>Consultant:</strong> ${consultantName || 'N/A'}
              </div>
              <div>
                <strong>Period:</strong> ${payment.period_month || 'N/A'}
              </div>
              <div>
                <strong>Payment Date:</strong> ${payment.payment_date ? new Date(payment.payment_date).toLocaleDateString() : 'N/A'}
              </div>
              <div>
                <strong>Location:</strong> ${payment.pay_location || 'N/A'}
              </div>
            </div>
          </div>
        </div>

        <!-- Payment Breakdown -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 20px; font-weight: bold; margin: 0 0 16px 0; color: #374151;">Payment Breakdown</h2>
          <table style="width: 100%; border-collapse: collapse; border: 1px solid #e5e7eb;">
            <thead>
              <tr style="background-color: #f9fafb;">
                <th style="padding: 12px; text-align: left; border: 1px solid #e5e7eb; font-weight: 600;">Description</th>
                <th style="padding: 12px; text-align: right; border: 1px solid #e5e7eb; font-weight: 600;">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Hours</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">${payment.hours || 'N/A'}</td>
              </tr>
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Pay Rate (USD)</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">$${payment.pay_rate_usd?.toFixed(2) || '0.00'}</td>
              </tr>
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Gross USD</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">$${payment.gross_usd?.toFixed(2) || '0.00'}</td>
              </tr>
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Tax (%)</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">${payment.tax_percentage?.toFixed(2) || '0.00'}%</td>
              </tr>
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Net USD</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">$${payment.net_usd?.toFixed(2) || '0.00'}</td>
              </tr>
              <tr>
                <td style="padding: 12px; border: 1px solid #e5e7eb;">FX Rate</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">${payment.fx_rate?.toFixed(4) || '0.0000'}</td>
              </tr>
              <tr style="background-color: #f9fafb; font-weight: 600;">
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Gross INR</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">₹${payment.gross_inr?.toFixed(2) || '0.00'}</td>
              </tr>
              <tr style="background-color: #f9fafb; font-weight: 600;">
                <td style="padding: 12px; border: 1px solid #e5e7eb;">Net INR</td>
                <td style="padding: 12px; text-align: right; border: 1px solid #e5e7eb;">₹${payment.net_inr?.toFixed(2) || '0.00'}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Status and Comments -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 20px; font-weight: bold; margin: 0 0 16px 0; color: #374151;">Additional Information</h2>
          <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px;">
            <div style="margin-bottom: 12px;">
              <strong>Status:</strong>
              <span style="display: inline-block; padding: 4px 12px; border-radius: 16px; font-size: 12px; font-weight: 600; ${
                payment.status === 'Paid'
                  ? 'background-color: #d1fae5; color: #065f46;'
                  : 'background-color: #fef3c7; color: #92400e;'
              }">
                ${payment.status === 'Pending' ? 'Not Paid' : (payment.status || 'N/A')}
              </span>
            </div>
            ${payment.comments ? `
              <div>
                <strong>Comments:</strong><br>
                <div style="margin-top: 8px; padding: 12px; background-color: white; border-radius: 4px; border-left: 4px solid #3b82f6;">
                  ${payment.comments}
                </div>
              </div>
            ` : ''}
          </div>
        </div>

        <!-- Footer -->
        <div style="text-align: center; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: 14px;">
          <p style="margin: 0;">Generated on ${new Date().toLocaleDateString()}</p>
          <p style="margin: 8px 0 0 0;">Atek IT Inc - Consultant Payment Statement</p>
        </div>
      </div>
    `;
  }

  /**
   * Auto-generate and store PDF for employee salary
   */
  static async autoGenerateEmployeeSalaryPDF(salary: EmployeeSalary, projectLogoUrl?: string, projectId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const htmlContent = await this.generateEmployeeSalaryHTML(salary, projectLogoUrl);

      const options: FileGenerationOptions = {
        entityType: 'employee_salary',
        entityId: salary.id,
        personName: salary.employee_name || 'Unknown',
        documentType: 'employee_salary',
        period: salary.month,
        compress: true,
        replaceExisting: true,
        projectId: projectId
      };

      const result = await PDFStorageService.generateAndStoreDocument(htmlContent, options);
      
      if (result.success) {
        console.log('✅ Employee salary PDF generated and stored successfully');
        return { success: true };
      } else {
        console.error('❌ Failed to generate employee salary PDF:', result.error);
        return { success: false, error: result.error };
      }
    } catch (error) {
      console.error('❌ Error auto-generating employee salary PDF:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error occurred' 
      };
    }
  }

  /**
   * Auto-generate and store PDF for consultant payment
   */
  static async autoGenerateConsultantPaymentPDF(
    payment: ConsultantPayment,
    consultantName?: string,
    projectLogoUrl?: string,
    projectId?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const htmlContent = await this.generateConsultantPaymentHTML(payment, consultantName, projectLogoUrl);

      const options: FileGenerationOptions = {
        entityType: 'consultant_payment',
        entityId: payment.id,
        personName: consultantName || 'Unknown',
        documentType: 'consultant_payment',
        period: payment.period_month,
        compress: true,
        replaceExisting: true,
        projectId: projectId
      };

      const result = await PDFStorageService.generateAndStoreDocument(htmlContent, options);

      if (result.success) {
        console.log('✅ Consultant payment PDF generated and stored successfully');
        return { success: true };
      } else {
        console.error('❌ Failed to generate consultant payment PDF:', result.error);
        return { success: false, error: result.error };
      }
    } catch (error) {
      console.error('❌ Error auto-generating consultant payment PDF:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  /**
   * Generate HTML content for advance PDF
   */
  static async generateAdvanceHTML(advance: Advance, personName?: string, projectLogoUrl?: string): Promise<string> {
    // Convert logo to data URL for embedding - use project logo with proper validation and fallback
    const { getLogoUrlForPDF } = await import('../utils/pdfUtils');
    const logoUrl = getLogoUrlForPDF(projectLogoUrl, logoImage);
    const logoDataUrl = await convertImageToDataUrlWithFallback(logoUrl, logoImage); // Remove optimization to fix logo display issue
    const formatCurrency = (amount: number, currency: string) => {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency === 'USD' ? 'USD' : 'INR',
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

    const amount = advance.currency_type === 'USD' ? advance.amount_usd : advance.amount_inr;
    const displayAmount = amount ? formatCurrency(amount, advance.currency_type) : 'N/A';

    return `
      <div style="font-family: Arial, sans-serif; color: #1f2937; max-width: 800px; margin: 0 auto;">
        <!-- Header Section -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px; border-bottom: 2px solid #e5e7eb; padding-bottom: 20px;">
          <div style="display: flex; flex-direction: column;">
            ${generateLogoHTML(logoDataUrl)}

            <div style="font-size: 14px; color: #6b7280;">7460 Warren Pkwy, Suite 100<br>Frisco, TX 75034</div>
          </div>
          <div style="text-align: right;">
            <h1 style="font-size: 28px; font-weight: bold; margin: 0 0 8px 0; color: #1f2937;">ADVANCE PAYMENT</h1>
            <p style="font-size: 16px; color: #6b7280; margin: 0;">Payment Details</p>
          </div>
        </div>

        <!-- Advance Information -->
        <div style="background-color: #f9fafb; padding: 24px; border-radius: 8px; margin-bottom: 32px;">
          <h2 style="font-size: 20px; font-weight: bold; margin: 0 0 16px 0; color: #1f2937;">Advance Information</h2>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px;">
            <div>
              <p style="font-size: 14px; color: #6b7280; margin: 0 0 4px 0;">Person Name:</p>
              <p style="font-size: 16px; font-weight: 600; color: #1f2937; margin: 0;">${personName || 'N/A'}</p>
            </div>
            <div>
              <p style="font-size: 14px; color: #6b7280; margin: 0 0 4px 0;">Person Type:</p>
              <p style="font-size: 16px; font-weight: 600; color: #1f2937; margin: 0;">${advance.person_type}</p>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px;">
            <div>
              <p style="font-size: 14px; color: #6b7280; margin: 0 0 4px 0;">Amount:</p>
              <p style="font-size: 18px; font-weight: bold; color: #059669; margin: 0;">${displayAmount}</p>
            </div>
            <div>
              <p style="font-size: 14px; color: #6b7280; margin: 0 0 4px 0;">Currency:</p>
              <p style="font-size: 16px; font-weight: 600; color: #1f2937; margin: 0;">${advance.currency_type}</p>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px;">
            <div>
              <p style="font-size: 14px; color: #6b7280; margin: 0 0 4px 0;">Date:</p>
              <p style="font-size: 16px; font-weight: 600; color: #1f2937; margin: 0;">${formatDate(advance.date)}</p>
            </div>
            <div>
              <p style="font-size: 14px; color: #6b7280; margin: 0 0 4px 0;">Status:</p>
              <p style="font-size: 16px; font-weight: 600; color: ${advance.status === 'Paid' ? '#059669' : '#dc2626'}; margin: 0;">${advance.status}</p>
            </div>
          </div>

          <div style="margin-bottom: 16px;">
            <p style="font-size: 14px; color: #6b7280; margin: 0 0 4px 0;">Reason:</p>
            <p style="font-size: 16px; color: #1f2937; margin: 0; line-height: 1.5;">${advance.reason || 'N/A'}</p>
          </div>

          ${advance.comments ? `
          <div>
            <p style="font-size: 14px; color: #6b7280; margin: 0 0 4px 0;">Comments:</p>
            <p style="font-size: 16px; color: #1f2937; margin: 0; line-height: 1.5;">${advance.comments}</p>
          </div>
          ` : ''}
        </div>

        <!-- Footer -->
        <div style="text-align: center; padding-top: 20px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">This is a computer-generated document. No signature is required.</p>
          <p style="margin: 4px 0 0 0;">Generated on ${new Date().toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          })}</p>
        </div>
      </div>
    `;
  }

  /**
   * Auto-generate and store PDF for advance
   */
  static async autoGenerateAdvancePDF(
    advance: Advance,
    personName?: string,
    projectLogoUrl?: string,
    projectId?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const htmlContent = await this.generateAdvanceHTML(advance, personName, projectLogoUrl);

      const options: FileGenerationOptions = {
        entityType: 'advance',
        entityId: advance.id,
        personName: personName || 'Unknown',
        documentType: 'advance',
        period: new Date(advance.date).toLocaleDateString('en-US', { year: 'numeric', month: 'long' }),
        compress: true,
        replaceExisting: true,
        projectId: projectId
      };

      const result = await PDFStorageService.generateAndStoreDocument(htmlContent, options);

      if (result.success) {
        console.log('✅ Advance PDF generated and stored successfully');
        return { success: true };
      } else {
        console.error('❌ Failed to generate advance PDF:', result.error);
        return { success: false, error: result.error };
      }
    } catch (error) {
      console.error('❌ Error auto-generating advance PDF:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

}
