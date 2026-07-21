import { supabase } from '../lib/supabase';
import { AutoPDFService } from './autoPDFService';
import type {
  Employee,
  EmployeeSalary,
  EmployeeSalaryWithDetails,
  Advance,
  AdvanceWithDetails,
  Comment,
  CommentWithUser,
  Setting,
  AuditLog,
  FileAttachment
} from '../types/database';

// Generic error handler
const handleError = (error: any, operation: string) => {
  throw error;
};

// Employees Service
export const employeesService = {
  async getAll(): Promise<Employee[]> {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getEmployees');
    }
  },

  async getById(id: string): Promise<Employee | null> {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .eq('id', id)
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'getEmployeeById');
    }
  },

  async create(employeeData: Omit<Employee, 'id' | 'created_at' | 'updated_at'>): Promise<Employee> {
    try {
      const { data, error } = await supabase
        .from('employees')
        .insert([employeeData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createEmployee');
    }
  },

  async update(id: string, employeeData: Partial<Employee>): Promise<Employee> {
    try {
      const { data, error } = await supabase
        .from('employees')
        .update(employeeData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateEmployee');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('employees')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteEmployee');
    }
  }
};

// Employee Salaries Service
export const employeeSalariesService = {
  async getAll(): Promise<EmployeeSalaryWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('employee_salaries')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getEmployeeSalaries');
    }
  },

  async getById(id: string): Promise<EmployeeSalaryWithDetails | null> {
    try {
      const { data, error } = await supabase
        .from('employee_salaries')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'getEmployeeSalaryById');
    }
  },

  async getByEmployeeName(employeeName: string): Promise<EmployeeSalaryWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('employee_salaries')
        .select('*')
        .eq('employee_name', employeeName)
        .order('month', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getEmployeeSalariesByEmployee');
    }
  },

  async create(salaryData: Omit<EmployeeSalary, 'id' | 'created_at' | 'updated_at'>): Promise<EmployeeSalary> {
    try {
      const { data, error } = await supabase
        .from('employee_salaries')
        .insert([salaryData])
        .select()
        .single();

      if (error) throw error;

      // Auto-generate PDF for the new salary record
      try {
        const { UnifiedPDFService } = await import('./unifiedPDFService');
        const { projectService } = await import('./projectService');

        // Get project logo URL if project_id is available
        const projectLogoUrl = data.project_id ? await projectService.getLogoUrl(data.project_id) : null;

        await UnifiedPDFService.autoGenerateEmployeeSalaryPDF(data, projectLogoUrl || undefined, data.project_id);
      } catch (pdfError) {
        // Don't fail the main operation if PDF generation fails
      }

      return data;
    } catch (error) {
      return handleError(error, 'createEmployeeSalary');
    }
  },

  async update(id: string, salaryData: Partial<EmployeeSalary>): Promise<EmployeeSalary> {
    try {
      const { data, error } = await supabase
        .from('employee_salaries')
        .update(salaryData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // Auto-regenerate PDF for the updated salary record
      try {
        const { UnifiedPDFService } = await import('./unifiedPDFService');
        const { projectService } = await import('./projectService');

        // Get project logo URL if project_id is available
        const projectLogoUrl = data.project_id ? await projectService.getLogoUrl(data.project_id) : null;

        await UnifiedPDFService.autoGenerateEmployeeSalaryPDF(data, projectLogoUrl || undefined, data.project_id);
        console.log('✅ Auto-regenerated PDF for updated employee salary:', data.id);
      } catch (pdfError) {
        console.warn('⚠️ Failed to auto-regenerate PDF for employee salary:', pdfError);
        // Don't fail the main operation if PDF generation fails
      }

      return data;
    } catch (error) {
      return handleError(error, 'updateEmployeeSalary');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('employee_salaries')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteEmployeeSalary');
    }
  }
};

