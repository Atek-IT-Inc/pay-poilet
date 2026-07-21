import React, { useState, useEffect } from 'react';
import { Plus, Edit, FileText, Calendar, Users, Clock, Trash2, Download, CheckCircle, AlertCircle } from 'lucide-react';
import { csvExportService, h1bTrackingService } from '../services';
import { useProjectH1BTracking, useProjectConsultants, useProjectCompanies, useProjectAwareCRUD } from '../hooks/useProjectAwareData';
import type { H1BTrackingWithConsultant, Consultant, Company, H1BTracking } from '../types/database';
import { validateWage, createNumericInputHandler } from '../utils/inputValidation';



export default function H1BTracking() {
  // Use project-aware data hooks
  const { data: applications, isLoading: applicationsLoading, refetch: refetchApplications } = useProjectH1BTracking();
  const { data: consultants, isLoading: consultantsLoading, refetch: refetchConsultants } = useProjectConsultants();
  const { data: companies, isLoading: companiesLoading } = useProjectCompanies();
  const { create: createApplication, update: updateApplication, remove: deleteApplication } = useProjectAwareCRUD<H1BTracking>('h1b_tracking');
  const { create: createConsultant } = useProjectAwareCRUD<Consultant>('consultants');

  const loading = applicationsLoading || consultantsLoading || companiesLoading;
  const [showForm, setShowForm] = useState(false);
  const [showDetailView, setShowDetailView] = useState(false);
  const [selectedApplication, setSelectedApplication] = useState<H1BTrackingWithConsultant | null>(null);
  const [formData, setFormData] = useState({
    consultant_id: '',
    consultant_name: '', // For manual entry
    consultant_email: '',
    date_of_filing: '',
    petition_type: '',
    designation_of_applicant: '',
    client_address: '',
    home_address: '',
    wages: '',
    consultant_status: '',
    location: '',
    withdrawal_status: '',
    receipt_number: '',
    case_status: 'Not Filed',
    status_last_updated: '',
    notes: ''
  });

  // State for consultant search functionality
  const [consultantSearch, setConsultantSearch] = useState('');
  const [showConsultantDropdown, setShowConsultantDropdown] = useState(false);
  const [selectedConsultant, setSelectedConsultant] = useState<Consultant | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter state variables
  const [petitionTypeFilter, setPetitionTypeFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Case status state variables
  const [caseStatusError, setCaseStatusError] = useState('');

  // Data is automatically loaded by project-aware hooks

  // Calculate stats from applications data
  const stats = React.useMemo(() => {
    const total = applications.length;
    const byStatus: Record<string, number> = {};

    applications.forEach(app => {
      const status = app.case_status || 'Unknown';
      byStatus[status] = (byStatus[status] || 0) + 1;
    });

    return { total, byStatus };
  }, [applications]);



  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Determine consultant_id: use selected consultant or create/find by name
      let consultantId = formData.consultant_id;

      if (!consultantId && formData.consultant_name.trim()) {
        // If manual name entry, try to find existing consultant or create new one
        const existingConsultant = consultants.find(c =>
          c.name.toLowerCase() === formData.consultant_name.toLowerCase()
        );
        if (existingConsultant) {
          consultantId = existingConsultant.id;
        } else {
          // Create new consultant automatically using the service method
          try {
            const submitData = {
              consultant_id: consultantId,
              consultant_email: formData.consultant_email,
              date_of_filing: formData.date_of_filing,
              petition_type: formData.petition_type,
              designation_of_applicant: formData.designation_of_applicant,
              client_address: formData.client_address || undefined,
              home_address: formData.home_address || undefined,
              wages: formData.wages ? parseFloat(formData.wages) : undefined,
              consultant_status: formData.consultant_status,
              location: formData.location,
              withdrawal_status: formData.consultant_status === 'Active' ? undefined : (formData.withdrawal_status || undefined),
              receipt_number: formData.receipt_number || undefined,
              case_status: formData.case_status || undefined,
              status_last_updated: formData.status_last_updated || undefined,
              notes: formData.notes || undefined
            };

            // Create consultant first
            const nameParts = formData.consultant_name.trim().split(' ');
            const firstName = nameParts[0] || '';
            const lastName = nameParts.slice(1).join(' ') || '';

            // Find or create default company
            let defaultCompanyId = '';
            const existingNACompany = companies.find(c => c.name === 'N/A');

            if (existingNACompany) {
              defaultCompanyId = existingNACompany.id;
            } else {
              // Create "N/A Company" - this would need a company CRUD hook
              defaultCompanyId = companies[0]?.id || ''; // Fallback to first company
            }

            const consultantData = {
              first_name: firstName,
              last_name: lastName || undefined,
              name: formData.consultant_name,
              email: formData.consultant_email || `${firstName.toLowerCase()}@placeholder.com`,
              phone: '',
              company_id: defaultCompanyId,
              start_date: new Date().toISOString().split('T')[0],
              status: 'Active' as const,
              frequency: 'Monthly' as const,
              pay_rate: 0,
              consultant_rate: 0,
              adp_charges: 0,
              payment_terms: 'Net 30' as const,
              location: 'USA' as const
            };

            const newConsultant = await createConsultant(consultantData);
            consultantId = newConsultant.id;

            // Update submitData with the new consultant_id
            submitData.consultant_id = consultantId;

            // Create the H1B tracking record
            await createApplication(submitData);

            alert(`New consultant '${formData.consultant_name}' has been created and linked to this H1B application.`);
            setShowForm(false);
            setSelectedApplication(null);
            resetForm();
            refetchApplications();
            refetchConsultants();
            setIsSubmitting(false);
            return;
          } catch (createError) {
            console.error('Error creating new consultant:', createError);
            alert('Error creating new consultant. Please try again or contact support.');
            setIsSubmitting(false);
            return;
          }
        }
      }

      const submitData = {
        consultant_id: consultantId,
        consultant_email: formData.consultant_email,
        date_of_filing: formData.date_of_filing,
        petition_type: formData.petition_type,
        designation_of_applicant: formData.designation_of_applicant,
        client_address: formData.client_address || undefined,
        home_address: formData.home_address || undefined,
        wages: formData.wages ? parseFloat(formData.wages) : undefined,
        consultant_status: formData.consultant_status,
        location: formData.location,
        withdrawal_status: formData.consultant_status === 'Active' ? undefined : (formData.withdrawal_status || undefined),
        receipt_number: formData.receipt_number || undefined,
        case_status: formData.case_status || undefined,
        status_last_updated: formData.status_last_updated || undefined,
        notes: formData.notes || undefined
      };

      if (selectedApplication) {
        // Update existing application
        await updateApplication(selectedApplication.id, submitData);
      } else {
        // Create new application
        await createApplication(submitData);
      }

      setShowForm(false);
      setSelectedApplication(null);
      resetForm();
      refetchApplications();
    } catch (error) {
      console.error('Error saving application:', error);
      alert('Error saving application. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      consultant_id: '',
      consultant_name: '',
      consultant_email: '',
      date_of_filing: '',
      petition_type: '',
      designation_of_applicant: '',
      client_address: '',
      home_address: '',
      wages: '',
      consultant_status: '',
      location: '',
      withdrawal_status: '',
      receipt_number: '',
      case_status: 'Not Filed',
      status_last_updated: '',
      notes: ''
    });
    setConsultantSearch('');
    setSelectedConsultant(null);
    setShowConsultantDropdown(false);
    setCaseStatusError('');
  };

  const openEditForm = (application: H1BTrackingWithConsultant) => {
    setSelectedApplication(application);

    // Find the consultant for this application
    const consultant = consultants.find(c => c.id === application.consultant_id);

    setFormData({
      consultant_id: application.consultant_id,
      consultant_name: consultant?.name || '',
      consultant_email: application.consultant_email || '',
      date_of_filing: application.date_of_filing,
      petition_type: application.petition_type,
      designation_of_applicant: application.designation_of_applicant,
      client_address: application.client_address || '',
      home_address: application.home_address || '',
      wages: application.wages?.toString() || '',
      consultant_status: application.consultant_status,
      location: application.location,
      withdrawal_status: application.withdrawal_status,
      receipt_number: application.receipt_number || '',
      case_status: application.case_status || '',
      status_last_updated: application.status_last_updated || '',
      notes: application.notes || ''
    });

    if (consultant) {
      setSelectedConsultant(consultant);
      setConsultantSearch(consultant.name);
    }

    setShowForm(true);
  };





  // Handle consultant selection from dropdown
  const handleConsultantSelect = (consultant: Consultant) => {
    setSelectedConsultant(consultant);
    setConsultantSearch(consultant.name);
    setFormData(prev => ({
      ...prev,
      consultant_id: consultant.id,
      consultant_name: consultant.name,
      consultant_email: consultant.email
    }));
    setShowConsultantDropdown(false);
  };

  // Handle manual consultant name entry
  const handleConsultantNameChange = (value: string) => {
    setConsultantSearch(value);
    setFormData(prev => ({
      ...prev,
      consultant_name: value,
      consultant_id: '', // Clear consultant_id when manually typing
      consultant_email: '' // Clear email when manually typing
    }));
    setShowConsultantDropdown(value.length > 0);
  };

  // Filter consultants based on search
  const filteredConsultants = consultants.filter(consultant =>
    consultant.name.toLowerCase().includes(consultantSearch.toLowerCase())
  );

  // Filter applications based on search term and petition type filters
  const getFilteredApplications = () => {
    return applications.filter(application => {
      // Search term filter
      const searchMatch = !searchTerm ||
        application.consultant_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        application.designation_of_applicant?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        application.receipt_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        application.consultant_email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        application.notes?.toLowerCase().includes(searchTerm.toLowerCase());

      // Petition type filter
      const petitionTypeMatch = !petitionTypeFilter || application.petition_type.toLowerCase() === petitionTypeFilter.toLowerCase();

      return searchMatch && petitionTypeMatch;
    });
  };

  // Form validation - check if all required fields are filled
  const isFormValid = () => {
    const hasConsultant = formData.consultant_id || formData.consultant_name.trim();
    const baseValidation = (
      hasConsultant &&
      formData.petition_type &&
      formData.designation_of_applicant.trim() &&
      formData.consultant_status &&
      formData.location
    );

    // If consultant status is "Active", withdrawal status is not required
    // If consultant status is "Inactive", withdrawal status is required
    if (formData.consultant_status === 'Active') {
      return baseValidation; // withdrawal_status not required when Active
    } else if (formData.consultant_status === 'Inactive') {
      return baseValidation && formData.withdrawal_status; // withdrawal_status required when Inactive
    } else {
      return baseValidation; // If no consultant status selected yet, don't require withdrawal status
    }
  };



  // Handle inline location updates
  const handleLocationUpdate = async (applicationId: string, newLocation: 'India' | 'USA') => {
    try {
      await updateApplication(applicationId, { location: newLocation });
      refetchApplications(); // Reload data
    } catch (error) {
      console.error('Error updating location:', error);
      alert('Failed to update location. Please try again.');
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this H1B tracking record?')) {
      try {
        await deleteApplication(id);
        refetchApplications(); // Reload data
      } catch (error) {
        console.error('Error deleting application:', error);
        alert('Error deleting application. Please try again.');
      }
    }
  };

  // Handle inline status updates
  const handleStatusUpdate = async (applicationId: string, newStatus: 'Not Filed' | 'Filed' | 'Pending' | 'Approved' | 'Denied') => {
    try {
      await updateApplication(applicationId, { case_status: newStatus });
      refetchApplications(); // Reload data
    } catch (error) {
      console.error('Error updating case status:', error);
      alert('Failed to update case status. Please try again.');
    }
  };

  // Handle row click to show detail view
  const handleRowClick = (application: H1BTrackingWithConsultant) => {
    setSelectedApplication(application);
    setShowDetailView(true);
  };

  // Close detail view
  const closeDetailView = () => {
    setShowDetailView(false);
    setSelectedApplication(null);
  };

  // Handle CSV export
  const handleExportCSV = () => {
    try {
      csvExportService.exportH1BTrackingCSV(applications);
    } catch (error) {
      console.error('Error exporting CSV:', error);
      alert('Error exporting CSV. Please try again.');
    }
  };

  // Calculate summary statistics
  const totalApplications = stats.total;
  const approvedCount = stats.byStatus['Approved'] || 0;
  const rfeCount = stats.byStatus['RFE'] || 0;
  const pendingCount = (stats.byStatus['Filed'] || 0) + (stats.byStatus['RFE'] || 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-gray-50 pb-4 mb-2">
        <div className="flex justify-between items-center">
          <div>
            {/* Title and description now handled by Header component */}
          </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={handleExportCSV}
            disabled={applications.length === 0}
            className={`px-4 py-2 rounded-lg flex items-center space-x-2 transition-colors ${
              applications.length === 0
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                : 'bg-green-600 text-white hover:bg-green-700'
            }`}
          >
            <Download className="h-5 w-5" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => setShowForm(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center space-x-2 transition-colors"
          >
            <Plus className="h-5 w-5" />
            <span>New H1B Application</span>
          </button>
        </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-blue-100 rounded-lg">
              <FileText className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total H1B Applications</p>
              <p className="text-2xl font-bold text-gray-900">{totalApplications}</p>
              <p className="text-xs text-gray-500">All time</p>
            </div>
          </div>
        </div>
        
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-green-100 rounded-lg">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Approved</p>
              <p className="text-2xl font-bold text-green-600">{approvedCount}</p>
              <p className="text-xs text-gray-500">Success rate: {Math.round((approvedCount / totalApplications) * 100)}%</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-yellow-100 rounded-lg">
              <AlertCircle className="h-6 w-6 text-yellow-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">RFEs</p>
              <p className="text-2xl font-bold text-yellow-600">{rfeCount}</p>
              <p className="text-xs text-gray-500">Require response</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-orange-100 rounded-lg">
              <Clock className="h-6 w-6 text-orange-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Currently Pending</p>
              <p className="text-2xl font-bold text-orange-600">{pendingCount}</p>
              <p className="text-xs text-gray-500">In process</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0 md:space-x-4">
          <div className="flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4 flex-1">
            {/* Search Bar */}
            <div className="flex-1 relative">
              <input
                type="text"
                placeholder="Search by consultant name, designation, receipt number..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Filter Dropdowns */}
            <div className="flex space-x-4">
              <select
                value={petitionTypeFilter}
                onChange={(e) => setPetitionTypeFilter(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">All Petition Types</option>
                <option value="New">New</option>
                <option value="Amendment/Extension">Amendment/Extension</option>
                <option value="Transfer">Transfer</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* H1B Applications Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Consultant
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Designation
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Filing Details
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Case Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Location
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Receipt Number
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Last Updated
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-gray-500">
                    Loading...
                  </td>
                </tr>
              ) : getFilteredApplications().length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-gray-500">
                    {applications.length === 0 ? 'No H1B tracking records found' : 'No records match your search criteria'}
                  </td>
                </tr>
              ) : (
                getFilteredApplications().map((application) => (
                  <tr
                    key={application.id}
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() => handleRowClick(application)}
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-gray-900">{application.consultant_name}</div>
                        <div className="text-sm text-gray-500">{application.consultant_email || application.consultant?.email}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {application.designation_of_applicant}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-gray-900">{application.petition_type}</div>
                        <div className="text-sm text-gray-500">Filed: {application.date_of_filing}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        value={application.case_status || 'Not Filed'}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleStatusUpdate(application.id, e.target.value as any);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs font-semibold rounded-full border-0 px-2 py-1 focus:ring-2 focus:ring-blue-500 bg-gray-100 text-gray-800"
                      >
                        <option value="Not Filed">Not Filed</option>
                        <option value="Filed">Filed</option>
                        <option value="Pending">Pending</option>
                        <option value="Approved">Approved</option>
                        <option value="Denied">Denied</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm font-medium text-gray-900">
                        {application.location}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-mono text-gray-900">{application.receipt_number || 'N/A'}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {application.status_last_updated || 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditForm(application);
                          }}
                          className="text-indigo-600 hover:text-indigo-900"
                          title="Edit"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(application.id);
                          }}
                          className="text-red-600 hover:text-red-900"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* H1B Application Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[9999] m-0">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="bg-white border-b border-gray-200 px-6 py-4 flex-shrink-0">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">
                  {selectedApplication ? 'Edit H1B Application' : 'New H1B Application'}
                </h3>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setSelectedApplication(null);
                    resetForm();
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6">
              <form onSubmit={handleFormSubmit} className="space-y-6">
              {/* Consultant Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Consultant Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="relative">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={consultantSearch}
                      onChange={(e) => handleConsultantNameChange(e.target.value)}
                      onFocus={() => setShowConsultantDropdown(true)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Type to search or enter manually"
                    />
                    {showConsultantDropdown && filteredConsultants.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                        {filteredConsultants.map(consultant => (
                          <div
                            key={consultant.id}
                            onClick={() => handleConsultantSelect(consultant)}
                            className="px-3 py-2 hover:bg-gray-100 cursor-pointer border-b border-gray-100 last:border-b-0"
                          >
                            <div className="font-medium text-gray-900">
                              {consultant.first_name} {consultant.last_name}
                            </div>
                            <div className="text-sm text-gray-600">
                              {consultant.company?.name || 'N/A'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Email
                    </label>
                    <input
                      type="email"
                      value={formData.consultant_email}
                      onChange={(e) => setFormData(prev => ({ ...prev, consultant_email: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter consultant email"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Designation *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.designation_of_applicant}
                      onChange={(e) => setFormData(prev => ({ ...prev, designation_of_applicant: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter job designation/title"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Wages
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formData.wages}
                      onChange={createNumericInputHandler(validateWage, (value) => setFormData(prev => ({ ...prev, wages: value })))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter wage amount"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Home Address
                    </label>
                    <input
                      type="text"
                      value={formData.home_address}
                      onChange={(e) => setFormData(prev => ({ ...prev, home_address: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter home address"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Client Address
                    </label>
                    <input
                      type="text"
                      value={formData.client_address}
                      onChange={(e) => setFormData(prev => ({ ...prev, client_address: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter client/worksite address"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Status *
                    </label>
                    <select
                      required
                      value={formData.consultant_status}
                      onChange={(e) => setFormData(prev => ({ ...prev, consultant_status: e.target.value as any }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">Select consultant status</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Location *
                    </label>
                    <select
                      required
                      value={formData.location}
                      onChange={(e) => setFormData(prev => ({ ...prev, location: e.target.value as any }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">Select location</option>
                      <option value="India">India</option>
                      <option value="USA">USA</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Withdrawal Status
                    </label>
                    <select
                      value={formData.withdrawal_status}
                      onChange={(e) => setFormData(prev => ({ ...prev, withdrawal_status: e.target.value as any }))}
                      disabled={formData.consultant_status === 'Active'}
                      className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                        formData.consultant_status === 'Active' ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : ''
                      }`}
                    >
                      <option value="">Select withdrawal status</option>
                      <option value="Pending">Pending</option>
                      <option value="Done">Done</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Application Details */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Application Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Petition Type *
                    </label>
                    <select
                      required
                      value={formData.petition_type}
                      onChange={(e) => setFormData(prev => ({ ...prev, petition_type: e.target.value as any }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">Select petition type</option>
                      <option value="New">New</option>
                      <option value="Amendment/Extension">Amendment/Extension</option>
                      <option value="Transfer">Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Receipt Number
                    </label>
                    <input
                      type="text"
                      value={formData.receipt_number}
                      onChange={(e) => setFormData(prev => ({ ...prev, receipt_number: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="MSC2490123456"
                    />
                  </div>
                </div>

                {/* Manual status and date fields */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Case Status *
                    </label>
                    <select
                      required
                      value={formData.case_status}
                      onChange={(e) => setFormData(prev => ({ ...prev, case_status: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">Choose one...</option>
                      <option value="Not Filed">Not Filed</option>
                      <option value="Filed">Filed</option>
                      <option value="Pending">Pending</option>
                      <option value="Approved">Approved</option>
                      <option value="Denied">Denied</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Date of Filing *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.date_of_filing}
                      onChange={(e) => setFormData(prev => ({ ...prev, date_of_filing: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status Last Updated
                    </label>
                    <input
                      type="date"
                      value={formData.status_last_updated}
                      onChange={(e) => setFormData(prev => ({ ...prev, status_last_updated: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>



              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes / USCIS Comments
                </label>
                <textarea
                  rows={4}
                  value={formData.notes}
                  onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Add any notes about this H1B application..."
                />
              </div>

              </form>
            </div>

            {/* Footer */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-3 space-y-3 space-y-reverse sm:space-y-0 p-6 border-t border-gray-200 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setSelectedApplication(null);
                  resetForm();
                }}
                className="w-full sm:w-auto px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleFormSubmit}
                disabled={isSubmitting || !isFormValid()}
                className={`w-full sm:w-auto px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors ${
                  (isSubmitting || !isFormValid()) ? 'opacity-50 cursor-not-allowed' : ''
                }`}
              >
                {isSubmitting
                  ? 'Saving...'
                  : selectedApplication ? 'Update Application' : 'Save Application'
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail View Modal */}
      {showDetailView && selectedApplication && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center p-6 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">H1B Application Details</h3>
              <button
                onClick={closeDetailView}
                className="text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Consultant Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Consultant Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Name</label>
                    <p className="text-sm text-gray-900">{selectedApplication.consultant_name}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Email</label>
                    <p className="text-sm text-gray-900">{selectedApplication.consultant_email || selectedApplication.consultant?.email || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Status</label>
                    <p className="text-sm text-gray-900">{selectedApplication.consultant_status}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Location</label>
                    <p className="text-sm text-gray-900">{selectedApplication.location}</p>
                  </div>
                </div>
              </div>

              {/* Application Details */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Application Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Date of Filing</label>
                    <p className="text-sm text-gray-900">{selectedApplication.date_of_filing}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Petition Type</label>
                    <p className="text-sm text-gray-900">{selectedApplication.petition_type}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Designation of Applicant</label>
                    <p className="text-sm text-gray-900">{selectedApplication.designation_of_applicant}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Wages</label>
                    <p className="text-sm text-gray-900">{selectedApplication.wages ? `$${selectedApplication.wages.toLocaleString()}` : 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Receipt Number</label>
                    <p className="text-sm text-gray-900">{selectedApplication.receipt_number || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Case Status</label>
                    <p className="text-sm text-gray-900">{selectedApplication.case_status || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Status Last Updated</label>
                    <p className="text-sm text-gray-900">{selectedApplication.status_last_updated || 'N/A'}</p>
                  </div>
                  {selectedApplication.withdrawal_status && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Withdrawal Status</label>
                      <p className="text-sm text-gray-900">{selectedApplication.withdrawal_status}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Address Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Address Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Client Address</label>
                    <p className="text-sm text-gray-900 whitespace-pre-wrap">{selectedApplication.client_address || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Home Address</label>
                    <p className="text-sm text-gray-900 whitespace-pre-wrap">{selectedApplication.home_address || 'N/A'}</p>
                  </div>
                </div>
              </div>

              {/* Notes */}
              {selectedApplication.notes && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-4">Notes</h4>
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-900 whitespace-pre-wrap">{selectedApplication.notes}</p>
                  </div>
                </div>
              )}

              {/* Timestamps */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Record Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Created At</label>
                    <p className="text-sm text-gray-900">{new Date(selectedApplication.created_at).toLocaleString()}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Last Updated</label>
                    <p className="text-sm text-gray-900">{new Date(selectedApplication.updated_at).toLocaleString()}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-3 p-6 border-t border-gray-200">
              <button
                onClick={() => {
                  closeDetailView();
                  openEditForm(selectedApplication);
                }}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
              >
                Edit Application
              </button>
              <button
                onClick={closeDetailView}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}