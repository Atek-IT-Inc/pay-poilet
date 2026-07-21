import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { PDFStorageService, type FileGenerationOptions } from './pdfStorageService';
import { fileAttachmentsService } from './utilityServices';
import type { EmployeeSalary, ConsultantPayment } from '../types/database';

export interface ClientPDFResult {
  success: boolean;
  filename?: string;
  error?: string;
  downloadUrl?: string;
}

export class ClientPDFStorageService {
  /**
   * Generate PDF from DOM element and store it in Supabase Storage
   */
  static async generateAndStorePDFFromDOM(
    htmlContent: string,
    options: FileGenerationOptions,
    filename: string
  ): Promise<ClientPDFResult> {
    try {
      // Create a temporary div with the content
      const tempDiv = document.createElement('div');
      tempDiv.style.position = 'absolute';
      tempDiv.style.left = '-9999px';
      tempDiv.style.top = '-9999px';
      tempDiv.style.width = '800px';
      tempDiv.style.backgroundColor = 'white';
      tempDiv.style.padding = '40px';
      tempDiv.innerHTML = htmlContent;

      document.body.appendChild(tempDiv);

      // Convert to canvas with optimized settings for better performance
      const canvas = await html2canvas(tempDiv, {
        scale: 1.5, // Reduced from 2 to 1.5 for better performance while maintaining quality
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false, // Disable logging for better performance
        imageTimeout: 5000, // Reduce image timeout
        removeContainer: true // Clean up automatically
      });

      // Remove temp div
      document.body.removeChild(tempDiv);

      // Create PDF with optimized image quality for smaller file size
      const imgData = canvas.toDataURL('image/jpeg', 0.85); // Use JPEG with 85% quality instead of PNG
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      let position = 0;

      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      // Get PDF as blob
      const pdfBlob = pdf.output('blob');

      // Store in Supabase Storage
      const storageResult = await PDFStorageService.uploadPDFBlob(pdfBlob, options, filename);

      if (storageResult.success) {
        console.log('✅ PDF generated and stored successfully');
        
        // Download the PDF locally as well
        pdf.save(filename);
        
        return {
          success: true,
          filename,
          downloadUrl: storageResult.downloadUrl
        };
      } else {
        console.error('❌ Failed to store PDF:', storageResult.error);
        
        // Still download locally even if storage fails
        pdf.save(filename);
        
        return {
          success: false,
          error: storageResult.error,
          filename
        };
      }

    } catch (error) {
      console.error('❌ Error generating PDF:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  /**
   * Generate Employee Salary PDF with consistent formatting
   */
  static async generateEmployeeSalaryPDF(salary: EmployeeSalary): Promise<ClientPDFResult> {
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; color: #1f2937;">
        <!-- Header Section -->
        <div style="text-align: center; margin-bottom: 40px;">
          <h1 style="font-size: 28px; font-weight: bold; margin: 0 0 16px 0;">SALARY DETAILS</h1>

          <div style="font-size: 14px; color: #6b7280;">7460 Warren Pkwy, Suite 100<br>Frisco, TX 75034</div>
        </div>

        <!-- Employee Information -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Employee Information</h2>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Employee Name:</div>
              <div style="margin-bottom: 12px;">${salary.employee_name || 'N/A'}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Period:</div>
              <div style="margin-bottom: 12px;">${new Date(salary.month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Payment Date:</div>
              <div style="margin-bottom: 12px;">${salary.payment_date ? new Date(salary.payment_date).toLocaleDateString() : 'N/A'}</div>
            </div>
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Location:</div>
              <div style="margin-bottom: 12px;">${salary.place || 'N/A'}</div>

              <div style="font-weight: bold; margin-bottom: 4px;">Status:</div>
              <div style="margin-bottom: 12px; padding: 4px 8px; background-color: ${salary.status === 'Paid' ? '#d1fae5' : '#dbeafe'}; color: ${salary.status === 'Paid' ? '#065f46' : '#1e40af'}; border-radius: 4px; display: inline-block;">${salary.status}</div>
            </div>
          </div>
        </div>

        <!-- Financial Details -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Financial Breakdown</h2>
          <div style="display: grid; grid-template-columns: 1fr ${salary.place === 'India' ? '1fr' : ''}; gap: 16px;">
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

            ${salary.place === 'India' ? `
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Exchange Rate:</div>
              <div style="margin-bottom: 12px;">${salary.exchange_rate || 'N/A'}</div>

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

        ${salary.notes ? `
        <!-- Notes Section -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Notes</h2>
          <div style="background-color: #f9fafb; padding: 16px; border-radius: 8px; border-left: 4px solid #3b82f6;">
            ${salary.notes}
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

    const options: FileGenerationOptions = {
      entityType: 'employee_salary',
      entityId: salary.id,
      personName: salary.employee_name || 'Unknown',
      documentType: 'employee_salary',
      period: salary.month,
      compress: true,
      replaceExisting: true,
      projectId: salary.project_id
    };

    const filename = `Salary_Details_${salary.employee_name?.replace(/\s+/g, '_') || 'Employee'}_${salary.month?.replace(/\s+/g, '_') || 'Unknown'}.pdf`;

    return this.generateAndStorePDFFromDOM(htmlContent, options, filename);
  }

  /**
   * Generate Consultant Payment PDF with consistent formatting
   */
  static async generateConsultantPaymentPDF(
    payment: ConsultantPayment,
    consultantName?: string
  ): Promise<ClientPDFResult> {
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; color: #1f2937;">
        <!-- Header Section -->
        <div style="text-align: center; margin-bottom: 40px;">
          <h1 style="font-size: 28px; font-weight: bold; margin: 0 0 16px 0;">PAYMENT DETAILS</h1>

          <div style="font-size: 14px; color: #6b7280;">7460 Warren Pkwy, Suite 100<br>Frisco, TX 75034</div>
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
              <div style="margin-bottom: 12px; padding: 4px 8px; background-color: ${payment.status === 'Paid' ? '#d1fae5' : '#dbeafe'}; color: ${payment.status === 'Paid' ? '#065f46' : '#1e40af'}; border-radius: 4px; display: inline-block;">${payment.status === 'Pending' ? 'Not Paid' : payment.status}</div>
            </div>
          </div>
        </div>

        <!-- Payment Breakdown -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Payment Breakdown</h2>
          <div style="display: grid; grid-template-columns: 1fr ${payment.pay_location === 'India' ? '1fr' : ''}; gap: 16px;">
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

            ${payment.pay_location === 'India' ? `
            <div>
              <div style="font-weight: bold; margin-bottom: 4px;">Exchange Rate:</div>
              <div style="margin-bottom: 12px;">${payment.exchange_rate || 'N/A'}</div>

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

        ${payment.notes ? `
        <!-- Notes Section -->
        <div style="margin-bottom: 30px;">
          <h2 style="font-size: 18px; font-weight: bold; margin-bottom: 16px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">Notes</h2>
          <div style="background-color: #f9fafb; padding: 16px; border-radius: 8px; border-left: 4px solid #3b82f6;">
            ${payment.notes}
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

    const options: FileGenerationOptions = {
      entityType: 'consultant_payment',
      entityId: payment.id,
      personName: consultantName || 'Unknown',
      documentType: 'consultant_payment',
      period: payment.period_month,
      compress: true,
      replaceExisting: true,
      projectId: payment.project_id
    };

    const filename = `Payment_Details_${consultantName?.replace(/\s+/g, '_') || 'Consultant'}_${payment.period_month?.replace(/\s+/g, '_') || 'Unknown'}.pdf`;

    return this.generateAndStorePDFFromDOM(htmlContent, options, filename);
  }
}
