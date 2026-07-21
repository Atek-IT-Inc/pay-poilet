import { supabase } from '../lib/supabase';
import { AutoPDFService } from './autoPDFService';
import type {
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

// Helper function to handle authentication-related errors
const handleAuthError = async (error: any, operation: string, retryFn?: () => Promise<any>) => {

  // Check if this is a 406 error which might be auth-related
  if (error?.code === 'PGRST301' || error?.message?.includes('406') || error?.status === 406) {
    console.log('🔄 Detected potential authentication issue, attempting to refresh session...');

    try {
      // Try to refresh the session
      const { data: session, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        console.error('❌ Failed to refresh session:', sessionError);
      } else {
        console.log('✅ Session refreshed successfully');

        // If a retry function is provided, try the operation again
        if (retryFn) {
          console.log('🔄 Retrying operation after session refresh...');
          return await retryFn();
        }
      }
    } catch (refreshError) {
      console.error('❌ Error during session refresh:', refreshError);
    }
  }

  throw error;
};

// Timesheets Service
export const timesheetsService = {
  async getAll(): Promise<TimesheetWithConsultant[]> {
    try {
      const { data, error } = await supabase
        .from('timesheets')
        .select(`
          *,
          consultant:consultants(
            *,
            company:companies(*)
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data?.map(item => ({
        ...item,
        consultant_name: item.consultant?.name
      })) || [];
    } catch (error) {
      return handleError(error, 'getTimesheets');
    }
  },

  async getById(id: string): Promise<TimesheetWithConsultant | null> {
    try {
      const { data, error } = await supabase
        .from('timesheets')
        .select(`
          *,
          consultant:consultants(
            *,
            company:companies(*)
          )
        `)
        .eq('id', id)
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'getTimesheetById');
    }
  },

  async getByConsultantId(consultantId: string): Promise<TimesheetWithConsultant[]> {
    try {
      const { data, error } = await supabase
        .from('timesheets')
        .select(`
          *,
          consultant:consultants(
            *,
            company:companies(*)
          )
        `)
        .eq('consultant_id', consultantId)
        .order('period_start', { ascending: false });
      
      if (error) throw error;
      return data?.map(item => ({
        ...item,
        consultant_name: item.consultant?.name
      })) || [];
    } catch (error) {
      return handleError(error, 'getTimesheetsByConsultant');
    }
  },

  async create(timesheetData: Omit<Timesheet, 'id' | 'total_billed' | 'consultant_cost' | 'project_profit' | 'created_at' | 'updated_at'>): Promise<Timesheet> {
    try {
      // Get consultant information to determine frequency and start date
      const { data: consultant, error: consultantError } = await supabase
        .from('consultants')
        .select('frequency, start_date')
        .eq('id', timesheetData.consultant_id)
        .single();

      if (consultantError) throw consultantError;

      // Calculate compliance_period from period_start
      const periodStart = new Date(timesheetData.period_start);
      const compliancePeriod = `${periodStart.getFullYear()}-${String(periodStart.getMonth() + 1).padStart(2, '0')}`;

      // Calculate required_count based on consultant frequency and start date within the month
      const getRequiredCount = (frequency: string, startDate: string, compliancePeriod: string): number => {
        const consultantStartDate = new Date(startDate);
        const [year, month] = compliancePeriod.split('-').map(Number);

        // Get the start date for calculation - either consultant start date or first of month, whichever is later
        const monthStart = new Date(year, month - 1, 1);
        const monthEnd = new Date(year, month, 0); // Last day of the month

        // Normalize dates to avoid timezone issues - set all to same time (noon)
        const normalizeDate = (date: Date) => {
          const normalized = new Date(date);
          normalized.setHours(12, 0, 0, 0);
          return normalized;
        };

        const normalizedConsultantStart = normalizeDate(consultantStartDate);
        const normalizedMonthStart = normalizeDate(monthStart);
        const normalizedMonthEnd = normalizeDate(monthEnd);

        const calculationStartDate = normalizedConsultantStart > normalizedMonthStart ? normalizedConsultantStart : normalizedMonthStart;

        // If consultant started after this month, no timesheets required
        if (calculationStartDate > normalizedMonthEnd) {
          return 0;
        }



        switch (frequency) {
          case 'Weekly': {
            // Count actual calendar weeks (Monday-Friday) from start date to month end
            let weekCount = 0;
            let currentDate = new Date(calculationStartDate);

            while (currentDate <= normalizedMonthEnd) {
              // Find the Friday of the current week (or month end if earlier)
              const dayOfWeek = currentDate.getDay(); // 0=Sunday, 1=Monday, ..., 5=Friday
              let daysToFriday;

              // Calculate days to reach Friday correctly
              if (dayOfWeek === 0) { // Sunday
                daysToFriday = 5; // Sunday to Friday = 5 days
              } else if (dayOfWeek === 6) { // Saturday
                daysToFriday = 6; // Saturday to next Friday = 6 days
              } else {
                daysToFriday = 5 - dayOfWeek; // Mon(1)->4, Tue(2)->3, Wed(3)->2, Thu(4)->1, Fri(5)->0
              }

              const weekEndDate = new Date(currentDate);
              weekEndDate.setDate(currentDate.getDate() + daysToFriday);

              // If week end is within the month, count this week
              if (weekEndDate <= normalizedMonthEnd) {
                weekCount++;
                // Move to next Monday
                currentDate = new Date(weekEndDate);
                currentDate.setDate(weekEndDate.getDate() + 3); // Friday + 3 = Monday
              } else {
                // Partial week at month end still counts as 1 week
                weekCount++;
                break;
              }
            }

            return Math.max(0, weekCount);
          }
          case 'Bi-weekly': {
            // Count actual 2-week calendar periods from start date to month end
            let biweeklyCount = 0;
            let currentDate = new Date(calculationStartDate);

            while (currentDate <= normalizedMonthEnd) {
              // Calculate end of 2-week period (14 days from start)
              const periodEndDate = new Date(currentDate);
              periodEndDate.setDate(currentDate.getDate() + 13); // 14 days total (0-13)

              // If period end is within the month, count this period
              if (periodEndDate <= normalizedMonthEnd) {
                biweeklyCount++;
                // Move to next period start
                currentDate = new Date(periodEndDate);
                currentDate.setDate(periodEndDate.getDate() + 1);
              } else {
                // Partial period at month end still counts as 1 period
                biweeklyCount++;
                break;
              }
            }

            return Math.max(0, biweeklyCount);
          }
          case 'Monthly':
            return 1; // Always 1 for monthly
          default:
            return 1;
        }
      };

      const requiredCount = getRequiredCount(consultant.frequency, consultant.start_date, compliancePeriod);

      // Check ALL existing timesheets for this consultant (global count, not per compliance period)
      const { data: existingTimesheets, error: existingError } = await supabase
        .from('timesheets')
        .select('id')
        .eq('consultant_id', timesheetData.consultant_id);

      if (existingError) throw existingError;

      // Calculate pending_count globally: total required - total existing - 1 (for this new timesheet)
      const existingCount = existingTimesheets?.length || 0;
      const pendingCount = Math.max(0, requiredCount - existingCount - 1);

      // Prepare data with auto-populated fields including frequency snapshot
      const dataWithAllFields = {
        ...timesheetData,
        frequency_snapshot: consultant.frequency, // Capture consultant's frequency at creation time
        compliance_period: compliancePeriod,
        required_count: requiredCount,
        pending_count: pendingCount
      };

      const { data, error } = await supabase
        .from('timesheets')
        .insert([dataWithAllFields])
        .select()
        .single();

      if (error) throw error;

      // Update pending_count for ALL existing timesheets for this consultant (global update)
      // All timesheets for the same consultant should show the same pending_count
      if (existingTimesheets && existingTimesheets.length > 0) {
        await supabase
          .from('timesheets')
          .update({ pending_count: pendingCount })
          .in('id', existingTimesheets.map(t => t.id));
      }

      return data;
    } catch (error) {
      return handleError(error, 'createTimesheet');
    }
  },

  async update(id: string, timesheetData: Partial<Timesheet>): Promise<Timesheet> {
    try {
      // For updates, we generally don't recalculate required_count and pending_count
      // unless specifically requested, as these are managed during creation
      const { data, error } = await supabase
        .from('timesheets')
        .update(timesheetData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateTimesheet');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('timesheets')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteTimesheet');
    }
  },

  async getTimesheetCountsByConsultant(): Promise<{ consultant_id: string; consultant_name: string; frequency: string; timesheet_count: number; required_count: number; is_compliant: boolean }[]> {
    try {
      // Get all consultants with their frequencies and start dates
      const { data: consultants, error: consultantsError } = await supabase
        .from('consultants')
        .select('id, name, frequency, start_date')
        .eq('status', 'Active');

      if (consultantsError) throw consultantsError;

      // Get ALL timesheet data with frequency_snapshot for each consultant
      const { data: timesheets, error: timesheetsError } = await supabase
        .from('timesheets')
        .select('consultant_id, compliance_period, frequency_snapshot, required_count, pending_count');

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

      // Calculate required counts based on frequency and start date (fallback if not in timesheet data)
      const getRequiredCount = (frequency: string, startDate: string): number => {
        // Use the consultant's start month as the compliance period for calculation
        const consultantStartDate = new Date(startDate);
        const compliancePeriod = `${consultantStartDate.getFullYear()}-${String(consultantStartDate.getMonth() + 1).padStart(2, '0')}`;

        const [year, month] = compliancePeriod.split('-').map(Number);

        // Get the start date for calculation - either consultant start date or first of month, whichever is later
        const monthStart = new Date(year, month - 1, 1);
        const monthEnd = new Date(year, month, 0); // Last day of the month

        // Normalize dates to avoid timezone issues - set all to same time (noon)
        const normalizeDate = (date: Date) => {
          const normalized = new Date(date);
          normalized.setHours(12, 0, 0, 0);
          return normalized;
        };

        const normalizedConsultantStart = normalizeDate(consultantStartDate);
        const normalizedMonthStart = normalizeDate(monthStart);
        const normalizedMonthEnd = normalizeDate(monthEnd);

        const calculationStartDate = normalizedConsultantStart > normalizedMonthStart ? normalizedConsultantStart : normalizedMonthStart;

        // If consultant started after this month, no timesheets required
        if (calculationStartDate > normalizedMonthEnd) {
          return 0;
        }



        switch (frequency) {
          case 'Weekly': {
            // Count actual calendar weeks (Monday-Friday) from start date to month end
            let weekCount = 0;
            let currentDate = new Date(calculationStartDate);

            while (currentDate <= normalizedMonthEnd) {
              // Find the Friday of the current week (or month end if earlier)
              const dayOfWeek = currentDate.getDay(); // 0=Sunday, 1=Monday, ..., 5=Friday
              let daysToFriday;

              // Calculate days to reach Friday correctly
              if (dayOfWeek === 0) { // Sunday
                daysToFriday = 5; // Sunday to Friday = 5 days
              } else if (dayOfWeek === 6) { // Saturday
                daysToFriday = 6; // Saturday to next Friday = 6 days
              } else {
                daysToFriday = 5 - dayOfWeek; // Mon(1)->4, Tue(2)->3, Wed(3)->2, Thu(4)->1, Fri(5)->0
              }

              const weekEndDate = new Date(currentDate);
              weekEndDate.setDate(currentDate.getDate() + daysToFriday);

              // If week end is within the month, count this week
              if (weekEndDate <= normalizedMonthEnd) {
                weekCount++;
                // Move to next Monday
                currentDate = new Date(weekEndDate);
                currentDate.setDate(weekEndDate.getDate() + 3); // Friday + 3 = Monday
              } else {
                // Partial week at month end still counts as 1 week
                weekCount++;
                break;
              }
            }

            return Math.max(0, weekCount);
          }
          case 'Bi-weekly': {
            // Count actual 2-week calendar periods from start date to month end
            let biweeklyCount = 0;
            let currentDate = new Date(calculationStartDate);

            while (currentDate <= normalizedMonthEnd) {
              // Calculate end of 2-week period (14 days from start)
              const periodEndDate = new Date(currentDate);
              periodEndDate.setDate(currentDate.getDate() + 13); // 14 days total (0-13)

              // If period end is within the month, count this period
              if (periodEndDate <= normalizedMonthEnd) {
                biweeklyCount++;
                // Move to next period start
                currentDate = new Date(periodEndDate);
                currentDate.setDate(periodEndDate.getDate() + 1);
              } else {
                // Partial period at month end still counts as 1 period
                biweeklyCount++;
                break;
              }
            }

            return Math.max(0, biweeklyCount);
          }
          case 'Monthly':
            return 1; // Always 1 for monthly
          default:
            return 1;
        }
      };

      // Calculate total required count for each consultant by summing up requirements from all compliance periods
      const calculateTotalRequiredCount = (consultant: any, compliancePeriods: Record<string, { frequency: string; count: number; requiredCount: number; }>): number => {
        let totalRequired = 0;

        // Sum up required counts from all compliance periods (each period should have its own required count)
        Object.entries(compliancePeriods).forEach(([period, periodData]) => {
          if (periodData.requiredCount > 0) {
            totalRequired += periodData.requiredCount;
          } else {
            // Fallback calculation if required_count is not stored in timesheet
            totalRequired += getRequiredCount(periodData.frequency, consultant.start_date);
          }
        });

        return totalRequired;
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
          totalRequiredCount = getRequiredCount(consultant.frequency, consultant.start_date);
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
  }
};

// Invoices Service
export const invoicesService = {
  async getAll(): Promise<InvoiceWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select(`
          *,
          consultant:consultants(
            name,
            status,
            pay_rate,
            consultant_rate,
            payment_terms,
            company:companies(name)
          ),
          timesheet:timesheets(
            hours_worked,
            pay_rate_snapshot,
            consultant_rate_snapshot,
            project_profit
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data?.map(item => ({
        ...item,
        consultant_name: item.consultant?.name,
        company_name: item.consultant?.company?.name,
        consultant_status: item.consultant?.status,
        pay_rate: item.timesheet?.pay_rate_snapshot || item.consultant?.pay_rate || 0,
        hours_worked: item.timesheet?.hours_worked || item.hours || 0,
        project_profit: item.timesheet?.project_profit || 0,
        accountant_status: item.accountant_status || 'Active'
      })) || [];
    } catch (error) {
      return handleError(error, 'getInvoices');
    }
  },

  async getById(id: string): Promise<InvoiceWithDetails | null> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select(`
          *,
          consultant:consultants(*),
          timesheet:timesheets(*)
        `)
        .eq('id', id)
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'getInvoiceById');
    }
  },

  async create(invoiceData: Omit<Invoice, 'id' | 'created_at' | 'updated_at'>): Promise<Invoice> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .insert([invoiceData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createInvoice');
    }
  },

  async update(id: string, invoiceData: Partial<Invoice>): Promise<Invoice> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .update(invoiceData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateInvoice');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('invoices')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteInvoice');
    }
  },

  async getInvoicedTimesheetIds(): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select('timesheet_id');

      if (error) throw error;
      return data?.map(item => item.timesheet_id) || [];
    } catch (error) {
      return handleError(error, 'getInvoicedTimesheetIds');
    }
  },

  async isTimesheetInvoiced(timesheetId: string): Promise<boolean> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select('id')
        .eq('timesheet_id', timesheetId)
        .limit(1);

      if (error) throw error;
      return (data?.length || 0) > 0;
    } catch (error) {
      return handleError(error, 'isTimesheetInvoiced');
    }
  },

  async getByTimesheetId(timesheetId: string): Promise<Invoice | null> {
    const performQuery = async (): Promise<Invoice | null> => {
      console.log('🔍 Attempting to fetch invoice by timesheet ID:', timesheetId);

      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('timesheet_id', timesheetId)
        .maybeSingle(); // Use maybeSingle() instead of single() to handle no results gracefully

      if (error) {
        console.error('❌ Supabase error in getByTimesheetId:', error);
        throw error;
      }

      console.log('✅ Invoice fetch result:', data ? 'Found invoice' : 'No invoice found');
      return data;
    };

    try {
      return await performQuery();
    } catch (error) {
      console.error('❌ Error in getByTimesheetId:', error);

      // Try to handle authentication errors with retry
      try {
        return await handleAuthError(error, 'getInvoiceByTimesheetId', performQuery);
      } catch (finalError) {
        return handleError(finalError, 'getInvoiceByTimesheetId');
      }
    }
  }
};

