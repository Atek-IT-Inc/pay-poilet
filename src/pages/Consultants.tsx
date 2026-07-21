import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Filter, Edit, Eye, X, Trash2 } from 'lucide-react';
import { useProjectConsultants, useProjectCompanies, useProjectAwareCRUD } from '../hooks/useProjectAwareData';
import { useProject } from '../context/ProjectContext';
import { projectAwareCompaniesService } from '../services/projectAwareServices';
import { companyContactsService, type ConsultantWithCompany, type Company, type CompanyContact } from '../services';
import { settingsService } from '../services/utilityServices';
import { toastService } from '../services/toastService';
import { userLimitService } from '../services/userLimitService';
import { validateCurrency, createNumericInputHandler } from '../utils/inputValidation';
import { usePagination } from '../hooks/usePagination';
import Pagination from '../components/Pagination';

// Phone validation utility
const validatePhoneNumber = (phone: string): boolean => {
  // Clean the phone number but preserve structure for pattern matching
  const cleanPhone = phone.replace(/[\s\-\(\)]/g, '');

  // USA patterns: +1 followed by exactly 10 digits
  const usaPatterns = [
    /^\+1\d{10}$/,  // +12345551234
    /^1\d{10}$/,    // 12345551234
    /^\d{10}$/      // 2345551234 (assuming USA if 10 digits)
  ];

  // India patterns: +91 followed by exactly 10 digits
  const indiaPatterns = [
    /^\+91\d{10}$/,  // +919876543210
    /^91\d{10}$/     // 919876543210
  ];

  // Test against all patterns
  const isValidUSA = usaPatterns.some(pattern => pattern.test(cleanPhone));
  const isValidIndia = indiaPatterns.some(pattern => pattern.test(cleanPhone));

  return isValidUSA || isValidIndia;
};

// Format phone number input to allow only valid characters
const formatPhoneInput = (value: string): string => {
  // Allow digits, spaces, hyphens, parentheses, and plus sign
  return value.replace(/[^\d\s\-\(\)\+]/g, '');
};

