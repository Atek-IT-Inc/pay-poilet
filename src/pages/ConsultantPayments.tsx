import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Eye, MessageSquare, DollarSign, TrendingUp, Calendar, Search, X, Download } from 'lucide-react';
import { settingsService, type ConsultantPaymentWithDetails, type Consultant, type AdvanceWithDetails, consultantPaymentsService } from '../services';
import { useProjectConsultantPayments, useProjectConsultants, useProjectAdvances, useProjectAwareCRUD } from '../hooks/useProjectAwareData';
import { useProject } from '../context/ProjectContext';
import { toastService } from '../services/toastService';
import { validateHours, validateCurrency, validatePercentage, validateFXRate, createNumericInputHandler } from '../utils/inputValidation';

export default function ConsultantPayments() {
  const [searchParams] = useSearchParams();
  const { currentProject } = useProject();

  // Use project-aware data hooks
  const { data: payouts, isLoading: payoutsLoading, error: payoutsError, refetch: refetchPayouts } = useProjectConsultantPayments();
  const { data: consultants, isLoading: consultantsLoading } = useProjectConsultants();
  const { data: advances, isLoading: advancesLoading } = useProjectAdvances();
  const { remove: deletePayout } = useProjectAwareCRUD<ConsultantPaymentWithDetails>('consultant_payments');

  const loading = payoutsLoading || consultantsLoading || advancesLoading;
  const error = payoutsError;
  const [showForm, setShowForm] = useState(false);
  const [currencyView, setCurrencyView] = useState<'USD' | 'INR'>('USD');
  const [selectedPayout, setSelectedPayout] = useState<ConsultantPaymentWithDetails | null>(null);
  const [formData, setFormData] = useState({
    consultant_id: '',
    period_month: '',
    hours: '',
    pay_rate_usd: '',
    gross_usd: '',
    tax_percentage: '23', // Will be updated from settings
    net_usd: '',
    fx_rate: '',
    gross_inr: '',
    payment_date: '',
    pay_location: 'USA' as 'India' | 'USA',
    status: 'Pending' as const, // Changed from 'Not Paid' to 'Pending' to match database constraint
    comments: ''
  });

  // Consultant search states
  const [consultantSearch, setConsultantSearch] = useState('');
  const [showConsultantDropdown, setShowConsultantDropdown] = useState(false);
  const [selectedConsultant, setSelectedConsultant] = useState<Consultant | null>(null);

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [consultantFilter, setConsultantFilter] = useState('');

  // View modal state
  const [viewPayout, setViewPayout] = useState<ConsultantPaymentWithDetails | null>(null);

  // Form submission state
  const [isSubmitting, setIsSubmitting] = useState(false);

  // PDF generation state
  const [generatingPDF, setGeneratingPDF] = useState<string | null>(null);

  // Form validation function
  const isFormValid = () => {
    return selectedConsultant &&
           formData.gross_usd.trim() !== '' &&
           formData.period_month.trim() !== '';
  };

  // Calculate auto-filled values based on form inputs
  const calculateValues = () => {
    const hours = parseFloat(formData.hours) || 0;
    const payRate = parseFloat(formData.pay_rate_usd) || 0;
    const taxPercentage = parseFloat(formData.tax_percentage) || 0;
    const fxRate = parseFloat(formData.fx_rate) || 0;

    // Auto-calculations
    const grossUsd = hours * payRate;
    const netUsd = grossUsd - (grossUsd * taxPercentage / 100);

    // Only calculate INR values for India payments
    const grossInr = formData.pay_location === 'India' ? netUsd * fxRate : 0;

    // Update form data with calculated values
    setFormData(prev => ({
      ...prev,
      gross_usd: grossUsd.toFixed(2),
      net_usd: netUsd.toFixed(2),
      gross_inr: grossInr.toFixed(2)
    }));
  };



  useEffect(() => {
    const loadDefaultTax = async () => {
      try {
        const defaultTax = await loadDefaultConsultantTaxPercentage();
        setFormData(prev => ({ ...prev, tax_percentage: defaultTax }));
      } catch (err) {
        console.error('Error loading default tax percentage:', err);
      }
    };

    loadDefaultTax();
  }, []);

  // Load default consultant tax percentage from settings
  const loadDefaultConsultantTaxPercentage = async (): Promise<string> => {
    try {
      const defaultTax = await settingsService.getValue('consultant_tax_percentage');
      return defaultTax || '23';
    } catch (error) {
      console.error('Error loading default consultant tax percentage:', error);
      return '23';
    }
  };

  // Recalculate values when form data changes
  useEffect(() => {
    calculateValues();
  }, [formData.hours, formData.pay_rate_usd, formData.tax_percentage, formData.fx_rate, formData.pay_location]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showConsultantDropdown) {
        const target = event.target as Element;
        // Check if the click is outside the dropdown container and input field
        const dropdownContainer = document.querySelector('.consultant-dropdown-container');
        if (dropdownContainer && !dropdownContainer.contains(target)) {
          setShowConsultantDropdown(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showConsultantDropdown]);

  // Debounced search effect
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      // The search filtering is handled in getFilteredPayouts()
      // This effect is just for debouncing, actual filtering happens in render
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchTerm]);

  // Helper function to get consultant display name
  const getConsultantDisplayName = (consultant: Consultant) => {
    const fullName = `${consultant.first_name || ''} ${consultant.last_name || ''}`.trim();
    // Note: For payments page, we need to get company info separately since Consultant type doesn't include company
    return fullName;
  };

  // Filter consultants based on search term
  const getFilteredConsultants = () => {
    if (!consultantSearch.trim()) return consultants;
    return consultants.filter(consultant =>
      getConsultantDisplayName(consultant).toLowerCase().includes(consultantSearch.toLowerCase())
    );
  };

  // Handle consultant selection
  const handleConsultantSelect = (consultant: Consultant) => {
    setSelectedConsultant(consultant);
    setConsultantSearch(getConsultantDisplayName(consultant));
    setFormData(prev => ({
      ...prev,
      consultant_id: consultant.id,
      pay_rate_usd: consultant.pay_rate.toString() // Auto-populate pay rate
    }));
    setShowConsultantDropdown(false);
  };

  // Filter payouts based on search and filter criteria
  const getFilteredPayouts = () => {
    return payouts.filter(payout => {
      // Search by consultant name
      if (searchTerm) {
        const consultantName = payout.consultant_name || payout.consultant?.name || '';
        if (!consultantName.toLowerCase().includes(searchTerm.toLowerCase())) {
          return false;
        }
      }

      // Filter by period
      if (periodFilter && payout.period_month !== periodFilter) {
        return false;
      }

      // Filter by status
      if (statusFilter && payout.status !== statusFilter) {
        return false;
      }

      // Filter by consultant
      if (consultantFilter) {
        const consultantName = payout.consultant_name || payout.consultant?.name || '';
        if (consultantName !== consultantFilter) {
          return false;
        }
      }

      // Currency/Location filter
      const matchesCurrency = currencyView === 'USD' ?
        payout.pay_location === 'USA' :
        payout.pay_location === 'India';

      return matchesCurrency;
    });
  };

  // Format period from "YYYY-MM" to "Month YYYY"
  const formatPeriod = (period: string) => {
    if (!period) return '';
    try {
      return new Date(period + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    } catch {
      return period;
    }
  };

  // Get unique periods for filter dropdown
  const getUniquePeriods = () => {
    const periods = payouts.map(payout => payout.period_month).filter(Boolean);
    return [...new Set(periods)].sort().reverse();
  };

  // Get unique consultants for filter dropdown
  const getUniqueConsultants = () => {
    const consultantNames = payouts.map(payout => payout.consultant_name || payout.consultant?.name).filter(Boolean);
    return [...new Set(consultantNames)].sort();
  };

  // CSV Export function
  const exportToCSV = () => {
    const filteredData = getFilteredPayouts();
    const csvHeaders = ['Consultant Name', 'Period', 'Hours', 'Pay Rate USD', 'Gross USD', 'Tax %', 'Net USD', 'FX Rate', 'Gross INR', 'Net INR', 'Payment Date', 'Location', 'Status', 'Comments'];

    const csvData = filteredData.map(payout => [
      payout.consultant_name || payout.consultant?.name || '',
      payout.period_month || '',
      payout.hours || '',
      payout.pay_rate_usd || '',
      payout.gross_usd || '',
      payout.tax_percentage || '',
      payout.net_usd || '',
      payout.fx_rate || '',
      payout.gross_inr || '',
      payout.net_inr || '',
      payout.payment_date || '',
      payout.pay_location || '',
      payout.status || '',
      payout.comments || ''
    ]);

    const csvContent = [
      csvHeaders.join(','),
      ...csvData.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `consultant_payments_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Mark payment as paid
  const handleMarkAsPaid = async (payoutId: string) => {
    try {
      const today = new Date().toISOString().split('T')[0];
      // Use the proper service that includes PDF regeneration
      await consultantPaymentsService.update(payoutId, {
        status: 'Paid',
        payment_date: today
      });

      // Refresh payouts list
      await refetchPayouts();

      // Show success toast notification
      toastService.success('Payment marked as paid successfully!');
    } catch (error) {
      console.error('Error marking payment as paid:', error);
      toastService.error('Failed to mark payment as paid. Please try again.');
    }
  };

  // Handle inline status update - includes PDF regeneration
  const handleStatusUpdate = async (payoutId: string, newStatus: 'Paid' | 'Pending') => {
    try {
      const updateData: any = { status: newStatus };

      // If marking as paid, also set payment date
      if (newStatus === 'Paid') {
        updateData.payment_date = new Date().toISOString().split('T')[0];
      }

      // Use service method to include PDF regeneration for status changes
      const { consultantPaymentsService } = await import('../services/dataServices');
      await consultantPaymentsService.update(payoutId, updateData);

      await refetchPayouts();

      const statusLabel = newStatus === 'Pending' ? 'not paid' : newStatus.toLowerCase();
      toastService.success(`Payment marked as ${statusLabel} and PDF regenerated`);
    } catch (error) {
      console.error('Error updating status:', error);
      toastService.error('Failed to update status. Please try again.');
    }
  };

  // Handle view payouts - opens the payment details modal
  const handleViewPayouts = (payout: ConsultantPaymentWithDetails) => {
    setViewPayout(payout);
  };

  // Handle generate PDF for payment - check for existing PDF first
  const handleGeneratePDF = async (payout: ConsultantPaymentWithDetails) => {
    try {
      setGeneratingPDF(payout.id);

      // First, try to download existing PDF
      const { PDFStorageService } = await import('../services/pdfStorageService');
      const existingPDFResult = await PDFStorageService.downloadExistingPDF('consultant_payment', payout.id);

      if (existingPDFResult.success && existingPDFResult.downloadUrl && existingPDFResult.filename) {
        // PDF exists, download it directly
        PDFStorageService.triggerDownload(existingPDFResult.downloadUrl, existingPDFResult.filename);
        toastService.success('PDF Downloaded', 'Payment details PDF has been downloaded successfully!');
        return;
      }

      // No existing PDF found, generate a new one
      console.log('No existing PDF found, generating new one...');
      const { UnifiedPDFService } = await import('../services/unifiedPDFService');

      const result = await UnifiedPDFService.generateConsultantPaymentPDFClient(payout, payout.consultant_name, currentProject?.logo_url, currentProject?.id);

      if (result.success) {
        toastService.success('PDF Generated', 'Payment details PDF has been generated and downloaded successfully!');
      } else {
        console.error('PDF generation error:', result.error);
        toastService.error('PDF Generation Failed', `Failed to generate PDF: ${result.error}`);
      }
    } catch (error) {
      console.error('Error handling PDF:', error);
      toastService.error('PDF Error', 'Failed to process PDF. Please try again.');
    } finally {
      setGeneratingPDF(null);
    }
  };





  // Handle form field changes
  const handleFormChange = (field: string, value: string) => {
    setFormData(prev => {
      const newData = { ...prev, [field]: value };

      // When pay_location changes to USA, set fx_rate to 1
      if (field === 'pay_location' && value === 'USA') {
        newData.fx_rate = '1';
      }

      return newData;
    });
  };

  // Handle form submission
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent double submission
    if (isSubmitting) return;

    setIsSubmitting(true);

    // Show saving toast notification
    toastService.info('Saving...', 'Processing payment data and generating PDF...');

    try {
      // Validate required fields
      if (!formData.consultant_id || formData.consultant_id.trim() === '') {
        alert('Please select a consultant');
        return;
      }
      if (!formData.period_month) {
        alert('Please select a period month');
        return;
      }
      if (!formData.hours || parseFloat(formData.hours) <= 0) {
        alert('Please enter valid number of hours');
        return;
      }
      if (!formData.pay_rate_usd || parseFloat(formData.pay_rate_usd) <= 0) {
        alert('Please enter a valid pay rate');
        return;
      }
      // FX rate is only required for India payments
      if (formData.pay_location === 'India' && (!formData.fx_rate || parseFloat(formData.fx_rate) <= 0)) {
        alert('Please enter a valid FX rate for India payments');
        return;
      }

      const paymentData = {
        consultant_id: formData.consultant_id,
        period_month: formData.period_month,
        hours: parseFloat(formData.hours),
        pay_rate_usd: parseFloat(formData.pay_rate_usd),
        gross_usd: parseFloat(formData.gross_usd),
        tax_percentage: parseFloat(formData.tax_percentage),
        net_usd: parseFloat(formData.net_usd),
        // For USA payments, set fx_rate to 1; for India payments, use the actual value
        fx_rate: formData.pay_location === 'USA' ? 1 : parseFloat(formData.fx_rate),
        // gross_inr is a generated column, so we don't send it
        payment_date: formData.payment_date || undefined,
        pay_location: formData.pay_location,
        status: formData.status,
        comments: formData.comments || undefined,
        project_id: currentProject?.id || ''
      };

      console.log('Submitting payment data:', paymentData);
      console.log('Form data before submission:', formData);

      if (selectedPayout) {
        // Use the proper service that includes PDF regeneration
        await consultantPaymentsService.update(selectedPayout.id, paymentData);
      } else {
        // Use the proper service that includes PDF generation
        await consultantPaymentsService.create(paymentData);
      }

      // Refresh payouts list
      await refetchPayouts();

      // Reset form and close modal
      await resetForm();
      setShowForm(false);
      setSelectedPayout(null);

      // Show success notification
      toastService.success(
        'Payment Saved Successfully!',
        selectedPayout ? 'Payment details updated and PDF regenerated.' : 'Payment created and PDF generated.'
      );

    } catch (error) {
      console.error('Error saving payment:', error);

      // Provide more detailed error information
      let errorMessage = 'Failed to save payment. ';
      if (error instanceof Error) {
        errorMessage += error.message;
      } else {
        errorMessage += 'Please try again.';
      }

      toastService.error('Save Failed', errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Reset form to initial state
  const resetForm = async () => {
    const defaultTax = await loadDefaultConsultantTaxPercentage();
    setFormData({
      consultant_id: '',
      period_month: '',
      hours: '',
      pay_rate_usd: '',
      gross_usd: '',
      tax_percentage: defaultTax,
      net_usd: '',
      fx_rate: '',
      gross_inr: '',
      payment_date: '',
      pay_location: 'USA' as 'India' | 'USA',
      status: 'Pending' as const, // Database constraint only allows 'Paid' and 'Pending'
      comments: ''
    });
    setSelectedConsultant(null);
    setConsultantSearch('');
  };

  const getStatusBadge = (status: string) => {
    const colors = {
      Paid: 'bg-green-100 text-green-800',
      Pending: 'bg-red-100 text-red-800' // Database uses 'Pending' but UI shows 'Not Paid'
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  // Helper function to display status labels in UI
  const getStatusLabel = (status: string) => {
    return status === 'Pending' ? 'Not Paid' : status;
  };

  // Dynamic dashboard metrics based on filtered data
  const filteredPayouts = getFilteredPayouts();

  // Calculate amounts based on currency view and location
  const getPayoutAmount = (payout: ConsultantPaymentWithDetails) => {
    if (currencyView === 'USD') {
      return Number(payout.gross_usd) || 0;
    } else {
      // For INR view, use USD for USA-located payments, INR for others
      return payout.pay_location === 'USA' ?
        Number(payout.gross_usd) || 0 :
        Number(payout.gross_inr) || 0;
    }
  };

  const totalPaid = filteredPayouts
    .filter(payout => payout.status === 'Paid')
    .reduce((sum, payout) => sum + getPayoutAmount(payout), 0);

  const totalPending = filteredPayouts
    .filter(payout => payout.status === 'Pending') // Changed from 'Not Paid' to 'Pending'
    .reduce((sum, payout) => sum + getPayoutAmount(payout), 0);

  const totalAmount = totalPaid + totalPending; // Total Amount = Paid + Pending
  const paidCount = filteredPayouts.filter(payout => payout.status === 'Paid').length;
  const pendingCount = filteredPayouts.filter(payout => payout.status === 'Pending').length;

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Consultant Payments</h1>
          <p className="text-gray-600">Loading payments...</p>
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
          <h1 className="text-3xl font-bold text-gray-900">Consultant Payments</h1>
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
  }

  return (
    <div className="space-y-6">
      {/* Action Button */}
      <div className="flex justify-end">
        <button
          onClick={async () => {
            const defaultTax = await loadDefaultConsultantTaxPercentage();
            setFormData(prev => ({ ...prev, tax_percentage: defaultTax }));
            setShowForm(true);
          }}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center space-x-2 transition-colors"
        >
          <Plus className="h-5 w-5" />
          <span>New Payout</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-purple-100 rounded-lg">
              <TrendingUp className="h-6 w-6 text-purple-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Amount ({currencyView})</p>
              <p className="text-2xl font-bold text-purple-600">
                {currencyView === 'USD' ? '$' : (currencyView === 'INR' ? '₹' : '$')}{totalAmount.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500">Paid + Pending</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-green-100 rounded-lg">
              <DollarSign className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Paid ({currencyView})</p>
              <p className="text-2xl font-bold text-green-600">
                {currencyView === 'USD' ? '$' : (currencyView === 'INR' ? '₹' : '$')}{totalPaid.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500">{paidCount} payments completed</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-yellow-100 rounded-lg">
              <Calendar className="h-6 w-6 text-yellow-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Not Paid ({currencyView})</p>
              <p className="text-2xl font-bold text-yellow-600">
                {currencyView === 'USD' ? '$' : (currencyView === 'INR' ? '₹' : '$')}{totalPending.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500">{pendingCount} awaiting payment</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0 md:space-x-4">
          <div className="flex flex-col md:flex-row space-y-2 md:space-y-0 md:space-x-4">
            {/* Search Bar */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
              <input
                type="text"
                placeholder="Search by consultant name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent min-w-[250px]"
              />
            </div>

            {/* Consultant Filter */}
            <select
              value={consultantFilter}
              onChange={(e) => setConsultantFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Consultants</option>
              {getUniqueConsultants().map(consultant => (
                <option key={consultant} value={consultant}>{consultant}</option>
              ))}
            </select>

            {/* Period Filter */}
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Periods</option>
              {getUniquePeriods().map(period => (
                <option key={period} value={period}>{formatPeriod(period)}</option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Not Paid</option>
            </select>
          </div>

          <div className="flex items-center space-x-4">
            {/* Clear Filters */}
            {(searchTerm || consultantFilter || periodFilter || statusFilter) && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setConsultantFilter('');
                  setPeriodFilter('');
                  setStatusFilter('');
                }}
                className="text-sm text-gray-600 hover:text-gray-800 underline"
              >
                Clear Filters
              </button>
            )}

            {/* CSV Export Button */}
            <button
              onClick={exportToCSV}
              className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 flex items-center space-x-2 transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Currency Toggle */}
      <div className="bg-white rounded-lg shadow p-4 mb-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-medium text-gray-900">Currency View</h3>
          <div className="flex bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setCurrencyView('USD')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                currencyView === 'USD'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              USD
            </button>
            <button
              onClick={() => setCurrencyView('INR')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                currencyView === 'INR'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              INR
            </button>
          </div>
        </div>
      </div>

      {/* Payouts Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Consultant
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Period
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Amount ({currencyView})
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Location
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredPayouts.map((payout) => (
                <tr key={payout.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{payout.consultant_name || payout.consultant?.name || 'N/A'}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {payout.period_month ? new Date(payout.period_month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'N/A'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {currencyView === 'USD' ? (
                        `$${(payout.gross_usd || 0).toLocaleString()}`
                      ) : (
                        // For INR view, only show INR for India-located payments, USD for USA-located
                        payout.pay_location === 'USA' ?
                          `$${(payout.gross_usd || 0).toLocaleString()}` :
                          `₹${(payout.gross_inr || 0).toLocaleString()}`
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {payout.payment_date ? new Date(payout.payment_date).toLocaleDateString() : 'N/A'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {payout.pay_location === 'India' ? 'IND' : payout.pay_location === 'USA' ? 'USA' : payout.pay_location}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <select
                      value={payout.status}
                      onChange={(e) => {
                        e.stopPropagation();
                        handleStatusUpdate(payout.id, e.target.value as 'Paid' | 'Pending');
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className={`text-xs font-semibold rounded-full border-0 px-2 py-1 focus:ring-2 focus:ring-blue-500 ${getStatusBadge(payout.status)}`}
                    >
                      <option value="Paid">Paid</option>
                      <option value="Pending">Not Paid</option>
                    </select>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handleViewPayouts(payout)}
                        className="text-blue-600 hover:text-blue-900 text-xs px-2 py-1 border border-blue-300 rounded hover:bg-blue-50 transition-colors"
                        title="View Payment Details"
                      >
                        View Payouts
                      </button>
                      <button
                        onClick={() => handleGeneratePDF(payout)}
                        disabled={generatingPDF === payout.id}
                        className={`text-xs px-2 py-1 border rounded transition-colors ${
                          generatingPDF === payout.id
                            ? 'text-gray-400 border-gray-300 cursor-not-allowed'
                            : 'text-green-600 hover:text-green-900 border-green-300 hover:bg-green-50'
                        }`}
                        title="Generate PDF"
                      >
                        {generatingPDF === payout.id ? 'Generating...' : 'Generate PDF'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredPayouts.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-gray-500">
                    {payouts.length === 0 ? 'No payments found' : 'No payments match the current filters'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Payment Modal */}
      {viewPayout && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">Payment Details</h3>
                <button
                  onClick={() => setViewPayout(null)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Consultant Info */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Consultant Information</h4>
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-sm font-medium text-gray-600">Name:</span>
                      <p className="text-sm text-gray-900">{viewPayout.consultant_name || 'N/A'}</p>
                    </div>
                    <div>
                      <span className="text-sm font-medium text-gray-600">Period:</span>
                      <p className="text-sm text-gray-900">{viewPayout.period_month || 'N/A'}</p>
                    </div>
                    <div>
                      <span className="text-sm font-medium text-gray-600">Pay Rate (USD):</span>
                      <p className="text-sm text-gray-900">${(viewPayout.pay_rate_usd || 0).toLocaleString()}/hour</p>
                    </div>
                    <div>
                      <span className="text-sm font-medium text-gray-600">Number of Hours:</span>
                      <p className="text-sm text-gray-900">{viewPayout.hours || 'N/A'} hours</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Amounts */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Payment Breakdown</h4>
                <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                  <div className="flex justify-between">
                    <span className="text-sm font-medium text-gray-600">Gross Amount (USD):</span>
                    <span className="text-sm text-gray-900">${(viewPayout.gross_usd || 0).toLocaleString()}</span>
                  </div>
                  {/* FX Rate and Gross Amount (INR) - only show when pay_location is India */}
                  {viewPayout.pay_location === 'India' && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-sm font-medium text-gray-600">FX Rate:</span>
                        <span className="text-sm text-gray-900">₹{viewPayout.fx_rate || 0}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm font-medium text-gray-600">Gross Amount (INR):</span>
                        <span className="text-sm text-gray-900">₹{(viewPayout.gross_inr || 0).toLocaleString()}</span>
                      </div>
                    </>
                  )}
                  {/* Tax, Advance Deduction, and Net Amount (INR) - only show when pay_location is India */}
                  {viewPayout.pay_location === 'India' && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-sm font-medium text-gray-600">Tax ({viewPayout.tax_percentage || 0}%):</span>
                        <span className="text-sm text-gray-900">₹{(((viewPayout.gross_inr || 0) * (viewPayout.tax_percentage || 0)) / 100).toLocaleString()}</span>
                      </div>
                      {(viewPayout.advance_deduction || 0) > 0 && (
                        <div className="flex justify-between">
                          <span className="text-sm font-medium text-gray-600">Advance Deduction:</span>
                          <span className="text-sm text-orange-600">-₹{(viewPayout.advance_deduction || 0).toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t pt-2">
                        <span className="text-sm font-bold text-gray-900">Net Amount (INR):</span>
                        <span className="text-sm font-bold text-green-600">₹{(viewPayout.net_inr || 0).toLocaleString()}</span>
                      </div>
                    </>
                  )}
                  {/* For USA payments, show Net Amount in USD */}
                  {viewPayout.pay_location === 'USA' && (
                    <div className="flex justify-between border-t pt-2">
                      <span className="text-sm font-bold text-gray-900">Net Amount (USD):</span>
                      <span className="text-sm font-bold text-green-600">${(viewPayout.net_usd || 0).toLocaleString()}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Status */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Payment Status</h4>
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-sm font-medium text-gray-600">Status:</span>
                      <p className="text-sm">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(viewPayout.status)}`}>
                          {getStatusLabel(viewPayout.status)}
                        </span>
                      </p>
                    </div>
                    <div>
                      <span className="text-sm font-medium text-gray-600">Pay Location:</span>
                      <p className="text-sm text-gray-900">{viewPayout.pay_location || 'N/A'}</p>
                    </div>
                    {viewPayout.payment_date && (
                      <div>
                        <span className="text-sm font-medium text-gray-600">Payment Date:</span>
                        <p className="text-sm text-gray-900">{viewPayout.payment_date}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Comments */}
              {viewPayout.comments && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-3">Comments</h4>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-900">{viewPayout.comments}</p>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setViewPayout(null)}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Close
                </button>
                {viewPayout.status === 'Pending' && ( // Changed from 'Not Paid' to 'Pending'
                  <button
                    onClick={() => {
                      handleMarkAsPaid(viewPayout.id);
                      setViewPayout(null);
                    }}
                    className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
                  >
                    Mark as Paid
                  </button>
                )}
                {viewPayout.status === 'Paid' && (
                  <button
                    onClick={() => handleGeneratePDF(viewPayout)}
                    disabled={generatingPDF === viewPayout.id}
                    className={`px-4 py-2 rounded-md transition-colors flex items-center space-x-2 ${
                      generatingPDF === viewPayout.id
                        ? 'bg-gray-400 cursor-not-allowed'
                        : 'bg-green-600 hover:bg-green-700'
                    } text-white`}
                  >
                    <Download className="h-4 w-4" />
                    <span>{generatingPDF === viewPayout.id ? 'Generating...' : 'Generate PDF'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payout Form Modal */}
      {(showForm || selectedPayout) && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">
                  {selectedPayout ? 'Edit Payout' : 'New Payout'}
                </h3>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setSelectedPayout(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              </div>
            </div>
            
            <form onSubmit={handleFormSubmit} className="p-6 space-y-6">
              {/* Basic Info */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Payout Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="relative consultant-dropdown-container">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Name *
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={consultantSearch}
                        onChange={(e) => {
                          setConsultantSearch(e.target.value);
                          setShowConsultantDropdown(true);
                        }}
                        onFocus={() => setShowConsultantDropdown(true)}
                        placeholder="Search consultant..."
                        className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        required
                      />
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                        {selectedConsultant ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedConsultant(null);
                              setConsultantSearch('');
                              setFormData(prev => ({ ...prev, consultant_id: '', pay_rate_usd: '' }));
                            }}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        ) : (
                          <Search className="h-4 w-4 text-gray-400" />
                        )}
                      </div>
                    </div>
                    {showConsultantDropdown && (
                      <div
                        className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {getFilteredConsultants().length > 0 ? (
                          getFilteredConsultants().map((consultant) => (
                            <button
                              key={consultant.id}
                              type="button"
                              onClick={() => handleConsultantSelect(consultant)}
                              className="w-full px-4 py-2 text-left hover:bg-gray-50 focus:bg-gray-50 focus:outline-none border-b border-gray-100 last:border-b-0"
                            >
                              <div className="font-medium text-gray-900">{getConsultantDisplayName(consultant)}</div>
                              <div className="text-sm text-gray-500">{consultant.email}</div>
                            </button>
                          ))
                        ) : (
                          <div className="px-4 py-2 text-gray-500">No consultants found</div>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Payout Period *
                    </label>
                    <input
                      type="month"
                      value={formData.period_month}
                      onChange={(e) => handleFormChange('period_month', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Work Details */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Work Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Number of Hours *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formData.hours}
                      onChange={createNumericInputHandler(validateHours, (value) => handleFormChange('hours', value))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="40.0"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Pay Rate (USD) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formData.pay_rate_usd}
                      onChange={createNumericInputHandler(validateCurrency, (value) => handleFormChange('pay_rate_usd', value))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="50.00"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Gross USD (Auto-calculated)
                    </label>
                    <input
                      type="text"
                      value={formData.gross_usd}
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Tax % *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formData.tax_percentage}
                      onChange={createNumericInputHandler(validatePercentage, (value) => handleFormChange('tax_percentage', value))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="23.0"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Net USD (Auto-calculated)
                    </label>
                    <input
                      type="text"
                      value={formData.net_usd}
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                    />
                  </div>
                  {/* FX Rate and Gross INR fields - only show when pay_location is India */}
                  {formData.pay_location === 'India' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          FX Rate (USD to INR) *
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={formData.fx_rate}
                          onChange={createNumericInputHandler(validateFXRate, (value) => handleFormChange('fx_rate', value))}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          placeholder="83.25"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Gross INR (Auto-calculated)
                        </label>
                        <input
                          type="text"
                          value={formData.gross_inr}
                          readOnly
                          className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Payment Details */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Payment Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Payment Date
                    </label>
                    <input
                      type="date"
                      value={formData.payment_date}
                      onChange={(e) => handleFormChange('payment_date', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Place *
                    </label>
                    <select
                      value={formData.pay_location}
                      onChange={(e) => handleFormChange('pay_location', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    >
                      <option value="India">India</option>
                      <option value="USA">USA</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status *
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) => handleFormChange('status', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    >
                      <option value="Paid">Paid</option>
                      <option value="Pending">Not Paid</option>
                    </select>
                  </div>

                </div>
              </div>

              {/* Comments */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Comments
                </label>
                <textarea
                  rows={3}
                  value={formData.comments}
                  onChange={(e) => handleFormChange('comments', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Add any additional notes..."
                />
              </div>

              {/* Calculation Summary */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h5 className="text-sm font-medium text-blue-800 mb-2">Calculation Summary</h5>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-blue-700">Hours × Pay Rate:</span>
                    <span className="font-medium">{formData.hours || '0'} × ${formData.pay_rate_usd || '0'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-blue-700">Gross USD:</span>
                    <span className="font-medium">${parseFloat(formData.gross_usd || '0').toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-blue-700">Tax ({formData.tax_percentage}%):</span>
                    <span className="font-medium">-${((parseFloat(formData.gross_usd || '0') * parseFloat(formData.tax_percentage || '0')) / 100).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-blue-700">Net USD:</span>
                    <span className="font-medium">${parseFloat(formData.net_usd || '0').toLocaleString()}</span>
                  </div>
                  {/* FX Rate and Gross INR - only show when pay_location is India */}
                  {formData.pay_location === 'India' && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-blue-700">FX Rate:</span>
                        <span className="font-medium">₹{parseFloat(formData.fx_rate || '0').toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between border-t border-blue-300 pt-1 mt-2">
                        <span className="text-blue-800 font-medium">Gross INR:</span>
                        <span className="font-bold text-blue-800">₹{parseFloat(formData.gross_inr || '0').toLocaleString()}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-3 space-y-3 space-y-reverse sm:space-y-0">
                <button
                  type="button"
                  onClick={async () => {
                    await resetForm();
                    setShowForm(false);
                    setSelectedPayout(null);
                  }}
                  className="w-full sm:w-auto px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`w-full sm:w-auto px-4 py-2 rounded-md transition-colors ${
                    isFormValid() && !isSubmitting
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
                      : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  }`}
                  disabled={!isFormValid() || isSubmitting}
                >
                  {isSubmitting
                    ? 'Saving...'
                    : selectedPayout
                      ? 'Update Payout'
                      : 'Save Payout'
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}