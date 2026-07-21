import { supabase } from '../lib/supabase';
import { PDFStorageService, type FileGenerationOptions } from './pdfStorageService';
import { AutoPDFService } from './autoPDFService';
import { fileAttachmentsService } from './utilityServices';
import type { FileAttachment, Consultant, Employee, EmployeeSalary, ConsultantPayment, Invoice, Advance } from '../types/database';

export interface FileDirectory {
  personName: string;
  personType: 'consultant' | 'employee' | 'client';
  files: FileAttachment[];
  totalFiles: number;
}

export interface HierarchicalDirectory {
  name: string;
  type: 'category' | 'person' | 'file';
  categoryType?: 'client' | 'consultant' | 'employee';
  children?: HierarchicalDirectory[];
  files?: FileAttachment[];
  totalFiles: number;
}

export interface FileSectionData {
  directories: FileDirectory[];
  hierarchicalDirectories: HierarchicalDirectory[];
  totalFiles: number;
  totalSize: number;
}

export interface DocumentGenerationData {
  invoices: Invoice[];
  employeeSalaries: EmployeeSalary[];
  consultantPayments: ConsultantPayment[];
  advances: Advance[];
}

export class FileManagementService {
  /**
   * Get all files organized in hierarchical structure (Client/Consultant/Employee → Person → Files)
   */
  static async getFilesHierarchical(personFilter?: string, projectId?: string): Promise<FileSectionData> {
    try {
      console.log('📁 Fetching files in hierarchical structure...');

      // Get all file attachments (filtered by project if provided)
      let fileQuery = supabase
        .from('file_attachments')
        .select('*');

      if (projectId) {
        fileQuery = fileQuery.eq('project_id', projectId);
      }

      const { data: allFiles, error } = await fileQuery.order('created_at', { ascending: false });

      if (error) throw error;

      console.log(`📄 Found ${allFiles?.length || 0} file attachments in database`);

      // Get all related data in parallel (filtered by project if provided)
      const queries = [
        projectId ? supabase.from('consultants').select('id, name, first_name, last_name, company_id').eq('project_id', projectId) : supabase.from('consultants').select('id, name, first_name, last_name, company_id'),
        projectId ? supabase.from('employees').select('id, name').eq('project_id', projectId) : supabase.from('employees').select('id, name'),
        projectId ? supabase.from('companies').select('id, name').eq('project_id', projectId) : supabase.from('companies').select('id, name'),
        projectId ? supabase.from('invoices').select('id, consultant_id, invoice_number').eq('project_id', projectId) : supabase.from('invoices').select('id, consultant_id, invoice_number'),
        projectId ? supabase.from('employee_salaries').select('id, employee_name').eq('project_id', projectId) : supabase.from('employee_salaries').select('id, employee_name'),
        projectId ? supabase.from('consultant_payments').select('id, consultant_id').eq('project_id', projectId) : supabase.from('consultant_payments').select('id, consultant_id'),
        projectId ? supabase.from('advances').select('id, person_type, person_id, employee_name').eq('project_id', projectId) : supabase.from('advances').select('id, person_type, person_id, employee_name')
      ];

      const [consultantsResult, employeesResult, companiesResult, invoicesResult, salariesResult, paymentsResult, advancesResult] = await Promise.all(queries);

      const consultants = consultantsResult.data || [];
      const employees = employeesResult.data || [];
      const companies = companiesResult.data || [];
      const invoices = invoicesResult.data || [];
      const salaries = salariesResult.data || [];
      const payments = paymentsResult.data || [];
      const advances = advancesResult.data || [];

      console.log(`👥 Found ${consultants.length} consultants, ${employees.length} employees, ${companies.length} companies`);
      console.log(`📊 Found ${invoices.length} invoices, ${salaries.length} salaries, ${payments.length} payments, ${advances.length} advances`);

      // Filter out invalid files first
      const validFiles = this.filterValidFiles(allFiles || []);
      console.log(`🔍 Filtered files: ${(allFiles?.length || 0)} total → ${validFiles.length} valid files`);

      // Remove duplicates - keep only the most recent file for each entity
      const uniqueFiles = this.removeDuplicateFiles(validFiles);
      console.log(`🔄 Removed duplicates: ${validFiles.length} valid → ${uniqueFiles.length} unique files`);
      console.log(`📄 Processing ${uniqueFiles.length} final files`);

      // Create hierarchical structure
      const hierarchicalDirectories = this.createHierarchicalStructure(
        uniqueFiles,
        consultants,
        employees,
        companies,
        invoices,
        salaries,
        payments,
        advances,
        personFilter
      );

      // Also create legacy flat structure for backward compatibility
      const directories = this.createLegacyDirectories(uniqueFiles, consultants, employees, personFilter);

      const totalFiles = uniqueFiles.length;
      const totalSize = uniqueFiles.reduce((sum, file) => sum + (file.file_size || 0), 0);

      console.log(`✅ Hierarchical structure created with ${hierarchicalDirectories.length} top-level categories`);

      return {
        directories,
        hierarchicalDirectories,
        totalFiles,
        totalSize
      };

    } catch (error) {
      console.error('❌ Error fetching hierarchical files:', error);
      throw error;
    }
  }

