import { useState, useEffect, useCallback, useRef } from 'react';
import { useProject } from '../context/ProjectContext';
import { supabase } from '../lib/supabase';
import { retryWithBackoff, isNetworkError, getNetworkErrorMessage } from '../utils/networkUtils';
import type {
  Consultant,
  ConsultantWithCompany,
  Timesheet,
  TimesheetWithConsultant,
  Invoice,
  InvoiceWithDetails,
  Company,
  Employee,
  ConsultantPayment,
  ConsultantPaymentWithDetails,
  EmployeeSalary,
  Advance,
  AdvanceWithDetails,
  GreenCardTracking,
  H1BTracking
} from '../types/database';

// Request queue to manage concurrent requests
class RequestQueue {
  private queue: Array<() => Promise<void>> = [];
  private processing = false;
  private maxConcurrent = 3; // Limit concurrent requests
  private activeRequests = 0;

  async add<T>(request: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push(async () => {
        try {
          this.activeRequests++;
          const result = await request();
          resolve(result);
        } catch (error) {
          reject(error);
        } finally {
          this.activeRequests--;
          this.processNext();
        }
      });
      this.processNext();
    });
  }

  private async processNext() {
    if (this.activeRequests >= this.maxConcurrent || this.queue.length === 0) {
      return;
    }

    const nextRequest = this.queue.shift();
    if (nextRequest) {
      await nextRequest();
    }
  }
}

const requestQueue = new RequestQueue();

