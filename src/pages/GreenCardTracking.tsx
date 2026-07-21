import React, { useState, useEffect } from 'react';
import { Plus, Eye, Edit, MessageSquare, FileText, Calendar, Users, CheckCircle, AlertCircle, Clock, XCircle, Trash2, Download } from 'lucide-react';
import { csvExportService, greenCardTrackingService } from '../services';
import { useProjectGreenCardTracking, useProjectConsultants, useProjectCompanies, useProjectAwareCRUD } from '../hooks/useProjectAwareData';
import type { GreenCardTrackingWithConsultant, Consultant, Company, GreenCardTracking } from '../types/database';



export default function GreenCardTracking() {
  // Use project-aware data hooks
  const { data: applications, isLoading: applicationsLoading, error: applicationsError, refetch: refetchApplications } = useProjectGreenCardTracking();
  const { data: consultants, isLoading: consultantsLoading, refetch: refetchConsultants } = useProjectConsultants();
  const { data: companies, isLoading: companiesLoading } = useProjectCompanies();
  const { create: createApplication, update: updateApplication, remove: deleteApplication } = useProjectAwareCRUD<GreenCardTracking>('green_card_tracking');
  const { create: createConsultant } = useProjectAwareCRUD<Consultant>('consultants');

  const loading = applicationsLoading || consultantsLoading || companiesLoading;
  const [showForm, setShowForm] = useState(false);
  const [showDetailView, setShowDetailView] = useState(false);
  const [selectedApplication, setSelectedApplication] = useState<GreenCardTrackingWithConsultant | null>(null);
  const [formData, setFormData] = useState({
    consultant_id: '',
    consultant_name: '', // For manual entry
    gc_category: '' as any,
    priority_date: '',
    case_number: '',
    job_title: '',
    perm_status: '' as any,
    i140_status: '' as any,
    i485_status: '' as any,
    // Enhanced I-140 fields
    i140_case_number: '',
    i140_case_status: 'Not Filed',
    i140_date_of_filing: '',
    i140_last_modified_date: '',
    // Enhanced I-485 fields
    i485_case_number: '',
    i485_case_status: 'Not Filed',
    i485_date_of_filing: '',
    i485_last_modified_date: '',
    notes: ''
  });

  // State for consultant search functionality
  const [consultantSearch, setConsultantSearch] = useState('');
  const [showConsultantDropdown, setShowConsultantDropdown] = useState(false);
  const [selectedConsultant, setSelectedConsultant] = useState<Consultant | null>(null);
  // Calculate stats from applications data
  const stats = React.useMemo(() => {
    const total = applications.length;
    const byStatus: Record<string, number> = {};
    const byCategory: Record<string, number> = {};

    applications.forEach(app => {
      // Count by status (simplified)
      const status = app.i485_status || app.i140_status || app.perm_status || 'Unknown';
      byStatus[status] = (byStatus[status] || 0) + 1;

      // Count by category
      const category = app.gc_category || 'Unknown';
      byCategory[category] = (byCategory[category] || 0) + 1;
    });

    return { total, byStatus, byCategory };
  }, [applications]);

  // Filter state variables
  const [categoryFilter, setCategoryFilter] = useState('');
  const [permStatusFilter, setPermStatusFilter] = useState('');
  const [i140StatusFilter, setI140StatusFilter] = useState('');
  const [i485StatusFilter, setI485StatusFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // State for form validation and submission control
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [filteredConsultants, setFilteredConsultants] = useState<Consultant[]>([]);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Data is automatically loaded by project-aware hooks

  // Update filtered consultants when consultants data changes
  useEffect(() => {
    if (consultantSearch) {
      const filtered = consultants.filter(consultant =>
        consultant.name.toLowerCase().includes(consultantSearch.toLowerCase())
      );
      setFilteredConsultants(filtered);
    } else {
      setFilteredConsultants(consultants);
    }
  }, [consultants, consultantSearch]);

  // Data loading is now handled by project-aware hooks

  const getStatusBadge = (status: string) => {
    const colors = {
      'Not Filed': 'bg-gray-100 text-gray-800',
      Filed: 'bg-blue-100 text-blue-800',
      Pending: 'bg-yellow-100 text-yellow-800',
      Approved: 'bg-green-100 text-green-800',
      Denied: 'bg-red-100 text-red-800'
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Approved':
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'Pending':
      case 'Filed':
        return <Clock className="h-4 w-4 text-blue-600" />;
      case 'Denied':
        return <XCircle className="h-4 w-4 text-red-600" />;
      default:
        return <FileText className="h-4 w-4 text-gray-600" />;
    }
  };

  // Check if all mandatory fields are filled
  const isFormValid = (): boolean => {
    // Check consultant information (either ID or name must be provided)
    const hasConsultant = formData.consultant_id || formData.consultant_name.trim();

    // Check all required fields
    return !!(
      hasConsultant &&
      formData.gc_category &&
      formData.perm_status &&
      formData.i140_case_status &&
      formData.i485_case_status
    );
  };

  // Validate form fields before submission
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    // Check consultant information (either ID or name must be provided)
    if (!formData.consultant_id && !formData.consultant_name.trim()) {
      errors.consultant = "Consultant name is required";
    }

    // Check GC category
    if (!formData.gc_category) {
      errors.gc_category = "GC Category is required";
    }

    // Check status fields
    if (!formData.perm_status) {
      errors.perm_status = "PERM Status is required";
    }
    if (!formData.i140_case_status) {
      errors.i140_case_status = "I-140 Status is required";
    }
    if (!formData.i485_case_status) {
      errors.i485_case_status = "I-485 Status is required";
    }

    // Update form errors state
    setFormErrors(errors);

    // Form is valid if there are no errors
    return Object.keys(errors).length === 0;
  };





  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent double submission
    if (isSubmitting) {
      return;
    }

    // Validate form before submission
    if (!validateForm()) {
      return;
    }

    // Set submitting state to disable button and show loading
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
          // Create new consultant automatically
          try {
            // Parse name into first_name and last_name
            const nameParts = formData.consultant_name.trim().split(' ');
            const firstName = nameParts[0] || '';
            const lastName = nameParts.slice(1).join(' ') || '';

            // Always create a dedicated "N/A Company" for auto-created consultants
            // This prevents data contamination from existing companies
            let defaultCompanyId = '';

            // Check if "N/A Company" already exists to avoid duplicates
            const existingNACompany = companies.find(c =>
              c.name === 'N/A'
            );

            if (existingNACompany) {
              defaultCompanyId = existingNACompany.id;
            } else {
              // Create a new "N/A" company with minimal data
              const defaultCompany = await companiesService.create({
                name: 'N/A',
                address: 'No address provided'
              });
              defaultCompanyId = defaultCompany.id;

              // Refresh companies list to include the new company
              const updatedCompanies = await companiesService.getAll();
              setCompanies(updatedCompanies);
            }

            // Create new consultant with minimal required data only
            // Explicitly set all fields to prevent any data contamination
            const consultantData = {
              first_name: firstName,
              last_name: lastName || undefined,
              name: formData.consultant_name.trim(), // This will be auto-updated by trigger
              email: '', // Empty string - no existing data
              phone: '', // Empty string - no existing data
              address: undefined, // Explicitly undefined - no address data
              company_id: defaultCompanyId,
              start_date: new Date().toISOString().split('T')[0], // Current date only
              end_date: undefined, // Explicitly undefined
              status: 'Active', // Default status only
              frequency: 'Monthly', // Default frequency only
              pay_rate: 0, // Zero - no rate data
              consultant_rate: 0, // Zero - no rate data
              adp_charges: 0, // Zero - no charges data
              payment_terms: 'Net 30' // Default terms only
            };

            const newConsultant = await createConsultant(consultantData);

            consultantId = newConsultant.id;

            // Show success message
            alert(`New consultant '${formData.consultant_name}' has been created and linked to this Green Card process.`);

            // Reload consultants list to include the new consultant
            await refetchConsultants();
          } catch (createError) {
            console.error('Error creating new consultant:', createError);
            alert('Error creating new consultant. Please try again or contact support.');
            setIsSubmitting(false); // Re-enable button on error
            return;
          }
        }
      }

      const submitData = {
        consultant_id: consultantId,
        gc_category: formData.gc_category,
        priority_date: formData.priority_date || undefined,
        case_number: formData.case_number || undefined,
        job_title: formData.job_title || undefined,
        perm_status: formData.perm_status,
        // Use manual status values
        i140_status: formData.i140_case_status,
        i485_status: formData.i485_case_status,
        // Enhanced I-140 fields
        i140_case_number: formData.i140_case_number || undefined,
        i140_case_status: formData.i140_case_status || undefined,
        i140_date_of_filing: formData.i140_date_of_filing || undefined,
        i140_last_modified_date: formData.i140_last_modified_date || undefined,
        // Enhanced I-485 fields
        i485_case_number: formData.i485_case_number || undefined,
        i485_case_status: formData.i485_case_status || undefined,
        i485_date_of_filing: formData.i485_date_of_filing || undefined,
        i485_last_modified_date: formData.i485_last_modified_date || undefined,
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
      refetchApplications(); // Reload data

      // Clear any form errors on successful submission
      setFormErrors({});
    } catch (error) {
      console.error('Error saving application:', error);
      alert('Error saving application. Please try again.');
    } finally {
      // Always re-enable the submit button after completion
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      consultant_id: '',
      consultant_name: '',
      gc_category: '',
      priority_date: '',
      case_number: '',
      job_title: '',
      perm_status: '',
      i140_status: '',
      i485_status: '',
      // Enhanced I-140 fields
      i140_case_number: '',
      i140_case_status: 'Not Filed',
      i140_date_of_filing: '',
      i140_last_modified_date: '',
      // Enhanced I-485 fields
      i485_case_number: '',
      i485_case_status: 'Not Filed',
      i485_date_of_filing: '',
      i485_last_modified_date: '',
      notes: ''
    });
    setConsultantSearch('');
    setSelectedConsultant(null);
    setShowConsultantDropdown(false);

    // Reset validation state
    setFormErrors({});
    setIsSubmitting(false);
  };

  const openEditForm = (application: GreenCardTrackingWithConsultant) => {
    setSelectedApplication(application);

    // Find the consultant for this application
    const consultant = consultants.find(c => c.id === application.consultant_id);

    setFormData({
      consultant_id: application.consultant_id,
      consultant_name: consultant?.name || '',
      gc_category: application.gc_category,
      priority_date: application.priority_date || '',
      case_number: application.case_number || '',
      job_title: application.job_title || '',
      perm_status: application.perm_status,
      i140_status: application.i140_status,
      i485_status: application.i485_status,
      // Enhanced I-140 fields
      i140_case_number: application.i140_case_number || '',
      i140_case_status: application.i140_case_status || '',
      i140_date_of_filing: application.i140_date_of_filing || '',
      i140_last_modified_date: application.i140_last_modified_date || '',
      // Enhanced I-485 fields
      i485_case_number: application.i485_case_number || '',
      i485_case_status: application.i485_case_status || '',
      i485_date_of_filing: application.i485_date_of_filing || '',
      i485_last_modified_date: application.i485_last_modified_date || '',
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
      consultant_name: consultant.name
    }));
    setShowConsultantDropdown(false);
  };

  // Handle manual consultant name entry
  const handleConsultantNameChange = (value: string) => {
    setConsultantSearch(value);
    setFormData(prev => ({
      ...prev,
      consultant_name: value,
      consultant_id: '' // Clear consultant_id when manually typing
    }));

    // Filter consultants based on search
    const filtered = consultants.filter(consultant =>
      consultant.name.toLowerCase().includes(value.toLowerCase())
    );
    setFilteredConsultants(filtered);
    setShowConsultantDropdown(value.length > 0);
  };



  // Filter applications based on search term and status filters
  const getFilteredApplications = () => {
    return applications.filter(application => {
      // Search term filter
      const searchMatch = !searchTerm ||
        application.consultant_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        application.case_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        application.job_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        application.notes?.toLowerCase().includes(searchTerm.toLowerCase());

      // Category filter
      const categoryMatch = !categoryFilter || application.gc_category.toLowerCase() === categoryFilter.toLowerCase();

      // PERM status filter
      const permStatusMatch = !permStatusFilter || application.perm_status.toLowerCase().replace(/\s+/g, '-') === permStatusFilter.toLowerCase();

      // I-140 status filter
      const i140StatusMatch = !i140StatusFilter || application.i140_status.toLowerCase().replace(/\s+/g, '-') === i140StatusFilter.toLowerCase();

      // I-485 status filter
      const i485StatusMatch = !i485StatusFilter || application.i485_status.toLowerCase().replace(/\s+/g, '-') === i485StatusFilter.toLowerCase();

      return searchMatch && categoryMatch && permStatusMatch && i140StatusMatch && i485StatusMatch;
    });
  };

  // Handle inline status updates
  const handlePermStatusUpdate = async (applicationId: string, newStatus: 'Not Filed' | 'Filed' | 'Approved' | 'Denied') => {
    try {
      await updateApplication(applicationId, { perm_status: newStatus });
      refetchApplications(); // Reload data
    } catch (error) {
      console.error('Error updating PERM status:', error);
      alert('Failed to update PERM status. Please try again.');
    }
  };

  const handleI140StatusUpdate = async (applicationId: string, newStatus: 'Not Filed' | 'Filed' | 'Pending' | 'Approved' | 'Denied') => {
    try {
      await updateApplication(applicationId, { i140_status: newStatus });
      refetchApplications(); // Reload data
    } catch (error) {
      console.error('Error updating I-140 status:', error);
      alert('Failed to update I-140 status. Please try again.');
    }
  };

  const handleI485StatusUpdate = async (applicationId: string, newStatus: 'Not Filed' | 'Filed' | 'Pending' | 'Approved' | 'Denied') => {
    try {
      await updateApplication(applicationId, { i485_status: newStatus });
      refetchApplications(); // Reload data
    } catch (error) {
      console.error('Error updating I-485 status:', error);
      alert('Failed to update I-485 status. Please try again.');
    }
  };



  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this green card tracking record?')) {
      try {
        await deleteApplication(id);
        refetchApplications(); // Reload data
      } catch (error) {
        console.error('Error deleting application:', error);
        alert('Error deleting application. Please try again.');
      }
    }
  };

  // Handle row click to show detail view
  const handleRowClick = (application: GreenCardTrackingWithConsultant) => {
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
      csvExportService.exportGreenCardTrackingCSV(applications);
    } catch (error) {
      console.error('Error exporting CSV:', error);
      alert('Error exporting CSV. Please try again.');
    }
  };

  // Calculate summary statistics
  const totalProcesses = stats.total;
  const gcApproved = stats.byStatus['Green Card Approved'] || 0;
  const pendingI140 = Object.entries(stats.byStatus).filter(([status]) =>
    status.includes('I-140') && (status.includes('Pending') || status.includes('Filed'))).reduce((sum, [, count]) => sum + count, 0);
  const pendingI485 = Object.entries(stats.byStatus).filter(([status]) =>
    status.includes('I-485') && (status.includes('Pending') || status.includes('Filed'))).reduce((sum, [, count]) => sum + count, 0);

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
              <span>New GC Process</span>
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
              <p className="text-sm font-medium text-gray-600">Total GC Processes Started</p>
              <p className="text-2xl font-bold text-gray-900">{totalProcesses}</p>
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
              <p className="text-sm font-medium text-gray-600">GC Approved</p>
              <p className="text-2xl font-bold text-green-600">{gcApproved}</p>
              <p className="text-xs text-gray-500">I-485 approved</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-yellow-100 rounded-lg">
              <Clock className="h-6 w-6 text-yellow-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Pending I-140</p>
              <p className="text-2xl font-bold text-yellow-600">{pendingI140}</p>
              <p className="text-xs text-gray-500">In process</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-3 bg-orange-100 rounded-lg">
              <AlertCircle className="h-6 w-6 text-orange-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Pending I-485</p>
              <p className="text-2xl font-bold text-orange-600">{pendingI485}</p>
              <p className="text-xs text-gray-500">Final stage</p>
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
                placeholder="Search by consultant name, case number, job title..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Filter Dropdowns */}
            <div className="flex flex-wrap space-x-2 space-y-2 md:space-y-0">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">All Categories</option>
                <option value="EB1">EB1</option>
                <option value="EB2">EB2</option>
                <option value="EB3">EB3</option>
                <option value="EB2-NIW">EB2-NIW</option>
              </select>
              <select
                value={permStatusFilter}
                onChange={(e) => setPermStatusFilter(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">PERM Status</option>
                <option value="not-filed">Not Filed</option>
                <option value="filed">Filed</option>
                <option value="approved">Approved</option>
                <option value="denied">Denied</option>
              </select>
              <select
                value={i140StatusFilter}
                onChange={(e) => setI140StatusFilter(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">I-140 Status</option>
                <option value="not-filed">Not Filed</option>
                <option value="filed">Filed</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="denied">Denied</option>
              </select>
              <select
                value={i485StatusFilter}
                onChange={(e) => setI485StatusFilter(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">I-485 Status</option>
                <option value="not-filed">Not Filed</option>
                <option value="filed">Filed</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="denied">Denied</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Green Card Applications Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Consultant
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Company Vendor
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Category
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Case Number
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Job Title
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  PERM Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  I-140 Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  I-485 Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-4 text-center text-gray-500">
                    Loading...
                  </td>
                </tr>
              ) : getFilteredApplications().length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-4 text-center text-gray-500">
                    {applications.length === 0 ? 'No green card tracking records found' : 'No records match your search criteria'}
                  </td>
                </tr>
              ) : (
                getFilteredApplications().map((application) => {
                  // Find the consultant to get company information
                  const consultant = consultants.find(c => c.id === application.consultant_id);
                  const company = companies.find(c => c.id === consultant?.company_id);
                  const companyName = company?.name || 'N/A';

                  return (
                    <tr
                      key={application.id}
                      className="hover:bg-gray-50 cursor-pointer"
                      onClick={() => handleRowClick(application)}
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{application.consultant_name}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {companyName === 'N/A' ? 'N/A' : companyName}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-purple-100 text-purple-800">
                          {application.gc_category}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {application.case_number || 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {application.job_title || 'N/A'}
                      </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        value={application.perm_status}
                        onChange={(e) => {
                          e.stopPropagation();
                          handlePermStatusUpdate(application.id, e.target.value as any);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className={`text-xs font-semibold rounded-full border-0 px-2 py-1 focus:ring-2 focus:ring-blue-500 ${getStatusBadge(application.perm_status)}`}
                      >
                        <option value="Not Filed">Not Filed</option>
                        <option value="Filed">Filed</option>
                        <option value="Approved">Approved</option>
                        <option value="Denied">Denied</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        value={application.i140_status}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleI140StatusUpdate(application.id, e.target.value as any);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className={`text-xs font-semibold rounded-full border-0 px-2 py-1 focus:ring-2 focus:ring-blue-500 ${getStatusBadge(application.i140_status)}`}
                      >
                        <option value="Not Filed">Not Filed</option>
                        <option value="Filed">Filed</option>
                        <option value="Pending">Pending</option>
                        <option value="Approved">Approved</option>
                        <option value="Denied">Denied</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        value={application.i485_status}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleI485StatusUpdate(application.id, e.target.value as any);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className={`text-xs font-semibold rounded-full border-0 px-2 py-1 focus:ring-2 focus:ring-blue-500 ${getStatusBadge(application.i485_status)}`}
                      >
                        <option value="Not Filed">Not Filed</option>
                        <option value="Filed">Filed</option>
                        <option value="Pending">Pending</option>
                        <option value="Approved">Approved</option>
                        <option value="Denied">Denied</option>
                      </select>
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Green Card Application Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">
                  {selectedApplication ? 'Edit Green Card Process' : 'New Green Card Process'}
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
            
            <form onSubmit={handleFormSubmit} className="p-6 space-y-6">
              {/* Consultant Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Consultant Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                            className="px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                          >
                            {consultant.name}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Job Title
                    </label>
                    <input
                      type="text"
                      value={formData.job_title}
                      onChange={(e) => setFormData(prev => ({ ...prev, job_title: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Software Engineer"
                    />
                  </div>
                </div>
              </div>

              {/* Green Card Details */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Green Card Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      GC Category *
                    </label>
                    <select
                      required
                      value={formData.gc_category}
                      onChange={(e) => setFormData(prev => ({ ...prev, gc_category: e.target.value as any }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">Choose one...</option>
                      <option value="EB1">EB1</option>
                      <option value="EB2">EB2</option>
                      <option value="EB3">EB3</option>
                      <option value="EB2-NIW">EB2-NIW</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Priority Date
                    </label>
                    <input
                      type="date"
                      value={formData.priority_date}
                      onChange={(e) => setFormData(prev => ({ ...prev, priority_date: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      PERM Status *
                    </label>
                    <select
                      required
                      value={formData.perm_status}
                      onChange={(e) => setFormData(prev => ({ ...prev, perm_status: e.target.value as any }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">Choose one...</option>
                      <option value="Not Filed">Not Filed</option>
                      <option value="Filed">Filed</option>
                      <option value="Approved">Approved</option>
                      <option value="Denied">Denied</option>
                    </select>
                    <p className="text-xs text-gray-500 mt-1">Select 'Not Filed' for EB1 and EB2-NIW</p>
                  </div>
                </div>

                {/* Legacy Case Number Field (moved here to be near PERM-related fields) */}
                <div className="mt-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Case Number (Legacy)
                  </label>
                  <input
                    type="text"
                    value={formData.case_number}
                    onChange={(e) => setFormData(prev => ({ ...prev, case_number: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="G-100-24347-538020"
                  />
                  <p className="text-xs text-gray-500 mt-1">Legacy case number field - use I-140/I-485 specific fields below</p>
                </div>
              </div>

              {/* Status Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Status Information</h4>

                {/* I-140 Section */}
                <div className="mb-6 p-4 bg-blue-50 rounded-lg">
                  <h5 className="text-sm font-semibold text-blue-900 mb-3">I-140 Petition</h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        I-140 Case Number
                      </label>
                      <input
                        type="text"
                        value={formData.i140_case_number}
                        onChange={(e) => setFormData(prev => ({ ...prev, i140_case_number: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="IOE0923724266"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Case Status *
                      </label>
                      <select
                        required
                        value={formData.i140_case_status}
                        onChange={(e) => setFormData(prev => ({ ...prev, i140_case_status: e.target.value }))}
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
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Date of Filing
                      </label>
                      <input
                        type="date"
                        value={formData.i140_date_of_filing}
                        onChange={(e) => setFormData(prev => ({ ...prev, i140_date_of_filing: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Last Modified Date
                      </label>
                      <input
                        type="date"
                        value={formData.i140_last_modified_date}
                        onChange={(e) => setFormData(prev => ({ ...prev, i140_last_modified_date: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>
                </div>

                {/* I-485 Section */}
                <div className="mb-6 p-4 bg-green-50 rounded-lg">
                  <h5 className="text-sm font-semibold text-green-900 mb-3">I-485 Application</h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        I-485 Case Number
                      </label>
                      <input
                        type="text"
                        value={formData.i485_case_number}
                        onChange={(e) => setFormData(prev => ({ ...prev, i485_case_number: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="IOE0923724266"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Case Status *
                      </label>
                      <select
                        required
                        value={formData.i485_case_status}
                        onChange={(e) => setFormData(prev => ({ ...prev, i485_case_status: e.target.value }))}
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
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Date of Filing
                      </label>
                      <input
                        type="date"
                        value={formData.i485_date_of_filing}
                        onChange={(e) => setFormData(prev => ({ ...prev, i485_date_of_filing: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Last Modified Date
                      </label>
                      <input
                        type="date"
                        value={formData.i485_last_modified_date}
                        onChange={(e) => setFormData(prev => ({ ...prev, i485_last_modified_date: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes / Comments
                </label>
                <textarea
                  rows={4}
                  value={formData.notes}
                  onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Add any notes about this green card process..."
                />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-3 space-y-3 space-y-reverse sm:space-y-0">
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
                  type="submit"
                  disabled={isSubmitting || !isFormValid()}
                  className={`w-full sm:w-auto px-4 py-2 rounded-md transition-colors ${
                    isSubmitting || !isFormValid()
                      ? 'bg-gray-400 text-white cursor-not-allowed opacity-50'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {isSubmitting
                    ? (selectedApplication ? 'Updating...' : 'Saving...')
                    : (selectedApplication ? 'Update Process' : 'Save Process')
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail View Modal */}
      {showDetailView && selectedApplication && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center p-6 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">Green Card Process Details</h3>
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
                    <label className="block text-sm font-medium text-gray-700">Company</label>
                    <p className="text-sm text-gray-900">
                      {(() => {
                        const consultant = consultants.find(c => c.id === selectedApplication.consultant_id);
                        const company = companies.find(c => c.id === consultant?.company_id);
                        return company?.name || 'N/A';
                      })()}
                    </p>
                  </div>
                </div>
              </div>

              {/* Green Card Details */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Green Card Process Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">GC Category</label>
                    <p className="text-sm text-gray-900">{selectedApplication.gc_category}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Priority Date</label>
                    <p className="text-sm text-gray-900">{selectedApplication.priority_date || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Case Number</label>
                    <p className="text-sm text-gray-900">{selectedApplication.case_number || 'N/A'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Job Title</label>
                    <p className="text-sm text-gray-900">{selectedApplication.job_title || 'N/A'}</p>
                  </div>
                </div>
              </div>

              {/* Status Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Status Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 p-4 rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">PERM Status</label>
                    <p className="text-sm text-gray-900">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        selectedApplication.perm_status === 'Approved' ? 'bg-green-100 text-green-800' :
                        selectedApplication.perm_status === 'Filed' ? 'bg-yellow-100 text-yellow-800' :
                        selectedApplication.perm_status === 'Denied' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {selectedApplication.perm_status}
                      </span>
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">I-140 Status</label>
                    <p className="text-sm text-gray-900">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        selectedApplication.i140_status === 'Approved' ? 'bg-green-100 text-green-800' :
                        selectedApplication.i140_status === 'Filed' || selectedApplication.i140_status === 'Pending' ? 'bg-yellow-100 text-yellow-800' :
                        selectedApplication.i140_status === 'Denied' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {selectedApplication.i140_status}
                      </span>
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">I-485 Status</label>
                    <p className="text-sm text-gray-900">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        selectedApplication.i485_status === 'Approved' ? 'bg-green-100 text-green-800' :
                        selectedApplication.i485_status === 'Filed' || selectedApplication.i485_status === 'Pending' ? 'bg-yellow-100 text-yellow-800' :
                        selectedApplication.i485_status === 'Denied' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {selectedApplication.i485_status}
                      </span>
                    </p>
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
                Edit Process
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