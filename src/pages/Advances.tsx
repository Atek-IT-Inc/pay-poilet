import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Eye, MessageSquare, TrendingDown, TrendingUp, X, Download, Trash2 } from 'lucide-react';
import { type AdvanceWithDetails, type Consultant, type Employee, advancesService, employeesService } from '../services';
import { useProjectAdvances, useProjectConsultants, useProjectEmployees, useProjectAwareCRUD } from '../hooks/useProjectAwareData';
import { useProject } from '../context/ProjectContext';
import { validateCurrency, createNumericInputHandler } from '../utils/inputValidation';
import { userLimitService } from '../services/userLimitService';

export default function Advances() {
  const [searchParams] = useSearchParams();
  const { currentProject } = useProject();

  // Use project-aware data hooks
  const { data: advances, isLoading: loading, error, refetch: refetchAdvances } = useProjectAdvances();
  const { data: consultants } = useProjectConsultants();
  const { data: employees, refetch: refetchEmployees } = useProjectEmployees();
  const { remove: deleteAdvance } = useProjectAwareCRUD<AdvanceWithDetails>('advances');
  const [showForm, setShowForm] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<string>('');
  const [selectedAdvance, setSelectedAdvance] = useState<AdvanceWithDetails | null>(null);
  const [viewAdvance, setViewAdvance] = useState<AdvanceWithDetails | null>(null);
  const [formData, setFormData] = useState({
    person_type: 'Consultant' as const,
    person_id: '',
    employee_name: '', // For manual employee name input
    currency_type: 'USD' as const,
    amount_usd: '',
    amount_inr: '',
    reason: '',
    date: new Date().toISOString().split('T')[0],
    status: 'Paid' as const, // Changed from 'Outstanding' to 'Paid' to match database constraint
    comments: ''
  });
  const [personSearch, setPersonSearch] = useState('');
  const [showPersonDropdown, setShowPersonDropdown] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form validation function
  const isFormValid = () => {
    const hasValidPerson = formData.person_type === 'Consultant'
      ? (formData.person_id || '').trim() !== ''
      : (formData.employee_name || '').trim() !== '';

    const hasValidAmount = formData.currency_type === 'USD'
      ? (formData.amount_usd || '').trim() !== ''
      : (formData.amount_inr || '').trim() !== '';

    return hasValidPerson &&
           hasValidAmount &&
           (formData.reason || '').trim() !== '';
  };

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [personTypeFilter, setPersonTypeFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('USD'); // Default to USD

  // Dashboard metrics
  const [metrics, setMetrics] = useState({
    balanceAmount: 0,
    totalRecovered: 0,
    totalPaid: 0
  });



  // Close person dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showPersonDropdown) {
        setShowPersonDropdown(false);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [showPersonDropdown]);



  // Calculate metrics based on filtered advances
  useEffect(() => {
    const filteredAdvances = getFilteredAdvances();

    // Total Paid: Sum of ALL advances that were disbursed (both 'Paid' and 'Recovered' status)
    // This represents the cumulative amount that was actually given out
    const totalPaid = filteredAdvances
      .reduce((sum, advance) => {
        // Use the appropriate currency amount based on currency_type
        const amount = advance.currency_type === 'USD'
          ? (advance.amount_usd || advance.amount || 0)
          : (advance.amount_inr || advance.amount || 0);
        return sum + amount;
      }, 0);

    // Total Recovered: Sum of advances with status 'Recovered' only
    const totalRecovered = filteredAdvances
      .filter(advance => advance.status === 'Recovered')
      .reduce((sum, advance) => {
        // Use the appropriate currency amount based on currency_type
        const amount = advance.currency_type === 'USD'
          ? (advance.amount_usd || advance.amount || 0)
          : (advance.amount_inr || advance.amount || 0);
        return sum + amount;
      }, 0);

    // Balance = Total Paid - Total Recovered
    // This will be 0 when fully recovered, positive when outstanding
    const balanceAmount = totalPaid - totalRecovered;

    setMetrics({
      balanceAmount,
      totalRecovered,
      totalPaid
    });
  }, [advances, searchTerm, statusFilter, personTypeFilter, currencyFilter]);

  const getStatusBadge = (status: string) => {
    const colors = {
      Recovered: 'bg-green-100 text-green-800',
      Paid: 'bg-blue-100 text-blue-800'
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  // Handle record recovery
  const handleRecordRecovery = async (advanceId: string) => {
    try {
      // Use the proper service that includes PDF regeneration
      await advancesService.update(advanceId, { status: 'Recovered' });

      // Refresh advances list
      await refetchAdvances();

      // Close any open modals
      setViewAdvance(null);

      alert('Recovery recorded successfully!');
    } catch (err) {
      console.error('Error recording recovery:', err);
      alert('Failed to record recovery. Please try again.');
    }
  };

  // Handle delete advance
  const handleDeleteAdvance = async (advanceId: string, advanceName: string) => {
    if (window.confirm(`Are you sure you want to delete the advance for ${advanceName}? This action cannot be undone.`)) {
      try {
        await deleteAdvance(advanceId);

        // Refresh advances list
        await refetchAdvances();

        alert('Advance deleted successfully!');
      } catch (err) {
        console.error('Error deleting advance:', err);
        alert('Failed to delete advance. Please try again.');
      }
    }
  };



  // Get filtered persons based on type and search
  const getFilteredPersons = () => {
    const persons = formData.person_type === 'Consultant' ? consultants : employees;
    if (!personSearch) return persons;
    return persons.filter(person =>
      person.name.toLowerCase().includes(personSearch.toLowerCase())
    );
  };

  // Get filtered advances for metrics calculation
  const getFilteredAdvances = () => {
    return advances.filter(advance => {
      // Search term filter (search by person name or reason)
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase();
        const personName = advance.person_name?.toLowerCase() || '';
        const reason = advance.reason?.toLowerCase() || '';
        if (!personName.includes(searchLower) && !reason.includes(searchLower)) {
          return false;
        }
      }

      // Status filter
      if (statusFilter && advance.status !== statusFilter) {
        return false;
      }

      // Person type filter
      if (personTypeFilter && advance.person_type !== personTypeFilter) {
        return false;
      }

      // Currency filter
      if (currencyFilter && advance.currency_type !== currencyFilter) {
        return false;
      }

      return true;
    });
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent double submission
    if (isSubmitting) return;

    setIsSubmitting(true);

    // Show saving toast notification
    const { toastService } = await import('../services/toastService');
    toastService.info('Saving...', 'Processing advance data and generating PDF...');

    // Validation based on person type
    if (formData.person_type === 'Consultant' && !formData.person_id) {
      alert('Please select a consultant');
      return;
    }
    if (formData.person_type === 'Employee' && !formData.employee_name.trim()) {
      alert('Please enter employee name');
      return;
    }
    // Validate currency amount
    const currentAmount = formData.currency_type === 'USD' ? formData.amount_usd : formData.amount_inr;
    if (!currentAmount || !formData.reason) {
      alert('Please fill in all required fields');
      return;
    }

    try {
      let advanceData;

      if (formData.person_type === 'Consultant') {
        const amount = parseFloat(formData.currency_type === 'USD' ? formData.amount_usd : formData.amount_inr);
        advanceData = {
          person_type: formData.person_type,
          person_id: formData.person_id,
          amount, // Keep for backward compatibility
          currency_type: formData.currency_type,
          amount_usd: formData.currency_type === 'USD' ? amount : undefined,
          amount_inr: formData.currency_type === 'INR' ? amount : undefined,
          status: formData.status,
          reason: formData.reason,
          date: formData.date,
          comments: formData.comments || undefined,
          project_id: currentProject?.id
        };
      } else {
        // For employees, first try to find an existing employee with the same name
        const existingEmployee = employees.find(emp =>
          emp.name.toLowerCase() === formData.employee_name.toLowerCase()
        );

        if (existingEmployee) {
          // Use existing employee ID
          const amount = parseFloat(formData.currency_type === 'USD' ? formData.amount_usd : formData.amount_inr);
          advanceData = {
            person_type: formData.person_type,
            person_id: existingEmployee.id,
            amount, // Keep for backward compatibility
            currency_type: formData.currency_type,
            amount_usd: formData.currency_type === 'USD' ? amount : undefined,
            amount_inr: formData.currency_type === 'INR' ? amount : undefined,
            status: formData.status,
            reason: formData.reason,
            date: formData.date,
            comments: formData.comments || undefined,
            project_id: currentProject?.id
          };
        } else {
          // Check employee limits before creating new employee
          if (currentProject) {
            const validation = await userLimitService.validateUserCreation(currentProject.id, 'employee');
            if (!validation.allowed) {
              throw new Error(validation.reason || 'Cannot create employee: Maximum limit reached for this project');
            }
          }

          // Create a new employee record first using the proper service
          const newEmployee = await employeesService.create({
            name: formData.employee_name,
            email: `${formData.employee_name.toLowerCase().replace(/\s+/g, '.')}@temp.com`,
            is_active: true,
            project_id: currentProject?.id
          });

          const amount = parseFloat(formData.currency_type === 'USD' ? formData.amount_usd : formData.amount_inr);
          advanceData = {
            person_type: formData.person_type,
            person_id: newEmployee.id,
            amount, // Keep for backward compatibility
            currency_type: formData.currency_type,
            amount_usd: formData.currency_type === 'USD' ? amount : undefined,
            amount_inr: formData.currency_type === 'INR' ? amount : undefined,
            status: formData.status,
            reason: formData.reason,
            date: formData.date,
            comments: formData.comments || undefined,
            project_id: currentProject?.id
          };

          // Refresh employees list
          await refetchEmployees();
        }
      }

      // Use the proper service that includes PDF generation
      await advancesService.create(advanceData);

      // Refresh advances list
      await refetchAdvances();

      // Reset form
      setFormData({
        person_type: 'Consultant',
        person_id: '',
        employee_name: '',
        currency_type: 'USD',
        amount_usd: '',
        amount_inr: '',
        reason: '',
        date: new Date().toISOString().split('T')[0],
        status: 'Paid', // Changed from 'Outstanding' to 'Paid'
        comments: ''
      });
      setPersonSearch('');
      setShowForm(false);

      // Show success notification
      const { toastService } = await import('../services/toastService');
      toastService.success('Advance Saved Successfully!', 'Advance created and PDF generated.');

    } catch (err) {
      console.error('Error saving advance:', err);
      const { toastService } = await import('../services/toastService');
      const errorMessage = err instanceof Error ? err.message : 'Please try again.';
      toastService.error('Save Failed', errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle form field changes
  const handleFormChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));

    // Reset person selection when type changes
    if (field === 'person_type') {
      setFormData(prev => ({ ...prev, person_id: '', employee_name: '' }));
      setPersonSearch('');
    }

    // Clear opposite currency amount when currency type changes
    if (field === 'currency_type') {
      if (value === 'USD') {
        setFormData(prev => ({ ...prev, amount_inr: '' }));
      } else if (value === 'INR') {
        setFormData(prev => ({ ...prev, amount_usd: '' }));
      }
    }
  };

  // CSV Export function
  const exportToCSV = () => {
    const filteredData = getFilteredAdvances();
    // Headers are already in Title Case - no conversion needed
    const csvHeaders = ['Date', 'Name', 'Amount', 'Status', 'Outstanding', 'Reason'];

    const csvData = filteredData.map(advance => {
      const outstanding = advance.status === 'Paid' ? advance.amount : 0;
      return [
        advance.date,
        advance.person_name || 'Unknown',
        advance.amount,
        advance.status,
        outstanding,
        advance.reason
      ];
    });

    const csvContent = [
      csvHeaders.join(','),
      ...csvData.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `advances_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Advances Management</h1>
          <p className="text-gray-600">Loading advances...</p>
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
          <h1 className="text-3xl font-bold text-gray-900">Advances Management</h1>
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
          onClick={() => setShowForm(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center space-x-2 transition-colors"
        >
          <Plus className="h-5 w-5" />
          <span>New Advance</span>
        </button>
      </div>

      {/* Dashboard Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-purple-100 rounded-lg">
              <TrendingUp className="h-6 w-6 text-purple-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Balance Amount ({currencyFilter})</p>
              <p className="text-2xl font-bold text-purple-600">
                {currencyFilter === 'USD' ? '$' : '₹'}{metrics.balanceAmount.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500">Paid - Recovered</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-green-100 rounded-lg">
              <TrendingDown className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Recovered ({currencyFilter})</p>
              <p className="text-2xl font-bold text-green-600">
                {currencyFilter === 'USD' ? '$' : '₹'}{metrics.totalRecovered.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500">Amount recovered</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-blue-100 rounded-lg">
              <Eye className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Paid ({currencyFilter})</p>
              <p className="text-2xl font-bold text-blue-600">
                {currencyFilter === 'USD' ? '$' : '₹'}{metrics.totalPaid.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500">Total advances given</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex flex-col space-y-4">
          <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-4">
            <div className="relative">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by person name or reason..."
                className="px-4 py-2 pl-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent min-w-[250px]"
              />
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Status</option>
              <option value="Paid">Paid</option>
              <option value="Recovered">Recovered</option>
            </select>

            <select
              value={personTypeFilter}
              onChange={(e) => setPersonTypeFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Types</option>
              <option value="Employee">Employee</option>
              <option value="Consultant">Consultant</option>
            </select>
          </div>

          {/* Currency Toggle */}
          <div className="flex items-center space-x-4">
            <span className="text-sm font-medium text-gray-700">Currency:</span>
            <div className="flex bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setCurrencyFilter('USD')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  currencyFilter === 'USD'
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                USD
              </button>
              <button
                onClick={() => setCurrencyFilter('INR')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  currencyFilter === 'INR'
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                INR
              </button>
            </div>
          </div>

          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-4">
              <div className="text-sm text-gray-600">
                Showing {getFilteredAdvances().length} of {advances.length} advances
              </div>
              {/* Clear Filters Button */}
              {(searchTerm || statusFilter || personTypeFilter) && (
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setStatusFilter('');
                    setPersonTypeFilter('');
                  }}
                  className="text-sm text-gray-600 hover:text-gray-800 underline"
                >
                  Clear Filters
                </button>
              )}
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

      {/* Advances Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Person
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Amount
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Outstanding
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Reason
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {getFilteredAdvances().map((advance) => (
                <tr
                  key={advance.id}
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={() => setViewAdvance(advance)}
                >
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {advance.date}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{advance.person_name || 'Unknown'}</div>
                      <div className="text-sm text-gray-500">{advance.person_type}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {advance.currency_type === 'USD'
                        ? `$${Number(advance.amount_usd || advance.amount || 0).toLocaleString()}`
                        : `₹${Number(advance.amount_inr || advance.amount || 0).toLocaleString()}`
                      }
                      <span className="text-xs text-gray-500 ml-1">({advance.currency_type || 'USD'})</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(advance.status)}`}>
                      {advance.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {advance.status === 'Paid' ? (
                      <span className="text-sm font-medium text-red-600">
                        {advance.currency_type === 'USD'
                          ? `$${Number(advance.amount_usd || advance.amount || 0).toLocaleString()}`
                          : `₹${Number(advance.amount_inr || advance.amount || 0).toLocaleString()}`
                        }
                      </span>
                    ) : (
                      <span className="text-sm text-gray-500">
                        {advance.currency_type === 'USD' ? '$0' : '₹0'}
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-gray-900 max-w-xs truncate" title={advance.reason}>
                      {advance.reason}
                    </div>
                  </td>

                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Advance Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">New Advance Entry</h3>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    value={formData.date}
                    onChange={(e) => handleFormChange('date', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Person Type *
                  </label>
                  <div className="flex space-x-6">
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="person_type"
                        value="Consultant"
                        checked={formData.person_type === 'Consultant'}
                        onChange={(e) => handleFormChange('person_type', e.target.value)}
                        className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300"
                      />
                      <span className="ml-2 text-sm text-gray-700">Consultant</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="person_type"
                        value="Employee"
                        checked={formData.person_type === 'Employee'}
                        onChange={(e) => handleFormChange('person_type', e.target.value)}
                        className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300"
                      />
                      <span className="ml-2 text-sm text-gray-700">Employee</span>
                    </label>
                  </div>
                </div>

                {/* Conditional fields based on person type */}
                {formData.person_type === 'Consultant' ? (
                  <div className="relative">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Name *
                    </label>
                    <input
                      type="text"
                      value={personSearch}
                      onChange={(e) => {
                        setPersonSearch(e.target.value);
                        setShowPersonDropdown(true);
                      }}
                      onFocus={() => setShowPersonDropdown(true)}
                      placeholder="Search consultant..."
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    />
                    {showPersonDropdown && (
                      <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                        {getFilteredPersons().length > 0 ? (
                          getFilteredPersons().map((person) => (
                            <button
                              key={person.id}
                              type="button"
                              onClick={() => {
                                setFormData(prev => ({ ...prev, person_id: person.id }));
                                setPersonSearch(person.name);
                                setShowPersonDropdown(false);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"
                            >
                              <div className="font-medium">{person.name}</div>
                              <div className="text-sm text-gray-500">{person.email}</div>
                            </button>
                          ))
                        ) : (
                          <div className="px-3 py-2 text-gray-500">
                            No consultants found
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Employee Name *
                    </label>
                    <input
                      type="text"
                      value={formData.employee_name}
                      onChange={(e) => handleFormChange('employee_name', e.target.value)}
                      placeholder="Enter employee name..."
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    />
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Currency *
                  </label>
                  <select
                    value={formData.currency_type}
                    onChange={(e) => handleFormChange('currency_type', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  >
                    <option value="USD">US Dollar (USD)</option>
                    <option value="INR">Indian Rupees (INR)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    US Dollar Amount {formData.currency_type === 'USD' ? '*' : ''}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formData.amount_usd}
                    onChange={createNumericInputHandler(validateCurrency, (value) => handleFormChange('amount_usd', value))}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                      formData.currency_type !== 'USD' ? 'bg-gray-100 cursor-not-allowed' : ''
                    }`}
                    placeholder="0.00"
                    disabled={formData.currency_type !== 'USD'}
                    required={formData.currency_type === 'USD'}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Indian Rupees Amount {formData.currency_type === 'INR' ? '*' : ''}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formData.amount_inr}
                    onChange={createNumericInputHandler(validateCurrency, (value) => handleFormChange('amount_inr', value))}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                      formData.currency_type !== 'INR' ? 'bg-gray-100 cursor-not-allowed' : ''
                    }`}
                    placeholder="0.00"
                    disabled={formData.currency_type !== 'INR'}
                    required={formData.currency_type === 'INR'}
                  />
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
                    <option value="Recovered">Recovered</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Reason / Comments *
                </label>
                <textarea
                  rows={3}
                  value={formData.reason}
                  onChange={(e) => handleFormChange('reason', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Describe the reason for this advance..."
                  required
                ></textarea>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-3 space-y-3 space-y-reverse sm:space-y-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setFormData({
                      person_type: 'Consultant',
                      person_id: '',
                      employee_name: '',
                      amount: '',
                      reason: '',
                      date: new Date().toISOString().split('T')[0],
                      status: 'Paid',
                      comments: ''
                    });
                    setPersonSearch('');
                    setShowPersonDropdown(false);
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
                  {isSubmitting ? 'Saving...' : 'Save Advance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}




      {/* View Advance Modal */}
      {viewAdvance && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">Advance Details</h3>
                <button
                  onClick={() => setViewAdvance(null)}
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
                    <label className="block text-sm font-medium text-gray-700">Date</label>
                    <p className="mt-1 text-sm text-gray-900">{new Date(viewAdvance.date).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Person Type</label>
                    <p className="mt-1 text-sm text-gray-900">{viewAdvance.person_type}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Person Name</label>
                    <p className="mt-1 text-sm text-gray-900">{viewAdvance.person_name || 'Unknown'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Amount</label>
                    <p className="mt-1 text-sm font-medium text-gray-900">
                      {viewAdvance.currency_type === 'USD'
                        ? `$${Number(viewAdvance.amount_usd || viewAdvance.amount || 0).toLocaleString()}`
                        : `₹${Number(viewAdvance.amount_inr || viewAdvance.amount || 0).toLocaleString()}`
                      }
                      <span className="text-xs text-gray-500 ml-1">({viewAdvance.currency_type || 'USD'})</span>
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Status</label>
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(viewAdvance.status)}`}>
                      {viewAdvance.status}
                    </span>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Outstanding Amount</label>
                    <p className={`mt-1 text-sm font-medium ${viewAdvance.status === 'Paid' ? 'text-red-600' : 'text-green-600'}`}>
                      {viewAdvance.status === 'Paid'
                        ? (viewAdvance.currency_type === 'USD'
                          ? `$${Number(viewAdvance.amount_usd || viewAdvance.amount || 0).toLocaleString()}`
                          : `₹${Number(viewAdvance.amount_inr || viewAdvance.amount || 0).toLocaleString()}`)
                        : (viewAdvance.currency_type === 'USD' ? '$0' : '₹0')
                      }
                    </p>
                  </div>
                </div>
              </div>

              {/* Reason */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Reason</h4>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-900">{viewAdvance.reason}</p>
                </div>
              </div>

              {/* Comments */}
              {viewAdvance.comments && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-3">Comments</h4>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-900">{viewAdvance.comments}</p>
                  </div>
                </div>
              )}

              {/* Timestamps */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Record Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Created At</label>
                    <p className="mt-1 text-sm text-gray-900">{new Date(viewAdvance.created_at).toLocaleString()}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Last Updated</label>
                    <p className="mt-1 text-sm text-gray-900">{new Date(viewAdvance.updated_at).toLocaleString()}</p>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex justify-between items-center pt-4 border-t border-gray-200">
                <button
                  onClick={() => {
                    handleDeleteAdvance(viewAdvance.id, viewAdvance.person_name || 'Unknown');
                    setViewAdvance(null);
                  }}
                  className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 flex items-center space-x-2 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete Advance</span>
                </button>

                <div className="flex space-x-3">
                  <button
                    onClick={() => setViewAdvance(null)}
                    className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    Close
                  </button>
                  {viewAdvance.status === 'Paid' && (
                    <button
                      onClick={() => handleRecordRecovery(viewAdvance.id)}
                      className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
                    >
                      Record Recovery
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}