// Generic hook for project-aware data fetching
export function useProjectAwareData<T>(
  tableName: string,
  selectQuery?: string,
  orderBy?: { column: string; ascending?: boolean }
) {
  const { currentProject } = useProject();
  const [data, setData] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchData = useCallback(async () => {
    if (!currentProject) {
      setData([]);
      setIsLoading(false);
      return;
    }

    // Cancel previous request if still pending
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Create new abort controller for this request
    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    try {
      setIsLoading(true);
      setError(null);

      // Add request to queue to prevent too many concurrent requests
      await requestQueue.add(async () => {
        // Use retry logic for network resilience
        await retryWithBackoff(async () => {
          // Check if request was aborted
          if (signal.aborted) {
            throw new Error('Request aborted');
          }

          let query = supabase
            .from(tableName)
            .select(selectQuery || '*')
            .eq('project_id', currentProject.id);

          if (orderBy) {
            query = query.order(orderBy.column, { ascending: orderBy.ascending ?? true });
          }

          const { data: result, error: queryError } = await query;

          // Check if request was aborted after query
          if (signal.aborted) {
            throw new Error('Request aborted');
          }

          if (queryError) throw queryError;

          // Special handling for different table types to flatten nested data
          if (tableName === 'consultants' && result) {
            const consultantsWithContacts = result.map((consultant: any) => ({
              ...consultant,
              // Ensure name field is properly constructed from first_name and last_name
              name: consultant.name || `${consultant.first_name || ''} ${consultant.last_name || ''}`.trim(),
              company_contacts: consultant.company?.company_contacts || []
            }));
            setData(consultantsWithContacts);
          } else if (tableName === 'invoices' && result) {
            const invoicesWithFlattenedData = result.map((invoice: any) => ({
              ...invoice,
              consultant_name: invoice.consultants?.name || `${invoice.consultants?.first_name || ''} ${invoice.consultants?.last_name || ''}`.trim(),
              company_name: invoice.consultants?.company?.name,
              consultant_status: invoice.consultants?.status,
              pay_rate: invoice.timesheets?.pay_rate_snapshot || invoice.consultants?.pay_rate || 0,
              hours_worked: invoice.timesheets?.hours_worked || invoice.hours || 0,
              project_profit: invoice.timesheets?.project_profit || 0,
              accountant_status: invoice.accountant_status || 'Active'
            }));
            setData(invoicesWithFlattenedData);
          } else if (tableName === 'timesheets' && result) {
            const timesheetsWithFlattenedData = result.map((timesheet: any) => ({
              ...timesheet,
              consultant_name: timesheet.consultants?.name || `${timesheet.consultants?.first_name || ''} ${timesheet.consultants?.last_name || ''}`.trim(),
              // Ensure consultant object has proper name field
              consultant: timesheet.consultants ? {
                ...timesheet.consultants,
                name: timesheet.consultants.name || `${timesheet.consultants.first_name || ''} ${timesheet.consultants.last_name || ''}`.trim()
              } : null
            }));
            setData(timesheetsWithFlattenedData);
          } else if (tableName === 'green_card_tracking' && result) {
            const greenCardWithFlattenedData = result.map((application: any) => ({
              ...application,
              consultant_name: application.consultants?.name || `${application.consultants?.first_name || ''} ${application.consultants?.last_name || ''}`.trim()
            }));
            setData(greenCardWithFlattenedData);
          } else if (tableName === 'h1b_tracking' && result) {
            const h1bWithFlattenedData = result.map((application: any) => ({
              ...application,
              consultant_name: application.consultants?.name || `${application.consultants?.first_name || ''} ${application.consultants?.last_name || ''}`.trim()
            }));
            setData(h1bWithFlattenedData);
          } else {
            setData(result || []);
          }
        }, {
          maxRetries: 2,
          baseDelay: 500,
          maxDelay: 2000
        });
      });
    } catch (err) {
      // Don't log errors for aborted requests
      if (err instanceof Error && err.message !== 'Request aborted') {
        console.error(`Error fetching ${tableName}:`, err);

        // Provide user-friendly error messages
        const userFriendlyMessage = getNetworkErrorMessage(err);
        setError(userFriendlyMessage);

        // Log additional context for debugging
        if (isNetworkError(err)) {
          console.warn('Network error detected. This might be due to too many concurrent requests or connection limits.');
        }
      }
    } finally {
      if (!signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [currentProject?.id, tableName, selectQuery, orderBy?.column, orderBy?.ascending]);

  useEffect(() => {
    fetchData();

    // Cleanup function to abort request on unmount
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchData]);

  return {
    data,
    isLoading,
    error,
    refetch: fetchData
  };
}

// Specific hooks for different data types
export function useProjectConsultants() {
  return useProjectAwareData<ConsultantWithCompany>(
    'consultants',
    `
      *,
      company:companies (
        id,
        name,
        address,
        company_contacts (
          id,
          contact_person_name,
          email,
          phone
        )
      )
    `,
    { column: 'created_at', ascending: false }
  );
}

export function useProjectTimesheets() {
  return useProjectAwareData<TimesheetWithConsultant>(
    'timesheets',
    `
      *,
      consultants (
        id,
        name,
        first_name,
        last_name,
        frequency,
        status,
        pay_rate,
        consultant_rate,
        company:companies (
          id,
          name
        )
      )
    `,
    { column: 'created_at', ascending: false }
  );
}

export function useProjectInvoices() {
  return useProjectAwareData<InvoiceWithDetails>(
    'invoices',
    `
      *,
      consultants (
        id,
        name,
        first_name,
        last_name,
        status,
        pay_rate,
        consultant_rate,
        payment_terms,
        company:companies (
          id,
          name
        )
      ),
      timesheets (
        id,
        period_start,
        period_end,
        hours_worked,
        pay_rate_snapshot,
        consultant_rate_snapshot,
        project_profit
      )
    `,
    { column: 'created_at', ascending: false }
  );
}

export function useProjectCompanies() {
  return useProjectAwareData<Company>(
    'companies',
    '*',
    { column: 'name', ascending: true }
  );
}

export function useProjectEmployees() {
  return useProjectAwareData<Employee>(
    'employees',
    '*',
    { column: 'name', ascending: true }
  );
}

export function useProjectConsultantPayments() {
  const { currentProject } = useProject();
  const [data, setData] = useState<ConsultantPaymentWithDetails[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchConsultantPayments = useCallback(async () => {
    if (!currentProject?.id) {
      setData([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      // Fetch consultant payments for the current project
      const { data: payments, error: paymentsError } = await supabase
        .from('consultant_payments')
        .select('*')
        .eq('project_id', currentProject.id)
        .order('created_at', { ascending: false });

      if (paymentsError) throw paymentsError;

      // Fetch consultants for name resolution
      const { data: consultants, error: consultantsError } = await supabase
        .from('consultants')
        .select('id, name, first_name, last_name')
        .eq('project_id', currentProject.id);

      if (consultantsError) throw consultantsError;

      // Create lookup map for consultant names
      const consultantsMap = new Map(
        consultants?.map(c => [c.id, c.name || `${c.first_name || ''} ${c.last_name || ''}`.trim()]) || []
      );

      // Add consultant names to payments
      const paymentsWithNames: ConsultantPaymentWithDetails[] = (payments || []).map(payment => ({
        ...payment,
        consultant_name: consultantsMap.get(payment.consultant_id) || 'Unknown Consultant'
      }));

      setData(paymentsWithNames);
    } catch (err) {
      console.error('Error fetching consultant payments:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch consultant payments');
      setData([]);
    } finally {
      setIsLoading(false);
    }
  }, [currentProject?.id]);

  useEffect(() => {
    fetchConsultantPayments();
  }, [fetchConsultantPayments]);

  return {
    data,
    isLoading,
    error,
    refetch: fetchConsultantPayments
  };
}

export function useProjectEmployeeSalaries() {
  return useProjectAwareData<EmployeeSalary>(
    'employee_salaries',
    '*',
    { column: 'created_at', ascending: false }
  );
}

export function useProjectAdvances() {
  const { currentProject } = useProject();
  const [data, setData] = useState<AdvanceWithDetails[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAdvances = useCallback(async () => {
    if (!currentProject?.id) {
      setData([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      // Fetch advances for the current project
      const { data: advances, error: advancesError } = await supabase
        .from('advances')
        .select('*')
        .eq('project_id', currentProject.id)
        .order('created_at', { ascending: false });

      if (advancesError) throw advancesError;

      // Fetch consultants and employees for name resolution
      const [consultantsResult, employeesResult] = await Promise.all([
        supabase
          .from('consultants')
          .select('id, name, first_name, last_name')
          .eq('project_id', currentProject.id),
        supabase
          .from('employees')
          .select('id, name')
          .eq('project_id', currentProject.id)
      ]);

      if (consultantsResult.error) throw consultantsResult.error;
      if (employeesResult.error) throw employeesResult.error;

      // Create lookup maps
      const consultantsMap = new Map(
        consultantsResult.data?.map(c => [c.id, c.name || `${c.first_name || ''} ${c.last_name || ''}`.trim()]) || []
      );
      const employeesMap = new Map(
        employeesResult.data?.map(e => [e.id, e.name]) || []
      );

      // Add person names to advances
      const advancesWithNames: AdvanceWithDetails[] = (advances || []).map(advance => ({
        ...advance,
        person_name: advance.person_type === 'Consultant'
          ? consultantsMap.get(advance.person_id) || 'Unknown Consultant'
          : employeesMap.get(advance.person_id) || advance.employee_name || 'Unknown Employee'
      }));

      setData(advancesWithNames);
    } catch (err) {
      console.error('Error fetching advances:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch advances');
      setData([]);
    } finally {
      setIsLoading(false);
    }
  }, [currentProject?.id]);

  useEffect(() => {
    fetchAdvances();
  }, [fetchAdvances]);

  return {
    data,
    isLoading,
    error,
    refetch: fetchAdvances
  };
}

export function useProjectGreenCardTracking() {
  return useProjectAwareData<GreenCardTracking>(
    'green_card_tracking',
    `
      *,
      consultants (
        id,
        name,
        first_name,
        last_name
      )
    `,
    { column: 'created_at', ascending: false }
  );
}

export function useProjectH1BTracking() {
  return useProjectAwareData<H1BTracking>(
    'h1b_tracking',
    `
      *,
      consultants (
        id,
        name,
        first_name,
        last_name
      )
    `,
    { column: 'created_at', ascending: false }
  );
}

// Project-aware CRUD operations
export function useProjectAwareCRUD<T>(tableName: string) {
  const { currentProject } = useProject();

  const create = useCallback(async (data: Omit<T, 'id' | 'created_at' | 'updated_at' | 'project_id' | 'gross_inr'>) => {
    if (!currentProject) throw new Error('No project selected');

    const { data: result, error } = await supabase
      .from(tableName)
      .insert([{ ...data, project_id: currentProject.id }])
      .select()
      .single();

    if (error) throw error;
    return result;
  }, [currentProject, tableName]);

  const update = useCallback(async (id: string, data: Partial<T>) => {
    if (!currentProject) throw new Error('No project selected');

    const { data: result, error } = await supabase
      .from(tableName)
      .update(data)
      .eq('id', id)
      .eq('project_id', currentProject.id)
      .select()
      .single();

    if (error) throw error;
    return result;
  }, [currentProject, tableName]);

  const remove = useCallback(async (id: string) => {
    if (!currentProject) throw new Error('No project selected');

    const { error } = await supabase
      .from(tableName)
      .delete()
      .eq('id', id)
      .eq('project_id', currentProject.id);

    if (error) throw error;
  }, [currentProject, tableName]);

  const getById = useCallback(async (id: string, selectQuery?: string) => {
    if (!currentProject) throw new Error('No project selected');

    const { data, error } = await supabase
      .from(tableName)
      .select(selectQuery || '*')
      .eq('id', id)
      .eq('project_id', currentProject.id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return data;
  }, [currentProject, tableName]);

  return {
    create,
    update,
    remove,
    getById
  };
}

// Hook for project-aware dashboard statistics
export function useProjectDashboardStats() {
  const { currentProject } = useProject();
  const [stats, setStats] = useState({
    totalConsultants: 0,
    activeConsultants: 0,
    totalInvoices: 0,
    pendingInvoices: 0,
    receivedInvoices: 0,
    overdueInvoices: 0,
    totalRevenue: 0,
    pendingRevenue: 0
  });
  const [isLoading, setIsLoading] = useState(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchStats = useCallback(async () => {
    if (!currentProject) {
      setStats({
        totalConsultants: 0,
        activeConsultants: 0,
        totalInvoices: 0,
        pendingInvoices: 0,
        receivedInvoices: 0,
        overdueInvoices: 0,
        totalRevenue: 0,
        pendingRevenue: 0
      });
      setIsLoading(false);
      return;
    }

    // Cancel previous request if still pending
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Create new abort controller for this request
    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    try {
      setIsLoading(true);

      // Add to request queue to prevent overwhelming the server
      await requestQueue.add(async () => {
        // Use retry logic for network resilience
        await retryWithBackoff(async () => {
          if (signal.aborted) {
            throw new Error('Request aborted');
          }

          const [consultantsResult, invoicesResult] = await Promise.all([
            supabase
              .from('consultants')
              .select('id, status')
              .eq('project_id', currentProject.id),
            supabase
              .from('invoices')
              .select('id, payment_status, amount')
              .eq('project_id', currentProject.id)
          ]);

          if (signal.aborted) {
            throw new Error('Request aborted');
          }

          if (consultantsResult.error) throw consultantsResult.error;
          if (invoicesResult.error) throw invoicesResult.error;

          const consultants = consultantsResult.data || [];
          const invoices = invoicesResult.data || [];

          const totalRevenue = invoices.reduce((sum, inv) => sum + (inv.amount || 0), 0);
          const pendingInvoices = invoices.filter(inv => inv.payment_status === 'Pending');
          const receivedInvoices = invoices.filter(inv => inv.payment_status === 'Received');
          const overdueInvoices = invoices.filter(inv => inv.payment_status === 'Overdue');

          setStats({
            totalConsultants: consultants.length,
            activeConsultants: consultants.filter(c => c.status === 'Active').length,
            totalInvoices: invoices.length,
            pendingInvoices: pendingInvoices.length,
            receivedInvoices: receivedInvoices.length,
            overdueInvoices: overdueInvoices.length,
            totalRevenue,
            pendingRevenue: pendingInvoices.reduce((sum, inv) => sum + (inv.amount || 0), 0)
          });
        }, {
          maxRetries: 2,
          baseDelay: 500,
          maxDelay: 2000
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message !== 'Request aborted') {
        console.error('Error fetching dashboard stats:', error);
      }
    } finally {
      if (!signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [currentProject?.id]);

  useEffect(() => {
    fetchStats();

    // Cleanup function to abort request on unmount
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchStats]);

  return {
    stats,
    isLoading,
    refetch: fetchStats
  };
}