  /**
   * Validate if a file has a valid Supabase storage URL
   */
  private static isValidFileUrl(file: FileAttachment): boolean {
    if (!file.file_path) return false;

    // Check for placeholder URLs
    if (file.file_path.includes('placeholder')) {
      console.log(`❌ Filtering out placeholder file: ${file.file_name}`);
      return false;
    }

    // Check for valid Supabase storage URL format
    const supabaseUrlPattern = /^https:\/\/[a-zA-Z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/[^\/]+\/.+$/;
    if (!supabaseUrlPattern.test(file.file_path)) {
      console.log(`❌ Filtering out invalid URL format: ${file.file_name} - ${file.file_path}`);
      return false;
    }

    return true;
  }

  /**
   * Filter files to only include valid ones with proper URLs
   */
  private static filterValidFiles(files: FileAttachment[]): FileAttachment[] {
    const validFiles = files.filter(file => this.isValidFileUrl(file));
    const filteredCount = files.length - validFiles.length;

    if (filteredCount > 0) {
      console.log(`🔍 Filtered out ${filteredCount} invalid files (placeholder URLs, invalid formats, etc.)`);
    }

    return validFiles;
  }

  /**
   * Remove duplicate files, keeping only the most recent version
   */
  private static removeDuplicateFiles(files: FileAttachment[]): FileAttachment[] {
    const fileMap = new Map<string, FileAttachment>();

    files.forEach(file => {
      // Create a key based on entity_type and entity_id
      const key = `${file.entity_type}_${file.entity_id}`;

      // Keep the most recent file (files are already sorted by created_at desc)
      if (!fileMap.has(key)) {
        fileMap.set(key, file);
      }
    });

    return Array.from(fileMap.values());
  }

  /**
   * Create hierarchical directory structure
   */
  private static createHierarchicalStructure(
    files: FileAttachment[],
    consultants: any[],
    employees: any[],
    companies: any[],
    invoices: any[],
    salaries: any[],
    payments: any[],
    advances: any[],
    personFilter?: string
  ): HierarchicalDirectory[] {
    const clientFiles = new Map<string, FileAttachment[]>();
    const consultantFiles = new Map<string, FileAttachment[]>();
    const employeeFiles = new Map<string, FileAttachment[]>();

    // Process each file and categorize it
    files.forEach(file => {
      console.log(`🔍 Processing file: ${file.file_name}, entity_type: ${file.entity_type}, entity_id: ${file.entity_id}`);
      const mapping = this.mapFileToCategory(file, consultants, employees, companies, invoices, salaries, payments, advances);

      if (mapping) {
        console.log(`✅ Mapped file ${file.file_name} to ${mapping.category}: ${mapping.name}`);
        switch (mapping.category) {
          case 'client':
            if (!clientFiles.has(mapping.name)) {
              clientFiles.set(mapping.name, []);
            }
            clientFiles.get(mapping.name)!.push(file);
            break;
          case 'consultant':
            if (!consultantFiles.has(mapping.name)) {
              consultantFiles.set(mapping.name, []);
            }
            consultantFiles.get(mapping.name)!.push(file);
            break;
          case 'employee':
            if (!employeeFiles.has(mapping.name)) {
              employeeFiles.set(mapping.name, []);
            }
            employeeFiles.get(mapping.name)!.push(file);
            break;
        }
      } else {
        console.log(`❌ Could not map file ${file.file_name} to any category`);
      }
    });

    console.log(`📂 Categorized files: ${clientFiles.size} clients, ${consultantFiles.size} consultants, ${employeeFiles.size} employees`);

    // Apply person filter if specified
    if (personFilter) {
      const filterLower = personFilter.toLowerCase();

      // Filter client files
      for (const [name] of clientFiles.entries()) {
        if (!name.toLowerCase().includes(filterLower)) {
          clientFiles.delete(name);
        }
      }

      // Filter consultant files
      for (const [name] of consultantFiles.entries()) {
        if (!name.toLowerCase().includes(filterLower)) {
          consultantFiles.delete(name);
        }
      }

      // Filter employee files
      for (const [name] of employeeFiles.entries()) {
        if (!name.toLowerCase().includes(filterLower)) {
          employeeFiles.delete(name);
        }
      }
    }

    // Build hierarchical structure
    const hierarchical: HierarchicalDirectory[] = [];

    // Client category
    if (clientFiles.size > 0) {
      const clientChildren: HierarchicalDirectory[] = [];
      for (const [companyName, files] of clientFiles.entries()) {
        clientChildren.push({
          name: companyName,
          type: 'person',
          files,
          totalFiles: files.length
        });
      }

      hierarchical.push({
        name: 'Client',
        type: 'category',
        categoryType: 'client',
        children: clientChildren.sort((a, b) => a.name.localeCompare(b.name)),
        totalFiles: Array.from(clientFiles.values()).reduce((sum, files) => sum + files.length, 0)
      });
    }

    // Consultant category
    if (consultantFiles.size > 0) {
      const consultantChildren: HierarchicalDirectory[] = [];
      for (const [consultantName, files] of consultantFiles.entries()) {
        consultantChildren.push({
          name: consultantName,
          type: 'person',
          files,
          totalFiles: files.length
        });
      }

      hierarchical.push({
        name: 'Consultant',
        type: 'category',
        categoryType: 'consultant',
        children: consultantChildren.sort((a, b) => a.name.localeCompare(b.name)),
        totalFiles: Array.from(consultantFiles.values()).reduce((sum, files) => sum + files.length, 0)
      });
    }

    // Employee category
    if (employeeFiles.size > 0) {
      const employeeChildren: HierarchicalDirectory[] = [];
      for (const [employeeName, files] of employeeFiles.entries()) {
        employeeChildren.push({
          name: employeeName,
          type: 'person',
          files,
          totalFiles: files.length
        });
      }

      hierarchical.push({
        name: 'Employee',
        type: 'category',
        categoryType: 'employee',
        children: employeeChildren.sort((a, b) => a.name.localeCompare(b.name)),
        totalFiles: Array.from(employeeFiles.values()).reduce((sum, files) => sum + files.length, 0)
      });
    }

    return hierarchical;
  }

  /**
   * Map a file to its category and person name
   */
  private static mapFileToCategory(
    file: FileAttachment,
    consultants: any[],
    employees: any[],
    companies: any[],
    invoices: any[],
    salaries: any[],
    payments: any[],
    advances: any[]
  ): { category: 'client' | 'consultant' | 'employee'; name: string } | null {

    switch (file.entity_type) {
      case 'invoice':
        // Invoice files go to Client category, organized by company
        const invoice = invoices.find(i => i.id === file.entity_id);
        if (invoice) {
          const consultant = consultants.find(c => c.id === invoice.consultant_id);
          if (consultant) {
            const company = companies.find(comp => comp.id === consultant.company_id);
            if (company) {
              return { category: 'client', name: company.name };
            }
          }
        }
        break;

      case 'consultant_payment':
        // Consultant payment files go to Consultant category
        const payment = payments.find(p => p.id === file.entity_id);
        if (payment) {
          const consultant = consultants.find(c => c.id === payment.consultant_id);
          if (consultant) {
            return { category: 'consultant', name: consultant.name };
          }
        }
        break;

      case 'employee_salary':
        // Employee salary files go to Employee category
        const salary = salaries.find(s => s.id === file.entity_id);
        if (salary && salary.employee_name) {
          return { category: 'employee', name: salary.employee_name };
        }
        break;

      case 'advance':
        // Advance files go to either Consultant or Employee category based on person_type
        const advance = advances.find(a => a.id === file.entity_id);
        if (advance) {
          if (advance.person_type === 'Consultant') {
            const consultant = consultants.find(c => c.id === advance.person_id);
            if (consultant) {
              return { category: 'consultant', name: consultant.name };
            }
          } else if (advance.person_type === 'Employee') {
            if (advance.employee_name) {
              return { category: 'employee', name: advance.employee_name };
            } else {
              const employee = employees.find(e => e.id === advance.person_id);
              if (employee) {
                return { category: 'employee', name: employee.name };
              }
            }
          }
        }
        break;

      case 'consultant':
        // Direct consultant files go to Consultant category
        const consultant = consultants.find(c => c.id === file.entity_id);
        if (consultant) {
          return { category: 'consultant', name: consultant.name };
        }
        break;

      case 'employee':
        // Direct employee files go to Employee category
        const employee = employees.find(e => e.id === file.entity_id);
        if (employee) {
          return { category: 'employee', name: employee.name };
        }
        break;
    }

    console.log(`⚠️ Could not map file to category: ${file.file_name} (${file.entity_type})`);
    return null;
  }

  /**
   * Create legacy directory structure for backward compatibility
   */
  private static createLegacyDirectories(
    files: FileAttachment[],
    consultants: any[],
    employees: any[],
    personFilter?: string
  ): FileDirectory[] {
    // This maintains the old structure for components that haven't been updated yet
    const personFiles = new Map<string, FileAttachment[]>();
    const personInfo = new Map<string, { name: string; type: 'consultant' | 'employee' }>();

    files.forEach(file => {
      // Simplified mapping for legacy support
      let personKey = '';
      let personData: { name: string; type: 'consultant' | 'employee' } | undefined;

      if (file.entity_type === 'consultant' || file.entity_type === 'consultant_payment') {
        const consultant = consultants.find(c => c.id === file.entity_id);
        if (consultant) {
          personData = { name: consultant.name, type: 'consultant' };
          personKey = `consultant_${consultant.name}`;
        }
      } else if (file.entity_type === 'employee' || file.entity_type === 'employee_salary') {
        const employee = employees.find(e => e.id === file.entity_id);
        if (employee) {
          personData = { name: employee.name, type: 'employee' };
          personKey = `employee_${employee.name}`;
        }
      }

      if (personKey && personData) {
        if (!personFiles.has(personKey)) {
          personFiles.set(personKey, []);
          personInfo.set(personKey, personData);
        }
        personFiles.get(personKey)!.push(file);
      }
    });

    // Convert to directory structure
    const directories: FileDirectory[] = [];

    for (const [personKey, files] of personFiles.entries()) {
      const info = personInfo.get(personKey)!;

      // Apply person filter if specified
      if (personFilter && !info.name.toLowerCase().includes(personFilter.toLowerCase())) {
        continue;
      }

      directories.push({
        personName: info.name,
        personType: info.type,
        files,
        totalFiles: files.length
      });
    }

    return directories.sort((a, b) => a.personName.localeCompare(b.personName));
  }

  /**
   * Get all files organized by person (consultant/employee) - LEGACY METHOD
   */
  static async getFilesByPerson(personFilter?: string): Promise<FileSectionData> {
    // Use the new hierarchical method but return in legacy format
    return this.getFilesHierarchical(personFilter);

  }

  /**
   * Generate missing PDF files for existing database records
   */
  static async generateMissingFiles(): Promise<{ generated: number; errors: string[] }> {
    try {
      console.log('🔄 Starting migration to generate missing PDF files...');

      let generated = 0;
      const errors: string[] = [];

      // Get all records that might need PDF files
      const documentData = await this.getAllDocumentData();

      // Generate missing employee salary PDFs
      console.log(`📄 Processing ${documentData.employeeSalaries.length} employee salary records...`);
      for (const salary of documentData.employeeSalaries) {
        try {
          const existingFile = await fileAttachmentsService.getByEntity('employee_salary', salary.id);
          if (existingFile.length === 0) {
            console.log(`Generating PDF for employee salary ${salary.employee_name} - ${salary.month}`);
            const { UnifiedPDFService } = await import('./unifiedPDFService');
            const result = await UnifiedPDFService.autoGenerateEmployeeSalaryPDF(salary, undefined, salary.project_id);
            if (result.success) {
              generated++;
            } else {
              errors.push(`Employee Salary ${salary.employee_name}: ${result.error}`);
            }
          }
        } catch (error) {
          errors.push(`Employee Salary ${salary.employee_name}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      // Generate missing consultant payment PDFs
      console.log(`📄 Processing ${documentData.consultantPayments.length} consultant payment records...`);
      for (const payment of documentData.consultantPayments) {
        try {
          const existingFile = await fileAttachmentsService.getByEntity('consultant_payment', payment.id);
          if (existingFile.length === 0) {
            // Get consultant name
            const { data: consultant } = await supabase
              .from('consultants')
              .select('name')
              .eq('id', payment.consultant_id)
              .single();

            const consultantName = consultant?.name || 'Unknown';
            console.log(`Generating PDF for consultant payment ${consultantName} - ${payment.period_month}`);

            const { UnifiedPDFService } = await import('./unifiedPDFService');
            const result = await UnifiedPDFService.autoGenerateConsultantPaymentPDF(payment, consultantName, undefined, payment.project_id);
            if (result.success) {
              generated++;
            } else {
              errors.push(`Consultant Payment ${consultantName}: ${result.error}`);
            }
          }
        } catch (error) {
          errors.push(`Consultant Payment ${payment.consultant_id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      // Note: Invoice PDFs are handled differently through the invoice generation page
      // They require specific timesheet and consultant data that's not easily accessible here
      console.log(`ℹ️ Skipping ${documentData.invoices.length} invoice records - these should be generated through the Invoice Generation page`);

      console.log(`✅ Migration completed: ${generated} files generated, ${errors.length} errors`);

      return { generated, errors };

    } catch (error) {
      console.error('❌ Error during file migration:', error);
      throw error;
    }
  }

  /**
   * Get all document data for migration
   */
  private static async getAllDocumentData(): Promise<DocumentGenerationData> {
    const [invoicesResult, salariesResult, paymentsResult, advancesResult] = await Promise.all([
      supabase.from('invoices').select('*'),
      supabase.from('employee_salaries').select('*'),
      supabase.from('consultant_payments').select('*'),
      supabase.from('advances').select('*')
    ]);

    return {
      invoices: invoicesResult.data || [],
      employeeSalaries: salariesResult.data || [],
      consultantPayments: paymentsResult.data || [],
      advances: advancesResult.data || []
    };
  }

  /**
   * Delete a file and its database record
   */
  static async deleteFile(fileAttachment: FileAttachment): Promise<{ success: boolean; error?: string }> {
    try {
      // Extract filename from file_path
      const filename = fileAttachment.file_path.split('/').pop() || '';
      
      return await PDFStorageService.deletePDF(filename, fileAttachment.id);
    } catch (error) {
      console.error('❌ Error deleting file:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete file'
      };
    }
  }

  /**
   * Generate missing files in batches for better performance
   */
  static async generateMissingFilesBatch(batchSize: number = 10): Promise<{ generated: number; errors: string[] }> {
    try {
      console.log('🔄 Starting batch migration to generate missing PDF files...');

      let totalGenerated = 0;
      const allErrors: string[] = [];

      // Get all records that might need PDF files
      const documentData = await this.getAllDocumentData();

      // Process employee salaries in batches
      const salaryBatches = this.chunkArray(documentData.employeeSalaries, batchSize);
      for (let i = 0; i < salaryBatches.length; i++) {
        console.log(`📄 Processing employee salary batch ${i + 1}/${salaryBatches.length}...`);
        const batch = salaryBatches[i];

        const batchPromises = batch.map(async (salary) => {
          try {
            const existingFile = await fileAttachmentsService.getByEntity('employee_salary', salary.id);
            if (existingFile.length === 0) {
              const { UnifiedPDFService } = await import('./unifiedPDFService');
              const { projectService } = await import('./projectService');

              // Get project logo URL if project_id is available
              const projectLogoUrl = salary.project_id ? await projectService.getLogoUrl(salary.project_id) : null;

              const result = await UnifiedPDFService.autoGenerateEmployeeSalaryPDF(salary, projectLogoUrl || undefined, salary.project_id);
              if (result.success) {
                return { success: true, name: salary.employee_name };
              } else {
                return { success: false, error: `Employee Salary ${salary.employee_name}: ${result.error}` };
              }
            }
            return { success: true, name: salary.employee_name, skipped: true };
          } catch (error) {
            return { success: false, error: `Employee Salary ${salary.employee_name}: ${error instanceof Error ? error.message : 'Unknown error'}` };
          }
        });

        const batchResults = await Promise.all(batchPromises);
        const generated = batchResults.filter(r => r.success && !r.skipped).length;
        const errors = batchResults.filter(r => !r.success).map(r => r.error!);

        totalGenerated += generated;
        allErrors.push(...errors);

        // Small delay between batches to avoid overwhelming the system
        if (i < salaryBatches.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      // Process consultant payments in batches
      const paymentBatches = this.chunkArray(documentData.consultantPayments, batchSize);
      for (let i = 0; i < paymentBatches.length; i++) {
        console.log(`📄 Processing consultant payment batch ${i + 1}/${paymentBatches.length}...`);
        const batch = paymentBatches[i];

        const batchPromises = batch.map(async (payment) => {
          try {
            const existingFile = await fileAttachmentsService.getByEntity('consultant_payment', payment.id);
            if (existingFile.length === 0) {
              // Get consultant name
              const { data: consultant } = await supabase
                .from('consultants')
                .select('name')
                .eq('id', payment.consultant_id)
                .single();

              const consultantName = consultant?.name || 'Unknown';
              const { UnifiedPDFService } = await import('./unifiedPDFService');
              const { projectService } = await import('./projectService');

              // Get project logo URL if project_id is available
              const projectLogoUrl = payment.project_id ? await projectService.getLogoUrl(payment.project_id) : null;

              const result = await UnifiedPDFService.autoGenerateConsultantPaymentPDF(payment, consultantName, projectLogoUrl || undefined, payment.project_id);
              if (result.success) {
                return { success: true, name: consultantName };
              } else {
                return { success: false, error: `Consultant Payment ${consultantName}: ${result.error}` };
              }
            }
            return { success: true, name: 'Unknown', skipped: true };
          } catch (error) {
            return { success: false, error: `Consultant Payment ${payment.consultant_id}: ${error instanceof Error ? error.message : 'Unknown error'}` };
          }
        });

        const batchResults = await Promise.all(batchPromises);
        const generated = batchResults.filter(r => r.success && !r.skipped).length;
        const errors = batchResults.filter(r => !r.success).map(r => r.error!);

        totalGenerated += generated;
        allErrors.push(...errors);

        // Small delay between batches
        if (i < paymentBatches.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      console.log(`✅ Batch migration completed: ${totalGenerated} files generated, ${allErrors.length} errors`);

      return { generated: totalGenerated, errors: allErrors };

    } catch (error) {
      console.error('❌ Error during batch file migration:', error);
      throw error;
    }
  }

  /**
   * Utility method to chunk array into smaller batches
   */
  private static chunkArray<T>(array: T[], chunkSize: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += chunkSize) {
      chunks.push(array.slice(i, i + chunkSize));
    }
    return chunks;
  }

  /**
   * Create file attachment records for existing invoices that don't have them
   */
  static async createMissingInvoiceFileAttachments(): Promise<{ created: number; errors: string[] }> {
    try {
      console.log('🔄 Creating file attachment records for existing invoices...');

      let created = 0;
      const errors: string[] = [];

      // Get all invoices
      const { data: invoices, error: invoicesError } = await supabase
        .from('invoices')
        .select(`
          id,
          invoice_number,
          consultant_id,
          consultant:consultants(name)
        `)
        .order('created_at', { ascending: false });

      if (invoicesError) throw invoicesError;

      console.log(`📄 Found ${invoices?.length || 0} invoices to check`);

      if (!invoices || invoices.length === 0) {
        return { created: 0, errors: [] };
      }

      // Check each invoice for existing file attachment records
      for (const invoice of invoices) {
        try {
          const existingFiles = await fileAttachmentsService.getByEntity('invoice', invoice.id);

          if (existingFiles.length === 0) {
            // No file attachment record exists for this invoice
            console.log(`📋 Invoice ${invoice.invoice_number} has no file attachment record`);

            // Generate the expected filename
            const consultantName = (invoice.consultant as any)?.name || 'Unknown';
            const invoiceFilename = `Invoice_${invoice.invoice_number}_${consultantName.replace(/\s+/g, '_')}.pdf`;

            console.log(`🔄 Generating actual PDF for invoice ${invoice.invoice_number}`);

            // For missing invoice file attachments, we'll create placeholder records
            // The actual PDFs should be generated through the invoice generation page
            const placeholderUrl = `https://placeholder-url-for-${invoice.invoice_number}.pdf`;

            console.log(`⚠️ Creating placeholder file attachment record for invoice ${invoice.invoice_number}`);
            console.log(`   Note: This invoice PDF should be regenerated through the invoice generation page`);

            await fileAttachmentsService.create({
              entity_type: 'invoice',
              entity_id: invoice.id,
              file_name: invoiceFilename,
              file_path: placeholderUrl,
              file_size: undefined,
              mime_type: 'application/pdf',
              uploaded_by: undefined
            });

            created++;
            console.log(`✅ Created file attachment record for invoice ${invoice.invoice_number}`);
          } else {
            console.log(`📄 Invoice ${invoice.invoice_number} already has file attachment record`);
          }
        } catch (error) {
          const errorMsg = `Invoice ${invoice.invoice_number}: ${error instanceof Error ? error.message : 'Unknown error'}`;
          errors.push(errorMsg);
          console.error(`❌ Error processing invoice ${invoice.invoice_number}:`, error);
        }
      }

      console.log(`🎉 Migration completed: ${created} file attachment records created, ${errors.length} errors`);

      return { created, errors };

    } catch (error) {
      console.error('❌ Error in invoice file attachment migration:', error);
      throw error;
    }
  }

  /**
   * Clean up orphaned file attachments that don't have corresponding invoice records
   */
  static async cleanupOrphanedInvoiceFiles(): Promise<{ deleted: number; errors: string[] }> {
    try {
      let deleted = 0;
      const errors: string[] = [];

      // Get all file attachments with entity_type='invoice'
      const { data: invoiceFiles, error: filesError } = await supabase
        .from('file_attachments')
        .select('*')
        .eq('entity_type', 'invoice');

      if (filesError) throw filesError;

      if (!invoiceFiles || invoiceFiles.length === 0) {
        return { deleted: 0, errors: [] };
      }

      // Get all invoice IDs
      const { data: invoices, error: invoicesError } = await supabase
        .from('invoices')
        .select('id');

      if (invoicesError) throw invoicesError;

      const validInvoiceIds = new Set(invoices?.map(inv => inv.id) || []);
      console.log(`📋 Found ${validInvoiceIds.size} valid invoice records`);

      // Check each invoice file attachment
      for (const file of invoiceFiles) {
        try {
          if (!validInvoiceIds.has(file.entity_id)) {
            // This file attachment has no corresponding invoice record - delete it
            console.log(`🗑️ Deleting orphaned file attachment: ${file.file_name} (entity_id: ${file.entity_id})`);

            const { error: deleteError } = await supabase
              .from('file_attachments')
              .delete()
              .eq('id', file.id);

            if (deleteError) {
              const errorMsg = `Failed to delete file ${file.file_name}: ${deleteError.message}`;
              errors.push(errorMsg);
              console.error(`❌ ${errorMsg}`);
            } else {
              deleted++;
              console.log(`✅ Deleted orphaned file attachment: ${file.file_name}`);
            }
          } else {
            console.log(`✅ File attachment ${file.file_name} has valid invoice record`);
          }
        } catch (error) {
          const errorMsg = `Error processing file ${file.file_name}: ${error instanceof Error ? error.message : 'Unknown error'}`;
          errors.push(errorMsg);
          console.error(`❌ ${errorMsg}`);
        }
      }

      console.log(`🎉 Cleanup completed: ${deleted} orphaned files deleted, ${errors.length} errors`);

      return { deleted, errors };

    } catch (error) {
      console.error('❌ Error in orphaned file cleanup:', error);
      throw error;
    }
  }

  /**
   * Fix placeholder URLs by finding existing PDFs in storage and updating file_path entries
   */
  static async fixPlaceholderInvoiceUrls(): Promise<{ fixed: number; errors: string[] }> {
    try {
      console.log('🔄 Fixing placeholder invoice URLs...');

      let fixed = 0;
      const errors: string[] = [];

      // Get all file attachments with placeholder URLs
      const { data: placeholderFiles, error } = await supabase
        .from('file_attachments')
        .select(`
          id,
          entity_id,
          file_name,
          file_path
        `)
        .eq('entity_type', 'invoice')
        .like('file_path', '%placeholder%');

      if (error) throw error;

      console.log(`📄 Found ${placeholderFiles?.length || 0} placeholder invoice files to fix`);

      if (!placeholderFiles || placeholderFiles.length === 0) {
        return { fixed: 0, errors: [] };
      }

      // Process each placeholder file
      for (const file of placeholderFiles) {
        try {
          console.log(`🔄 Fixing placeholder URL for file: ${file.file_name}`);

          // Extract invoice number from file name (e.g., "Invoice_ATEK-INV-202507-240158_kiran_C_James.pdf")
          const invoiceNumberMatch = file.file_name.match(/Invoice_([^_]+)_/);
          if (!invoiceNumberMatch) {
            throw new Error(`Could not extract invoice number from filename: ${file.file_name}`);
          }

          const invoiceNumber = invoiceNumberMatch[1];
          console.log(`🔍 Looking for PDF in storage for invoice: ${invoiceNumber}`);

          // Search for existing PDF in storage
          const { data: storageFiles, error: storageError } = await supabase
            .from('storage.objects')
            .select('name, id')
            .eq('bucket_id', 'invoice-pdfs')
            .like('name', `%${invoiceNumber}%`);

          if (storageError) {
            throw new Error(`Failed to search storage: ${storageError.message}`);
          }

          if (storageFiles && storageFiles.length > 0) {
            // Found existing PDF in storage, generate proper URL
            const storageFile = storageFiles[0]; // Use the first match
            const properUrl = `https://yppyiisuvytbblusvtoh.supabase.co/storage/v1/object/public/invoice-pdfs/${storageFile.name}`;

            console.log(`✅ Found existing PDF in storage: ${storageFile.name}`);

            // Update the file attachment record with proper URL
            const { error: updateError } = await supabase
              .from('file_attachments')
              .update({
                file_path: properUrl,
                updated_at: new Date().toISOString()
              })
              .eq('id', file.id);

            if (updateError) {
              throw new Error(`Failed to update file record: ${updateError.message}`);
            }

            fixed++;
            console.log(`✅ Fixed placeholder URL for file: ${file.file_name} -> ${properUrl}`);
          } else {
            // No PDF found in storage, this invoice needs to be regenerated
            console.log(`⚠️ No PDF found in storage for invoice ${invoiceNumber}, skipping (needs regeneration)`);
            errors.push(`No PDF found in storage for invoice ${invoiceNumber} - needs regeneration through invoice generation page`);
          }

        } catch (error) {
          const errorMsg = `Failed to fix placeholder URL for file ${file.file_name}: ${error instanceof Error ? error.message : 'Unknown error'}`;
          errors.push(errorMsg);
          console.error(`❌ ${errorMsg}`);
        }
      }

      console.log(`✅ Placeholder URL fix completed: ${fixed} files fixed, ${errors.length} errors`);

      return { fixed, errors };

    } catch (error) {
      console.error('❌ Error fixing placeholder URLs:', error);
      throw error;
    }
  }

  /**
   * Remove duplicate files from database and storage
   */
  static async removeDuplicateFilesFromStorage(): Promise<{ removed: number; errors: string[] }> {
    try {
      console.log('🔄 Starting duplicate file removal...');

      // Get all file attachments
      const { data: allFiles, error } = await supabase
        .from('file_attachments')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (!allFiles || allFiles.length === 0) {
        console.log('📄 No files found in database');
        return { removed: 0, errors: [] };
      }

      console.log(`📄 Found ${allFiles.length} file attachments in database`);

      // Group files by entity_type and entity_id
      const fileGroups = new Map<string, FileAttachment[]>();

      allFiles.forEach(file => {
        const key = `${file.entity_type}_${file.entity_id}`;
        if (!fileGroups.has(key)) {
          fileGroups.set(key, []);
        }
        fileGroups.get(key)!.push(file);
      });

      let removed = 0;
      const errors: string[] = [];

      // Process each group and remove duplicates
      for (const [key, files] of fileGroups.entries()) {
        if (files.length > 1) {
          console.log(`🔍 Found ${files.length} duplicate files for ${key}`);

          // Sort by created_at descending (newest first)
          files.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

          // Keep the first (newest) file, remove the rest
          const filesToRemove = files.slice(1);

          for (const file of filesToRemove) {
            try {
              console.log(`🗑️ Removing duplicate file: ${file.file_name}`);

              // Delete from storage
              const filename = file.file_path.split('/').pop() || '';
              if (filename) {
                const { error: storageError } = await supabase.storage
                  .from('invoice-pdfs')
                  .remove([filename]);

                if (storageError) {
                  console.warn(`⚠️ Could not delete file from storage: ${filename}`, storageError);
                }
              }

              // Delete from database
              const { error: dbError } = await supabase
                .from('file_attachments')
                .delete()
                .eq('id', file.id);

              if (dbError) {
                errors.push(`Failed to delete file ${file.file_name}: ${dbError.message}`);
              } else {
                removed++;
                console.log(`✅ Removed duplicate file: ${file.file_name}`);
              }

            } catch (error) {
              const errorMsg = `Error removing file ${file.file_name}: ${error instanceof Error ? error.message : 'Unknown error'}`;
              errors.push(errorMsg);
              console.error(`❌ ${errorMsg}`);
            }
          }
        }
      }

      console.log(`✅ Duplicate removal completed: ${removed} files removed, ${errors.length} errors`);

      return { removed, errors };

    } catch (error) {
      console.error('❌ Error removing duplicate files:', error);
      throw error;
    }
  }

  /**
   * Get file statistics
   */
  static async getFileStatistics(): Promise<{
    totalFiles: number;
    totalSize: number;
    filesByType: Record<string, number>;
    filesByPerson: Record<string, number>;
  }> {
    try {
      const { data: files, error } = await supabase
        .from('file_attachments')
        .select('*');

      if (error) throw error;

      const totalFiles = files?.length || 0;
      const totalSize = files?.reduce((sum, file) => sum + (file.file_size || 0), 0) || 0;

      const filesByType: Record<string, number> = {};
      const filesByPerson: Record<string, number> = {};

      files?.forEach(file => {
        // Count by entity type
        filesByType[file.entity_type] = (filesByType[file.entity_type] || 0) + 1;

        // Count by person (would need additional logic to map entity_id to person name)
        // This is a simplified version
        filesByPerson[file.entity_id] = (filesByPerson[file.entity_id] || 0) + 1;
      });

      return {
        totalFiles,
        totalSize,
        filesByType,
        filesByPerson
      };

    } catch (error) {
      console.error('❌ Error getting file statistics:', error);
      throw error;
    }
  }
}
