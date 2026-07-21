import React, { useState, useEffect } from 'react';
import { Plus, Eye, Edit, MessageSquare, Search, X } from 'lucide-react';
import { useProjectTimesheets, useProjectConsultants, useProjectAwareCRUD } from '../hooks/useProjectAwareData';
import { invoicesService, timesheetsService, type TimesheetWithConsultant, type ConsultantWithCompany } from '../services';
import { projectAwareTimesheetsService } from '../services/projectAwareServices';
import { useProject } from '../context/ProjectContext';
import { validateHours, createNumericInputHandler } from '../utils/inputValidation';
import { useRoleAccess } from '../components/RoleBasedRoute';
import { usePagination } from '../hooks/usePagination';
import Pagination from '../components/Pagination';

export default function Timesheets() {
  const { isAccountant } = useRoleAccess();
  const { currentProject } = useProject();
  const { data: timesheets, isLoading: timesheetsLoading, error: timesheetsError, refetch: refetchTimesheets } = useProjectTimesheets();
  const { data: consultants, isLoading: consultantsLoading, error: consultantsError } = useProjectConsultants();
  // Use the proper timesheet service that handles frequency_snapshot
  const timesheetsCRUD = {
    create: async (data: any) => {
      if (!currentProject) throw new Error('No project selected');
      return await projectAwareTimesheetsService.create(data, currentProject.id);
    },
    update: async (id: string, data: any) => {
      if (!currentProject) throw new Error('No project selected');
      return await projectAwareTimesheetsService.update(id, data, currentProject.id);
    },
    remove: async (id: string) => {
      if (!currentProject) throw new Error('No project selected');
      return await projectAwareTimesheetsService.delete(id, currentProject.id);
    }
  };
  const loading = timesheetsLoading || consultantsLoading;
  const error = timesheetsError || consultantsError;
  const [showForm, setShowForm] = useState(false);
  const [selectedTimesheet, setSelectedTimesheet] = useState<TimesheetWithConsultant | null>(null);
  const [formError, setError] = useState<string | null>(null);

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [paymentReceivedFilter, setPaymentReceivedFilter] = useState('');
  const [consultantPaymentFilter, setConsultantPaymentFilter] = useState('');
  const [showPendingTimesheets, setShowPendingTimesheets] = useState(false);
  const [monthYearFilter, setMonthYearFilter] = useState('');

  // Compliance-specific filters
  const [complianceMonthYearFilter, setComplianceMonthYearFilter] = useState('');
  const [complianceStatusFilter, setComplianceStatusFilter] = useState('');

  // Invoice tracking state
  const [invoicedTimesheetIds, setInvoicedTimesheetIds] = useState<string[]>([]);

  // Compliance tracking state
  const [showComplianceCheck, setShowComplianceCheck] = useState(false);
  const [complianceData, setComplianceData] = useState<{
    consultant_id: string;
    consultant_name: string;
    frequency: string;
    timesheet_count: number;
    required_count: number;
    is_compliant: boolean;
  }[]>([]);

  // Pending count data for each consultant-frequency combination
  const [pendingCountData, setPendingCountData] = useState<{
    consultant_id: string;
    consultant_name: string;
    frequency: string;
    pending_count: number;
  }[]>([]);

  // View modal state
  const [viewTimesheet, setViewTimesheet] = useState<TimesheetWithConsultant | null>(null);
  const [relatedInvoice, setRelatedInvoice] = useState<any>(null);
  const [formData, setFormData] = useState({
    consultant_id: '',
    vendor_client_name: '',
    hours_worked: '',
    pay_rate_snapshot: '',
    consultant_rate_snapshot: '',
    adp_charges_snapshot: '',
    payment_received: 'Pending' as 'Pending' | 'Received' | 'Not Received' | 'Not Settled',
    vendor_payment_date: '',
    consultant_paid: 'Pending' as 'Pending' | 'Paid',
    consultant_payment_date: '',
    pay_location: 'US' as 'US' | 'India',
    work_status: 'Working' as 'Working' | 'Absent',
    comments: '',
    period_start: '',
    period_end: ''
  });

  // Derived calculations
  const selectedConsultant = consultants.find(c => c.id === formData.consultant_id);
  const isAbsent = formData.work_status === 'Absent';

  // If absent, all calculations should be 0
  const hoursWorked = isAbsent ? 0 : (parseFloat(formData.hours_worked) || 0);
  const payRate = isAbsent ? 0 : (parseFloat(formData.pay_rate_snapshot) || 0);
  const consultantRate = isAbsent ? 0 : (parseFloat(formData.consultant_rate_snapshot) || 0);
  const employerTax = isAbsent ? 0 : (parseFloat(formData.adp_charges_snapshot) || 0);

  const totalBilled = isAbsent ? 0 : (hoursWorked * payRate);
  const consultantCost = isAbsent ? 0 : (hoursWorked * consultantRate);
  const projectProfit = isAbsent ? 0 : (totalBilled - consultantCost - employerTax);

  // Filter timesheets based on search and filter criteria
  const filteredTimesheets = timesheets.filter(timesheet => {
    const consultantName = timesheet.consultant_name || timesheet.consultant?.name || '';

    // Search filter
    const matchesSearch = searchTerm === '' ||
      consultantName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      timesheet.comments?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      timesheet.pay_location.toLowerCase().includes(searchTerm.toLowerCase());

    // Payment received filter
    const matchesPaymentReceived = paymentReceivedFilter === '' ||
      timesheet.payment_received === paymentReceivedFilter;

    // Consultant payment filter
    const matchesConsultantPayment = consultantPaymentFilter === '' ||
      timesheet.consultant_paid === consultantPaymentFilter;

    // Month-Year filter
    const timesheetDate = new Date(timesheet.period_start);
    const timesheetMonthYear = `${timesheetDate.getFullYear()}-${(timesheetDate.getMonth() + 1).toString().padStart(2, '0')}`;
    const matchesMonthYear = monthYearFilter === '' || timesheetMonthYear === monthYearFilter;

    // Pending timesheets filter (if enabled) - filters by invoice generation status and excludes absent timesheets
    const matchesPendingFilter = !showPendingTimesheets ||
      (!invoicedTimesheetIds.includes(timesheet.id) && timesheet.work_status !== 'Absent');

    return matchesSearch && matchesPaymentReceived && matchesConsultantPayment && matchesMonthYear && matchesPendingFilter;
  });

  // Pagination for regular timesheets
  const {
    currentPage: timesheetsCurrentPage,
    totalPages: timesheetsTotalPages,
    paginatedData: paginatedTimesheets,
    setCurrentPage: setTimesheetsCurrentPage,
    totalItems: timesheetsTotalItems,
    itemsPerPage: timesheetsItemsPerPage
  } = usePagination({
    data: filteredTimesheets,
    itemsPerPage: 15,
    storageKey: 'timesheets'
  });

  // UUID validation helper
  const isValidUUID = (uuid: string) => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  };

  // Helper function to get unique month-year combinations from timesheets
  const getUniqueMonthYears = () => {
    const monthYears = timesheets.map(timesheet => {
      const date = new Date(timesheet.period_start);
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      const monthName = date.toLocaleDateString('en-US', { month: 'long' });
      return {
        value: `${year}-${month.toString().padStart(2, '0')}`,
        label: `${monthName} ${year}`
      };
    });

    // Remove duplicates and sort by date (most recent first)
    const uniqueMonthYears = monthYears.filter((item, index, self) =>
      index === self.findIndex(t => t.value === item.value)
    );

    return uniqueMonthYears.sort((a, b) => b.value.localeCompare(a.value));
  };

  // Form validation helper
  const isFormValid = () => {
    const hasConsultant = formData.consultant_id && isValidUUID(formData.consultant_id);
    // For absent status, hours can be zero
    const hasHours = formData.work_status === 'Absent' || (formData.hours_worked && parseFloat(formData.hours_worked) > 0);
    const hasPeriodDates = formData.period_start && formData.period_end;
    const hasPaymentDate = formData.consultant_paid !== 'Paid' || formData.consultant_payment_date;

    return hasConsultant && hasHours && hasPeriodDates && hasPaymentDate;
  };

  // Helper function to calculate the next available period for a consultant (used when no existing timesheets)
  const calculateNextAvailablePeriod = (frequency: string, consultantStartDate: string) => {
    // For weekly frequency, ensure start date is always a Monday
    const consultantStart = new Date(consultantStartDate);
    const periodStart = frequency === 'Weekly' ? getNextMonday(consultantStart) : consultantStart;
    let periodEnd: Date;

    switch (frequency) {
      case 'Weekly': {
        // For weekly, end on the next Friday from start date
        const nextFriday = getNextFriday(periodStart);
        const startMonth = periodStart.getMonth();
        const startYear = periodStart.getFullYear();

        // If next Friday is in the same month, use it
        if (nextFriday.getMonth() === startMonth && nextFriday.getFullYear() === startYear) {
          periodEnd = nextFriday;
        } else {
          // If next Friday would cross month boundary, cap at last weekday of current month
          periodEnd = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
        }
        break;
      }

      case 'Bi-weekly': {
        // Calculate normal bi-weekly end date (start + 13 days)
        const calculatedEndDate = new Date(periodStart);
        calculatedEndDate.setDate(calculatedEndDate.getDate() + 13);

        const startMonth = periodStart.getMonth();
        const startYear = periodStart.getFullYear();

        // If calculated end date is in the same month, use it (with weekend adjustment)
        if (calculatedEndDate.getMonth() === startMonth && calculatedEndDate.getFullYear() === startYear) {
          periodEnd = adjustToWeekday(calculatedEndDate);
        } else {
          // If it would cross month boundary, cap at last weekday of current month
          periodEnd = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
        }
        break;
      }

      case 'Monthly': {
        // For monthly, always use last weekday of current month
        periodEnd = adjustToWeekday(getLastDayOfMonth(periodStart.getFullYear(), periodStart.getMonth() + 1));
        break;
      }

      default: {
        // Default to weekly behavior
        const nextFriday = getNextFriday(periodStart);
        const startMonth = periodStart.getMonth();
        const startYear = periodStart.getFullYear();

        if (nextFriday.getMonth() === startMonth && nextFriday.getFullYear() === startYear) {
          periodEnd = nextFriday;
        } else {
          periodEnd = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
        }
      }
    }

    return {
      start: periodStart.toISOString().split('T')[0],
      end: periodEnd.toISOString().split('T')[0]
    };
  };

  // Helper function to get the next Monday from a given date (or same date if already Monday)
  const getNextMonday = (date: Date): Date => {
    const dayOfWeek = date.getDay();
    let daysToAdd = 0;

    if (dayOfWeek === 0) { // Sunday
      daysToAdd = 1; // Next Monday
    } else if (dayOfWeek === 1) { // Monday
      daysToAdd = 0; // Already Monday, keep it
    } else if (dayOfWeek === 2) { // Tuesday
      daysToAdd = 6; // Next Monday (6 days later)
    } else if (dayOfWeek === 3) { // Wednesday
      daysToAdd = 5; // Next Monday (5 days later)
    } else if (dayOfWeek === 4) { // Thursday
      daysToAdd = 4; // Next Monday (4 days later)
    } else if (dayOfWeek === 5) { // Friday
      daysToAdd = 3; // Next Monday (3 days later)
    } else if (dayOfWeek === 6) { // Saturday
      daysToAdd = 2; // Next Monday (2 days later)
    }

    const nextMonday = new Date(date);
    nextMonday.setDate(date.getDate() + daysToAdd);
    return nextMonday;
  };

  // Helper function to calculate next period dates based on last timesheet end date
  const calculateNextPeriodDates = (frequency: string, lastPeriodEnd: string) => {
    const lastEndDate = new Date(lastPeriodEnd);
    let periodStart: Date;
    let periodEnd: Date;

    switch (frequency) {
      case 'Weekly': {
        // Next day after the last period end, but ensure it's a Monday
        const nextDay = new Date(lastEndDate);
        nextDay.setDate(nextDay.getDate() + 1);
        periodStart = getNextMonday(nextDay);

        // For weekly, end on the next Friday from start date
        const nextFriday = getNextFriday(periodStart);
        const startMonth = periodStart.getMonth();
        const startYear = periodStart.getFullYear();

        // If next Friday is in the same month, use it
        if (nextFriday.getMonth() === startMonth && nextFriday.getFullYear() === startYear) {
          periodEnd = nextFriday;
        } else {
          // If next Friday would cross month boundary, cap at last weekday of current month
          periodEnd = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
        }
        break;
      }

      case 'Bi-weekly': {
        // Next day after the last period end, but ensure it's a Monday
        const nextDay = new Date(lastEndDate);
        nextDay.setDate(nextDay.getDate() + 1);
        periodStart = getNextMonday(nextDay);

        // Calculate normal bi-weekly end date (start + 13 days)
        const calculatedEndDate = new Date(periodStart);
        calculatedEndDate.setDate(calculatedEndDate.getDate() + 13);

        const startMonth = periodStart.getMonth();
        const startYear = periodStart.getFullYear();

        // If calculated end date is in the same month, use it (with weekend adjustment)
        if (calculatedEndDate.getMonth() === startMonth && calculatedEndDate.getFullYear() === startYear) {
          periodEnd = adjustToWeekday(calculatedEndDate);
        } else {
          // If it would cross month boundary, cap at last weekday of current month
          periodEnd = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
        }
        break;
      }

      case 'Monthly': {
        // Next day after the last period end, but ensure it's a Monday for consistency
        const nextDay = new Date(lastEndDate);
        nextDay.setDate(nextDay.getDate() + 1);
        // For monthly, start from first day of next month, but ensure it's a Monday
        const firstOfMonth = new Date(nextDay.getFullYear(), nextDay.getMonth(), 1);
        periodStart = getNextMonday(firstOfMonth);

        // For monthly, always use last weekday of current month
        periodEnd = adjustToWeekday(getLastDayOfMonth(periodStart.getFullYear(), periodStart.getMonth() + 1));
        break;
      }

      default: {
        // Default to weekly behavior
        periodStart = new Date(lastEndDate);
        periodStart.setDate(periodStart.getDate() + 1);

        const nextFriday = getNextFriday(periodStart);
        const startMonth = periodStart.getMonth();
        const startYear = periodStart.getFullYear();

        if (nextFriday.getMonth() === startMonth && nextFriday.getFullYear() === startYear) {
          periodEnd = nextFriday;
        } else {
          periodEnd = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
        }
      }
    }

    return {
      start: periodStart.toISOString().split('T')[0],
      end: periodEnd.toISOString().split('T')[0]
    };
  };

  // Function to fetch compliance data
  const fetchComplianceData = async () => {
    if (!currentProject) return;

    try {
      const complianceInfo = await projectAwareTimesheetsService.getTimesheetCountsByConsultantAndFrequency(currentProject.id);
      setComplianceData(complianceInfo);
    } catch (err) {
      console.error('Error fetching compliance data:', err);
    }
  };

  // Filter compliance data based on compliance-specific filters
  const filteredComplianceData = complianceData.filter(consultant => {
    // Compliance status filter
    const matchesComplianceStatus = complianceStatusFilter === '' ||
      (complianceStatusFilter === 'compliant' && consultant.is_compliant) ||
      (complianceStatusFilter === 'non-compliant' && !consultant.is_compliant);

    // Compliance period filter - if a period is selected, we need to check if this consultant
    // has timesheets in that specific period
    let matchesCompliancePeriod = true;
    if (complianceMonthYearFilter) {
      // Find timesheets for this consultant in the selected period
      const consultantTimesheets = timesheets.filter(timesheet =>
        timesheet.consultant_id === consultant.consultant_id
      );

      const hasTimesheetsInPeriod = consultantTimesheets.some(timesheet => {
        const timesheetDate = new Date(timesheet.period_start);
        const timesheetMonthYear = `${timesheetDate.getFullYear()}-${(timesheetDate.getMonth() + 1).toString().padStart(2, '0')}`;
        return timesheetMonthYear === complianceMonthYearFilter;
      });

      matchesCompliancePeriod = hasTimesheetsInPeriod;
    }

    return matchesComplianceStatus && matchesCompliancePeriod;
  });

  // Function to fetch pending count data (frequency-specific)
  const fetchPendingCountData = async () => {
    if (!currentProject) return;

    try {
      // Use the same service as compliance check to ensure consistency
      const complianceInfo = await projectAwareTimesheetsService.getTimesheetCountsByConsultantAndFrequency(currentProject.id);

      // Store frequency-specific pending counts instead of totals per consultant
      // Key format: "consultantId_frequency"
      const frequencySpecificPendingMap: Record<string, {
        consultant_id: string;
        consultant_name: string;
        frequency: string;
        pending_count: number;
      }> = {};

      complianceInfo.forEach(entry => {
        const key = `${entry.consultant_id}_${entry.frequency}`;
        frequencySpecificPendingMap[key] = {
          consultant_id: entry.consultant_id,
          consultant_name: entry.consultant_name,
          frequency: entry.frequency,
          pending_count: Math.max(0, entry.required_count - entry.timesheet_count)
        };
      });

      // Convert to array for easier lookup
      const pendingData = Object.values(frequencySpecificPendingMap);
      setPendingCountData(pendingData);
    } catch (err) {
      console.error('Error fetching pending count data:', err);
    }
  };

  // Helper function to get pending count for a specific consultant and frequency
  const getPendingCountForConsultantAndFrequency = (consultantId: string, frequency: string): number => {
    const frequencyData = pendingCountData.find(data =>
      data.consultant_id === consultantId && data.frequency === frequency
    );
    return frequencyData ? frequencyData.pending_count : 0;
  };

  // Handle compliance check toggle
  const handleComplianceCheck = async () => {
    if (!showComplianceCheck) {
      await fetchComplianceData();
    } else {
      // Clear compliance data when switching away from compliance view
      setComplianceData([]);
    }
    setShowComplianceCheck(!showComplianceCheck);
    // Reset pending timesheets view when switching to compliance
    if (!showComplianceCheck) {
      setShowPendingTimesheets(false);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const invoicedIds = await invoicesService.getInvoicedTimesheetIds();
        setInvoicedTimesheetIds(invoicedIds);

        // Load pending count data for the table
        await fetchPendingCountData();
      } catch (err) {
        console.error('Error fetching data:', err);
      }
    };

    fetchData();
  }, []);

  // Listen for consultant frequency changes from other pages
  useEffect(() => {
    const handleFrequencyChange = async (event: CustomEvent) => {
      // Refresh pending count data since frequency affects required counts
      await fetchPendingCountData();

      // Always refresh compliance data if it exists (user might switch to compliance view)
      // Use a delay to ensure database consistency after frequency change
      setTimeout(async () => {
        await fetchComplianceData();
      }, 500);
    };

    window.addEventListener('consultantFrequencyChanged', handleFrequencyChange as EventListener);

    return () => {
      window.removeEventListener('consultantFrequencyChanged', handleFrequencyChange as EventListener);
    };
  }, []); // Remove showComplianceCheck dependency to prevent event listener recreation

  const getStatusBadge = (status: string) => {
    const colors = {
      Received: 'bg-green-100 text-green-800',
      Pending: 'bg-yellow-100 text-yellow-800',
      'Not Received': 'bg-red-100 text-red-800',
      'Not Settled': 'bg-orange-100 text-orange-800',
      Paid: 'bg-green-100 text-green-800'
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  // Handle opening timesheet view modal and fetch related invoice if needed
  const handleViewTimesheet = async (timesheet: TimesheetWithConsultant) => {
    setViewTimesheet(timesheet);

    // If payment status is "Not Settled", fetch the related invoice to get comment
    if (timesheet.payment_received === 'Not Settled') {
      try {
        const { invoicesService } = await import('../services');
        const invoice = await invoicesService.getByTimesheetId(timesheet.id);
        setRelatedInvoice(invoice);
      } catch (error) {
        console.error('Error fetching related invoice:', error);
        setRelatedInvoice(null);
      }
    } else {
      setRelatedInvoice(null);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate required fields
    if (!formData.consultant_id) {
      setError('Please select a consultant');
      return;
    }

    if (!isValidUUID(formData.consultant_id)) {
      setError('Invalid consultant selection. Please select a valid consultant.');
      return;
    }



    // Only validate hours if not absent
    if (formData.work_status === 'Working' && (!formData.hours_worked || parseFloat(formData.hours_worked) <= 0)) {
      setError('Please provide valid hours worked');
      return;
    }



    // Validate period dates
    if (!formData.period_start || !formData.period_end) {
      setError('Please provide both start and end dates for the timesheet period');
      return;
    }

    // Validate period date order
    if (new Date(formData.period_start) >= new Date(formData.period_end)) {
      setError('Start date must be before end date');
      return;
    }

    // Payment validation removed - vendor payment status no longer managed here

    try {
      setError(null);

      // Set hours and financial data to 0 if absent
      // Check for duplicate timesheet (same consultant, period_start, period_end) if creating new
      if (!selectedTimesheet) {
        const existingTimesheets = await projectAwareTimesheetsService.getByConsultantId(formData.consultant_id, currentProject.id);
        const duplicateTimesheet = existingTimesheets.find(ts =>
          ts.period_start === formData.period_start &&
          ts.period_end === formData.period_end
        );

        if (duplicateTimesheet) {
          setError(`A timesheet already exists for this consultant for the period ${formData.period_start} to ${formData.period_end}. Please select a different period or edit the existing timesheet.`);
          return;
        }
      }

      const isAbsent = formData.work_status === 'Absent';
      const actualHours = isAbsent ? 0 : parseFloat(formData.hours_worked);

      const timesheetData = {
        consultant_id: formData.consultant_id,
        period_start: formData.period_start,
        period_end: formData.period_end,
        hours_worked: actualHours,
        // Set all financial snapshots to 0 if absent, otherwise use form values
        pay_rate_snapshot: isAbsent ? 0 : (parseFloat(formData.pay_rate_snapshot) || 0),
        consultant_rate_snapshot: isAbsent ? 0 : (parseFloat(formData.consultant_rate_snapshot) || 0),
        adp_charges_snapshot: isAbsent ? 0 : (parseFloat(formData.adp_charges_snapshot) || 0),
        // Vendor payment fields are managed elsewhere in the system
        payment_received: selectedTimesheet ? selectedTimesheet.payment_received : 'Pending',
        vendor_payment_date: selectedTimesheet ? selectedTimesheet.vendor_payment_date : undefined,
        consultant_paid: formData.consultant_paid,
        consultant_payment_date: formData.consultant_payment_date || undefined,
        pay_location: formData.pay_location,
        work_status: formData.work_status,
        compliance_period: `${new Date(formData.period_start).getFullYear()}-${String(new Date(formData.period_start).getMonth() + 1).padStart(2, '0')}`,
        comments: formData.comments || undefined
      };

      if (selectedTimesheet) {
        await timesheetsCRUD.update(selectedTimesheet.id, timesheetData);

        // Sync payment status to corresponding invoice if it exists
        if (selectedTimesheet.payment_received !== timesheetData.payment_received) {
          try {
            const { invoicesService } = await import('../services');
            const invoice = await invoicesService.getByTimesheetId(selectedTimesheet.id);
            if (invoice) {
              // Map timesheet payment_received to invoice payment_status
              let invoicePaymentStatus: 'Pending' | 'Received' | 'Overdue' | 'Not Settled';
              switch (timesheetData.payment_received) {
                case 'Received':
                  invoicePaymentStatus = 'Received';
                  break;
                case 'Pending':
                  invoicePaymentStatus = 'Pending';
                  break;
                case 'Not Received':
                  invoicePaymentStatus = 'Overdue';
                  break;
                case 'Not Settled':
                  invoicePaymentStatus = 'Not Settled';
                  break;
                default:
                  invoicePaymentStatus = 'Pending';
              }

              await invoicesService.update(invoice.id, {
                payment_status: invoicePaymentStatus
              });
            }
          } catch (syncError) {
            console.warn('Failed to sync payment status to invoice:', syncError);
            // Don't fail the main operation if sync fails
          }
        }
      } else {
        await timesheetsCRUD.create(timesheetData);
      }

      // Refresh the timesheets list and invoiced IDs
      await refetchTimesheets();
      const updatedInvoicedIds = await invoicesService.getInvoicedTimesheetIds();
      setInvoicedTimesheetIds(updatedInvoicedIds);

      // Refresh pending count data since timesheet count changed
      await fetchPendingCountData();

      // If compliance check is currently active, refresh compliance data as well
      // Add a delay to ensure database consistency and wait for all related data to be updated
      if (showComplianceCheck) {
        // Use a longer delay and ensure we wait for the database transaction to complete
        setTimeout(async () => {
          await fetchComplianceData();
        }, 500);
      }

      setShowForm(false);
      setSelectedTimesheet(null);
      resetForm();
    } catch (err) {
      console.error('Error saving timesheet:', err);
      setError(`Failed to save timesheet: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const resetForm = () => {
    setFormData({
      consultant_id: '',
      vendor_client_name: '',
      hours_worked: '',
      pay_rate_snapshot: '',
      consultant_rate_snapshot: '',
      adp_charges_snapshot: '',
      payment_received: 'Pending',
      vendor_payment_date: '',
      consultant_paid: 'Pending',
      consultant_payment_date: '',
      pay_location: 'US',
      work_status: 'Working',
      comments: '',
      period_start: '',
      period_end: ''
    });
    setError(null); // Clear any form errors
  };

  const handleConsultantChange = async (consultantId: string, specificFrequency?: string) => {
    setError(null); // Clear any existing errors
    const consultant = consultants.find(c => c.id === consultantId);

    if (consultant) {
      try {
        // Use specific frequency if provided (from compliance row click), otherwise use consultant's current frequency
        const frequencyToUse = specificFrequency || consultant.frequency;

        // Get consultant's existing timesheets to find the last period
        const existingTimesheets = await projectAwareTimesheetsService.getByConsultantId(consultantId, currentProject.id);

        let periodDates;
        if (existingTimesheets.length > 0) {
          // Filter timesheets by the frequency we're working with
          const frequencySpecificTimesheets = existingTimesheets.filter(ts =>
            (ts.frequency_snapshot || 'Weekly') === frequencyToUse
          );

          if (frequencySpecificTimesheets.length > 0) {
            // Sort by period_end to get the most recent timesheet for this frequency
            const sortedTimesheets = frequencySpecificTimesheets.sort((a, b) =>
              new Date(b.period_end).getTime() - new Date(a.period_end).getTime()
            );
            const lastTimesheet = sortedTimesheets[0];

            // Calculate next period dates based on the last timesheet's end date and specific frequency
            periodDates = calculateNextPeriodDates(frequencyToUse, lastTimesheet.period_end);
          } else {
            // No timesheets for this specific frequency, calculate from consultant start date
            periodDates = calculateNextAvailablePeriod(frequencyToUse, consultant.start_date);
          }
        } else {
          // No existing timesheets, calculate next available period using specific frequency
          periodDates = calculateNextAvailablePeriod(frequencyToUse, consultant.start_date);
        }

        setFormData(prev => ({
          ...prev,
          consultant_id: consultantId,
          vendor_client_name: consultant.company?.name || '',
          pay_rate_snapshot: consultant.pay_rate.toString(),
          consultant_rate_snapshot: consultant.consultant_rate.toString(),
          adp_charges_snapshot: consultant.adp_charges.toString(),
          period_start: periodDates.start,
          period_end: periodDates.end
        }));
      } catch (error) {
        console.error('Error fetching consultant timesheets:', error);
        // Fallback to next available period calculation using specific frequency
        const frequencyToUse = specificFrequency || consultant.frequency;
        const periodDates = calculateNextAvailablePeriod(frequencyToUse, consultant.start_date);
        setFormData(prev => ({
          ...prev,
          consultant_id: consultantId,
          vendor_client_name: consultant.company?.name || '',
          pay_rate_snapshot: consultant.pay_rate.toString(),
          consultant_rate_snapshot: consultant.consultant_rate.toString(),
          adp_charges_snapshot: consultant.adp_charges.toString(),
          period_start: periodDates.start,
          period_end: periodDates.end
        }));
      }
    } else {
      setFormData(prev => ({
        ...prev,
        consultant_id: consultantId,
        vendor_client_name: '',
        pay_rate_snapshot: '',
        consultant_rate_snapshot: '',
        adp_charges_snapshot: '',
        period_start: '',
        period_end: ''
      }));
    }
  };

  // Helper function to get the last day of a month
  const getLastDayOfMonth = (year: number, month: number): Date => {
    // month parameter should be 1-based (1=January, 12=December)
    // Use Date.UTC to prevent local timezone from shifting the date to the previous day
    return new Date(Date.UTC(year, month, 0));
  };

  // Helper function to get the next Friday from a given date
  const getNextFriday = (date: Date): Date => {
    const dayOfWeek = date.getDay();
    let daysToAdd = 0;

    if (dayOfWeek === 0) { // Sunday
      daysToAdd = 5;
    } else if (dayOfWeek === 1) { // Monday
      daysToAdd = 4;
    } else if (dayOfWeek === 2) { // Tuesday
      daysToAdd = 3;
    } else if (dayOfWeek === 3) { // Wednesday
      daysToAdd = 2;
    } else if (dayOfWeek === 4) { // Thursday
      daysToAdd = 1;
    } else if (dayOfWeek === 5) { // Friday
      daysToAdd = 0; // Already Friday
    } else if (dayOfWeek === 6) { // Saturday
      daysToAdd = 6; // Next Friday
    }

    const nextFriday = new Date(date);
    nextFriday.setDate(date.getDate() + daysToAdd);
    return nextFriday;
  };

  // Helper function to adjust date to exclude weekends
  const adjustToWeekday = (date: Date): Date => {
    const dayOfWeek = date.getDay();

    // If it's Saturday (6), go back to Friday
    if (dayOfWeek === 6) {
      date.setDate(date.getDate() - 1);
    }
    // If it's Sunday (0), go back to Friday
    else if (dayOfWeek === 0) {
      date.setDate(date.getDate() - 2);
    }

    return date;
  };

  const handleInputChange = (field: string, value: string) => {
    setError(null); // Clear any existing errors

    // If changing period_start, auto-calculate period_end based on consultant frequency
    if (field === 'period_start' && value && selectedConsultant) {
      const startDate = new Date(value);
      const startMonth = startDate.getMonth();
      const startYear = startDate.getFullYear();
      let endDate: Date;



      switch (selectedConsultant.frequency) {
        case 'Weekly': {
          // For weekly, always end on the next Friday from start date
          const nextFriday = getNextFriday(startDate);

          // If next Friday is in the same month, use it
          if (nextFriday.getMonth() === startMonth && nextFriday.getFullYear() === startYear) {
            endDate = nextFriday;
          } else {
            // If next Friday would cross month boundary, cap at last weekday of current month
            endDate = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
          }
          break;
        }
        case 'Bi-weekly': {
          // Calculate normal bi-weekly end date (start + 13 days)
          const calculatedEndDate = new Date(startDate);
          calculatedEndDate.setDate(calculatedEndDate.getDate() + 13);

          // If calculated end date is in the same month, use it (with weekend adjustment)
          if (calculatedEndDate.getMonth() === startMonth && calculatedEndDate.getFullYear() === startYear) {
            endDate = adjustToWeekday(calculatedEndDate);
          } else {
            // If it would cross month boundary, cap at last weekday of current month
            endDate = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
          }
          break;
        }
        case 'Monthly': {
          // For monthly, always use last weekday of current month
          endDate = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
          break;
        }
        default: {
          // Default to weekly behavior
          const nextFriday = getNextFriday(startDate);

          if (nextFriday.getMonth() === startMonth && nextFriday.getFullYear() === startYear) {
            endDate = nextFriday;
          } else {
            endDate = adjustToWeekday(getLastDayOfMonth(startYear, startMonth + 1));
          }
        }
      }

      setFormData(prev => ({
        ...prev,
        [field]: value,
        period_end: endDate.toISOString().split('T')[0]
      }));
    } else {
      setFormData(prev => ({ ...prev, [field]: value }));
    }
  };

  const openEditForm = (timesheet: TimesheetWithConsultant) => {
    setSelectedTimesheet(timesheet);
    setFormData({
      consultant_id: timesheet.consultant_id,
      vendor_client_name: timesheet.consultant?.company?.name || '',
      hours_worked: timesheet.hours_worked.toString(),
      pay_rate_snapshot: timesheet.pay_rate_snapshot.toString(),
      consultant_rate_snapshot: timesheet.consultant_rate_snapshot.toString(),
      adp_charges_snapshot: timesheet.adp_charges_snapshot.toString(),
      payment_received: timesheet.payment_received,
      vendor_payment_date: timesheet.vendor_payment_date || '',
      consultant_paid: timesheet.consultant_paid,
      consultant_payment_date: timesheet.consultant_payment_date || '',
      pay_location: timesheet.pay_location,
      work_status: timesheet.work_status || 'Working',
      comments: timesheet.comments || '',
      period_start: timesheet.period_start,
      period_end: timesheet.period_end
    });
    setShowForm(true);
  };

  // Handle inline vendor payment status update
  const handleVendorPaymentStatusUpdate = async (timesheetId: string, newStatus: 'Received' | 'Pending' | 'Not Received' | 'Not Settled') => {
    try {
      const updateData: any = { payment_received: newStatus };

      // If marking as received, also set vendor payment date
      if (newStatus === 'Received') {
        updateData.vendor_payment_date = new Date().toISOString().split('T')[0];
      }

      await timesheetsCRUD.update(timesheetId, updateData);

      // Refresh timesheets list
      await refetchTimesheets();

      // Sync payment status to corresponding invoice if it exists
      try {
        const { invoicesService } = await import('../services');
        const invoice = await invoicesService.getByTimesheetId(timesheetId);
        if (invoice) {
          // Map timesheet payment_received to invoice payment_status
          let invoicePaymentStatus: 'Pending' | 'Received' | 'Overdue' | 'Not Settled';
          switch (newStatus) {
            case 'Received':
              invoicePaymentStatus = 'Received';
              break;
            case 'Pending':
              invoicePaymentStatus = 'Pending';
              break;
            case 'Not Received':
              invoicePaymentStatus = 'Overdue';
              break;
            case 'Not Settled':
              invoicePaymentStatus = 'Not Settled';
              break;
            default:
              invoicePaymentStatus = 'Pending';
          }

          await invoicesService.update(invoice.id, {
            payment_status: invoicePaymentStatus
          });
        }
      } catch (syncError) {
        console.warn('Failed to sync payment status to invoice:', syncError);
        // Don't fail the main operation if sync fails
      }
    } catch (error) {
      console.error('Error updating vendor payment status:', error);
      alert('Failed to update vendor payment status. Please try again.');
    }
  };

  // Handle inline consultant paid status update
  const handleConsultantPaidStatusUpdate = async (timesheetId: string, newStatus: 'Paid' | 'Pending') => {
    try {
      const updateData: any = { consultant_paid: newStatus };

      // If marking as paid, also set consultant payment date
      if (newStatus === 'Paid') {
        updateData.consultant_payment_date = new Date().toISOString().split('T')[0];
      }

      await timesheetsCRUD.update(timesheetId, updateData);

      // Refresh timesheets list
      await refetchTimesheets();
    } catch (error) {
      console.error('Error updating consultant paid status:', error);
      alert('Failed to update consultant paid status. Please try again.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Timesheets</h1>
          <p className="text-gray-600">Loading timesheets...</p>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="animate-pulse space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-4 bg-gray-200 rounded w-full"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Timesheets</h1>
          <p className="text-red-600">{error}</p>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
        >
          Retry
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Action Button */}
      <div className="flex justify-end">
        <button
          onClick={() => setShowForm(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center space-x-2 transition-colors"
        >
          <Plus className="h-5 w-5" />
          <span>New Timesheet Entry</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex flex-col space-y-4">
          <div className="flex flex-col md:flex-row space-y-2 md:space-y-0 md:space-x-4">
            {showComplianceCheck ? (
              // Compliance-specific filters
              <>
                {/* Compliance Month-Year Filter */}
                <select
                  value={complianceMonthYearFilter}
                  onChange={(e) => setComplianceMonthYearFilter(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Periods</option>
                  {getUniqueMonthYears().map(monthYear => (
                    <option key={monthYear.value} value={monthYear.value}>
                      {monthYear.label}
                    </option>
                  ))}
                </select>

                {/* Compliance Status Filter */}
                <select
                  value={complianceStatusFilter}
                  onChange={(e) => setComplianceStatusFilter(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Status</option>
                  <option value="compliant">Compliant</option>
                  <option value="non-compliant">Non-Compliant</option>
                </select>
              </>
            ) : (
              // Regular timesheet filters
              <>
                {/* Search Bar */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
                  <input
                    type="text"
                    placeholder="Search consultants, comments, location..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent min-w-[250px]"
                  />
                </div>

                {/* Vendor Payment Filter */}
                <select
                  value={paymentReceivedFilter}
                  onChange={(e) => setPaymentReceivedFilter(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">Vendor Payment</option>
                  <option value="Received">Received</option>
                  <option value="Pending">Pending</option>
                  <option value="Not Received">Not Received</option>
                  <option value="Not Settled">Not Settled</option>
                </select>

                {/* Consultant Payment Filter */}
                <select
                  value={consultantPaymentFilter}
                  onChange={(e) => setConsultantPaymentFilter(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">Consultant Payment</option>
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                </select>

                {/* Month-Year Filter */}
                <select
                  value={monthYearFilter}
                  onChange={(e) => setMonthYearFilter(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Periods</option>
                  {getUniqueMonthYears().map(monthYear => (
                    <option key={monthYear.value} value={monthYear.value}>
                      {monthYear.label}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => {
                setShowPendingTimesheets(!showPendingTimesheets);
                // Reset compliance view when switching to pending
                if (!showPendingTimesheets) {
                  setShowComplianceCheck(false);
                }
              }}
              className={`px-4 py-2 rounded-lg transition-colors text-center whitespace-nowrap ${
                showPendingTimesheets
                  ? 'bg-yellow-700 text-white'
                  : 'bg-yellow-600 text-white hover:bg-yellow-700'
              }`}
            >
              {showPendingTimesheets ? 'Show All Timesheets' : 'View Pending Timesheets (No Invoice)'}
            </button>

            <button
              onClick={handleComplianceCheck}
              className={`px-4 py-2 rounded-lg transition-colors text-center whitespace-nowrap ${
                showComplianceCheck
                  ? 'bg-purple-700 text-white'
                  : 'bg-purple-600 text-white hover:bg-purple-700'
              }`}
            >
              {showComplianceCheck ? 'Show All Timesheets' : 'Timesheet Compliance Check'}
            </button>
          </div>
        </div>
      </div>

      {/* Compliance Information Note */}
      {showComplianceCheck && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <MessageSquare className="h-5 w-5 text-blue-400" />
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-blue-800">
                Frequency-Based Compliance Tracking
              </h3>
              <div className="mt-2 text-sm text-blue-700">
                <p>
                  Each row represents a specific frequency period for a consultant. If a consultant's frequency has changed,
                  you'll see separate entries for each frequency (e.g., Weekly and Monthly). Click on any row to create a
                  new timesheet using that frequency's date calculation rules.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Timesheets Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Consultant Name
                </th>
                {showComplianceCheck ? (
                  <>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Generated Timesheet Count
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Required Count
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Pending Count
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Compliance Status
                    </th>
                  </>
                ) : (
                  <>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Time Period
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Hours Worked
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Work Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Pay Rate
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Total Billed
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Consultant Cost
                    </th>
                    {!isAccountant && (
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Project Profit
                      </th>
                    )}
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Vendor Payment
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Consultant Paid?
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Pending Count
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {showComplianceCheck ? (
                // Compliance view - show consultant compliance data
                filteredComplianceData.map((consultant) => (
                  <tr
                    key={`${consultant.consultant_id}_${consultant.frequency}`}
                    className={`cursor-pointer transition-colors ${
                      !consultant.is_compliant
                        ? 'bg-red-50 hover:bg-red-100'
                        : 'hover:bg-gray-50'
                    }`}
                    onClick={() => {
                      // Open new timesheet form and pre-select this consultant with specific frequency
                      const consultantData = consultants.find(c => c.id === consultant.consultant_id);
                      if (consultantData) {
                        // Pass the row's frequency (not consultant's current frequency) for proper date calculations
                        handleConsultantChange(consultant.consultant_id, consultant.frequency);
                        setShowForm(true);
                      }
                    }}
                    title={`Click to create new ${consultant.frequency.toLowerCase()} timesheet for ${consultant.consultant_name}`}
                  >
                    {/* Consultant Name */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {(() => {
                          const consultantData = consultants.find(c => c.id === consultant.consultant_id);
                          if (consultantData) {
                            return `${consultantData.first_name} ${consultantData.last_name} (${consultantData.company?.name || 'Unknown Company'})`;
                          }
                          return consultant.consultant_name;
                        })()}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          consultant.frequency === 'Weekly' ? 'bg-blue-100 text-blue-800' :
                          consultant.frequency === 'Bi-weekly' ? 'bg-purple-100 text-purple-800' :
                          consultant.frequency === 'Monthly' ? 'bg-green-100 text-green-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {consultant.frequency} Frequency
                        </span>
                        {(() => {
                          const consultantData = consultants.find(c => c.id === consultant.consultant_id);
                          const currentFrequency = consultantData?.frequency;
                          // Show indicator if this is not the consultant's current frequency (historical)
                          if (currentFrequency && currentFrequency !== consultant.frequency) {
                            return (
                              <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-yellow-100 text-yellow-800">
                                Historical
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </div>
                      {consultant.compliance_periods && consultant.compliance_periods.length > 0 && (
                        <div className="text-xs text-gray-500 mt-1">
                          Periods: {consultant.compliance_periods.join(', ')}
                        </div>
                      )}
                    </td>

                    {/* Generated Timesheet Count */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      <span className={`font-medium ${
                        !consultant.is_compliant ? 'text-red-600' : 'text-green-600'
                      }`}>
                        {consultant.timesheet_count}
                      </span>
                    </td>

                    {/* Required Count */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {consultant.required_count}
                    </td>

                    {/* Pending Count */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        Math.max(0, consultant.required_count - consultant.timesheet_count) > 0
                          ? 'bg-yellow-100 text-yellow-800'
                          : 'bg-green-100 text-green-800'
                      }`}>
                        {Math.max(0, consultant.required_count - consultant.timesheet_count)} pending
                      </span>
                    </td>

                    {/* Compliance Status */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        consultant.is_compliant
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {consultant.is_compliant ? 'Compliant' : 'Non-Compliant'}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                // Regular timesheet view
                paginatedTimesheets.map((timesheet) => (
                  <tr
                    key={timesheet.id}
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() => handleViewTimesheet(timesheet)}
                  >
                    {/* Consultant Name */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {(() => {
                          if (timesheet.consultant) {
                            return `${timesheet.consultant.first_name} ${timesheet.consultant.last_name} (${timesheet.consultant.company?.name || 'Unknown Company'})`;
                          }
                          return timesheet.consultant_name || 'N/A';
                        })()}
                      </div>
                    </td>

                    {/* Time Period */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {timesheet.period_start && timesheet.period_end ? (
                        <div>
                          <div>{new Date(timesheet.period_start).toLocaleDateString()}</div>
                          <div className="text-xs text-gray-500">to {new Date(timesheet.period_end).toLocaleDateString()}</div>
                        </div>
                      ) : 'N/A'}
                    </td>

                    {/* Hours Worked */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {timesheet.hours_worked || 0} hours
                    </td>

                    {/* Work Status */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      {timesheet.work_status === 'Absent' ? (
                        <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800">
                          Absent
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">
                          Present
                        </span>
                      )}
                    </td>

                    {/* Pay Rate */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      ${(timesheet.pay_rate_snapshot || 0).toFixed(2)}/hr
                    </td>

                    {/* Total Billed */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      ${(timesheet.total_billed || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>

                    {/* Consultant Cost */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      ${(timesheet.consultant_cost || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>

                    {/* Project Profit */}
                    {!isAccountant && (
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <span className={timesheet.project_profit >= 0 ? 'text-green-600' : 'text-red-600'}>
                          ${(timesheet.project_profit || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </td>
                    )}

                    {/* Payment Received */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(timesheet.payment_received)}`}>
                        {timesheet.payment_received}
                      </span>
                    </td>

                    {/* Consultant Paid? */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        value={timesheet.consultant_paid}
                        onChange={(e) => handleConsultantPaidStatusUpdate(timesheet.id, e.target.value as 'Paid' | 'Pending')}
                        className={`text-xs font-semibold rounded-full border-0 px-2 py-1 focus:ring-2 focus:ring-blue-500 ${getStatusBadge(timesheet.consultant_paid)}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <option value="Paid">Paid</option>
                        <option value="Pending">Pending</option>
                      </select>
                    </td>

                    {/* Pending Count */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      <div className="flex items-center">
                        {(() => {
                          // Use timesheet's frequency_snapshot for frequency-specific pending count
                          const frequency = timesheet.frequency_snapshot || timesheet.consultant?.frequency || 'Weekly';
                          const pendingCount = getPendingCountForConsultantAndFrequency(timesheet.consultant_id, frequency);
                          return (
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              pendingCount > 0
                                ? 'bg-yellow-100 text-yellow-800'
                                : 'bg-green-100 text-green-800'
                            }`}>
                              {pendingCount} pending ({frequency})
                            </span>
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination - only show for regular timesheet view */}
        {!showComplianceCheck && (
          <Pagination
            currentPage={timesheetsCurrentPage}
            totalPages={timesheetsTotalPages}
            onPageChange={setTimesheetsCurrentPage}
            totalItems={timesheetsTotalItems}
            itemsPerPage={timesheetsItemsPerPage}
            className="border-t"
          />
        )}
      </div>

      {/* Timesheet Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">
                  {selectedTimesheet ? 'Edit Timesheet Entry' : 'New Timesheet Entry'}
                </h3>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setSelectedTimesheet(null);
                    resetForm();
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              </div>
            </div>
            
            <form onSubmit={handleFormSubmit} className="p-6 space-y-6">
              {/* Error Display */}
              {formError && (
                <div className="bg-red-50 border border-red-200 rounded-md p-4">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="ml-3">
                      <h3 className="text-sm font-medium text-red-800">Error</h3>
                      <div className="mt-2 text-sm text-red-700">
                        <p>{formError}</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Consultant Selection Section */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Select Consultant</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Name *
                    </label>
                    <select
                      required
                      value={formData.consultant_id}
                      onChange={(e) => handleConsultantChange(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">Select consultant</option>
                      {consultants
                        .filter(consultant => consultant.status === 'Active')
                        .map(consultant => (
                          <option key={consultant.id} value={consultant.id}>
                            {consultant.first_name} {consultant.last_name} ({consultant.company?.name || 'Unknown Company'})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Vendor/Client Name
                    </label>
                    <input
                      type="text"
                      value={formData.vendor_client_name}
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                      placeholder="Select consultant first"
                    />
                  </div>
                </div>
              </div>

              {/* Timesheet Period Section */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Timesheet Period</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Start Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.period_start}
                      min={selectedConsultant?.start_date || undefined}
                      onChange={(e) => handleInputChange('period_start', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      End Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.period_end}
                      min={selectedConsultant?.start_date || undefined}
                      onChange={(e) => handleInputChange('period_end', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {/* Hours & Calculations Section */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Hours & Calculations</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Number of Hours Worked {formData.work_status === 'Working' ? '*' : '(Auto-set to 0)'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required={formData.work_status === 'Working'}
                      disabled={formData.work_status === 'Absent'}
                      value={formData.hours_worked}
                      onChange={createNumericInputHandler(validateHours, (value) => handleInputChange('hours_worked', value))}
                      className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                        formData.work_status === 'Absent' ? 'bg-gray-50 text-gray-500' : ''
                      }`}
                      placeholder="0.0"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Pay Rate (USD/hour)
                    </label>
                    <input
                      type="text"
                      value={
                        formData.work_status === 'Absent'
                          ? '$0.00 (Absent)'
                          : payRate
                            ? `$${payRate.toFixed(2)}`
                            : 'Select consultant first'
                      }
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Rate (USD/hour)
                    </label>
                    <input
                      type="text"
                      value={
                        formData.work_status === 'Absent'
                          ? '$0.00 (Absent)'
                          : selectedConsultant?.consultant_rate
                            ? `$${selectedConsultant.consultant_rate.toFixed(2)}`
                            : 'Select consultant first'
                      }
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Total Billed Amount
                    </label>
                    <input
                      type="text"
                      value={
                        formData.work_status === 'Absent'
                          ? '$0.00 (Absent)'
                          : totalBilled
                            ? `$${totalBilled.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : '$0.00'
                      }
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Cost
                    </label>
                    <input
                      type="text"
                      value={
                        formData.work_status === 'Absent'
                          ? '$0.00 (Absent)'
                          : consultantCost
                            ? `$${consultantCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : '$0.00'
                      }
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Employer Tax
                    </label>
                    <input
                      type="text"
                      value={
                        formData.work_status === 'Absent'
                          ? '$0.00 (Absent)'
                          : employerTax
                            ? `$${employerTax.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : '$0.00'
                      }
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                    />
                  </div>
                  {!isAccountant && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Project Profit
                      </label>
                      <input
                        type="text"
                        value={
                          formData.work_status === 'Absent'
                            ? '$0.00 (Absent)'
                            : projectProfit
                              ? `$${projectProfit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                              : '$0.00'
                        }
                        readOnly
                        className={`w-full px-3 py-2 border border-gray-300 rounded-md font-medium ${
                          formData.work_status === 'Absent'
                            ? 'bg-gray-50 text-gray-600'
                            : projectProfit >= 0
                              ? 'bg-green-50 text-green-700'
                              : 'bg-red-50 text-red-700'
                        }`}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Status Section */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Payment Status</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Paid? *
                    </label>
                    <select
                      required
                      value={formData.consultant_paid}
                      onChange={(e) => setFormData(prev => ({ ...prev, consultant_paid: e.target.value as 'Paid' | 'Pending' }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="Paid">Paid</option>
                      <option value="Pending">Pending</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Payment Date
                      {formData.consultant_paid === 'Paid' && ' *'}
                    </label>
                    <input
                      type="date"
                      required={formData.consultant_paid === 'Paid'}
                      value={formData.consultant_payment_date}
                      onChange={(e) => handleInputChange('consultant_payment_date', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Pay Location *
                    </label>
                    <select
                      required
                      value={formData.pay_location}
                      onChange={(e) => setFormData(prev => ({ ...prev, pay_location: e.target.value as 'India' | 'US' }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="India">India</option>
                      <option value="US">US</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        id="absent-toggle"
                        checked={formData.work_status === 'Absent'}
                        onChange={(e) => {
                          const isAbsent = e.target.checked;
                          setFormData(prev => ({
                            ...prev,
                            work_status: isAbsent ? 'Absent' : 'Working',
                            // Set hours to 0 if absent
                            hours_worked: isAbsent ? '0' : prev.hours_worked
                          }));
                        }}
                        className="h-4 w-4 text-red-600 focus:ring-red-500 border-gray-300 rounded"
                      />
                      <label htmlFor="absent-toggle" className="ml-2 block text-sm font-medium text-gray-700">
                        Mark as Absent
                      </label>
                    </div>
                    {formData.work_status === 'Absent' && (
                      <p className="mt-1 text-xs text-red-600">
                        Hours will be automatically set to 0 when marked as absent
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Comments Section */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Comments</h4>
                <textarea
                  rows={3}
                  value={formData.comments}
                  onChange={(e) => handleInputChange('comments', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Add any comments about this timesheet entry..."
                />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-3 space-y-3 space-y-reverse sm:space-y-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setSelectedTimesheet(null);
                    resetForm();
                  }}
                  className="w-full sm:w-auto px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!isFormValid()}
                  className={`w-full sm:w-auto px-4 py-2 rounded-md transition-colors ${
                    isFormValid()
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
                      : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  }`}
                >
                  {selectedTimesheet ? 'Update Timesheet' : 'Save Timesheet Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Timesheet View Modal */}
      {viewTimesheet && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">Timesheet Details</h3>
                <button
                  onClick={() => {
                    setViewTimesheet(null);
                    setRelatedInvoice(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Basic Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Basic Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Consultant Name</label>
                    <p className="mt-1 text-sm text-gray-900">{viewTimesheet.consultant_name || viewTimesheet.consultant?.name || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Frequency</label>
                    <p className="mt-1 text-sm text-gray-900">{viewTimesheet.frequency_snapshot || viewTimesheet.consultant?.frequency || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Hours Worked</label>
                    <p className="mt-1 text-sm text-gray-900">{viewTimesheet.hours_worked} hours</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Pay Location</label>
                    <p className="mt-1 text-sm text-gray-900">{viewTimesheet.pay_location}</p>
                  </div>
                  {viewTimesheet.period_start && viewTimesheet.period_end && (
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700">Period</label>
                      <p className="mt-1 text-sm text-gray-900">
                        {new Date(viewTimesheet.period_start).toLocaleDateString()} - {new Date(viewTimesheet.period_end).toLocaleDateString()}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Rate Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Rate Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Pay Rate</label>
                    <p className="mt-1 text-sm text-gray-900">${viewTimesheet.pay_rate_snapshot}/hr</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Consultant Rate</label>
                    <p className="mt-1 text-sm text-gray-900">${viewTimesheet.consultant_rate_snapshot}/hr</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Employer Tax</label>
                    <p className="mt-1 text-sm text-gray-900">${viewTimesheet.adp_charges_snapshot}/hr</p>
                  </div>
                </div>
              </div>

              {/* Financial Summary */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Financial Summary</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Total Billed</label>
                    <p className="mt-1 text-sm font-medium text-blue-600">
                      ${viewTimesheet.total_billed?.toFixed(2) || '0.00'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Consultant Cost</label>
                    <p className="mt-1 text-sm font-medium text-yellow-600">
                      ${viewTimesheet.consultant_cost?.toFixed(2) || '0.00'}
                    </p>
                  </div>
                  {!isAccountant && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Project Profit</label>
                      <p className={`mt-1 text-sm font-medium ${
                        (viewTimesheet.project_profit || 0) >= 0 ? 'text-green-600' : 'text-red-600'
                      }`}>
                        ${viewTimesheet.project_profit?.toFixed(2) || '0.00'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Status */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Payment Status</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Payment Received from Vendor</label>
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(viewTimesheet.payment_received)}`}>
                      {viewTimesheet.payment_received}
                    </span>
                    {viewTimesheet.vendor_payment_date && (
                      <p className="mt-1 text-sm text-gray-500">Date: {new Date(viewTimesheet.vendor_payment_date).toLocaleDateString()}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Consultant Paid?</label>
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(viewTimesheet.consultant_paid)}`}>
                      {viewTimesheet.consultant_paid}
                    </span>
                    {viewTimesheet.consultant_payment_date && (
                      <p className="mt-1 text-sm text-gray-500">Date: {new Date(viewTimesheet.consultant_payment_date).toLocaleDateString()}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Not Settled Information */}
              {viewTimesheet.payment_received === 'Not Settled' && relatedInvoice?.comment && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-3">Not Settled Information</h4>
                  <div className="space-y-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Comment:</label>
                      <p className="mt-1 text-sm text-gray-900 whitespace-pre-wrap">{relatedInvoice.comment}</p>
                    </div>
                    {relatedInvoice.not_settled_date && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700">Not Settled Date:</label>
                        <p className="mt-1 text-sm text-gray-900">
                          {new Date(relatedInvoice.not_settled_date).toLocaleDateString()} at {new Date(relatedInvoice.not_settled_date).toLocaleTimeString()}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Comments */}
              {viewTimesheet.comments && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-3">Comments</h4>
                  <p className="mt-1 text-sm text-gray-900 whitespace-pre-line">{viewTimesheet.comments}</p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  onClick={() => {
                    setViewTimesheet(null);
                    setRelatedInvoice(null);
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    openEditForm(viewTimesheet);
                    setViewTimesheet(null);
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                >
                  Edit Timesheet
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}