import { PDFStorageService, type FileGenerationOptions } from './pdfStorageService';
import { ClientPDFStorageService, type ClientPDFResult } from './clientPDFStorageService';
import type { EmployeeSalary, ConsultantPayment } from '../types/database';
import { generateLogoHTML, convertImageToDataUrlWithFallback } from '../utils/pdfUtils';
import logoImage from '../assets/logo.png';

/**
 * Unified PDF Generation Service
 * 
 * This service provides a single, consistent approach to PDF generation
 * for both direct page generation and file session generation.
 * It eliminates inconsistencies between autoPDFService and clientPDFStorageService.
 */
export class UnifiedPDFService {
  
  /**
   * Generate standardized HTML content for employee salary PDF
   * Uses the more comprehensive and modern layout from clientPDFStorageService
   */
  static async generateEmployeeSalaryHTML(salary: EmployeeSalary, projectLogoUrl?: string): Promise<string> {
    // Convert logo to data URL for embedding - use project logo with proper validation and fallback
    const { getLogoUrlForPDF } = await import('../utils/pdfUtils');
    const logoUrl = getLogoUrlForPDF(projectLogoUrl, logoImage);
    const logoDataUrl = await convertImageToDataUrlWithFallback(logoUrl, logoImage); // Remove optimization to fix logo display issue
    return `
      <div style="font-family: Arial, sans-serif; color: #1f2937; max-width: 800px; margin: 0 auto;">
        <!-- Header Section -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px; border-bottom: 2px solid #e5e7eb; padding-bottom: 20px;">
          <div style="display: flex; flex-direction: column;">
            ${generateLogoHTML(logoDataUrl)}

            <div style="font-size: 14px; color: #6b7280;">7460 Warren Pkwy, Suite 100<br>Frisco, TX 75034</div>
          </div>
          <div style="text-align: right;">
            <h1 style="font-size: 28px; font-weight: bold; margin: 0 0 16px 0; color: #1f2937;">SALARY DETAILS</h1>
          </div>
        </div>

        <!-- Employee Information -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Employee Information</h2>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Employee Name:</div>
              <div style="margin-bottom: 12px;">${salary.employee_name || 'N/A'}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Period:</div>
              <div style="margin-bottom: 12px;">${this.formatPeriod(salary.month)}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Payment Date:</div>
              <div style="margin-bottom: 12px;">${salary.payment_date ? new Date(salary.payment_date).toLocaleDateString() : 'N/A'}</div>
            </div>
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Location:</div>
              <div style="margin-bottom: 12px;">${salary.place || salary.pay_location || 'N/A'}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Status:</div>
              <div style="margin-bottom: 12px; padding: 4px 8px; background-color: ${salary.status === 'Paid' ? '#d1fae5' : '#dbeafe'}; color: ${salary.status === 'Paid' ? '#065f46' : '#1e40af'}; border-radius: 4px; display: inline-block;">${salary.status || 'N/A'}</div>
            </div>
          </div>
        </div>

        <!-- Financial Details -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Financial Breakdown</h2>
          <div style="display: grid; grid-template-columns: 1fr ${this.isIndiaLocation(salary.place || salary.pay_location) ? '1fr' : ''}; gap: 16px;">
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Gross Amount (USD):</div>
              <div style="margin-bottom: 12px;">$${(salary.gross_usd || 0).toFixed(2)}</div>

              ${salary.tax_percentage && salary.tax_percentage > 0 ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Tax Percentage:</div>
              <div style="margin-bottom: 12px;">${salary.tax_percentage}%</div>
              ` : ''}

