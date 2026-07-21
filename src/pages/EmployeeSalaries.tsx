import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Eye, FileText, MessageSquare, Banknote, Calendar, Users, X, Download } from 'lucide-react';
import { settingsService, type EmployeeSalaryWithDetails, type Employee, employeeSalariesService } from '../services';
import { useProjectEmployeeSalaries, useProjectEmployees, useProjectAwareCRUD } from '../hooks/useProjectAwareData';
import { useProject } from '../context/ProjectContext';
import { toastService } from '../services/toastService';
import { userLimitService } from '../services/userLimitService';
import { validateCurrency, validatePercentage, validateFXRate, createNumericInputHandler } from '../utils/inputValidation';

export default function EmployeeSalaries() {
  const [searchParams] = useSearchParams();
  const { currentProject } = useProject();

  // Use project-aware data hooks
  const { data: salaries, isLoading: salariesLoading, error: salariesError, refetch: refetchSalaries } = useProjectEmployeeSalaries();
  const { data: employees, isLoading: employeesLoading } = useProjectEmployees();
  const { remove: deleteSalary } = useProjectAwareCRUD<EmployeeSalaryWithDetails>('employee_salaries');

  const loading = salariesLoading || employeesLoading;
  const error = salariesError;
  const [showForm, setShowForm] = useState(false);
  const [currencyView, setCurrencyView] = useState<'USD' | 'INR'>('USD');
  const [selectedSalary, setSelectedSalary] = useState<EmployeeSalaryWithDetails | null>(null);
  const [viewSalary, setViewSalary] = useState<EmployeeSalaryWithDetails | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // PDF generation state
  const [generatingPDF, setGeneratingPDF] = useState<string | null>(null);

  // Form validation function
  const isFormValid = () => {
    const basicFieldsValid = formData.employee_name.trim() !== '' &&
                            formData.month.trim() !== '' &&
                            formData.gross_usd.trim() !== '';

    // For India location, also require FX rate
    if (formData.place === 'India') {
      return basicFieldsValid && formData.fx_rate.trim() !== '';
    }

    return basicFieldsValid;
  };

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [employeeFilter, setEmployeeFilter] = useState('');

  const [formData, setFormData] = useState({
    employee_name: '',
    month: '',
    gross_usd: '',
    tax_percentage: '',
    net_usd: '',
    fx_rate: '',
    gross_inr: '',
    payment_date: '',
    place: 'USA' as const,
    status: 'Received' as const,
    comments: ''
  });

  // Remove the old useEffect since we're using project-aware hooks

  // Load default tax percentage from settings
  const loadDefaultTaxPercentage = async (): Promise<string> => {
    try {
      const defaultTax = await settingsService.getValue('employee_tax_percentage');
      return defaultTax || '';
    } catch (error) {
      console.error('Error loading default tax percentage:', error);
      return '';
    }
  };

  const getStatusBadge = (status: string) => {
    const colors = {
      Paid: 'bg-green-100 text-green-800',
      Received: 'bg-blue-100 text-blue-800'
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  // Handle inline status update - includes PDF regeneration
  const handleStatusUpdate = async (salaryId: string, newStatus: 'Paid' | 'Received') => {
    try {
      // Prepare update data
      const updateData: any = { status: newStatus };

      // Auto-populate payment date when status changes to 'Paid'
      if (newStatus === 'Paid') {
        const currentSalary = salaries.find(s => s.id === salaryId);
        if (currentSalary && !currentSalary.payment_date) {
          updateData.payment_date = new Date().toISOString().split('T')[0];
        }
      }

      // Use service method to include PDF regeneration for status changes
      const { employeeSalariesService } = await import('../services/employeeServices');
      await employeeSalariesService.update(salaryId, updateData);

      await refetchSalaries();
      toastService.success(`Salary marked as ${newStatus.toLowerCase()} and PDF regenerated`);
    } catch (error) {
      console.error('Error updating status:', error);
      toastService.error('Failed to update status');
    }
  };

  // Calculate Net USD based on Gross USD and Tax %
  const calculateNetUSD = (grossUSD: number, taxPercentage: number) => {
    // If no tax percentage provided, return gross amount as net amount
    if (!taxPercentage || taxPercentage === 0) {
      return grossUSD;
    }
    const taxAmount = (grossUSD * taxPercentage) / 100;
    return grossUSD - taxAmount;
  };

  // Calculate Gross INR based on Net USD and FX Rate
  const calculateGrossINR = (netUSD: number, fxRate: number) => {
    return netUSD * fxRate;
  };

  // Handle form field changes with auto-calculations
  const handleFormChange = (field: string, value: string) => {
    const newFormData = { ...formData, [field]: value };

    // Auto-populate payment date when status changes to 'Paid'
    if (field === 'status' && value === 'Paid' && !newFormData.payment_date) {
      newFormData.payment_date = new Date().toISOString().split('T')[0];
    }

    // Clear FX rate and Gross INR when location changes to USA
    if (field === 'place' && value === 'USA') {
      newFormData.fx_rate = '';
      newFormData.gross_inr = '';
    }

    // Auto-calculate dependent fields
    if (field === 'gross_usd' || field === 'tax_percentage') {
      const grossUSD = parseFloat(newFormData.gross_usd) || 0;
      const taxPercentage = parseFloat(newFormData.tax_percentage) || 0;
      const netUSD = calculateNetUSD(grossUSD, taxPercentage);
      newFormData.net_usd = netUSD.toFixed(2);

      // Also recalculate Gross INR if FX rate is available and location is India
      if (newFormData.place === 'India') {
        const fxRate = parseFloat(newFormData.fx_rate) || 0;
        if (fxRate > 0) {
          const grossINR = calculateGrossINR(netUSD, fxRate);
          newFormData.gross_inr = grossINR.toFixed(2);
        }
      }
    }

    if ((field === 'fx_rate' || field === 'net_usd') && newFormData.place === 'India') {
      const netUSD = parseFloat(newFormData.net_usd) || 0;
      const fxRate = parseFloat(newFormData.fx_rate) || 0;
      if (netUSD > 0 && fxRate > 0) {
        const grossINR = calculateGrossINR(netUSD, fxRate);
        newFormData.gross_inr = grossINR.toFixed(2);
      }
    }

    setFormData(newFormData);
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent double submission
    if (isSubmitting) return;

    setIsSubmitting(true);

    // Show saving toast notification
    toastService.info('Saving...', 'Processing salary data and generating PDF...');

    try {
      const salaryData = {
        employee_name: formData.employee_name,
        month: formData.month,
        gross_usd: parseFloat(formData.gross_usd),
        tax_percentage: formData.tax_percentage ? parseFloat(formData.tax_percentage) : 0,
        net_usd: parseFloat(formData.net_usd),
        // Only include FX rate and Gross INR for India location
        fx_rate: formData.place === 'India' ? parseFloat(formData.fx_rate) : 0,
        gross_inr: formData.place === 'India' ? parseFloat(formData.gross_inr) : 0,
        payment_date: formData.payment_date || undefined,
        place: formData.place as 'India' | 'USA',
        status: formData.status as 'Paid' | 'Received',
        comments: formData.comments || undefined,
        project_id: currentProject?.id
      };

      if (selectedSalary) {
        // Use the proper service that includes PDF regeneration
        await employeeSalariesService.update(selectedSalary.id, salaryData);
      } else {
        // Use the proper service that includes PDF generation
        await employeeSalariesService.create(salaryData);
      }

      // Refresh data
      await refetchSalaries();

      // Close form and reset
      setShowForm(false);
      setSelectedSalary(null);
      setFormData({
        employee_name: '',
        month: '',
        gross_usd: '',
        tax_percentage: '',
        net_usd: '',
        fx_rate: '',
        gross_inr: '',
        payment_date: '',
        place: 'USA',
        status: 'Received',
        comments: ''
      });

      // Show success notification
      toastService.success(
        'Salary Saved Successfully!',
        selectedSalary ? 'Salary details updated and PDF regenerated.' : 'Salary created and PDF generated.'
      );

    } catch (err) {
      console.error('Error saving salary:', err);
      const errorMessage = err instanceof Error ? err.message : 'Please try again.';
      toastService.error('Save Failed', errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Populate form when editing
  React.useEffect(() => {
    if (selectedSalary) {
      setFormData({
        employee_name: selectedSalary.employee_name || '',
        month: selectedSalary.month,
        gross_usd: selectedSalary.gross_usd?.toString() || '',
        tax_percentage: selectedSalary.tax_percentage?.toString() || '',
        net_usd: selectedSalary.net_usd?.toString() || '',
        fx_rate: selectedSalary.fx_rate?.toString() || '',
        gross_inr: selectedSalary.gross_inr?.toString() || '',
        payment_date: selectedSalary.payment_date || '',
        place: selectedSalary.place || 'India',
        status: selectedSalary.status || 'Received',
        comments: selectedSalary.comments || ''
      });
    }
  }, [selectedSalary]);

  // Filter salaries based on search and filter criteria
  const getFilteredSalaries = () => {
    return salaries.filter(salary => {
      // Search by employee name
      if (searchTerm) {
        const employeeName = salary.employee_name || '';
        if (!employeeName.toLowerCase().includes(searchTerm.toLowerCase())) {
          return false;
        }
      }

      // Filter by month
      if (monthFilter && salary.month !== monthFilter) {
        return false;
      }

      // Filter by status
      if (statusFilter && salary.status !== statusFilter) {
        return false;
      }

      // Filter by employee
      if (employeeFilter && salary.employee_name !== employeeFilter) {
        return false;
      }

      // Currency/Location filter
      const matchesCurrency = currencyView === 'USD' ?
        salary.place === 'USA' :
        salary.place === 'India';

      return matchesCurrency;
    });
  };

  // Get unique months for filter dropdown
  const getUniqueMonths = () => {
    const months = salaries.map(salary => salary.month).filter(Boolean);
    return [...new Set(months)].sort().reverse();
  };

  // Get unique employee names for filter dropdown
  const getUniqueEmployees = () => {
    const employeeNames = salaries.map(salary => salary.employee_name).filter(Boolean);
    return [...new Set(employeeNames)].sort();
  };

  // CSV Export function
  const exportToCSV = () => {
    const filteredData = getFilteredSalaries();
    const csvHeaders = ['Employee Name', 'Month', 'Gross USD', 'Tax %', 'Net USD', 'FX Rate', 'Gross INR', 'Payment Date', 'Location', 'Status', 'Comments'];

    const csvData = filteredData.map(salary => [
      salary.employee_name || '',
      salary.month || '',
      salary.gross_usd || '',
      salary.tax_percentage || '',
      salary.net_usd || '',
      salary.fx_rate || '',
      salary.gross_inr || '',
      salary.payment_date || '',
      salary.place || '',
      salary.status || '',
      salary.comments || ''
    ]);

    const csvContent = [
      csvHeaders.join(','),
      ...csvData.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `employee_salaries_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Handle view payouts - opens the salary details modal
  const handleViewPayouts = (salary: EmployeeSalaryWithDetails) => {
    setViewSalary(salary);
  };

  // Handle generate PDF for salary - check for existing PDF first
  const handleGeneratePDF = async (salary: EmployeeSalaryWithDetails) => {
    try {
      setGeneratingPDF(salary.id);

      // First, try to download existing PDF
      const { PDFStorageService } = await import('../services/pdfStorageService');
      const existingPDFResult = await PDFStorageService.downloadExistingPDF('employee_salary', salary.id);

      if (existingPDFResult.success && existingPDFResult.downloadUrl && existingPDFResult.filename) {
        // PDF exists, download it directly
        PDFStorageService.triggerDownload(existingPDFResult.downloadUrl, existingPDFResult.filename);
        toastService.success('PDF Downloaded', 'Salary details PDF has been downloaded successfully!');
        return;
      }

      // No existing PDF found, generate a new one
      console.log('No existing PDF found, generating new one...');
      const { UnifiedPDFService } = await import('../services/unifiedPDFService');

      const result = await UnifiedPDFService.generateEmployeeSalaryPDFClient(salary, currentProject?.logo_url, currentProject?.id);

      if (result.success) {
        toastService.success('PDF Generated', 'Salary details PDF has been generated and downloaded successfully!');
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

  const filteredSalaries = getFilteredSalaries();

  // Dynamic dashboard metrics based on filtered data
  // Calculate amounts based on currency view and location
  const getSalaryAmount = (salary: EmployeeSalaryWithDetails) => {
    if (currencyView === 'USD') {
      return Number(salary.gross_usd) || 0;
    } else {
      // For INR view, use USD for USA-located payments, INR for others
      return salary.place === 'USA' ?
        Number(salary.gross_usd) || 0 :
        Number(salary.gross_inr) || 0;
    }
  };

  const totalPaid = filteredSalaries
    .filter(salary => salary.status === 'Paid')
    .reduce((sum, salary) => sum + getSalaryAmount(salary), 0);

  const totalReceived = filteredSalaries
    .filter(salary => salary.status === 'Received')
    .reduce((sum, salary) => sum + getSalaryAmount(salary), 0);

  const totalCount = filteredSalaries.length;
  const paidCount = filteredSalaries.filter(salary => salary.status === 'Paid').length;
  const receivedCount = filteredSalaries.filter(salary => salary.status === 'Received').length;

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Employee Salaries</h1>
          <p className="text-gray-600">Loading salaries...</p>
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
          <h1 className="text-3xl font-bold text-gray-900">Employee Salaries</h1>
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
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          {/* Title and description now handled by Header component */}
        </div>
        <button
          onClick={async () => {
            const defaultTax = await loadDefaultTaxPercentage();
            setFormData(prev => ({ ...prev, tax_percentage: defaultTax }));
            setShowForm(true);
          }}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center space-x-2 transition-colors"
        >
          <Plus className="h-5 w-5" />
          <span>New Salary Entry</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-green-100 rounded-lg">
              <Banknote className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Paid ({currencyView})</p>
              <p className="text-2xl font-bold text-green-600">
                {currencyView === 'USD' ? '$' : (currencyView === 'INR' ? '₹' : '$')}{totalPaid.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500">{paidCount} salaries paid</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-yellow-100 rounded-lg">
              <Calendar className="h-6 w-6 text-yellow-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Received Salaries ({currencyView})</p>
              <p className="text-2xl font-bold text-yellow-600">
                {currencyView === 'USD' ? '$' : (currencyView === 'INR' ? '₹' : '$')}{totalReceived.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500">{receivedCount} salaries received</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-blue-100 rounded-lg">
              <Users className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Records</p>
              <p className="text-2xl font-bold text-blue-600">{totalCount}</p>
              <p className="text-xs text-gray-500">Filtered salary records</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0 md:space-x-4">
          <div className="flex flex-wrap gap-4">
            <input
              type="text"
              placeholder="Search by employee name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <select
              value={employeeFilter}
              onChange={(e) => setEmployeeFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Employees</option>
              {getUniqueEmployees().map(employee => (
                <option key={employee} value={employee}>
                  {employee}
                </option>
              ))}
            </select>
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Months</option>
              {getUniqueMonths().map(month => (
                <option key={month} value={month}>
                  {new Date(month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Status</option>
              <option value="Paid">Paid</option>
              <option value="Received">Received</option>
            </select>
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-sm text-gray-600">
              Showing {filteredSalaries.length} of {salaries.length} salaries
            </div>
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

      {/* Salaries Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Employee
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
              {filteredSalaries.map((salary) => (
                <tr
                  key={salary.id}
                  className="hover:bg-gray-50"
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{salary.employee_name || 'N/A'}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {new Date(salary.month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {currencyView === 'USD' ? (
                        `$${(salary.gross_usd || 0).toLocaleString()}`
                      ) : (
                        // For INR view, only show INR for India-located payments, USD for USA-located
                        salary.place === 'USA' ?
                          `$${(salary.gross_usd || 0).toLocaleString()}` :
                          `₹${(salary.gross_inr || 0).toLocaleString()}`
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {salary.payment_date ? new Date(salary.payment_date).toLocaleDateString() : 'Not set'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {salary.place || 'N/A'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <select
                      value={salary.status}
                      onChange={(e) => {
                        e.stopPropagation();
                        handleStatusUpdate(salary.id, e.target.value as 'Paid' | 'Received');
                      }}
                      className={`text-xs font-semibold rounded-full border-0 px-2 py-1 focus:ring-2 focus:ring-blue-500 ${getStatusBadge(salary.status)}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <option value="Paid">Paid</option>
                      <option value="Received">Received</option>
                    </select>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewPayouts(salary);
                        }}
                        className="text-blue-600 hover:text-blue-900 text-xs px-2 py-1 border border-blue-300 rounded hover:bg-blue-50 transition-colors"
                        title="View Salary Details"
                      >
                        View Payouts
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleGeneratePDF(salary);
                        }}
                        disabled={generatingPDF === salary.id}
                        className={`text-xs px-2 py-1 border rounded transition-colors ${
                          generatingPDF === salary.id
                            ? 'text-gray-400 border-gray-300 cursor-not-allowed'
                            : 'text-green-600 hover:text-green-900 border-green-300 hover:bg-green-50'
                        }`}
                        title="Generate PDF"
                      >
                        {generatingPDF === salary.id ? 'Generating...' : 'Generate PDF'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredSalaries.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                    {salaries.length === 0 ? 'No salary records found' : 'No salaries match the current filters'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Salary Form Modal */}
      {(showForm || selectedSalary) && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">
                  {selectedSalary ? 'Edit Salary Entry' : 'New Salary Entry'}
                </h3>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setSelectedSalary(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              </div>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {/* Basic Info */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Employee Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Employee Name *
                    </label>
                    <input
                      type="text"
                      value={formData.employee_name}
                      onChange={(e) => handleFormChange('employee_name', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter employee name"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Month *
                    </label>
                    <input
                      type="month"
                      value={formData.month}
                      onChange={(e) => handleFormChange('month', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    />
                  </div>
                </div>
              </div>

              {/* USD Salary Calculation */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">USD Salary Calculation</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Gross USD *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formData.gross_usd}
                      onChange={createNumericInputHandler(validateCurrency, (value) => handleFormChange('gross_usd', value))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="5000.00"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Tax % (Optional)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formData.tax_percentage}
                      onChange={createNumericInputHandler(validatePercentage, (value) => handleFormChange('tax_percentage', value))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Leave empty for no tax"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Net USD (Calculated)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.net_usd}
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-700"
                    />
                  </div>
                </div>
              </div>

              {/* INR Conversion - Only show for India location */}
              {formData.place === 'India' && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-4">INR Conversion</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                        Gross INR (Calculated)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={formData.gross_inr}
                        readOnly
                        className="w-full px-3 py-2 border border-gray-300 rounded-md bg-green-50 text-green-700 font-medium"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Payment Details */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Payment Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                      value={formData.place}
                      onChange={(e) => handleFormChange('place', e.target.value)}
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
                      <option value="Received">Received</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Comments */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Comment
                </label>
                <textarea
                  rows={3}
                  value={formData.comments}
                  onChange={(e) => handleFormChange('comments', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Add any comments about this salary entry..."
                />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-3 space-y-3 space-y-reverse sm:space-y-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setSelectedSalary(null);
                    // Reset form data
                    setFormData({
                      employee_name: '',
                      month: '',
                      gross_usd: '',
                      tax_percentage: '',
                      net_usd: '',
                      fx_rate: '',
                      gross_inr: '',
                      payment_date: '',
                      place: 'USA',
                      status: 'Received',
                      comments: ''
                    });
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
                    : selectedSalary
                      ? 'Update Salary'
                      : 'Save Salary Entry'
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Salary Modal */}
      {viewSalary && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">Salary Details</h3>
                <button
                  onClick={() => setViewSalary(null)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Employee Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Employee Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Employee Name</label>
                    <p className="mt-1 text-sm text-gray-900">{viewSalary.employee_name || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Period</label>
                    <p className="mt-1 text-sm text-gray-900">
                      {new Date(viewSalary.month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Payment Date</label>
                    <p className="mt-1 text-sm text-gray-900">
                      {viewSalary.payment_date ? new Date(viewSalary.payment_date).toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Location</label>
                    <p className="mt-1 text-sm text-gray-900">{viewSalary.place || 'N/A'}</p>
                  </div>
                </div>
              </div>

              {/* Financial Details */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Financial Breakdown</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Gross Amount (USD)</label>
                    <p className="mt-1 text-sm text-gray-900">${(viewSalary.gross_usd || 0).toFixed(2)}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Tax Percentage</label>
                    <p className="mt-1 text-sm text-gray-900">{viewSalary.tax_percentage || 0}%</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Net Amount (USD)</label>
                    <p className="mt-1 text-sm text-gray-900">${(viewSalary.net_usd || 0).toFixed(2)}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">FX Rate</label>
                    <p className="mt-1 text-sm text-gray-900">{viewSalary.fx_rate || 0}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Gross Amount (INR)</label>
                    <p className="mt-1 text-lg font-semibold text-green-600">₹{(viewSalary.gross_inr || 0).toLocaleString()}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Status</label>
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                      viewSalary.status === 'Paid' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {viewSalary.status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Comments */}
              {viewSalary.comments && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-3">Comments</h4>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-900">{viewSalary.comments}</p>
                  </div>
                </div>
              )}

              {/* Record Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Record Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Created At</label>
                    <p className="mt-1 text-sm text-gray-900">{new Date(viewSalary.created_at).toLocaleString()}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Last Updated</label>
                    <p className="mt-1 text-sm text-gray-900">{new Date(viewSalary.updated_at).toLocaleString()}</p>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  onClick={() => setViewSalary(null)}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Close
                </button>
                <button
                  onClick={() => handleGeneratePDF(viewSalary)}
                  disabled={generatingPDF === viewSalary.id}
                  className={`px-4 py-2 rounded-md transition-colors flex items-center space-x-2 ${
                    generatingPDF === viewSalary.id
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-green-600 hover:bg-green-700'
                  } text-white`}
                >
                  <FileText className="h-4 w-4" />
                  <span>{generatingPDF === viewSalary.id ? 'Generating...' : 'Generate PDF'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}