// Advances Service
export const advancesService = {
  async getAll(): Promise<AdvanceWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('advances')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      // Get person names for each advance
      const advancesWithNames = await Promise.all(
        (data || []).map(async (advance) => {
          let person_name = 'Unknown';
          
          if (advance.person_type === 'Consultant') {
            const { data: consultant } = await supabase
              .from('consultants')
              .select('name')
              .eq('id', advance.person_id)
              .single();
            person_name = consultant?.name || 'Unknown Consultant';
          } else if (advance.person_type === 'Employee') {
            const { data: employee } = await supabase
              .from('employees')
              .select('name')
              .eq('id', advance.person_id)
              .single();
            person_name = employee?.name || 'Unknown Employee';
          }
          
          return {
            ...advance,
            person_name
          };
        })
      );
      
      return advancesWithNames;
    } catch (error) {
      return handleError(error, 'getAdvances');
    }
  },

  async getById(id: string): Promise<AdvanceWithDetails | null> {
    try {
      const { data, error } = await supabase
        .from('advances')
        .select('*')
        .eq('id', id)
        .single();
      
      if (error) throw error;
      if (!data) return null;
      
      // Get person name
      let person_name = 'Unknown';
      if (data.person_type === 'Consultant') {
        const { data: consultant } = await supabase
          .from('consultants')
          .select('name')
          .eq('id', data.person_id)
          .single();
        person_name = consultant?.name || 'Unknown Consultant';
      } else if (data.person_type === 'Employee') {
        const { data: employee } = await supabase
          .from('employees')
          .select('name')
          .eq('id', data.person_id)
          .single();
        person_name = employee?.name || 'Unknown Employee';
      }
      
      return {
        ...data,
        person_name
      };
    } catch (error) {
      return handleError(error, 'getAdvanceById');
    }
  },

  async create(advanceData: Omit<Advance, 'id' | 'created_at' | 'updated_at'>): Promise<Advance> {
    try {
      const { data, error } = await supabase
        .from('advances')
        .insert([advanceData])
        .select()
        .single();

      if (error) throw error;

      // Auto-generate PDF for the advance
      try {
        // Get person name for PDF generation
        let personName = 'Unknown';

        if (data.person_type === 'Consultant') {
          const { data: consultant } = await supabase
            .from('consultants')
            .select('name')
            .eq('id', data.person_id)
            .single();
          personName = consultant?.name || 'Unknown Consultant';
        } else if (data.person_type === 'Employee') {
          // Check if employee_name is provided in the advance record
          if (data.employee_name) {
            personName = data.employee_name;
          } else {
            const { data: employee } = await supabase
              .from('employees')
              .select('name')
              .eq('id', data.person_id)
              .single();
            personName = employee?.name || 'Unknown Employee';
          }
        }

        // Import AutoPDFService dynamically to avoid circular dependencies
        const { AutoPDFService } = await import('./autoPDFService');
        const { projectService } = await import('./projectService');

        // Get project logo URL if project_id is available
        const projectLogoUrl = data.project_id ? await projectService.getLogoUrl(data.project_id) : null;

        const pdfResult = await AutoPDFService.autoGenerateAdvancePDF(data, personName, projectLogoUrl || undefined, data.project_id);

        if (pdfResult.success) {
          console.log('✅ Advance PDF generated successfully for:', personName);
        } else {
          console.error('❌ Failed to generate advance PDF:', pdfResult.error);
          // Don't throw error here - advance creation should succeed even if PDF generation fails
        }
      } catch (pdfError) {
        console.error('❌ Error during advance PDF generation:', pdfError);
        // Don't throw error here - advance creation should succeed even if PDF generation fails
      }

      return data;
    } catch (error) {
      return handleError(error, 'createAdvance');
    }
  },

  async update(id: string, advanceData: Partial<Advance>): Promise<Advance> {
    try {
      const { data, error } = await supabase
        .from('advances')
        .update(advanceData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // Auto-regenerate PDF for the updated advance record
      try {
        // Get person name for PDF generation
        let personName = 'Unknown';
        if (data.person_type === 'Consultant') {
          const { data: consultant } = await supabase
            .from('consultants')
            .select('name')
            .eq('id', data.person_id)
            .single();
          personName = consultant?.name || 'Unknown';
        } else if (data.person_type === 'Employee') {
          const { data: employee } = await supabase
            .from('employees')
            .select('name')
            .eq('id', data.person_id)
            .single();
          personName = employee?.name || 'Unknown';
        }

        // Import AutoPDFService dynamically to avoid circular dependencies
        const { AutoPDFService } = await import('./autoPDFService');
        const { projectService } = await import('./projectService');

        // Get project logo URL if project_id is available
        const projectLogoUrl = data.project_id ? await projectService.getLogoUrl(data.project_id) : null;

        const pdfResult = await AutoPDFService.autoGenerateAdvancePDF(data, personName, projectLogoUrl || undefined, data.project_id);

        if (pdfResult.success) {
          console.log('✅ Advance PDF regenerated successfully for:', personName);
        } else {
          console.error('❌ Failed to regenerate advance PDF:', pdfResult.error);
          // Don't throw error here - advance update should succeed even if PDF generation fails
        }
      } catch (pdfError) {
        console.error('❌ Error during advance PDF regeneration:', pdfError);
        // Don't throw error here - advance update should succeed even if PDF generation fails
      }

      return data;
    } catch (error) {
      return handleError(error, 'updateAdvance');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('advances')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteAdvance');
    }
  }
};