              ${salary.tax_amount && salary.tax_amount > 0 ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Tax Amount (USD):</div>
              <div style="margin-bottom: 12px;">$${(salary.tax_amount || 0).toFixed(2)}</div>
              ` : ''}

              <div style="font-weight: bold; margin-bottom: 4px;">Net Amount (USD):</div>
              <div style="margin-bottom: 12px; font-size: 18px; color: #059669;">$${(salary.net_usd || 0).toFixed(2)}</div>
            </div>

            ${this.isIndiaLocation(salary.place || salary.pay_location) ? `
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Exchange Rate:</div>
              <div style="margin-bottom: 12px;">${salary.exchange_rate || salary.fx_rate || 'N/A'}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Gross Amount (INR):</div>
              <div style="margin-bottom: 12px;">₹${(salary.gross_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>

              ${salary.tax_amount_inr && salary.tax_amount_inr > 0 ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Tax Amount (INR):</div>
              <div style="margin-bottom: 12px;">₹${(salary.tax_amount_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
              ` : ''}

              <div style="font-weight: bold; margin-bottom: 4px;">Net Amount (INR):</div>
              <div style="margin-bottom: 12px; font-size: 18px; color: #059669;">₹${(salary.net_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
            ` : ''}
          </div>
        </div>

        ${(salary.notes || salary.comments) ? `
        <!-- Notes Section -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Notes</h2>
          <div style="background-color: #f9fafb; padding: 16px; border-radius: 8px; border-left: 4px solid #3b82f6;">
            ${salary.notes || salary.comments}
          </div>
        </div>
        ` : ''}

        <!-- Footer -->
        <div style="margin-top: 40px; text-align: center; font-size: 12px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 20px;">
          <p>This document was generated on ${new Date().toLocaleDateString()} by Atek IT Inc</p>
          <p>For any queries, please contact the HR department</p>
        </div>
      </div>
    `;
  }

  /**
   * Helper method to format period consistently
   */
  private static formatPeriod(month?: string): string {
    if (!month) return 'N/A';
    
    try {
      // Handle both "YYYY-MM" and "Month YYYY" formats
      if (month.includes('-')) {
        const date = new Date(month + '-01');
        return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      }
      return month;
    } catch {
      return month;
    }
  }

  /**
   * Helper method to determine if location is India
   */
  private static isIndiaLocation(location?: string): boolean {
    if (!location) return false;
    return location.toLowerCase().includes('india');
  }

  /**
   * Generate standardized HTML content for consultant payment PDF
   * Uses the more comprehensive layout from clientPDFStorageService with additional fields from autoPDFService
   */
  static async generateConsultantPaymentHTML(payment: ConsultantPayment, consultantName?: string, projectLogoUrl?: string): Promise<string> {
    // Convert logo to data URL for embedding - use project logo with proper validation and fallback
    const { getLogoUrlForPDF } = await import('../utils/pdfUtils');
    const logoUrl = getLogoUrlForPDF(projectLogoUrl, logoImage);
    const logoDataUrl = await convertImageToDataUrlWithFallback(logoUrl, logoImage); // Remove optimization to fix logo display issue
    return `
      <div style="font-family: Arial, sans-serif; color: #1f2937; max-width: 800px; margin: 0 auto;">
        <!-- Header Section -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px; border-bottom: 2px solid #e5e7eb; padding-bottom: 20px;">
          <div style="display: flex; flex-direction: column;">
            ${generateLogoHTML(logoDataUrl)}

            <div style="font-size: 14px; color: #6b7280;">7460 Warren Pkwy, Suite 100<br>Frisco, TX 75034</div>
          </div>
          <div style="text-align: right;">
            <h1 style="font-size: 28px; font-weight: bold; margin: 0 0 16px 0; color: #1f2937;">PAYMENT DETAILS</h1>
          </div>
        </div>

        <!-- Consultant Information -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Consultant Information</h2>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Consultant Name:</div>
              <div style="margin-bottom: 12px;">${consultantName || 'N/A'}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Period:</div>
              <div style="margin-bottom: 12px;">${payment.period_month || 'N/A'}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Payment Date:</div>
              <div style="margin-bottom: 12px;">${payment.payment_date ? new Date(payment.payment_date).toLocaleDateString() : 'N/A'}</div>
            </div>
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Location:</div>
              <div style="margin-bottom: 12px;">${payment.pay_location || 'N/A'}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Status:</div>
              <div style="margin-bottom: 12px; padding: 4px 8px; background-color: ${payment.status === 'Paid' ? '#d1fae5' : '#dbeafe'}; color: ${payment.status === 'Paid' ? '#065f46' : '#1e40af'}; border-radius: 4px; display: inline-block;">${payment.status === 'Pending' ? 'Not Paid' : (payment.status || 'N/A')}</div>

              ${payment.hours ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Hours:</div>
              <div style="margin-bottom: 12px;">${payment.hours}</div>
              ` : ''}

              ${payment.pay_rate_usd ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Pay Rate (USD):</div>
              <div style="margin-bottom: 12px;">$${payment.pay_rate_usd.toFixed(2)}</div>
              ` : ''}
            </div>
          </div>
        </div>

        <!-- Payment Breakdown -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Payment Breakdown</h2>
          <div style="display: grid; grid-template-columns: 1fr ${this.isIndiaLocation(payment.pay_location) ? '1fr' : ''}; gap: 16px;">
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Gross Amount (USD):</div>
              <div style="margin-bottom: 12px;">$${(payment.gross_usd || 0).toFixed(2)}</div>

              ${payment.tax_percentage && payment.tax_percentage > 0 ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Tax Percentage:</div>
              <div style="margin-bottom: 12px;">${payment.tax_percentage}%</div>
              ` : ''}

              ${payment.tax_amount && payment.tax_amount > 0 ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Tax Amount (USD):</div>
              <div style="margin-bottom: 12px;">$${(payment.tax_amount || 0).toFixed(2)}</div>
              ` : ''}

              ${payment.advance_deduction && payment.advance_deduction > 0 ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Advance Deduction (USD):</div>
              <div style="margin-bottom: 12px;">$${(payment.advance_deduction || 0).toFixed(2)}</div>
              ` : ''}

              <div style="font-weight: bold; margin-bottom: 4px;">Net Amount (USD):</div>
              <div style="margin-bottom: 12px; font-size: 18px; color: #059669;">$${(payment.net_usd || 0).toFixed(2)}</div>
            </div>

            ${this.isIndiaLocation(payment.pay_location) ? `
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Exchange Rate:</div>
              <div style="margin-bottom: 12px;">${payment.exchange_rate || payment.fx_rate || 'N/A'}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Gross Amount (INR):</div>
              <div style="margin-bottom: 12px;">₹${(payment.gross_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>

              ${payment.tax_amount_inr && payment.tax_amount_inr > 0 ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Tax Amount (INR):</div>
              <div style="margin-bottom: 12px;">₹${(payment.tax_amount_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
              ` : ''}

              ${payment.advance_deduction_inr && payment.advance_deduction_inr > 0 ? `
              <div style="font-weight: bold; margin-bottom: 4px;">Advance Deduction (INR):</div>
              <div style="margin-bottom: 12px;">₹${(payment.advance_deduction_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
              ` : ''}

              <div style="font-weight: bold; margin-bottom: 4px;">Net Amount (INR):</div>
              <div style="margin-bottom: 12px; font-size: 18px; color: #059669;">₹${(payment.net_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
            ` : ''}
          </div>
        </div>

        ${(payment.notes || payment.comments) ? `
        <!-- Notes Section -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Notes</h2>
          <div style="background-color: #f9fafb; padding: 16px; border-radius: 8px; border-left: 4px solid #3b82f6;">
            ${payment.notes || payment.comments}
          </div>
        </div>
        ` : ''}

        <!-- Footer -->
        <div style="margin-top: 40px; text-align: center; font-size: 12px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 20px;">
          <p>This document was generated on ${new Date().toLocaleDateString()} by Atek IT Inc</p>
          <p>For any queries, please contact the finance department</p>
        </div>
      </div>
    `;
  }

  // ===== CLIENT-SIDE PDF GENERATION METHODS =====
  // These methods are used for direct page generation (EmployeeSalaries.tsx, ConsultantPayments.tsx)

  /**
   * Generate Employee Salary PDF for client-side download and storage
   * Uses ClientPDFStorageService for DOM-based PDF generation
   */
  static async generateEmployeeSalaryPDFClient(salary: EmployeeSalary, projectLogoUrl?: string, projectId?: string): Promise<ClientPDFResult> {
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

    const filename = `Salary_Details_${salary.employee_name?.replace(/\s+/g, '_') || 'Employee'}_${salary.month?.replace(/\s+/g, '_') || 'Unknown'}.pdf`;

    return ClientPDFStorageService.generateAndStorePDFFromDOM(htmlContent, options, filename);
  }

  /**
   * Generate Consultant Payment PDF for client-side download and storage
   * Uses ClientPDFStorageService for DOM-based PDF generation
   */
  static async generateConsultantPaymentPDFClient(
    payment: ConsultantPayment,
    consultantName?: string,
    projectLogoUrl?: string,
    projectId?: string
  ): Promise<ClientPDFResult> {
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

    const filename = `Payment_Details_${consultantName?.replace(/\s+/g, '_') || 'Consultant'}_${payment.period_month?.replace(/\s+/g, '_') || 'Unknown'}.pdf`;

    return ClientPDFStorageService.generateAndStorePDFFromDOM(htmlContent, options, filename);
  }

  // ===== SERVER-SIDE PDF GENERATION METHODS =====
  // These methods are used for file session generation and auto-generation

  /**
   * Auto-generate and store PDF for employee salary (server-side)
   * Uses PDFStorageService for server-side PDF generation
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
   * Auto-generate and store PDF for consultant payment (server-side)
   * Uses PDFStorageService for server-side PDF generation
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
}