// Consultant Payments Service
export const consultantPaymentsService = {
  async getAll(): Promise<ConsultantPaymentWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('consultant_payments')
        .select(`
          *,
          consultant:consultants(name)
        `)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data?.map(item => ({
        ...item,
        consultant_name: item.consultant?.name
      })) || [];
    } catch (error) {
      return handleError(error, 'getConsultantPayments');
    }
  },

  async getById(id: string): Promise<ConsultantPaymentWithDetails | null> {
    try {
      const { data, error } = await supabase
        .from('consultant_payments')
        .select(`
          *,
          consultant:consultants(*)
        `)
        .eq('id', id)
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'getConsultantPaymentById');
    }
  },

  async create(paymentData: Omit<ConsultantPayment, 'id' | 'gross_inr' | 'net_inr' | 'created_at' | 'updated_at'>): Promise<ConsultantPayment> {
    try {
      const { data, error } = await supabase
        .from('consultant_payments')
        .insert([paymentData])
        .select()
        .single();

      if (error) throw error;

      // Get consultant name for PDF generation
      try {
        const { data: consultant } = await supabase
          .from('consultants')
          .select('name')
          .eq('id', data.consultant_id)
          .single();

        // Auto-generate PDF for the new payment record
        const { UnifiedPDFService } = await import('./unifiedPDFService');
        const { projectService } = await import('./projectService');

        // Get project logo URL if project_id is available
        const projectLogoUrl = data.project_id ? await projectService.getLogoUrl(data.project_id) : null;

        await UnifiedPDFService.autoGenerateConsultantPaymentPDF(data, consultant?.name, projectLogoUrl || undefined, data.project_id);
        console.log('✅ Auto-generated PDF for consultant payment:', data.id);
      } catch (pdfError) {
        console.warn('⚠️ Failed to auto-generate PDF for consultant payment:', pdfError);
        // Don't fail the main operation if PDF generation fails
      }

      return data;
    } catch (error) {
      return handleError(error, 'createConsultantPayment');
    }
  },

  async update(id: string, paymentData: Partial<ConsultantPayment>): Promise<ConsultantPayment> {
    try {
      const { data, error } = await supabase
        .from('consultant_payments')
        .update(paymentData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // Get consultant name for PDF generation
      try {
        const { data: consultant } = await supabase
          .from('consultants')
          .select('name')
          .eq('id', data.consultant_id)
          .single();

        // Auto-regenerate PDF for the updated payment record
        const { UnifiedPDFService } = await import('./unifiedPDFService');
        const { projectService } = await import('./projectService');

        // Get project logo URL if project_id is available
        const projectLogoUrl = data.project_id ? await projectService.getLogoUrl(data.project_id) : null;

        await UnifiedPDFService.autoGenerateConsultantPaymentPDF(data, consultant?.name, projectLogoUrl || undefined, data.project_id);
        console.log('✅ Auto-regenerated PDF for updated consultant payment:', data.id);
      } catch (pdfError) {
        console.warn('⚠️ Failed to auto-regenerate PDF for consultant payment:', pdfError);
        // Don't fail the main operation if PDF generation fails
      }

      return data;
    } catch (error) {
      return handleError(error, 'updateConsultantPayment');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('consultant_payments')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteConsultantPayment');
    }
  },

  async sendPaymentEmail(paymentId: string): Promise<{ success: boolean; message: string; recipient?: string }> {
    try {
      console.log(`Sending payment email for payment ID: ${paymentId}`);

      // First, fetch the payment details with consultant and company information
      const { data: paymentData, error: fetchError } = await supabase
        .from('consultant_payments')
        .select(`
          *,
          consultant:consultants(
            id,
            name,
            email,
            phone,
            company:companies(
              name,
              address
            )
          )
        `)
        .eq('id', paymentId)
        .single();

      if (fetchError) {
        console.error('Error fetching payment data:', fetchError);
        throw new Error('Payment not found or database error');
      }

      if (!paymentData) {
        throw new Error('Payment not found');
      }

      // Check if payment is actually paid
      if (paymentData.status !== 'Paid') {
        throw new Error('Payment must be marked as "Paid" before sending email');
      }

      // Calculate tax amount (tax is added to gross amount as per memory)
      const taxAmount = (paymentData.gross_inr * paymentData.tax_percentage) / 100;

      // Format the payment data for the new Edge Function
      const emailPayload = {
        consultant_email: paymentData.consultant.email,
        consultant_name: paymentData.consultant.name,
        company_name: paymentData.consultant.company.name,
        period_month: paymentData.period_month,
        gross_usd: paymentData.gross_usd,
        fx_rate: paymentData.fx_rate,
        gross_inr: paymentData.gross_inr,
        tax_percentage: paymentData.tax_percentage,
        tax_amount: taxAmount,
        advance_deduction: paymentData.advance_deduction,
        net_inr: paymentData.net_inr,
        payment_date: paymentData.payment_date || new Date().toISOString().split('T')[0],
        pay_location: paymentData.pay_location,
        comments: paymentData.comments
      };

      console.log('Sending email with payload:', emailPayload);

      // Get current project ID for headers
      const currentProjectId = localStorage.getItem('currentProjectId');
      if (!currentProjectId) {
        throw new Error('No project context available. Please ensure you have a valid project selected.');
      }

      const { data, error } = await supabase.functions.invoke('send-payment-email', {
        body: emailPayload
        // Removed explicit x-user-project-id header to avoid duplication with global headers
      });

      if (error) {
        console.error('Supabase function invocation error:', error);

        // Handle different types of Supabase errors
        if (error.message?.includes('FunctionsRelayError')) {
          throw new Error('Email service is temporarily unavailable. Please try again later.');
        } else if (error.message?.includes('FunctionsFetchError')) {
          throw new Error('Network error while sending email. Please check your connection.');
        } else {
          throw new Error(error.message || 'Failed to send email');
        }
      }

      // Handle case where function returns but with error
      if (!data || !data.success) {
        const errorMessage = data?.error || 'Email sending failed';
        console.error('Email function returned error:', errorMessage);
        throw new Error(errorMessage);
      }

      console.log('Email sent successfully:', data);
      return {
        success: true,
        message: data.message || 'Email sent successfully',
        recipient: data.recipient
      };
    } catch (error: any) {
      console.error('Error in sendPaymentEmail:', error);

      // Re-throw with preserved error message for better frontend handling
      throw new Error(error.message || 'Unknown error occurred while sending email');
    }
  }
};
