import { supabase } from '../lib/supabase';
import type {
  Consultant,
  ConsultantWithCompany,
  Timesheet,
  TimesheetWithConsultant,
  Invoice,
  InvoiceWithDetails,
  ConsultantPayment,
  ConsultantPaymentWithDetails,
  Employee,
  EmployeeSalary,
  EmployeeSalaryWithDetails,
  Advance,
  AdvanceWithDetails,
  Company,
  CompanyContact,
  GreenCardTracking,
  H1BTracking,
  FileAttachment,
  Comment,
  CommentWithUser,
  AuditLog
} from '../types/database';

// Generic error handler
const handleError = (error: any, operation: string) => {
  throw error;
};

// Project-aware consultants service
export const projectAwareConsultantsService = {
  async getAll(projectId: string): Promise<ConsultantWithCompany[]> {
    try {
      const { data, error } = await supabase
        .from('consultants')
        .select(`
          *,
          companies (
            id,
            name,
            address
          )
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAllConsultants');
    }
  },

  async getById(id: string, projectId: string): Promise<ConsultantWithCompany | null> {
    try {
      const { data, error } = await supabase
        .from('consultants')
        .select(`
          *,
          companies (
            id,
            name,
            address
          )
        `)
        .eq('id', id)
        .eq('project_id', projectId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
      }
      return data;
    } catch (error) {
      return handleError(error, 'getConsultantById');
    }
  },

  async create(consultantData: Omit<Consultant, 'id' | 'created_at' | 'updated_at'>, projectId: string): Promise<Consultant> {
    try {
      const { data, error } = await supabase
        .from('consultants')
        .insert([{ ...consultantData, project_id: projectId }])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createConsultant');
    }
  },

  async update(id: string, consultantData: Partial<Consultant>, projectId: string): Promise<Consultant> {
    try {
      const { data, error } = await supabase
        .from('consultants')
        .update(consultantData)
        .eq('id', id)
        .eq('project_id', projectId)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateConsultant');
    }
  },

  async delete(id: string, projectId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('consultants')
        .delete()
        .eq('id', id)
        .eq('project_id', projectId);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteConsultant');
    }
  }
};

// Project-aware timesheets service
export const projectAwareTimesheetsService = {
  async getAll(projectId: string): Promise<TimesheetWithConsultant[]> {
    try {
      const { data, error } = await supabase
        .from('timesheets')
        .select(`
          *,
          consultants (
            id,
            name,
            first_name,
            last_name,
            companies (
              id,
              name
            )
          )
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAllTimesheets');
    }
  },

  async create(timesheetData: Omit<Timesheet, 'id' | 'created_at' | 'updated_at'>, projectId: string): Promise<Timesheet> {
    try {
      // Get consultant information to determine frequency and start date
      const { data: consultant, error: consultantError } = await supabase
        .from('consultants')
        .select('frequency, start_date')
        .eq('id', timesheetData.consultant_id)
        .single();

      if (consultantError) throw consultantError;

      // Calculate compliance_period from period_start if not provided
      let compliancePeriod = timesheetData.compliance_period;
      if (!compliancePeriod) {
        const periodStart = new Date(timesheetData.period_start);
        compliancePeriod = `${periodStart.getFullYear()}-${String(periodStart.getMonth() + 1).padStart(2, '0')}`;
      }

      // Prepare data with all required fields
      const dataWithAllFields = {
        ...timesheetData,
        project_id: projectId,
        frequency_snapshot: timesheetData.frequency_snapshot || consultant.frequency,
        compliance_period: compliancePeriod,
        // Set default values for optional fields if not provided
        required_count: timesheetData.required_count || null,
        pending_count: timesheetData.pending_count || null
      };

      const { data, error } = await supabase
        .from('timesheets')
        .insert([dataWithAllFields])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createTimesheet');
    }
  },

  async update(id: string, timesheetData: Partial<Timesheet>, projectId: string): Promise<Timesheet> {
    try {
      const { data, error } = await supabase
        .from('timesheets')
        .update(timesheetData)
        .eq('id', id)
        .eq('project_id', projectId)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateTimesheet');
    }
  },

  async getByConsultantId(consultantId: string, projectId: string): Promise<TimesheetWithConsultant[]> {
    try {
      const { data, error } = await supabase
        .from('timesheets')
        .select(`
          *,
          consultants (
            id,
            name,
            first_name,
            last_name,
            companies (
              id,
              name
            )
          )
        `)
        .eq('consultant_id', consultantId)
        .eq('project_id', projectId)
        .order('period_start', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getTimesheetsByConsultant');
    }
  },

  async getTimesheetCountsByConsultant(projectId: string): Promise<{ consultant_id: string; consultant_name: string; frequency: string; timesheet_count: number; required_count: number; is_compliant: boolean }[]> {
    try {
      // Get all consultants with their frequencies and start dates for this project
      const { data: consultants, error: consultantsError } = await supabase
        .from('consultants')
        .select('id, name, frequency, start_date')
        .eq('status', 'Active')
        .eq('project_id', projectId);

      if (consultantsError) throw consultantsError;

      // Get ALL timesheet data with frequency_snapshot for each consultant in this project
      const { data: timesheets, error: timesheetsError } = await supabase
        .from('timesheets')
        .select('consultant_id, compliance_period, frequency_snapshot, required_count, pending_count, period_start')
        .eq('project_id', projectId);

      if (timesheetsError) throw timesheetsError;

      // Group timesheets by consultant, compliance period, and frequency_snapshot to handle mixed frequency scenarios correctly
      const consultantData: Record<string, {
        count: number;
        compliancePeriods: Record<string, {
          frequency: string;
          count: number;
          requiredCount: number;
        }>;
      }> = {};

      timesheets?.forEach(timesheet => {
        const consultantId = timesheet.consultant_id;
        const frequency = timesheet.frequency_snapshot || 'Weekly'; // fallback for old data
        const compliancePeriod = timesheet.compliance_period;

        if (!consultantData[consultantId]) {
          consultantData[consultantId] = {
            count: 0,
            compliancePeriods: {}
          };
        }

        if (!consultantData[consultantId].compliancePeriods[compliancePeriod]) {
          consultantData[consultantId].compliancePeriods[compliancePeriod] = {
            frequency: frequency,
            count: 0,
            requiredCount: timesheet.required_count || 0
          };
        }

        consultantData[consultantId].count += 1;
        consultantData[consultantId].compliancePeriods[compliancePeriod].count += 1;

        // Use the required_count from the timesheet if available (should be same for all timesheets in same compliance period)
        if (timesheet.required_count && consultantData[consultantId].compliancePeriods[compliancePeriod].requiredCount === 0) {
          consultantData[consultantId].compliancePeriods[compliancePeriod].requiredCount = timesheet.required_count;
        }
      });

      // Calculate total required count for each consultant by summing up requirements from all compliance periods
      const calculateTotalRequiredCount = (consultant: any, compliancePeriods: Record<string, { frequency: string; count: number; requiredCount: number; }>): number => {
        let totalRequired = 0;

        // Sum up required counts from all compliance periods (each period should have its own required count)
        Object.entries(compliancePeriods).forEach(([period, periodData]) => {
          if (periodData.requiredCount > 0) {
            totalRequired += periodData.requiredCount;
          } else {
            // Fallback calculation if required_count is not stored in timesheet
            totalRequired += getRequiredCountFallback(periodData.frequency, consultant.start_date);
          }
        });

        return totalRequired;
      };

      // Fallback calculation for required counts (same logic as before but extracted)
      const getRequiredCountFallback = (frequency: string, startDate: string): number => {
        const consultantStartDate = new Date(startDate);
        const compliancePeriod = `${consultantStartDate.getFullYear()}-${String(consultantStartDate.getMonth() + 1).padStart(2, '0')}`;
        const [year, month] = compliancePeriod.split('-').map(Number);

        const monthStart = new Date(year, month - 1, 1);
        const monthEnd = new Date(year, month, 0);

        const normalizeDate = (date: Date) => {
          const normalized = new Date(date);
          normalized.setHours(12, 0, 0, 0);
          return normalized;
        };

        const normalizedConsultantStart = normalizeDate(consultantStartDate);
        const normalizedMonthStart = normalizeDate(monthStart);
        const normalizedMonthEnd = normalizeDate(monthEnd);
        const calculationStartDate = normalizedConsultantStart > normalizedMonthStart ? normalizedConsultantStart : normalizedMonthStart;

        if (calculationStartDate > normalizedMonthEnd) {
          return 0;
        }

        switch (frequency) {
          case 'Weekly': {
            let weekCount = 0;
            let currentDate = new Date(calculationStartDate);

            while (currentDate <= normalizedMonthEnd) {
              const dayOfWeek = currentDate.getDay();
              let daysToFriday;

              if (dayOfWeek === 0) {
                daysToFriday = 5;
              } else if (dayOfWeek === 6) {
                daysToFriday = 6;
              } else {
                daysToFriday = 5 - dayOfWeek;
              }

              const weekEndDate = new Date(currentDate);
              weekEndDate.setDate(currentDate.getDate() + daysToFriday);

              if (weekEndDate <= normalizedMonthEnd) {
                weekCount++;
                currentDate = new Date(weekEndDate);
                currentDate.setDate(weekEndDate.getDate() + 3);
              } else {
                weekCount++;
                break;
              }
            }

            return Math.max(0, weekCount);
          }
          case 'Bi-weekly': {
            let biweeklyCount = 0;
            let currentDate = new Date(calculationStartDate);

            while (currentDate <= normalizedMonthEnd) {
              const periodEndDate = new Date(currentDate);
              periodEndDate.setDate(currentDate.getDate() + 13);

              if (periodEndDate <= normalizedMonthEnd) {
                biweeklyCount++;
                currentDate = new Date(periodEndDate);
                currentDate.setDate(periodEndDate.getDate() + 1);
              } else {
                biweeklyCount++;
                break;
              }
            }

            return Math.max(0, biweeklyCount);
          }
          case 'Monthly':
            return 1;
          default:
            return 1;
        }
      };

      // Build result array with proper mixed-frequency handling
      return consultants?.map(consultant => {
        const data = consultantData[consultant.id];
        const timesheetCount = data?.count || 0;

        // Calculate total required count considering all compliance periods
        // If no timesheets exist, calculate based on consultant's current frequency and start date
        let totalRequiredCount = 0;
        if (data && Object.keys(data.compliancePeriods).length > 0) {
          totalRequiredCount = calculateTotalRequiredCount(consultant, data.compliancePeriods);
        } else {
          // Fallback: calculate required count for consultant's start month using current frequency
          totalRequiredCount = getRequiredCountFallback(consultant.frequency, consultant.start_date);
        }

        return {
          consultant_id: consultant.id,
          consultant_name: consultant.name,
          frequency: consultant.frequency, // Current consultant frequency for display
          timesheet_count: timesheetCount,
          required_count: totalRequiredCount,
          is_compliant: timesheetCount >= totalRequiredCount
        };
      }) || [];
    } catch (error) {
      return handleError(error, 'getTimesheetCountsByConsultant');
    }
  },

  // New function that groups by consultant AND frequency_snapshot for proper mixed-frequency display
  async getTimesheetCountsByConsultantAndFrequency(projectId: string): Promise<{ consultant_id: string; consultant_name: string; frequency: string; timesheet_count: number; required_count: number; is_compliant: boolean; compliance_periods: string[] }[]> {
    try {
      // Get all consultants with their frequencies and start dates for this project
      const { data: consultants, error: consultantsError } = await supabase
        .from('consultants')
        .select('id, name, frequency, start_date')
        .eq('status', 'Active')
        .eq('project_id', projectId);

      if (consultantsError) throw consultantsError;

      // Get ALL timesheet data with frequency_snapshot for each consultant in this project
      const { data: timesheets, error: timesheetsError } = await supabase
        .from('timesheets')
        .select('consultant_id, compliance_period, frequency_snapshot, required_count, pending_count, period_start')
        .eq('project_id', projectId);

      if (timesheetsError) throw timesheetsError;

      // Fallback calculation for required counts - define before use
      const getRequiredCountFallback = (frequency: string, startDate: string): number => {
        const consultantStartDate = new Date(startDate);
        const compliancePeriod = `${consultantStartDate.getFullYear()}-${String(consultantStartDate.getMonth() + 1).padStart(2, '0')}`;
        const [year, month] = compliancePeriod.split('-').map(Number);

        const monthStart = new Date(year, month - 1, 1);
        const monthEnd = new Date(year, month, 0);

        const normalizeDate = (date: Date) => {
          const normalized = new Date(date);
          normalized.setHours(12, 0, 0, 0);
          return normalized;
        };

        const normalizedConsultantStart = normalizeDate(consultantStartDate);
        const normalizedMonthStart = normalizeDate(monthStart);
        const normalizedMonthEnd = normalizeDate(monthEnd);
        const calculationStartDate = normalizedConsultantStart > normalizedMonthStart ? normalizedConsultantStart : normalizedMonthStart;

        if (calculationStartDate > normalizedMonthEnd) {
          return 0;
        }

        switch (frequency) {
          case 'Weekly': {
            let weekCount = 0;
            let currentDate = new Date(calculationStartDate);

            while (currentDate <= normalizedMonthEnd) {
              const dayOfWeek = currentDate.getDay();
              let daysToFriday;

              if (dayOfWeek === 0) {
                daysToFriday = 5;
              } else if (dayOfWeek === 6) {
                daysToFriday = 6;
              } else {
                daysToFriday = 5 - dayOfWeek;
              }

              const weekEndDate = new Date(currentDate);
              weekEndDate.setDate(currentDate.getDate() + daysToFriday);

              if (weekEndDate <= normalizedMonthEnd) {
                weekCount++;
                currentDate = new Date(weekEndDate);
                currentDate.setDate(weekEndDate.getDate() + 3);
              } else {
                weekCount++;
                break;
              }
            }

            return Math.max(0, weekCount);
          }
          case 'Bi-weekly': {
            let biweeklyCount = 0;
            let currentDate = new Date(calculationStartDate);

            while (currentDate <= normalizedMonthEnd) {
              const periodEndDate = new Date(currentDate);
              periodEndDate.setDate(currentDate.getDate() + 13);

              if (periodEndDate <= normalizedMonthEnd) {
                biweeklyCount++;
                currentDate = new Date(periodEndDate);
                currentDate.setDate(periodEndDate.getDate() + 1);
              } else {
                biweeklyCount++;
                break;
              }
            }

            return Math.max(0, biweeklyCount);
          }
          case 'Monthly':
            return 1;
          default:
            return 1;
        }
      };

      // Group timesheets by consultant_id AND frequency_snapshot
      const consultantFrequencyGroups: Record<string, {
        consultant_id: string;
        consultant_name: string;
        frequency: string;
        count: number;
        totalRequiredCount: number;
        compliancePeriods: string[];
      }> = {};

      timesheets?.forEach(timesheet => {
        const consultantId = timesheet.consultant_id;
        const frequency = timesheet.frequency_snapshot || 'Weekly'; // fallback for old data
        const groupKey = `${consultantId}_${frequency}`;

        if (!consultantFrequencyGroups[groupKey]) {
          const consultant = consultants?.find(c => c.id === consultantId);
          consultantFrequencyGroups[groupKey] = {
            consultant_id: consultantId,
            consultant_name: consultant?.name || 'Unknown',
            frequency: frequency,
            count: 0,
            totalRequiredCount: 0,
            compliancePeriods: []
          };
        }

        consultantFrequencyGroups[groupKey].count += 1;

        // Add compliance period if not already included
        if (!consultantFrequencyGroups[groupKey].compliancePeriods.includes(timesheet.compliance_period)) {
          consultantFrequencyGroups[groupKey].compliancePeriods.push(timesheet.compliance_period);
          // Add required count for this compliance period - use fallback calculation if null
          if (timesheet.required_count && timesheet.required_count > 0) {
            consultantFrequencyGroups[groupKey].totalRequiredCount += timesheet.required_count;
          } else {
            // Fallback: calculate required count for this compliance period and frequency
            const consultant = consultants?.find(c => c.id === consultantId);
            if (consultant) {
              consultantFrequencyGroups[groupKey].totalRequiredCount += getRequiredCountFallback(frequency, consultant.start_date);
            }
          }
        }
      });



      // Ensure every consultant has an entry for their current frequency
      // This handles cases where a consultant's frequency was changed but they don't have timesheets with the new frequency yet
      consultants?.forEach(consultant => {
        const currentFrequencyGroupKey = `${consultant.id}_${consultant.frequency}`;

        // If there's no entry for the consultant's current frequency, create one
        // This ensures frequency changes are immediately visible in the compliance tab
        if (!consultantFrequencyGroups[currentFrequencyGroupKey]) {
          consultantFrequencyGroups[currentFrequencyGroupKey] = {
            consultant_id: consultant.id,
            consultant_name: consultant.name,
            frequency: consultant.frequency,
            count: 0, // No timesheets with this frequency yet
            totalRequiredCount: getRequiredCountFallback(consultant.frequency, consultant.start_date),
            compliancePeriods: []
          };
        }
      });

      // Convert to array and return, sorted by consultant name and then by frequency
      return Object.values(consultantFrequencyGroups)
        .map(group => ({
          consultant_id: group.consultant_id,
          consultant_name: group.consultant_name,
          frequency: group.frequency,
          timesheet_count: group.count,
          required_count: group.totalRequiredCount,
          is_compliant: group.count >= group.totalRequiredCount,
          compliance_periods: group.compliancePeriods
        }))
        .sort((a, b) => {
          // First sort by consultant name
          const nameComparison = a.consultant_name.localeCompare(b.consultant_name);
          if (nameComparison !== 0) return nameComparison;

          // Then sort by frequency (Weekly, Bi-weekly, Monthly)
          const frequencyOrder = { 'Weekly': 1, 'Bi-weekly': 2, 'Monthly': 3 };
          return (frequencyOrder[a.frequency as keyof typeof frequencyOrder] || 4) -
                 (frequencyOrder[b.frequency as keyof typeof frequencyOrder] || 4);
        });
    } catch (error) {
      return handleError(error, 'getTimesheetCountsByConsultantAndFrequency');
    }
  }
};

// Project-aware invoices service
export const projectAwareInvoicesService = {
  async getAll(projectId: string): Promise<InvoiceWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select(`
          *,
          consultants (
            id,
            name,
            first_name,
            last_name,
            companies (
              id,
              name
            )
          ),
          timesheets (
            id,
            period_start,
            period_end,
            hours_worked
          )
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAllInvoices');
    }
  },

  async create(invoiceData: Omit<Invoice, 'id' | 'created_at' | 'updated_at'>, projectId: string): Promise<Invoice> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .insert([{ ...invoiceData, project_id: projectId }])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createInvoice');
    }
  },

  async getInvoicedTimesheetIds(projectId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select('timesheet_id')
        .eq('project_id', projectId);

      if (error) throw error;
      return data?.map(item => item.timesheet_id).filter(Boolean) || [];
    } catch (error) {
      return handleError(error, 'getInvoicedTimesheetIds');
    }
  },

  async getByTimesheetId(timesheetId: string, projectId: string): Promise<Invoice | null> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('timesheet_id', timesheetId)
        .eq('project_id', projectId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No rows returned
          return null;
        }
        throw error;
      }
      return data;
    } catch (error) {
      return handleError(error, 'getInvoiceByTimesheetId');
    }
  }
};

// Project-aware companies service
export const projectAwareCompaniesService = {
  async getAll(projectId: string): Promise<Company[]> {
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .eq('project_id', projectId)
        .order('name', { ascending: true });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAllCompanies');
    }
  },

  async create(companyData: Omit<Company, 'id' | 'created_at' | 'updated_at'>, projectId: string): Promise<Company> {
    try {
      const { data, error } = await supabase
        .from('companies')
        .insert([{ ...companyData, project_id: projectId }])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createCompany');
    }
  }
};

// Project-aware employees service
export const projectAwareEmployeesService = {
  async getAll(projectId: string): Promise<Employee[]> {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .eq('project_id', projectId)
        .order('name', { ascending: true });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAllEmployees');
    }
  },

  async create(employeeData: Omit<Employee, 'id' | 'created_at' | 'updated_at'>, projectId: string): Promise<Employee> {
    try {
      const { data, error } = await supabase
        .from('employees')
        .insert([{ ...employeeData, project_id: projectId }])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createEmployee');
    }
  }
};