export default function Consultants() {
  const [searchParams] = useSearchParams();
  const { currentProject } = useProject();
  const { data: consultants, isLoading: consultantsLoading, error: consultantsError, refetch: refetchConsultants } = useProjectConsultants();
  const { data: companies, isLoading: companiesLoading, error: companiesError } = useProjectCompanies();
  const consultantsCRUD = useProjectAwareCRUD<ConsultantWithCompany>('consultants');
  const loading = consultantsLoading || companiesLoading;
  const error = consultantsError || companiesError;
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [frequencyFilter, setFrequencyFilter] = useState('');
  const [selectedConsultant, setSelectedConsultant] = useState<ConsultantWithCompany | null>(null);
  const [viewConsultant, setViewConsultant] = useState<ConsultantWithCompany | null>(null);
  const [showMoreMenu, setShowMoreMenu] = useState<string | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<{show: boolean, consultant: ConsultantWithCompany | null}>({show: false, consultant: null});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [employerTaxPercentage, setEmployerTaxPercentage] = useState<number>(9); // Default fallback

  // State for inline editing
  const [editingConsultant, setEditingConsultant] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<'frequency' | null>(null);

  // State for existing consultant search functionality
  const [existingConsultantSearch, setExistingConsultantSearch] = useState('');
  const [showExistingConsultantDropdown, setShowExistingConsultantDropdown] = useState(false);
  const [selectedExistingConsultant, setSelectedExistingConsultant] = useState<ConsultantWithCompany | null>(null);
  const [formData, setFormData] = useState({
    // Consultant Information (maps to consultants table)
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    address: '',
    company_id: '',
    start_date: '',
    end_date: '',
    status: 'Active' as const,
    frequency: 'Weekly' as const,
    pay_rate: '',
    consultant_rate: '',
    adp_charges: '',
    payment_terms: 'Net 30' as const,
    location: 'USA' as const,
    // Company Information (maps to companies table)
    clientCompany: '',
    clientAddress: '',
    // Form-specific fields for better UX
    startDate: '',
    endDate: '',
    payRate: '',
    consultantRate: '',
    adpCharges: '',
    paymentTerms: 'Net 30' as const,
    // Contact Information (maps to company_contacts table)
    contactEmails: [''],
    contactPhones: ['']
  });

  // Data is now loaded automatically by the hooks

  // Close more menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showMoreMenu) {
        setShowMoreMenu(null);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [showMoreMenu]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (editingConsultant) {
        const target = event.target as Element;
        // Check if the click is outside the dropdown
        const dropdownElement = document.querySelector(`[data-frequency-dropdown-id="${editingConsultant}"]`);
        if (dropdownElement && !dropdownElement.contains(target)) {
          setEditingConsultant(null);
          setEditingField(null);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [editingConsultant]);

  // Close existing consultant dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showExistingConsultantDropdown) {
        const target = event.target as Element;
        // Check if the click is outside the dropdown container and input field
        const dropdownContainer = document.querySelector('.existing-consultant-dropdown-container');
        if (dropdownContainer && !dropdownContainer.contains(target)) {
          setShowExistingConsultantDropdown(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showExistingConsultantDropdown]);

  // Load employer tax percentage from settings
  useEffect(() => {
    const loadEmployerTaxPercentage = async () => {
      try {
        const taxPercentage = await settingsService.getValue('adp_charge_percentage', currentProject?.id);
        if (taxPercentage) {
          setEmployerTaxPercentage(parseFloat(taxPercentage));
        }
      } catch (error) {
        console.error('Error loading employer tax percentage:', error);
        // Keep default value of 9%
      }
    };

    if (currentProject) {
      loadEmployerTaxPercentage();
    }
  }, [currentProject]);

  const getStatusBadge = (status: string) => {
    const colors = {
      Active: 'bg-green-100 text-green-800',
      Inactive: 'bg-red-100 text-red-800',
      'Not Started': 'bg-yellow-100 text-yellow-800',
      'Waiting for Payment': 'bg-blue-100 text-blue-800',
      'Contract End': 'bg-gray-100 text-gray-800',
      'On Hold': 'bg-purple-100 text-purple-800'
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  const getFrequencyBadge = (frequency: string) => {
    const colors = {
      Weekly: 'bg-blue-100 text-blue-800',
      'Bi-weekly': 'bg-purple-100 text-purple-800',
      Monthly: 'bg-green-100 text-green-800'
    };
    return colors[frequency as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  // Handle inline status update for consultants
  const handleStatusUpdate = async (consultantId: string, newStatus: 'Active' | 'Inactive' | 'Not Started' | 'Waiting for Payment' | 'Contract End' | 'On Hold') => {
    try {
      const updateData: any = { status: newStatus };

      // If status changes to Contract End, prompt for end date
      if (newStatus === 'Contract End') {
        const consultant = consultants.find(c => c.id === consultantId);
        if (consultant && !consultant.end_date) {
          const endDate = prompt('Contract End status requires an end date. Please enter end date (YYYY-MM-DD):');
          if (endDate) {
            updateData.end_date = endDate;
          }
        }
      }

      await consultantsCRUD.update(consultantId, updateData);
      await refetchConsultants();
    } catch (error) {
      console.error('Error updating consultant status:', error);
      alert('Failed to update consultant status. Please try again.');
    }
  };

  // Handle inline frequency update for consultants
  const handleFrequencyUpdate = async (consultantId: string, newFrequency: 'Weekly' | 'Bi-weekly' | 'Monthly') => {
    try {
      await consultantsCRUD.update(consultantId, { frequency: newFrequency });
      await refetchConsultants();
      setEditingConsultant(null);
      setEditingField(null);
      toastService.success('Frequency updated successfully');

      // Dispatch custom event to notify other pages about frequency change
      window.dispatchEvent(new CustomEvent('consultantFrequencyChanged', {
        detail: { consultantId, newFrequency }
      }));
    } catch (error) {
      console.error('Error updating consultant frequency:', error);
      toastService.error('Failed to update frequency. Please try again.');
    }
  };

  // Check if all mandatory fields are filled
  const isFormValid = () => {
    const requiredFields = [
      formData.first_name?.trim(),  // Updated to use first_name instead of name
      formData.last_name?.trim(),   // Now mandatory
      formData.email?.trim(),
      formData.phone?.trim(),
      (formData.clientCompany?.trim() || formData.company_id?.trim()),
      (formData.startDate?.trim() || formData.start_date?.trim()),
      formData.payRate?.trim(),
      formData.consultantRate?.trim(),
      formData.adpCharges?.trim(),
      formData.contactEmails?.[0]?.trim(),
      formData.contactPhones?.[0]?.trim()
    ];

    // Additional validation for Contract End status
    if (formData.status === 'Contract End' && !formData.endDate?.trim() && !formData.end_date?.trim()) {
      return false;
    }

    return requiredFields.every(field => field && field.length > 0);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent double submission
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      // Debug: Log current form data
      console.log('Form data at submission:', formData);

      // Check consultant limits before creating new consultant
      if (!selectedConsultant && currentProject) {
        const validation = await userLimitService.validateUserCreation(currentProject.id, 'consultant');
        if (!validation.allowed) {
          setFormErrors({
            submit: validation.reason || 'Cannot create consultant due to project limits.'
          });
          return;
        }
      }

      // Validate required fields with specific error messages
      const missingFields = [];

      if (!formData.first_name?.trim()) missingFields.push('First Name');
      if (!formData.last_name?.trim()) missingFields.push('Last Name');
      if (!formData.email?.trim()) missingFields.push('Consultant Email');
      if (!formData.phone?.trim()) missingFields.push('Consultant Phone');
      if (!formData.clientCompany?.trim() && !formData.company_id?.trim()) missingFields.push('Company Name');
      if (!formData.startDate?.trim() && !formData.start_date?.trim()) missingFields.push('Start Date');

      // Special validation for Contract End status
      if (formData.status === 'Contract End' && !formData.endDate?.trim() && !formData.end_date?.trim()) {
        missingFields.push('End Date (required when status is Contract End)');
      }

      // Email uniqueness validation removed to allow same consultant with different companies

      if (missingFields.length > 0) {
        throw new Error(`Please fill in the following required fields: ${missingFields.join(', ')}`);
      }

      // Validate numeric fields
      const payRate = parseFloat(formData.payRate || formData.pay_rate);
      const consultantRate = parseFloat(formData.consultantRate || formData.consultant_rate);
      const adpCharges = parseFloat(formData.adpCharges || formData.adp_charges);

      if (isNaN(payRate) || isNaN(consultantRate) || isNaN(adpCharges)) {
        throw new Error('Please enter valid numeric values for rates and charges');
      }

      // Handle company creation/selection
      let companyId = formData.company_id;

      // If no company_id but we have clientCompany, we need to create or find the company
      if (!companyId && formData.clientCompany?.trim()) {
        // For now, we'll need to create a company or find existing one
        // This is a simplified approach - in production you might want a proper company selection
        const existingCompany = companies.find(c =>
          c.name.toLowerCase() === formData.clientCompany.toLowerCase()
        );

        if (existingCompany) {
          companyId = existingCompany.id;

          // For existing companies, create contact information if provided
          try {
            const contactEmails = formData.contactEmails.filter(email => email.trim());
            const contactPhones = formData.contactPhones.filter(phone => phone.trim());

            // Create contacts for each email (with corresponding phone if available)
            for (let i = 0; i < contactEmails.length; i++) {
              const email = contactEmails[i].trim();
              const phone = contactPhones[i]?.trim() || '';

              // Check if this contact already exists to avoid duplicates
              const existingContacts = await companyContactsService.getByCompanyId(companyId);
              const contactExists = existingContacts.some(contact =>
                contact.email.toLowerCase() === email.toLowerCase()
              );

              if (!contactExists) {
                await companyContactsService.create({
                  company_id: companyId,
                  contact_person_name: '', // Don't use consultant name
                  email: email,
                  phone: phone || undefined
                });
              }
            }
          } catch (contactError) {
            console.warn('Failed to create company contacts for existing company:', contactError);
            // Don't fail the whole operation if contact creation fails
          }
        } else {
          // Create new company
          try {
            if (!currentProject) throw new Error('No project selected');
            const newCompany = await projectAwareCompaniesService.create({
              name: formData.clientCompany.trim(),
              address: formData.clientAddress?.trim() || ''
            }, currentProject.id);
            companyId = newCompany.id;

            // Create company contacts from the contact emails and phones arrays
            try {
              const contactEmails = formData.contactEmails.filter(email => email.trim());
              const contactPhones = formData.contactPhones.filter(phone => phone.trim());

              // Create contacts for each email (with corresponding phone if available)
              for (let i = 0; i < contactEmails.length; i++) {
                const email = contactEmails[i].trim();
                const phone = contactPhones[i]?.trim() || '';

                await companyContactsService.create({
                  company_id: companyId,
                  contact_person_name: '', // Don't use consultant name
                  email: email,
                  phone: phone || undefined
                });
              }

              // For phone-only contacts (phones without corresponding emails),
              // we'll skip them since email is required in the database
              // In the future, we could modify the database to make email optional

            } catch (contactError) {
              console.warn('Failed to create company contacts:', contactError);
              // Don't fail the whole operation if contact creation fails
            }
          } catch (companyError) {
            console.error('Error creating company:', companyError);
            throw new Error('Failed to create company. Please try again.');
          }
        }
      }

      // Final validation to ensure we have a company_id
      if (!companyId) {
        throw new Error('Company information is required. Please provide a company name.');
      }

      const consultantData = {
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(), // Now mandatory, no need for undefined fallback
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        address: formData.address?.trim() || undefined,
        company_id: companyId,
        start_date: formData.startDate || formData.start_date,
        end_date: formData.endDate || formData.end_date || undefined,
        status: formData.status,
        frequency: formData.frequency,
        pay_rate: payRate,
        consultant_rate: consultantRate,
        adp_charges: adpCharges,
        payment_terms: formData.paymentTerms || formData.payment_terms,
        location: formData.location
      };

      console.log('Submitting consultant data:', consultantData);

      if (selectedConsultant) {
        await consultantsCRUD.update(selectedConsultant.id, consultantData);

        // For edit mode, update company contacts
        try {
          // Get current company contacts
          const existingContacts = await companyContactsService.getByCompanyId(companyId);

          // Delete existing contacts (we'll recreate them)
          for (const contact of existingContacts) {
            await companyContactsService.delete(contact.id);
          }

          // Create new contacts from form data
          const contactEmails = formData.contactEmails.filter(email => email.trim());
          const contactPhones = formData.contactPhones.filter(phone => phone.trim());

          for (let i = 0; i < contactEmails.length; i++) {
            const email = contactEmails[i].trim();
            const phone = contactPhones[i]?.trim() || '';

            await companyContactsService.create({
              company_id: companyId,
              contact_person_name: '',
              email: email,
              phone: phone || undefined
            });
          }
        } catch (contactError) {
          console.warn('Failed to update company contacts:', contactError);
          // Don't fail the whole operation if contact update fails
        }
      } else {
        await consultantsCRUD.create(consultantData);
      }

      // Refresh the consultants list
      await refetchConsultants();

      setShowForm(false);
      setSelectedConsultant(null);
      resetForm();
      setFormErrors({}); // Clear any previous form errors
    } catch (err: any) {
      console.error('Error saving consultant:', err);

      // Provide more specific error messages
      let errorMessage = 'Failed to save consultant. ';
      if (err.message) {
        errorMessage += err.message;
      } else if (err.details) {
        errorMessage += err.details;
      } else if (err.hint) {
        errorMessage += err.hint;
      } else {
        errorMessage += 'Please check all fields and try again.';
      }

      setError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setIsSubmitting(false);
    setFormData({
      // Consultant Information (maps to consultants table)
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      address: '',
      company_id: '',
      start_date: '',
      end_date: '',
      status: 'Active',
      frequency: 'Weekly',
      pay_rate: '',
      consultant_rate: '',
      adp_charges: '',
      payment_terms: 'Net 30',
      location: 'India',
      // Company Information (maps to companies table)
      clientCompany: '',
      clientAddress: '',
      // Form-specific fields for better UX
      startDate: '',
      endDate: '',
      payRate: '',
      consultantRate: '',
      adpCharges: '',
      paymentTerms: 'Net 30',
      // Contact Information (maps to company_contacts table)
      contactEmails: [''],
      contactPhones: ['']
    });

    // Reset existing consultant search fields
    setExistingConsultantSearch('');
    setSelectedExistingConsultant(null);
    setShowExistingConsultantDropdown(false);

    // Clear form errors
    setFormErrors({});
  };

  // Helper functions for managing contact arrays
  const addContactField = (fieldName: 'contactEmails' | 'contactPhones') => {
    setFormData(prev => ({
      ...prev,
      [fieldName]: [...prev[fieldName], '']
    }));
  };

  const updateContactField = (fieldName: 'contactEmails' | 'contactPhones', index: number, value: string) => {
    setFormData(prev => ({
      ...prev,
      [fieldName]: prev[fieldName].map((item, i) => i === index ? value : item)
    }));
  };

  const removeContactField = (fieldName: 'contactEmails' | 'contactPhones', index: number) => {
    setFormData(prev => ({
      ...prev,
      [fieldName]: prev[fieldName].filter((_, i) => i !== index)
    }));
  };

  // Handle existing consultant selection from dropdown
  const handleExistingConsultantSelect = (consultant: ConsultantWithCompany) => {
    setSelectedExistingConsultant(consultant);
    setExistingConsultantSearch(`${consultant.first_name} ${consultant.last_name || ''}`.trim() + ` (${consultant.company?.name || 'Unknown Company'})`);

    // Auto-populate consultant information
    setFormData(prev => ({
      ...prev,
      first_name: consultant.first_name,
      last_name: consultant.last_name || '',
      email: consultant.email,
      phone: consultant.phone,
      address: consultant.address || '',
      // Clear company and other fields for new registration
      company_id: '',
      clientCompany: '',
      clientAddress: '',
      start_date: '',
      end_date: '',
      status: 'Active',
      frequency: 'Weekly',
      pay_rate: '',
      consultant_rate: '',
      adp_charges: '',
      payment_terms: 'Net 30',
      // Form-specific fields
      startDate: '',
      endDate: '',
      payRate: '',
      consultantRate: '',
      adpCharges: '',
      paymentTerms: 'Net 30',
      // Clear contact information for new company
      contactEmails: [''],
      contactPhones: ['']
    }));

    setShowExistingConsultantDropdown(false);
  };

  // Handle manual consultant name entry in existing consultant search
  const handleExistingConsultantNameChange = (value: string) => {
    setExistingConsultantSearch(value);
    setShowExistingConsultantDropdown(value.length > 0);

    // If user clears the search, reset the selected consultant and clear form fields
    if (!value.trim()) {
      setSelectedExistingConsultant(null);
      // Clear all auto-populated form fields
      setFormData(prev => ({
        ...prev,
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        address: '',
        company_id: '',
        clientCompany: '',
        clientAddress: '',
        start_date: '',
        end_date: '',
        status: 'Active',
        frequency: 'Weekly',
        pay_rate: '',
        consultant_rate: '',
        adp_charges: '',
        payment_terms: 'Net 30',
        // Form-specific fields
        startDate: '',
        endDate: '',
        payRate: '',
        consultantRate: '',
        adpCharges: '',
        paymentTerms: 'Net 30',
        // Clear contact information
        contactEmails: [''],
        contactPhones: ['']
      }));
    }
  };

  // Filter consultants based on search for existing consultant dropdown
  const filteredExistingConsultants = consultants.filter(consultant => {
    const fullName = `${consultant.first_name} ${consultant.last_name || ''}`.trim();
    const searchTerm = existingConsultantSearch.toLowerCase();
    return fullName.toLowerCase().includes(searchTerm) ||
           consultant.email.toLowerCase().includes(searchTerm) ||
           consultant.company?.name?.toLowerCase().includes(searchTerm);
  });

  const openEditForm = async (consultant: ConsultantWithCompany) => {
    setSelectedConsultant(consultant);

    // Fetch actual company contacts for this consultant's company
    let companyContacts: CompanyContact[] = [];
    try {
      if (consultant.company_id) {
        companyContacts = await companyContactsService.getByCompanyId(consultant.company_id);
      }
    } catch (error) {
      console.warn('Failed to fetch company contacts:', error);
    }

    // Extract emails and phones from company contacts
    const contactEmails = companyContacts.length > 0
      ? companyContacts.map(contact => contact.email)
      : [''];
    const contactPhones = companyContacts.length > 0
      ? companyContacts.map(contact => contact.phone || '')
      : [''];

    setFormData({
      // Consultant Information (maps to consultants table)
      first_name: consultant.first_name || '',
      last_name: consultant.last_name || '',
      email: consultant.email,
      phone: consultant.phone,
      address: consultant.address || '',
      company_id: consultant.company_id,
      start_date: consultant.start_date,
      end_date: consultant.end_date || '',
      status: consultant.status,
      frequency: consultant.frequency,
      pay_rate: consultant.pay_rate.toString(),
      consultant_rate: consultant.consultant_rate.toString(),
      adp_charges: consultant.adp_charges.toString(),
      payment_terms: consultant.payment_terms,
      location: consultant.location,
      // Company Information (maps to companies table)
      clientCompany: consultant.company?.name || '',
      clientAddress: consultant.company?.address || '',
      // Form-specific fields for better UX
      startDate: consultant.start_date,
      endDate: consultant.end_date || '',
      payRate: consultant.pay_rate.toString(),
      consultantRate: consultant.consultant_rate.toString(),
      adpCharges: consultant.adp_charges.toString(),
      paymentTerms: consultant.payment_terms,
      // Contact Information (maps to company_contacts table)
      // Now populated with actual company contacts
      contactEmails: contactEmails,
      contactPhones: contactPhones
    });
    setShowForm(true);
  };

  const calculateProfit = () => {
    const pay = parseFloat(formData.payRate || formData.pay_rate) || 0;
    const consultant = parseFloat(formData.consultantRate || formData.consultant_rate) || 0;
    const adp = parseFloat(formData.adpCharges || formData.adp_charges) || 0;
    return (pay - consultant - adp).toFixed(2);
  };

  const handleDeleteConsultant = async (consultant: ConsultantWithCompany) => {
    try {
      await consultantsCRUD.remove(consultant.id);

      // Refresh consultants list
      await refetchConsultants();

      // Close confirmation dialog
      setDeleteConfirmation({show: false, consultant: null});
      setShowMoreMenu(null);

      toastService.success('Consultant deleted successfully');
    } catch (error) {
      console.error('Error deleting consultant:', error);
      toastService.error('Failed to delete consultant. Please try again.');
    }
  };

  // Auto-calculate Employer Tax when pay rate changes
  const calculateADPCharges = (payRate: string) => {
    const rate = parseFloat(payRate) || 0;
    return (rate * employerTaxPercentage / 100).toFixed(2);
  };

  // Handle pay rate change with auto-calculation
  const handlePayRateChange = (value: string) => {
    setFormData(prev => ({
      ...prev,
      payRate: value,
      pay_rate: value,
      adpCharges: calculateADPCharges(value),
      adp_charges: calculateADPCharges(value)
    }));
  };



  const filteredConsultants = consultants.filter(consultant => {
    // Search filter
    const matchesSearch = searchTerm === '' ||
      consultant.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (consultant.company?.name || '').toLowerCase().includes(searchTerm.toLowerCase());

    // Status filter
    const matchesStatus = statusFilter === '' || consultant.status === statusFilter;

    // Frequency filter
    const matchesFrequency = frequencyFilter === '' || consultant.frequency === frequencyFilter;

    return matchesSearch && matchesStatus && matchesFrequency;
  });

  // Pagination
  const {
    currentPage,
    totalPages,
    paginatedData: paginatedConsultants,
    setCurrentPage,
    totalItems,
    itemsPerPage
  } = usePagination({
    data: filteredConsultants,
    itemsPerPage: 15,
    storageKey: 'consultants'
  });

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Consultants</h1>
          <p className="text-gray-600">Loading consultants...</p>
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
          <h1 className="text-3xl font-bold text-gray-900">Consultants</h1>
          <p className="text-red-600">{error}</p>
        </div>
        <button
          onClick={async () => {
            setError(null);
            // Re-fetch data instead of reloading the page
            await refetchConsultants();
          }}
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
          onClick={() => setShowForm(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center space-x-2 transition-colors"
        >
          <Plus className="h-5 w-5" />
          <span>New Consultant</span>
        </button>
      </div>



      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0 md:space-x-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <input
              type="text"
              placeholder="Search by name, company, or status..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <div className="flex space-x-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Not Started">Not Started</option>
              <option value="Waiting for Payment">Waiting for Payment</option>
              <option value="Contract End">Contract End</option>
              <option value="On Hold">On Hold</option>
            </select>
            <select
              value={frequencyFilter}
              onChange={(e) => setFrequencyFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Frequency</option>
              <option value="Weekly">Weekly</option>
              <option value="Bi-weekly">Bi-weekly</option>
              <option value="Monthly">Monthly</option>
            </select>
          </div>
        </div>
      </div>

      {/* Consultants Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  #
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Consultant Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Company/Vendor Details
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Vendor Contact Emails
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Vendor Contact Phones
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Pay Rate (Client)
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Consultant Rate
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Profit
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Frequency
                </th>

              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginatedConsultants.map((consultant, index) => (
                <tr
                  key={consultant.id}
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={() => setViewConsultant(consultant)}
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-600">{(currentPage - 1) * itemsPerPage + index + 1}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{consultant.name}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={consultant.status}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        e.stopPropagation();
                        handleStatusUpdate(consultant.id, e.target.value as any);
                      }}
                      className={`text-xs font-semibold rounded-full border-0 px-2 py-1 focus:ring-2 focus:ring-blue-500 ${getStatusBadge(consultant.status)}`}
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Not Started">Not Started</option>
                      <option value="Waiting for Payment">Waiting for Payment</option>
                      <option value="Contract End">Contract End</option>
                      <option value="On Hold">On Hold</option>
                    </select>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {consultant.company?.name || 'N/A'}
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-gray-900">
                      {consultant.company_contacts && consultant.company_contacts.length > 0 ? (
                        <div className="space-y-1">
                          {consultant.company_contacts.map((contact, index) => (
                            <div key={index} className="break-words">
                              {contact.email}
                            </div>
                          ))}
                        </div>
                      ) : (
                        'N/A'
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {consultant.company_contacts?.map(contact => contact.phone).filter(phone => phone).join(', ') || 'N/A'}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">${consultant.pay_rate}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">${consultant.consultant_rate}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm font-medium text-green-600">
                      ${(consultant.pay_rate - consultant.consultant_rate - consultant.adp_charges).toFixed(2)}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    {editingConsultant === consultant.id && editingField === 'frequency' ? (
                      <select
                        value={consultant.frequency}
                        onChange={(e) => handleFrequencyUpdate(consultant.id, e.target.value as 'Weekly' | 'Bi-weekly' | 'Monthly')}
                        autoFocus
                        data-frequency-dropdown-id={consultant.id}
                        className="text-xs px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        ref={(selectElement) => {
                          if (selectElement) {
                            // Programmatically open the dropdown on first render
                            setTimeout(() => {
                              selectElement.focus();
                              selectElement.click();
                            }, 0);
                          }
                        }}
                      >
                        <option value="Weekly">Weekly</option>
                        <option value="Bi-weekly">Bi-weekly</option>
                        <option value="Monthly">Monthly</option>
                      </select>
                    ) : (
                      <span
                        className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full cursor-pointer hover:opacity-80 ${getFrequencyBadge(consultant.frequency)}`}
                        onClick={() => {
                          setEditingConsultant(consultant.id);
                          setEditingField('frequency');
                        }}
                      >
                        {consultant.frequency}
                        <svg className="ml-1 h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </span>
                    )}
                  </td>

                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          className="border-t"
        />
      </div>

      {/* Consultant Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[9999] m-0">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="bg-white border-b border-gray-200 px-6 py-4 flex-shrink-0">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">
                  {selectedConsultant ? 'Edit Consultant' : 'New Consultant'}
                </h3>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setSelectedConsultant(null);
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
              {/* Existing Consultant Search Section */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Select Existing Consultant (Optional)</h4>
                <div className="relative existing-consultant-dropdown-container">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Search Existing Consultants
                  </label>
                  <input
                    type="text"
                    value={existingConsultantSearch}
                    onChange={(e) => handleExistingConsultantNameChange(e.target.value)}
                    onFocus={() => setShowExistingConsultantDropdown(true)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Type to search existing consultants or leave empty for new consultant"
                  />
                  {showExistingConsultantDropdown && filteredExistingConsultants.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                      {filteredExistingConsultants.map(consultant => (
                        <div
                          key={consultant.id}
                          onClick={() => handleExistingConsultantSelect(consultant)}
                          className="px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                        >
                          <div className="font-medium">
                            {consultant.first_name} {consultant.last_name || ''}
                          </div>
                          <div className="text-gray-500 text-xs">
                            {consultant.company?.name || 'Unknown Company'} • {consultant.email}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-xs text-gray-500">
                    Select an existing consultant to auto-fill their contact information, then choose a new company for this registration
                  </p>
                </div>
              </div>

              {/* Basic Info Section */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Basic Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      First Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.first_name}
                      onChange={(e) => setFormData(prev => ({ ...prev, first_name: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter first name"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Last Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.last_name}
                      onChange={(e) => setFormData(prev => ({ ...prev, last_name: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter last name"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Company/Vendor Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.clientCompany}
                      onChange={(e) => setFormData(prev => ({ ...prev, clientCompany: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter company name"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Company/Vendor Address *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={formData.clientAddress}
                      onChange={(e) => setFormData(prev => ({ ...prev, clientAddress: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter billing address"
                    />
                  </div>

                  {/* Vendor Contact Information - Moved to top section */}
                  <div className="md:col-span-2">
                    <h5 className="text-sm font-medium text-gray-900 mb-3">Vendor Contact Information</h5>

                    {/* Vendor Contact Emails */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Vendor Contact Emails *
                      </label>
                      {(formData.contactEmails || []).map((email, index) => (
                        <div key={index} className="flex items-center space-x-2 mb-2">
                          <input
                            type="email"
                            required={index === 0}
                            value={email}
                            onChange={(e) => updateContactField('contactEmails', index, e.target.value)}
                            className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            placeholder="email@company.com"
                          />
                          {index > 0 && (
                            <button
                              type="button"
                              onClick={() => removeContactField('contactEmails', index)}
                              className="text-red-600 hover:text-red-800"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => addContactField('contactEmails')}
                        className="text-blue-600 hover:text-blue-800 text-sm"
                      >
                        + Add Another Email
                      </button>
                    </div>

                    {/* Vendor Contact Phones */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Vendor Contact Phones *
                      </label>
                      {(formData.contactPhones || []).map((phone, index) => (
                        <div key={index} className="flex items-center space-x-2 mb-2">
                          <input
                            type="tel"
                            required={index === 0}
                            value={phone}
                            onChange={(e) => {
                              const formattedValue = formatPhoneInput(e.target.value);
                              updateContactField('contactPhones', index, formattedValue);
                            }}
                            onBlur={(e) => {
                              if (e.target.value && !validatePhoneNumber(e.target.value)) {
                                alert('Please enter a valid phone number format:\nUSA: +1 234-567-8901 or 234-567-8901\nIndia: +91 9876543210 or 9876543210');
                              }
                            }}
                            className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            placeholder="USA: +1 234-567-8901 | India: +91 9876543210"
                          />
                          {index > 0 && (
                            <button
                              type="button"
                              onClick={() => removeContactField('contactPhones', index)}
                              className="text-red-600 hover:text-red-800"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => addContactField('contactPhones')}
                        className="text-blue-600 hover:text-blue-800 text-sm"
                      >
                        + Add Another Phone
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Start Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.startDate}
                      onChange={(e) => setFormData(prev => ({ ...prev, startDate: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      End Date {formData.status === 'Contract End' ? '*' : ''}
                    </label>
                    <input
                      type="date"
                      required={formData.status === 'Contract End'}
                      value={formData.endDate}
                      onChange={(e) => setFormData(prev => ({ ...prev, endDate: e.target.value }))}
                      className={`w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                        formData.status === 'Contract End' ? 'border-red-300' : 'border-gray-300'
                      }`}
                    />
                    {formData.status === 'Contract End' && (
                      <p className="text-xs text-red-500 mt-1">End date is required when status is Contract End</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status *
                    </label>
                    <select
                      required
                      value={formData.status}
                      onChange={(e) => {
                        const newStatus = e.target.value;
                        setFormData(prev => ({ ...prev, status: newStatus }));

                        // Prompt for end date when status changes to Contract End
                        if (newStatus === 'Contract End' && !formData.endDate && !formData.end_date) {
                          setTimeout(() => {
                            if (confirm('Contract End status requires an end date. Would you like to set it now?')) {
                              // Focus on the end date field
                              const endDateField = document.querySelector('input[type="date"][value="' + (formData.endDate || '') + '"]');
                              if (endDateField) {
                                endDateField.focus();
                              }
                            }
                          }, 100);
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Not Started">Not Started</option>
                      <option value="Waiting for Payment">Waiting for Payment</option>
                      <option value="Contract End">Contract End</option>
                      <option value="On Hold">On Hold</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Frequency *
                    </label>
                    <select
                      required
                      value={formData.frequency}
                      onChange={(e) => setFormData(prev => ({ ...prev, frequency: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="Weekly">Weekly</option>
                      <option value="Bi-weekly">Bi-weekly</option>
                      <option value="Monthly">Monthly</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Payment Terms *
                    </label>
                    <select
                      required
                      value={formData.paymentTerms}
                      onChange={(e) => setFormData(prev => ({ ...prev, paymentTerms: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="Net 15">Net 15</option>
                      <option value="Net 30">Net 30</option>
                      <option value="Net 45">Net 45</option>
                      <option value="Net 60">Net 60</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Location *
                    </label>
                    <select
                      required
                      value={formData.location}
                      onChange={(e) => setFormData(prev => ({ ...prev, location: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="India">India</option>
                      <option value="USA">USA</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Rates & Charges Section */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Rates & Charges</h4>
                {/* First Row - Pay Rate and Consultant Rate */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Pay Rate (USD/hour) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={formData.payRate}
                      onChange={createNumericInputHandler(validateCurrency, (value) => handlePayRateChange(value))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Rate (USD/hour) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={formData.consultantRate}
                      onChange={createNumericInputHandler(validateCurrency, (value) => setFormData(prev => ({ ...prev, consultantRate: value })))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="0.00"
                    />
                  </div>
                </div>
                {/* Second Row - Employer Tax */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Employer Tax (USD/hour) ({employerTaxPercentage}% of pay rate) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={formData.adpCharges}
                      onChange={createNumericInputHandler(validateCurrency, (value) => setFormData(prev => ({ ...prev, adpCharges: value })))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="0.00"
                    />
                  </div>
                </div>

                {/* Second Row - Calculated Fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Profit per Hour
                    </label>
                    <input
                      type="text"
                      value={`$${calculateProfit()}`}
                      readOnly
                      className={`w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 font-medium ${
                        parseFloat(calculateProfit()) > 0 ? 'text-green-600' : parseFloat(calculateProfit()) < 0 ? 'text-red-600' : 'text-gray-600'
                      }`}
                    />
                    {parseFloat(calculateProfit()) < 0 && (
                      <p className="text-xs text-red-500 mt-1">⚠️ Negative profit margin detected</p>
                    )}
                  </div>

                </div>
              </div>

              {/* Consultant Contact Information Section */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Consultant Contact Information</h4>

                {/* Consultant Contact Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="consultant@email.com"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Phone *
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => {
                        const formattedValue = formatPhoneInput(e.target.value);
                        setFormData(prev => ({ ...prev, phone: formattedValue }));
                      }}
                      onBlur={(e) => {
                        if (e.target.value && !validatePhoneNumber(e.target.value)) {
                          alert('Please enter a valid phone number format:\nUSA: +1 234-567-8901 or 234-567-8901\nIndia: +91 9876543210 or 9876543210');
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="USA: +1 234-567-8901 | India: +91 9876543210"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Consultant Address
                    </label>
                    <textarea
                      rows={3}
                      value={formData.address}
                      onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter consultant's physical address"
                    />
                  </div>
                </div>
              </div>

              {/* Form Error Display */}
              {formErrors.submit && (
                <div className="bg-red-50 border border-red-200 rounded-md p-3">
                  <p className="text-red-600 text-sm">{formErrors.submit}</p>
                </div>
              )}

              </form>
            </div>

            {/* Footer */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-3 space-y-3 space-y-reverse sm:space-y-0 p-6 border-t border-gray-200 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setSelectedConsultant(null);
                  resetForm();
                }}
                className="w-full sm:w-auto px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleFormSubmit}
                disabled={!isFormValid() || isSubmitting}
                className={`w-full sm:w-auto px-4 py-2 rounded-md transition-colors ${
                  isFormValid() && !isSubmitting
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                }`}
              >
                {isSubmitting
                  ? 'Saving...'
                  : selectedConsultant
                    ? 'Update Consultant'
                    : 'Save Consultant'
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Consultant Modal */}
      {viewConsultant && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50 m-0">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">Consultant Details</h3>
                <button
                  onClick={() => setViewConsultant(null)}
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
                    <label className="block text-sm font-medium text-gray-700">Name</label>
                    <p className="mt-1 text-sm text-gray-900">{viewConsultant.name}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Email</label>
                    <p className="mt-1 text-sm text-gray-900">{viewConsultant.email}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Phone</label>
                    <p className="mt-1 text-sm text-gray-900">{viewConsultant.phone}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Company</label>
                    <p className="mt-1 text-sm text-gray-900">{viewConsultant.company?.name || 'N/A'}</p>
                  </div>
                  {viewConsultant.address && (
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700">Consultant Address</label>
                      <p className="mt-1 text-sm text-gray-900 whitespace-pre-line">{viewConsultant.address}</p>
                    </div>
                  )}
                  {viewConsultant.company?.address && (
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700">Company Address</label>
                      <p className="mt-1 text-sm text-gray-900 whitespace-pre-line">{viewConsultant.company.address}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Contract Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Contract Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Status</label>
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadge(viewConsultant.status)}`}>
                      {viewConsultant.status}
                    </span>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Frequency</label>
                    <p className="mt-1 text-sm text-gray-900">{viewConsultant.frequency}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Start Date</label>
                    <p className="mt-1 text-sm text-gray-900">{new Date(viewConsultant.start_date).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">End Date</label>
                    <p className="mt-1 text-sm text-gray-900">
                      {viewConsultant.end_date ? new Date(viewConsultant.end_date).toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Payment Terms</label>
                    <p className="mt-1 text-sm text-gray-900">{viewConsultant.payment_terms}</p>
                  </div>
                </div>
              </div>

              {/* Financial Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-3">Financial Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Pay Rate</label>
                    <p className="mt-1 text-sm text-gray-900">${viewConsultant.pay_rate}/hr</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Consultant Rate</label>
                    <p className="mt-1 text-sm text-gray-900">${viewConsultant.consultant_rate}/hr</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Employer Tax</label>
                    <p className="mt-1 text-sm text-gray-900">${viewConsultant.adp_charges}/hr</p>
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-sm font-medium text-gray-700">Profit per Hour</label>
                    <p className="mt-1 text-sm font-medium text-green-600">
                      ${(viewConsultant.pay_rate - viewConsultant.consultant_rate - viewConsultant.adp_charges).toFixed(2)}/hr
                    </p>
                  </div>
                </div>
              </div>

              {/* Company Contact Information */}
              {viewConsultant.company_contacts && viewConsultant.company_contacts.length > 0 && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-3">Company Contact Information</h4>
                  <div className="space-y-4">
                    {viewConsultant.company_contacts.map((contact, index) => (
                      <div key={contact.id || index} className="border border-gray-200 rounded-lg p-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {contact.contact_person_name && (
                            <div>
                              <label className="block text-sm font-medium text-gray-700">Contact Person</label>
                              <p className="mt-1 text-sm text-gray-900">{contact.contact_person_name}</p>
                            </div>
                          )}

                          <div>
                            <label className="block text-sm font-medium text-gray-700">Email</label>
                            <p className="mt-1 text-sm text-gray-900">{contact.email || 'N/A'}</p>
                          </div>
                          {contact.phone && (
                            <div>
                              <label className="block text-sm font-medium text-gray-700">Phone</label>
                              <p className="mt-1 text-sm text-gray-900">{contact.phone}</p>
                            </div>
                          )}
                          {contact.notes && (
                            <div className="md:col-span-2">
                              <label className="block text-sm font-medium text-gray-700">Notes</label>
                              <p className="mt-1 text-sm text-gray-900 whitespace-pre-line">{contact.notes}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex justify-between pt-4 border-t border-gray-200">
                <button
                  onClick={() => {
                    setViewConsultant(null);
                    setDeleteConfirmation({show: true, consultant: viewConsultant});
                  }}
                  className="px-4 py-2 border border-red-300 text-red-600 rounded-md hover:bg-red-50 transition-colors flex items-center"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Consultant
                </button>
                <div className="flex space-x-3">
                  <button
                    onClick={() => setViewConsultant(null)}
                    className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    Close
                  </button>
                  <button
                    onClick={async () => {
                      setViewConsultant(null);
                      await openEditForm(viewConsultant);
                    }}
                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                  >
                    Edit Consultant
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteConfirmation.show && deleteConfirmation.consultant && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50 m-0">
          <div className="bg-white rounded-lg max-w-md w-full p-6">
            <div className="flex items-center mb-4">
              <div className="flex-shrink-0">
                <Trash2 className="h-6 w-6 text-red-600" />
              </div>
              <div className="ml-3">
                <h3 className="text-lg font-medium text-gray-900">
                  Delete Consultant
                </h3>
              </div>
            </div>

            <div className="mb-6">
              <p className="text-sm text-gray-500">
                Are you sure you want to delete <strong>{deleteConfirmation.consultant.name}</strong>?
                This action cannot be undone and will permanently remove all consultant data.
              </p>
            </div>

            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setDeleteConfirmation({show: false, consultant: null})}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteConsultant(deleteConfirmation.consultant!)}
                className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
              >
                Delete Consultant
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}