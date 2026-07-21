import { useState, useEffect, useRef } from 'react';
import { FileText, Mail, Download, Eye, Search, X, Check, Loader2 } from 'lucide-react';
import { toastService } from '../services/toastService';
import { useProject } from '../context/ProjectContext';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import InvoicePreview from '../components/InvoicePreview';
import logoImage from '../assets/logo.png';
import { formatDateForDisplay, formatDateUS } from '../utils/dateFormatting';
import {
  useProjectConsultants,
  useProjectTimesheets,
  useProjectCompanies
} from '../hooks/useProjectAwareData';
import {
  companyContactsService,
  invoiceGenerationService,
  settingsService,
  type ConsultantWithCompany,
  type TimesheetWithConsultant,
  type CompanyContact
} from '../services';
import { projectAwareInvoicesService } from '../services/projectAwareServices';
import { useInvoiceFormPersistence } from '../hooks/useInvoiceFormPersistence';
import { convertImageToDataUrlWithFallback } from '../utils/pdfUtils';
import { getPlanTierPriceAndCurrency, useCurrency } from '../context/CurrencyContext';
import { supabase } from '../lib/supabase';

// Step Indicator Component
const StepIndicator = ({ currentStep, steps }: { currentStep: number; steps: string[] }) => {
  return (
    <div className="mb-8">
      <div className="flex items-center justify-between">
        {steps.map((step, index) => {
          const stepNumber = index + 1;
          const isCompleted = stepNumber < currentStep;
          const isCurrent = stepNumber === currentStep;

          return (
            <div key={index} className="flex items-center">
              <div className="flex items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium ${
                    isCompleted
                      ? 'bg-green-600 text-white'
                      : isCurrent
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-600'
                  }`}
                >
                  {isCompleted ? <Check className="h-5 w-5" /> : stepNumber}
                </div>
                <div className="ml-3">
                  <div
                    className={`text-sm font-medium ${
                      isCompleted || isCurrent ? 'text-gray-900' : 'text-gray-500'
                    }`}
                  >
                    {step}
                  </div>
                </div>
              </div>
              {index < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-4 ${
                    isCompleted ? 'bg-green-600' : 'bg-gray-200'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default function InvoiceGeneration() {
  const { formatCurrency } = useCurrency();
  const { currentProject, isLoading: projectLoading } = useProject();
  const currentProjectId = currentProject?.id;
  // Persistent form state hook
  const { formState, isLoaded, updateField, updateFields, clearFormState, hasPersistedData } = useInvoiceFormPersistence();

  // Data states using project-aware hooks
  const { data: consultants, isLoading: consultantsLoading } = useProjectConsultants();
  const { data: allTimesheets, isLoading: timesheetsLoading } = useProjectTimesheets();
  const { isLoading: companiesLoading } = useProjectCompanies();
  const [companyContacts, setCompanyContacts] = useState<CompanyContact[]>([]);
  const [filteredTimesheets, setFilteredTimesheets] = useState<TimesheetWithConsultant[]>([]);
  const loading = consultantsLoading || timesheetsLoading || companiesLoading;
  const [error, setError] = useState<string | null>(null);

  // Extract persistent form state values
  const selectedConsultant = formState.selectedConsultant;
  const selectedPeriod = formState.selectedPeriod;
  const selectedTimesheet = formState.selectedTimesheet;
  const consultantSearch = formState.consultantSearch;
  const invoiceNumber = formState.invoiceNumber;
  const invoiceDate = formState.invoiceDate;
  const invoiceGenerated = formState.invoiceGenerated;
  const emailTo = formState.emailTo;
  const emailCC = formState.emailCC;
  const emailSubject = formState.emailSubject;
  const emailMessage = formState.emailMessage;
  const additionalCCEmails = formState.additionalCCEmails;

  // UI states (not persisted)
  const [showPreview, setShowPreview] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailAttachments, setEmailAttachments] = useState<File[]>([]);
  const [sendingEmail, setSendingEmail] = useState(false);

  // Email template editing states
  const [emailMessagePlainText, setEmailMessagePlainText] = useState(''); // Plain text version for editing



  // Pending invoice data (before email is sent)
  const [pendingInvoiceData, setPendingInvoiceData] = useState<any>(null);
  const [pendingPdfInfo, setPendingPdfInfo] = useState<{
    filename: string;
    downloadUrl: string;
    base64: string;
  } | null>(null);

  // Session storage keys for persistence
  const PENDING_INVOICE_KEY = 'invoice_generation_pending_data';
  const PENDING_PDF_KEY = 'invoice_generation_pending_pdf';

  // Helper functions for session storage
  const savePendingDataToSession = (invoiceData: any, pdfInfo: any) => {
    try {
      if (invoiceData) {
        // Add timestamp and additional metadata for better restoration
        const enhancedInvoiceData = {
          ...invoiceData,
          _sessionMetadata: {
            savedAt: Date.now(),
            consultantId: selectedConsultant?.id,
            timesheetId: selectedTimesheet?.id,
            projectId: currentProjectId
          }
        };
        sessionStorage.setItem(PENDING_INVOICE_KEY, JSON.stringify(enhancedInvoiceData));
      }
      let lightweightPdfInfo = null;
      if (pdfInfo) {
        // Only store lightweight metadata, NOT the base64 data to avoid quota errors
        lightweightPdfInfo = {
          filename: pdfInfo.filename,
          downloadUrl: pdfInfo.downloadUrl,
          _sessionMetadata: {
            savedAt: Date.now(),
            consultantId: selectedConsultant?.id,
            timesheetId: selectedTimesheet?.id,
            projectId: currentProjectId
          }
          // Explicitly exclude base64 data to prevent QuotaExceededError
        };
        sessionStorage.setItem(PENDING_PDF_KEY, JSON.stringify(lightweightPdfInfo));
      }
      console.log('💾 Saved pending data to session storage (lightweight metadata only)');

      // Log storage usage for debugging
      const invoiceDataSize = invoiceData ? JSON.stringify(invoiceData).length : 0;
      const pdfInfoSize = lightweightPdfInfo ? JSON.stringify(lightweightPdfInfo).length : 0;
      console.log(`📊 Session storage usage - Invoice data: ${invoiceDataSize} bytes, PDF info: ${pdfInfoSize} bytes`);
    } catch (error) {
      console.error('❌ Failed to save pending data to session storage:', error);
      if (error instanceof Error && error.name === 'QuotaExceededError') {
        console.error('💾 Session storage quota exceeded. This should not happen with lightweight data.');
      }
    }
  };

  const loadPendingDataFromSession = () => {
    try {
      const savedInvoiceData = sessionStorage.getItem(PENDING_INVOICE_KEY);
      const savedPdfInfo = sessionStorage.getItem(PENDING_PDF_KEY);

      let hasRestoredData = false;
      const SESSION_EXPIRY_HOURS = 24; // Session data expires after 24 hours

      if (savedInvoiceData) {
        const invoiceData = JSON.parse(savedInvoiceData);

        // Validate session data freshness (skip context validation during initial load)
        const metadata = invoiceData._sessionMetadata;
        const isExpired = metadata && (Date.now() - metadata.savedAt > SESSION_EXPIRY_HOURS * 60 * 60 * 1000);

        if (!isExpired) {
          // Remove metadata before setting the data
          const { _sessionMetadata, ...cleanInvoiceData } = invoiceData;
          setPendingInvoiceData(cleanInvoiceData);
          console.log('📥 Restored pending invoice data from session storage');
          hasRestoredData = true;

          // Ensure form state is synchronized with restored invoice data
          if (cleanInvoiceData.invoice_number && !invoiceNumber) {
            updateField('invoiceNumber', cleanInvoiceData.invoice_number);
          }
          if (!invoiceGenerated) {
            updateField('invoiceGenerated', true);
          }

          // Try to restore the timesheet and period selection based on invoice data
          if (cleanInvoiceData.timesheet_id && allTimesheets && allTimesheets.length > 0) {
            const matchingTimesheet = allTimesheets.find(t => t.id === cleanInvoiceData.timesheet_id);
            if (matchingTimesheet && !selectedTimesheet) {
              const periodKey = `${matchingTimesheet.period_start}-${matchingTimesheet.period_end}`;
              updateFields({
                selectedTimesheet: matchingTimesheet,
                selectedPeriod: periodKey
              });
              console.log('📥 Restored timesheet and period from invoice data');
            }
          }
        } else {
          console.log('🗑️ Session invoice data expired, clearing...');
          sessionStorage.removeItem(PENDING_INVOICE_KEY);
        }
      }

      if (savedPdfInfo) {
        const pdfInfo = JSON.parse(savedPdfInfo);

        // Validate session data freshness (skip context validation during initial load)
        const metadata = pdfInfo._sessionMetadata;
        const isExpired = metadata && (Date.now() - metadata.savedAt > SESSION_EXPIRY_HOURS * 60 * 60 * 1000);

        if (!isExpired) {
          // Remove metadata and ensure base64 field exists
          const { _sessionMetadata, ...cleanPdfInfo } = pdfInfo;
          const completePdfInfo = {
            filename: cleanPdfInfo.filename,
            downloadUrl: cleanPdfInfo.downloadUrl,
            base64: cleanPdfInfo.base64 || '' // Default to empty string if not stored
          };
          setPendingPdfInfo(completePdfInfo);
          console.log('📥 Restored pending PDF info from session storage (metadata only)');
          hasRestoredData = true;
        } else {
          console.log('🗑️ Session PDF data expired, clearing...');
          sessionStorage.removeItem(PENDING_PDF_KEY);
        }
      }

      return hasRestoredData;
    } catch (error) {
      console.error('❌ Failed to load pending data from session storage:', error);
      // Clear potentially corrupted session data
      sessionStorage.removeItem(PENDING_INVOICE_KEY);
      sessionStorage.removeItem(PENDING_PDF_KEY);
      return false;
    }
  };

  const clearPendingDataFromSession = () => {
    try {
      sessionStorage.removeItem(PENDING_INVOICE_KEY);
      sessionStorage.removeItem(PENDING_PDF_KEY);
      console.log('🗑️ Cleared pending data from session storage');
    } catch (error) {
      console.error('❌ Failed to clear pending data from session storage:', error);
    }
  };

  // Helper function to reset invoice generation state completely
  const resetInvoiceGenerationState = () => {
    console.log('🔄 Resetting invoice generation state...');

    // Clear pending data from state
    setPendingInvoiceData(null);
    setPendingPdfInfo(null);

    // Clear session storage
    clearPendingDataFromSession();

    // Reset form state fields related to invoice generation
    updateFields({
      invoiceGenerated: false,
      generatedInvoiceId: null,
      invoiceNumber: ''
    });

    // Show notification to user
    toastService.info(
      'Invoice data cleared',
      'Previous invoice data has been cleared due to form changes. Please generate a new invoice.',
      4000
    );

    console.log('✅ Invoice generation state reset complete');
  };



  // Helper function to restore invoice data from database when session is missing
  const restoreInvoiceDataFromDatabase = async () => {
    if (!selectedConsultant || !selectedTimesheet || !currentProjectId) {
      console.warn('Missing required data for invoice restoration:', {
        hasConsultant: !!selectedConsultant,
        hasTimesheet: !!selectedTimesheet,
        hasProjectId: !!currentProjectId
      });
      return false;
    }

    try {
      console.log('🔄 Attempting to restore invoice data from database...');
      const existingInvoice = await projectAwareInvoicesService.getByTimesheetId(selectedTimesheet.id, currentProjectId);

      if (existingInvoice) {
        console.log('✅ Found existing invoice in database:', existingInvoice.invoice_number);

        // Restore invoice data
        const invoiceData = {
          invoice_number: existingInvoice.invoice_number,
          consultant_id: existingInvoice.consultant_id,
          timesheet_id: existingInvoice.timesheet_id,
          project_id: existingInvoice.project_id,
          invoice_date: existingInvoice.invoice_date,
          period_start: existingInvoice.period_start,
          period_end: existingInvoice.period_end,
          hours: existingInvoice.hours,
          amount: existingInvoice.amount,
          payment_terms: existingInvoice.payment_terms,
          due_date: existingInvoice.due_date,
          payment_status: existingInvoice.payment_status,
          accountant_status: existingInvoice.accountant_status,
          reminders_sent: existingInvoice.reminders_sent || 0
        };
        setPendingInvoiceData(invoiceData);

        // Update form state with invoice number and generated flag
        updateFields({
          invoiceNumber: existingInvoice.invoice_number,
          invoiceGenerated: true
        });

        // Try to restore PDF info from file attachments
        const { fileAttachmentsService } = await import('../services/utilityServices');
        const attachments = await fileAttachmentsService.getByEntity('invoice', existingInvoice.id);

        if (attachments && attachments.length > 0) {
          const pdfAttachment = attachments.find(att => att.mime_type === 'application/pdf');
          if (pdfAttachment) {
            const pdfInfo = {
              filename: pdfAttachment.file_name,
              downloadUrl: pdfAttachment.file_path,
              base64: '' // We don't need base64 for existing PDFs
            };
            setPendingPdfInfo(pdfInfo);

            // Save restored data to session storage
            savePendingDataToSession(invoiceData, pdfInfo);

            console.log('✅ Successfully restored invoice and PDF data from database');

            if (!hasShownInvoiceRestoreNotification) {
              toastService.info(
                'Invoice data restored',
                `Invoice ${existingInvoice.invoice_number} has been restored from the database.`,
                5000
              );
              setHasShownInvoiceRestoreNotification(true);
            }

            return true;
          }
        }

        console.log('⚠️ Invoice found but no PDF attachment available');
        return false;
      }

      console.log('ℹ️ No existing invoice found in database');
      return false;
    } catch (error) {
      console.error('❌ Error restoring invoice data from database:', error);
      return false;
    }
  };

  // UI states for dropdowns and loading
  const [showConsultantDropdown, setShowConsultantDropdown] = useState(false);
  const [periodLoading, setPeriodLoading] = useState(false);
  const [previewInvoiceNumber, setPreviewInvoiceNumber] = useState('');
  const [loadingPreviewNumber, setLoadingPreviewNumber] = useState(false);
  const [generatingInvoice, setGeneratingInvoice] = useState(false);
  const [downloadingPDF, setDownloadingPDF] = useState(false);
  const [hasShownRestoreNotification, setHasShownRestoreNotification] = useState(false);
  const [hasShownInvoiceRestoreNotification, setHasShownInvoiceRestoreNotification] = useState(false);
  const [projectCurrency, setProjectCurrency] = useState<{ currency: string; symbol: string }>({ currency: 'USD', symbol: '$' });

  // Refs for click outside functionality
  const consultantDropdownRef = useRef<HTMLDivElement>(null);

  // Function to fetch project currency information
  const fetchProjectCurrency = async () => {
    if (!currentProjectId) return;

    try {
      // Get the project's subscription and plan tier
      const { data: subscription, error } = await supabase
        .from('subscriptions')
        .select(`
          *,
          plan_tier:plan_tiers(*)
        `)
        .eq('project_id', currentProjectId)
        .single();

      if (error || !subscription?.plan_tier) {
        console.log('No subscription found for project, using default USD currency');
        return;
      }

      // Get currency from plan tier
      const { currency } = getPlanTierPriceAndCurrency({
        price_usd: subscription.plan_tier.price_usd || 0,
        price_inr: subscription.plan_tier.price_inr || 0,
        currency: subscription.plan_tier.currency
      });

      const symbol = currency === 'INR' ? '₹' : '$';
      setProjectCurrency({ currency, symbol });
      console.log(`Project currency set to: ${currency} (${symbol})`);
    } catch (error) {
      console.error('Error fetching project currency:', error);
    }
  };

  // Show notification if form state was restored (only once)
  useEffect(() => {
    if (isLoaded && hasPersistedData() && !hasShownRestoreNotification) {
      toastService.info(
        'Form data restored',
        'Your previous selections have been restored from your last session.'
      );
      setHasShownRestoreNotification(true);
    }
  }, [isLoaded, hasPersistedData, hasShownRestoreNotification]);

  // Data is now loaded automatically by the project-aware hooks

  // Generate preview invoice number and load email template when component loads
  useEffect(() => {
    const initializeComponent = async () => {
      try {
        setLoadingPreviewNumber(true);

        // Load preview invoice number (without incrementing counter)
        const previewNumber = currentProjectId
          ? await invoiceGenerationService.generateInvoiceNumberPreview(currentProjectId, invoiceDate)
          : `ATEK-INV-${new Date(invoiceDate).getFullYear()}${String(new Date(invoiceDate).getMonth() + 1).padStart(2, '0')}-1500`;
        setPreviewInvoiceNumber(previewNumber);

        // Load custom email template
        await loadEmailTemplate();

        // Load project currency information
        await fetchProjectCurrency();
      } catch (error) {
        console.error('Error initializing component:', error);
        // Fallback to showing the format
        const targetDate = new Date(invoiceDate);
        const year = targetDate.getFullYear();
        const month = String(targetDate.getMonth() + 1).padStart(2, '0');
        setPreviewInvoiceNumber(`ATEK-INV-${year}${month}-000001`);
      } finally {
        setLoadingPreviewNumber(false);
      }
    };

    initializeComponent();
  }, [invoiceDate]);

  // Load pending data from session storage after form state is loaded
  useEffect(() => {
    if (isLoaded) {
      // Load pending data when component mounts and form state is loaded
      const hasRestoredData = loadPendingDataFromSession();

      // Show notification only once if data was restored
      if (hasRestoredData && !hasShownInvoiceRestoreNotification) {
        toastService.info(
          'Generated invoice restored',
          'Your previously generated invoice data has been restored. You can continue with sending the email.',
          5000
        );
        setHasShownInvoiceRestoreNotification(true);
      }

      // If we have form state indicating invoice was generated but no pending data,
      // try to load from existing invoice records
      if (invoiceGenerated && !hasRestoredData && selectedConsultant && selectedTimesheet && !hasShownInvoiceRestoreNotification) {
        console.log('🔄 Form state indicates invoice was generated but no session data found. Attempting to load from database...');
        restoreInvoiceDataFromDatabase();
      }
    }
  }, [isLoaded, invoiceGenerated, selectedConsultant, selectedTimesheet, hasShownInvoiceRestoreNotification]);

  // Fetch timesheets when consultant is selected
  useEffect(() => {
    const fetchTimesheets = async () => {
      if (!selectedConsultant) {
        setFilteredTimesheets([]);
        // Only reset if not loading from persistence
        if (isLoaded) {
          updateFields({
            selectedPeriod: '',
            selectedTimesheet: null
          });
        }
        return;
      }

      try {
        setPeriodLoading(true);

        // Check if we have a valid project context
        if (!currentProjectId) {
          throw new Error('No project selected. Please ensure you have a valid project context.');
        }

        // Filter timesheets for the selected consultant from the project-aware data
        const consultantTimesheets = allTimesheets?.filter(
          timesheet => timesheet.consultant_id === selectedConsultant.id
        ) || [];

        // Get invoiced timesheet IDs to filter them out
        const invoicedTimesheetIds = await projectAwareInvoicesService.getInvoicedTimesheetIds(currentProjectId);

        // Filter out timesheets that have already been invoiced and exclude absent timesheets
        const availableTimesheets = consultantTimesheets.filter(
          timesheet => !invoicedTimesheetIds.includes(timesheet.id) && timesheet.work_status !== 'Absent'
        );

        setFilteredTimesheets(availableTimesheets);

        // Only reset period selection if this is a new consultant selection (not from persistence)
        if (isLoaded && !selectedPeriod) {
          // This is a fresh selection, reset dependent fields
          updateFields({
            selectedPeriod: '',
            selectedTimesheet: null,
            invoiceGenerated: false,
            generatedInvoiceId: null,
            invoiceNumber: ''
          });
        } else if (isLoaded && selectedPeriod) {
          // Validate that the persisted period still exists in available timesheets
          const persistedTimesheet = availableTimesheets.find(t =>
            `${t.period_start}-${t.period_end}` === selectedPeriod
          );
          if (!persistedTimesheet) {
            // Persisted period is no longer available, reset
            updateFields({
              selectedPeriod: '',
              selectedTimesheet: null,
              invoiceGenerated: false,
              generatedInvoiceId: null,
              invoiceNumber: ''
            });
          }
        }
      } catch (err) {
        console.error('Error fetching timesheets:', err);
        setError('Failed to load timesheet periods');
      } finally {
        setPeriodLoading(false);
      }
    };

    fetchTimesheets();
  }, [selectedConsultant, allTimesheets, isLoaded]);

  // Listen for download PDF event from preview modal
  useEffect(() => {
    const handleDownloadEvent = () => {
      handleDownloadPDF();
    };

    window.addEventListener('downloadPDF', handleDownloadEvent);
    return () => {
      window.removeEventListener('downloadPDF', handleDownloadEvent);
    };
  }, [selectedConsultant, selectedTimesheet, invoiceNumber, invoiceDate]);

  // Fetch company contacts when consultant is selected
  useEffect(() => {
    const fetchCompanyContacts = async () => {
      if (!selectedConsultant?.company_id) {
        setCompanyContacts([]);
        return;
      }

      try {
        const contactsData = await companyContactsService.getByCompanyId(selectedConsultant.company_id);
        setCompanyContacts(contactsData);
      } catch (err) {
        console.error('Error fetching company contacts:', err);
      }
    };

    fetchCompanyContacts();
  }, [selectedConsultant]);

  // Click outside to close consultant dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (consultantDropdownRef.current && !consultantDropdownRef.current.contains(event.target as Node)) {
        setShowConsultantDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Helper function to get consultant display name
  const getConsultantDisplayName = (consultant: ConsultantWithCompany) => {
    const fullName = `${consultant.first_name || ''} ${consultant.last_name || ''}`.trim();
    const companyName = consultant.company?.name || '';
    return companyName ? `${fullName} (${companyName})` : fullName;
  };

  // Filter consultants based on search term
  const getFilteredConsultants = () => {
    if (!consultantSearch.trim()) return consultants;
    return consultants.filter(consultant => {
      const displayName = getConsultantDisplayName(consultant);
      return displayName.toLowerCase().includes(consultantSearch.toLowerCase()) ||
             consultant.email.toLowerCase().includes(consultantSearch.toLowerCase());
    });
  };

  // Handle consultant selection
  const handleConsultantSelect = async (consultant: ConsultantWithCompany) => {
    // If an invoice was already generated, reset the invoice generation state
    if (invoiceGenerated) {
      resetInvoiceGenerationState();
    }

    updateFields({
      selectedConsultant: consultant,
      consultantSearch: getConsultantDisplayName(consultant),
      // Reset dependent fields when consultant changes
      selectedPeriod: '',
      selectedTimesheet: null,
      invoiceGenerated: false,
      generatedInvoiceId: null,
      invoiceNumber: '',
      // Reset email fields to ensure fresh template generation
      emailTo: '',
      emailCC: '',
      emailSubject: '',
      emailMessage: '',
      additionalCCEmails: ''
    });
    setShowConsultantDropdown(false);

    // Reset email template editing state
    setEmailMessagePlainText('');

    // Regenerate preview invoice number for the current date
    try {
      setLoadingPreviewNumber(true);
      const previewNumber = currentProjectId
        ? await invoiceGenerationService.generateInvoiceNumberPreview(currentProjectId, invoiceDate)
        : `ATEK-INV-${new Date(invoiceDate).getFullYear()}${String(new Date(invoiceDate).getMonth() + 1).padStart(2, '0')}-1500`;
      setPreviewInvoiceNumber(previewNumber);
    } catch (error) {
      console.error('Error generating preview invoice number:', error);
      // Fallback to showing the format
      const targetDate = new Date(invoiceDate);
      const year = targetDate.getFullYear();
      const month = String(targetDate.getMonth() + 1).padStart(2, '0');
      setPreviewInvoiceNumber(`ATEK-INV-${year}${month}-1500`);
    } finally {
      setLoadingPreviewNumber(false);
    }
  };

  // Handle consultant search clear
  const handleConsultantClear = () => {
    // If an invoice was already generated, reset the invoice generation state
    if (invoiceGenerated) {
      resetInvoiceGenerationState();
    }

    updateFields({
      selectedConsultant: null,
      consultantSearch: '',
      selectedPeriod: '',
      selectedTimesheet: null,
      invoiceGenerated: false,
      generatedInvoiceId: null,
      invoiceNumber: '',
      // Reset email fields
      emailTo: '',
      emailCC: '',
      emailSubject: '',
      emailMessage: '',
      additionalCCEmails: ''
    });
    setShowConsultantDropdown(false);

    // Reset email template editing state
    setEmailMessagePlainText('');
  };

  // Handle period selection
  const handlePeriodSelect = (periodValue: string) => {
    const timesheet = filteredTimesheets.find(t =>
      `${t.period_start}-${t.period_end}` === periodValue
    );

    // If an invoice was already generated, reset the invoice generation state
    if (invoiceGenerated) {
      resetInvoiceGenerationState();
    }

    updateFields({
      selectedPeriod: periodValue,
      selectedTimesheet: timesheet || null,
      // Reset invoice generation state when period changes
      invoiceGenerated: false,
      generatedInvoiceId: null,
      invoiceNumber: ''
    });
  };

  // Handle invoice date change
  const handleInvoiceDateChange = (newDate: string) => {
    // If an invoice was already generated, prevent the change
    if (invoiceGenerated) {
      console.log('⚠️ Cannot change invoice date after invoice generation');
      return;
    }

    // Update the invoice date
    updateField('invoiceDate', newDate);

    // If there's pending invoice data, clear it since the date change affects the invoice number
    if (pendingInvoiceData || pendingPdfInfo) {
      resetInvoiceGenerationState();
    }
  };

  // Format period label
  const formatPeriodLabel = (timesheet: TimesheetWithConsultant) => {
    const startDate = new Date(timesheet.period_start).toLocaleDateString();
    const endDate = new Date(timesheet.period_end).toLocaleDateString();
    const frequency = timesheet.frequency_snapshot || selectedConsultant?.frequency || 'Unknown';
    return `${startDate} to ${endDate} (${frequency})`;
  };



  // Helper function to convert HTML to plain text for editing
  const htmlToPlainText = (html: string): string => {
    return html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<p[^>]*>/gi, '')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .trim();
  };

  // Helper function to convert plain text to HTML
  const plainTextToHtml = (text: string): string => {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/\n/g, '<br>')
      .trim();
  };

  // Load custom email template from settings
  const loadEmailTemplate = async (): Promise<string> => {
    try {
      const template = await settingsService.getValue('invoice_email_template');
      if (template) {
        return template;
      }
      return ''; // Return empty if no custom template
    } catch (error) {
      console.error('Error loading email template:', error);
      return '';
    }
  };



  // Generate email template with PDF download link and additional attachments
  const generateEmailTemplate = async (pdfDownloadUrl?: string, pdfFilename?: string, additionalAttachmentUrls?: Array<{filename: string, url: string}>) => {
    if (!selectedConsultant || !selectedTimesheet) return '';

    const periodStart = formatDateForDisplay(selectedTimesheet.period_start);
    const periodEnd = formatDateForDisplay(selectedTimesheet.period_end);

    // Always reload template from database to ensure fresh data with placeholders
    console.log('🔄 Loading fresh email template from database...');
    const templateToUse = await loadEmailTemplate();

    // Use custom template if available, otherwise use default
    if (templateToUse) {
      // Construct consultant name consistently
      const consultantName = `${selectedConsultant.first_name || ''} ${selectedConsultant.last_name || ''}`.trim();

      console.log('📧 Using custom email template with placeholders:', {
        consultantName: consultantName,
        period: `${periodStart} - ${periodEnd}`,
        templateLength: templateToUse.length
      });

      // Replace placeholders in custom template
      let customMessage = templateToUse
        .replace(/{{ConsultantName}}/g, consultantName)
        .replace(/{{PeriodStart}}/g, periodStart)
        .replace(/{{PeriodEnd}}/g, periodEnd)
        .replace(/{{Period}}/g, `${periodStart} - ${periodEnd}`);

      // Add PDF section if available
      if (pdfDownloadUrl && pdfFilename) {
        const pdfSection = `<br><br>📄 INVOICE PDF DOWNLOAD:<br>• <a href="${pdfDownloadUrl}" style="color: #2563eb; text-decoration: underline;">${pdfFilename}</a><br><br>Note: Click the link above to download the invoice PDF.<br><br>`;
        customMessage += pdfSection;
      }

      // Add additional attachments if any
      if (additionalAttachmentUrls && additionalAttachmentUrls.length > 0) {
        const additionalAttachmentsSection = `📎 ADDITIONAL ATTACHMENTS:<br>${additionalAttachmentUrls.map(attachment =>
          `• <a href="${attachment.url}" style="color: #2563eb; text-decoration: underline;">${attachment.filename}</a>`
        ).join('<br>')}<br><br>`;
        customMessage += additionalAttachmentsSection;
      }

      console.log('✅ Generated custom email message with consultant-specific data');
      return customMessage;
    }

    // Default template (fallback) - Professional format
    const consultantName = `${selectedConsultant.first_name || ''} ${selectedConsultant.last_name || ''}`.trim();
    const baseMessage = `Hello Team,<br><br>I hope this email finds you well. I wanted to kindly follow up regarding the ${periodStart} - ${periodEnd} invoice for ${consultantName}, which had a due date that has now passed. As the payment is still pending, I would greatly appreciate it if you could process this at your earliest convenience.<br><br>If there are any issues or if further details are required to facilitate the payment, please don't hesitate to let us know.<br><br>`;

    // Invoice PDF section - always show when email is being sent (PDF is uploaded before sending)
    const pdfSection = pdfDownloadUrl && pdfFilename
      ? `📄 INVOICE PDF DOWNLOAD:<br>• <a href="${pdfDownloadUrl}" style="color: #2563eb; text-decoration: underline;">${pdfFilename}</a><br><br>Note: Click the link above to download the invoice PDF.<br><br>`
      : `📄 INVOICE PDF DOWNLOAD:<br>• Invoice PDF will be available for download<br><br>Note: The invoice PDF will be included when the email is sent.<br><br>`;

    // Additional attachments section - only show if attachments exist
    let additionalAttachmentsSection = '';
    if (additionalAttachmentUrls && additionalAttachmentUrls.length > 0) {
      additionalAttachmentsSection = `📎 ADDITIONAL ATTACHMENTS:<br>`;
      additionalAttachmentUrls.forEach(attachment => {
        additionalAttachmentsSection += `• <a href="${attachment.url}" style="color: #2563eb; text-decoration: underline;">${attachment.filename}</a><br>`;
      });
      additionalAttachmentsSection += `<br>Note: Additional files (timesheets, supporting documents) are available for download. Links are valid for 7 days.<br><br>`;
    }

    // Closing message - Professional format
    const closingMessage = `Thank you for your understanding and support. I truly appreciate your attention to this.<br><br>Best regards,<br><br>Accounts | Atek IT Inc<br>M: +1 704.666.1681<br>Email: Accounts@atekit.com<br>www.ATEKIT.com<br>Address: 7460 Warren Pkwy,<br>Suite 100-148, Frisco, TX 75034.`;

    return `${baseMessage}${pdfSection}${additionalAttachmentsSection}${closingMessage}`;
  };

  // Handle opening email modal with pre-populated data
  const handleOpenEmailModal = async () => {
    if (!isInvoiceActionsEnabled()) {
      setError('Please generate the invoice first before sending email.');
      return;
    }

    // Pre-populate email fields with all vendor email addresses
    const allVendorEmails = companyContacts
      .map(contact => contact.email)
      .filter(email => email && email.trim() !== '' && email.includes('@'))
      .map(email => email.trim())
      .join(', ');

    const defaultTo = allVendorEmails || '';
    const consultantName = `${selectedConsultant!.first_name || ''} ${selectedConsultant!.last_name || ''}`.trim();
    const defaultSubject = `Invoice #${invoiceNumber} for ${consultantName} - ${formatPeriodLabel(selectedTimesheet!)}`;

    // Generate fresh email template with consultant-specific data
    const defaultMessage = await generateEmailTemplate();

    updateFields({
      emailTo: defaultTo,
      emailCC: '', // Leave CC field empty by default
      emailSubject: defaultSubject,
      emailMessage: defaultMessage,
      additionalCCEmails: additionalCCEmails
    });
    setEmailMessagePlainText(htmlToPlainText(defaultMessage)); // Set plain text version for editing
    setEmailAttachments([]);
    setShowEmailModal(true);
  };

  // Generate PDF as base64 for email attachment
  const generatePDFBase64 = async (): Promise<string> => {
    // Create a temporary div with the invoice content
    const tempDiv = document.createElement('div');
    tempDiv.style.position = 'absolute';
    tempDiv.style.left = '-9999px';
    tempDiv.style.top = '-9999px';
    tempDiv.style.width = '800px';
    tempDiv.style.backgroundColor = 'white';
    tempDiv.style.padding = '40px';

    // Use the already generated invoice number
    const finalInvoiceNumber = invoiceNumber;

    // Convert logo to data URL for embedding - use project logo with fallback
    const logoDataUrl = await convertImageToDataUrlWithFallback(
      currentProject?.logo_url || logoImage,
      logoImage
    );

    // Create invoice HTML content (same as in handleDownloadPDF)
    tempDiv.innerHTML = `
      <div style="font-family: Arial, sans-serif; color: #1f2937;">
        <!-- Header Section -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px;">
          <div style="display: flex; flex-direction: column;">
            <div style="height: 120px; width: 120px; margin-bottom: 16px; background-color: white; display: flex; align-items: center; justify-content: center;">
              ${logoDataUrl ? `<img src="${logoDataUrl}" alt="ATEK" style="max-height: 100%; max-width: 100%; object-fit: contain;" />` : ''}
            </div>

          </div>
          <div style="text-align: right;">
            <h1 style="font-size: 32px; font-weight: bold; margin: 0 0 16px 0;">INVOICE</h1>
            <div style="font-size: 14px; line-height: 1.5;">
              <div><strong>DATE:</strong> ${formatDateUS(invoiceDate)}</div>
              <div><strong>INVOICE #:</strong> ${finalInvoiceNumber}</div>
              <div><strong>Employee Name:</strong> ${selectedConsultant!.name}</div>
              <div><strong>Invoice for the Month:</strong> ${new Date(selectedTimesheet!.period_start).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</div>
            </div>
          </div>
        </div>

        <!-- Billing Information -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 40px;">
          <div>
            <h3 style="font-weight: bold; margin: 0 0 8px 0;">BILL TO</h3>
            <div style="font-size: 14px; line-height: 1.5;">
              <div style="font-weight: 500;">${selectedConsultant!.company?.name}</div>
              <div style="white-space: pre-line;">${selectedConsultant!.company?.address}</div>
            </div>
          </div>
          <div>
            <h3 style="font-weight: bold; margin: 0 0 8px 0;">SERVICE BY</h3>
            <div style="font-size: 14px; line-height: 1.5;">
              <div style="font-weight: 500;">Atek IT Inc</div>
              <div>7460 Warren Pkwy,</div>
              <div>Suite 100</div>
              <div>Frisco, TX 75034</div>
            </div>
          </div>
        </div>

        <!-- Job Info -->
        <div style="margin-bottom: 24px; font-size: 14px;">
          <strong>Job or Project:</strong> Due on receipt
        </div>

        <!-- Invoice Table -->
        <table style="width: 100%; border-collapse: collapse; border: 1px solid #d1d5db; margin-bottom: 40px;">
          <thead>
            <tr style="background-color: #f9fafb;">
              <th style="padding: 12px 16px; text-align: left; font-weight: bold; border-bottom: 1px solid #d1d5db;">DESCRIPTION</th>
              <th style="padding: 12px 16px; text-align: right; font-weight: bold; border-bottom: 1px solid #d1d5db;">AMOUNT</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding: 16px; border-bottom: 1px solid #d1d5db;">
                <div style="font-weight: 500; margin-bottom: 4px;">
                  ${new Date(selectedTimesheet!.period_start).toLocaleDateString()} -- ${new Date(selectedTimesheet!.period_end).toLocaleDateString()}
                </div>
                <div style="font-size: 14px; color: #6b7280;">
                  ${selectedTimesheet!.hours_worked} hours at ${projectCurrency.symbol}${selectedTimesheet!.pay_rate_snapshot.toLocaleString()} per hour
                </div>
              </td>
              <td style="padding: 16px; text-align: right; border-bottom: 1px solid #d1d5db;">
                <div style="font-weight: bold;">TOTAL ${projectCurrency.symbol}${selectedTimesheet!.total_billed.toLocaleString()}</div>
              </td>
            </tr>
          </tbody>
        </table>

        <!-- Footer -->
        <div style="text-align: center; font-size: 14px; line-height: 1.5;">
          <div style="font-weight: 500;">Make all checks payable to Atek IT Inc. Thank you for your business!</div>
          <div style="color: #6b7280;">10015 Bowling Green Dr, Frisco, TX 75035</div>
          <div style="color: #9ca3af; font-size: 12px; margin-top: 16px;">Powered by PayPilot</div>
        </div>
      </div>
    `;

    document.body.appendChild(tempDiv);

    try {
      // Convert to canvas with optimized settings for smaller file size
      const canvas = await html2canvas(tempDiv, {
        scale: 1.5, // Reduced from 2 to 1.5 for smaller file size while maintaining quality
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff'
      });

      // Create PDF with JPEG compression for smaller file size
      const imgData = canvas.toDataURL('image/jpeg', 0.85); // Use JPEG with 85% quality instead of PNG
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      let position = 0;

      // Use JPEG format with compression for smaller file size
      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'MEDIUM');
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'MEDIUM');
        heightLeft -= pageHeight;
      }

      // Get PDF as base64
      const pdfBase64 = pdf.output('datauristring').split(',')[1];
      return pdfBase64;

    } finally {
      // Remove temp div
      document.body.removeChild(tempDiv);
    }
  };

  // Convert file to base64
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        // Remove the data URL prefix (e.g., "data:application/pdf;base64,")
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = error => reject(error);
    });
  };



  // Handle sending email
const handleSendEmail = async () => {
  // Check if we have a valid project context first
  if (!currentProjectId) {
    setError('No project selected. Please ensure you have a valid project context and try again.');
    return;
  }

  // Fetch email configuration from the emailconfig table
  const { emailConfigService } = await import('../services/emailConfigService');
  const emailConfig = await emailConfigService.getEmailConfig(currentProjectId);

  if (!emailConfig || !emailConfig.username || !emailConfig.app_password) {
    setError('Email settings are missing. Please go to Settings → Email and configure a provider and From address for this project.');
    return;
  }
    
    console.log('📧 EMAIL: Starting handleSendEmail function');
    console.log('📧 EMAIL: Email fields - To:', emailTo, 'Subject:', emailSubject, 'Message length:', emailMessage?.length);

    if (!emailTo || !emailSubject || !emailMessage) {
      console.error('❌ EMAIL: Missing required email fields');
      setError('Please fill in all required email fields.');
      return;
    }

    if (!currentProjectId) {
      console.error('❌ EMAIL: No project context available');
      setError('No project selected. Please ensure you have a valid project context.');
      return;
    }

    console.log('📧 EMAIL: Checking pending data - Invoice:', !!pendingInvoiceData, 'PDF:', !!pendingPdfInfo);
    console.log('📧 EMAIL: Pending invoice data:', pendingInvoiceData);
    console.log('📧 EMAIL: Pending PDF info:', pendingPdfInfo);

    if (!pendingInvoiceData || !pendingPdfInfo) {
      console.log('📧 EMAIL: Missing pending data, trying to restore from database...');
      // Try to restore invoice data using the dedicated restoration function
      const restored = await restoreInvoiceDataFromDatabase();

      if (!restored) {
        setError('Invoice data not found. Please regenerate the invoice first.');
        return;
      }

      // Data should now be restored, but let's double-check
      if (!pendingInvoiceData || !pendingPdfInfo) {
        setError('Failed to restore invoice data. Please regenerate the invoice.');
        return;
      }
    }

    // Validate email addresses
    const validateEmails = (emailString: string): boolean => {
      if (!emailString.trim()) return true; // Empty is okay for CC
      const emails = emailString.split(',').map(email => email.trim());
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return emails.every(email => emailRegex.test(email));
    };

    if (!validateEmails(emailTo)) {
      setError('Please enter valid email addresses in the To field (separate multiple emails with commas).');
      return;
    }

    if (emailCC && !validateEmails(emailCC)) {
      setError('Please enter valid email addresses in the CC field (separate multiple emails with commas).');
      return;
    }

    setSendingEmail(true);
    setError(null);

    try {
      // Prepare email and send it first, only create database records after successful email

      // Use the existing PDF info
      if (!pendingPdfInfo) {
        throw new Error('PDF information not found');
      }

      const invoiceFilename = pendingPdfInfo.filename;
      const existingPdfUrl = pendingPdfInfo.downloadUrl;

      console.log('📄 Using existing PDF from storage:', existingPdfUrl);

      // Upload additional attachments to Supabase Storage and get download URLs
      const additionalAttachmentUrls: Array<{filename: string, url: string, size: number, mimeType: string}> = [];

      if (emailAttachments.length > 0) {
        console.log('📎 Uploading additional attachments to storage...');

        // Import PDFStorageService for file uploads
        const { PDFStorageService } = await import('../services/pdfStorageService');

        for (const file of emailAttachments) {
          try {
            // Generate unique filename with timestamp
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const sanitizedConsultantName = selectedConsultant!.name.replace(/\s+/g, '_');
            const uniqueFilename = `${timestamp}_${sanitizedConsultantName}_${file.name}`;

            // Convert file to blob with correct MIME type
            const fileBlob = new Blob([file], { type: file.type });

            // Upload to Supabase Storage with correct MIME type
            const uploadResult = await PDFStorageService.uploadPDFAndGetUrl(fileBlob, uniqueFilename, {
              mimeType: file.type || 'application/octet-stream'
            });

            if (uploadResult.success && uploadResult.downloadUrl) {
              additionalAttachmentUrls.push({
                filename: file.name,
                url: uploadResult.downloadUrl,
                size: file.size,
                mimeType: file.type || 'application/octet-stream'
              });

              console.log(`✅ Uploaded ${file.name} successfully`);
            } else {
              console.error(`❌ Failed to upload ${file.name}:`, uploadResult.error);
              setError(`Failed to upload ${file.name}: ${uploadResult.error}`);
              return;
            }
          } catch (uploadError) {
            console.error(`❌ Error uploading ${file.name}:`, uploadError);
            setError(`Error uploading ${file.name}: ${uploadError instanceof Error ? uploadError.message : 'Unknown error'}`);
            return;
          }
        }
      }

      // Use the existing PDF URL from the file attachment record
      console.log('✅ Using existing PDF from storage, download URL:', existingPdfUrl);

      // Use the user's edited email content and add PDF/attachment links
      let finalEmailMessage = emailMessage; // Start with user's edited content

      // Add PDF download section if available
      if (existingPdfUrl && invoiceFilename) {
        const pdfSection = `<br><br>
          <div style="margin: 20px 0; padding: 15px; background-color: #f8f9fa; border: 1px solid #dee2e6; border-radius: 8px; text-align: center;">
            <p style="margin: 0 0 10px 0; font-weight: 600; color: #495057;">📄 Invoice PDF Available</p>
            <a href="${existingPdfUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: 500;">Download Invoice PDF</a>
            <p style="margin: 10px 0 0 0; font-size: 12px; color: #6c757d;">Click the button above to download your invoice</p>
          </div>`;
        finalEmailMessage += pdfSection;
      }

      // Add additional attachments section if any
      if (additionalAttachmentUrls && additionalAttachmentUrls.length > 0) {
        const attachmentButtons = additionalAttachmentUrls.map(attachment =>
          `<a href="${attachment.url}" style="display: inline-block; background-color: #6c757d; color: white; padding: 8px 16px; text-decoration: none; border-radius: 4px; margin: 4px; font-size: 14px;">📎 ${attachment.filename}</a>`
        ).join('');
        const additionalAttachmentsSection = `<br><br>
          <div style="margin: 20px 0; padding: 15px; background-color: #f8f9fa; border: 1px solid #dee2e6; border-radius: 8px;">
            <p style="margin: 0 0 10px 0; font-weight: 600; color: #495057;">📎 Additional Documents</p>
            <div style="text-align: center;">${attachmentButtons}</div>
          </div>`;
        finalEmailMessage += additionalAttachmentsSection;
      }

      console.log('📧 Using user-edited email content with PDF and attachment links');
      console.log('📝 Final email message length:', finalEmailMessage.length);

      // Convert additional attachments to base64 format for backward compatibility (though URLs are preferred)
      const additionalAttachments = [];
      for (const file of emailAttachments) {
        const base64Content = await fileToBase64(file);
        additionalAttachments.push({
          filename: file.name,
          contentBase64: base64Content,
          mimeType: file.type || 'application/octet-stream'
        });
      }

      // Send email with the properly formatted message (PDF already uploaded)
      // We'll use a custom approach since we've already uploaded the PDF and formatted the message
      const { BrowserSMTPService } = await import('../services/browserSMTPService');

      const result = await BrowserSMTPService.sendEmailWithoutPDF({
        to: emailTo,
        cc: emailCC || undefined,
        subject: emailSubject,
        message: finalEmailMessage,
        additionalAttachments: additionalAttachments.length > 0 ? additionalAttachments : undefined,
        projectId: currentProjectId!,
      });

      if (result.success) {
        console.log('✅ EMAIL: Email sent successfully');

        // Webhook functionality disabled to improve performance
        console.log('ℹ️ EMAIL: Webhook functionality disabled for better performance');

        // Only create the invoice record in the database AFTER email is successfully sent
        const createdInvoice = await projectAwareInvoicesService.create(pendingInvoiceData, currentProjectId!);
        console.log('✅ Invoice record created in database after successful email:', createdInvoice.id);

        // Create file attachment record for the invoice PDF
        if (pendingPdfInfo) {
          const { fileAttachmentsService } = await import('../services/utilityServices');
          await fileAttachmentsService.create({
            entity_type: 'invoice',
            entity_id: createdInvoice.id,
            file_name: pendingPdfInfo.filename,
            file_path: pendingPdfInfo.downloadUrl,
            file_size: undefined,
            mime_type: 'application/pdf',
            uploaded_by: undefined,
            project_id: currentProjectId!
          });
        }

        // Create file attachment records for additional attachments
        if (additionalAttachmentUrls.length > 0) {
          const { fileAttachmentsService } = await import('../services/utilityServices');
          for (const attachment of additionalAttachmentUrls) {
            try {
              await fileAttachmentsService.create({
                entity_type: 'invoice_attachment',
                entity_id: createdInvoice.id,
                file_name: attachment.filename,
                file_path: attachment.url,
                file_size: attachment.size,
                mime_type: attachment.mimeType,
                uploaded_by: undefined,
                project_id: currentProjectId!
              });
              console.log(`✅ Created file attachment record for ${attachment.filename}`);
            } catch (attachmentError) {
              console.error(`❌ Error creating file attachment record for ${attachment.filename}:`, attachmentError);
              // Don't fail the whole process if attachment record creation fails
            }
          }
        }

        // Note: Timesheet is now considered "invoiced" through the invoice record relationship
        // No need to update timesheet status as the system tracks this via invoices table
        console.log('✅ Timesheet is now marked as invoiced through invoice record');

        let successMessage = `✅ Email sent successfully to ${emailTo}!`;
        successMessage += `\n\n📄 Invoice ${pendingInvoiceData.invoice_number} has been saved to the system and is now visible in the invoice log.`;

        // Show success toast notification instead of alert popup
        toastService.success(
          'Email sent successfully!',
          `Invoice ${pendingInvoiceData.invoice_number} has been sent to ${emailTo} and saved to the system.`,
          7000
        );
        setShowEmailModal(false);

        // Clear pending data
        setPendingInvoiceData(null);
        setPendingPdfInfo(null);
        setEmailAttachments([]);

        // Clear session storage
        clearPendingDataFromSession();

        // Completely reset the form state for next invoice
        clearFormState();

        // Reset UI states
        setShowConsultantDropdown(false);
        setShowPreview(false);

        // Reset email template states
        setEmailMessagePlainText('');

        // Refresh data for next use
        setFilteredTimesheets([]);

      } else {
        // Email failed - no database records were created since we only create them after successful email
        console.log('❌ Email failed - no database cleanup needed since records are only created after successful email');
        setError(result.error || 'Failed to send email');
      }

    } catch (error) {
      console.error('Error sending email:', error);
      setError(error instanceof Error ? error.message : 'Failed to send email');
    } finally {
      setSendingEmail(false);
    }
  };

  // Validation function
  const isFormValid = () => {
    return selectedConsultant && selectedPeriod && selectedTimesheet;
  };

  // Validation function for actions that require generated invoice
  const isInvoiceActionsEnabled = () => {
    return isFormValid() && invoiceGenerated;
  };

  // Handle invoice generation (creates PDF only, no database record)
  const handleGenerateInvoice = async () => {
    if (!isFormValid()) {
      setError('Please select both a consultant and a period before generating the invoice.');
      return;
    }

    setGeneratingInvoice(true);
    setError(null);

    try {
      // Validate that we have a current project
      if (!currentProjectId) {
        throw new Error('No project selected. Please ensure you have a valid project context.');
      }

      // Generate invoice number if not set
      const finalInvoiceNumber = invoiceNumber || await invoiceGenerationService.generateInvoiceNumber(currentProjectId, invoiceDate);

      // Calculate due date
      const paymentTermsDays = invoiceGenerationService.getPaymentTermsDays(selectedConsultant!.payment_terms);
      const dueDate = new Date(invoiceDate);
      dueDate.setDate(dueDate.getDate() + paymentTermsDays);

      // Store invoice data for later use when email is sent (no database record yet)
      const invoiceData = {
        invoice_number: finalInvoiceNumber,
        consultant_id: selectedConsultant!.id,
        timesheet_id: selectedTimesheet!.id,
        project_id: currentProjectId!,
        invoice_date: invoiceDate,
        period_start: selectedTimesheet!.period_start,
        period_end: selectedTimesheet!.period_end,
        hours: selectedTimesheet!.hours_worked,
        amount: selectedTimesheet!.total_billed,
        payment_terms: selectedConsultant!.payment_terms,
        due_date: dueDate.toISOString().split('T')[0],
        payment_status: 'Pending' as const,
        accountant_status: 'Pending' as const,
        reminders_sent: 0
      };

      // Store the invoice data in state for later use
      setPendingInvoiceData(invoiceData);

      // Generate PDF and upload to storage for preview/download
      try {
        const pdfBase64 = await generatePDFBase64();
        const invoiceFilename = `Invoice_${finalInvoiceNumber}_${selectedConsultant!.name.replace(/\s+/g, '_')}.pdf`;

        const { PDFStorageService } = await import('../services/pdfStorageService');
        const pdfBlob = PDFStorageService.base64ToBlob(pdfBase64);
        // Enable compression to reduce file size and improve upload speed
        const pdfStorageResult = await PDFStorageService.uploadPDFAndGetUrl(pdfBlob, invoiceFilename, {
          compress: true,
          replaceExisting: false
        });

        if (pdfStorageResult.success) {
          // Store PDF info for later use
          const pdfInfo = {
            filename: invoiceFilename,
            downloadUrl: pdfStorageResult.downloadUrl!,
            base64: pdfBase64
          };
          setPendingPdfInfo(pdfInfo);

          // Save both invoice data and PDF info to session storage for persistence
          savePendingDataToSession(invoiceData, pdfInfo);

          console.log('✅ Invoice PDF generated and uploaded to storage for preview');
        } else {
          throw new Error(pdfStorageResult.error || 'Failed to upload PDF');
        }
      } catch (error) {
        console.error('❌ Error generating/uploading PDF:', error);
        setError('Failed to generate PDF. Please try again.');
        return;
      }

      // Update state
      updateFields({
        invoiceNumber: finalInvoiceNumber,
        invoiceGenerated: true
      });

      // Webhook functionality disabled to improve performance
      // The webhook was causing significant delays due to CORS issues and network timeouts
      console.log('ℹ️ GENERATE: Webhook functionality disabled for better performance');

      // TODO: If webhook integration is needed in the future, implement it as:
      // 1. A background job/queue system
      // 2. Server-side endpoint to avoid CORS issues
      // 3. Optional/async operation that doesn't block invoice generation

      // Show success toast notification
      toastService.success(
        'Invoice generated successfully!',
        `Invoice ${finalInvoiceNumber} is ready. You can now preview, download, or email it.`,
        6000
      );

    } catch (error) {
      console.error('Error generating invoice:', error);
      setError(error instanceof Error ? error.message : 'Failed to generate invoice');
    } finally {
      setGeneratingInvoice(false);
    }
  };

  // Handle invoice preview
  const handlePreviewInvoice = () => {
    if (!isInvoiceActionsEnabled()) {
      setError('Please generate the invoice first before previewing.');
      return;
    }
    setError(null);
    setShowPreview(true);
  };

  // Handle PDF download
  const handleDownloadPDF = async () => {
    if (!isInvoiceActionsEnabled()) {
      setError('Please generate the invoice first before downloading the PDF.');
      return;
    }

    if (!selectedConsultant || !selectedTimesheet) {
      setError('Missing consultant or timesheet data.');
      return;
    }

    setDownloadingPDF(true);
    setError(null);

    try {
      // Create a temporary div with the invoice content
      const tempDiv = document.createElement('div');
      tempDiv.style.position = 'absolute';
      tempDiv.style.left = '-9999px';
      tempDiv.style.top = '-9999px';
      tempDiv.style.width = '800px';
      tempDiv.style.backgroundColor = 'white';
      tempDiv.style.padding = '40px';

      // Use the already generated invoice number
      const finalInvoiceNumber = invoiceNumber;

      // Convert logo to data URL for embedding - use project logo with fallback
      const logoDataUrl = await convertImageToDataUrlWithFallback(
        currentProject?.logo_url || logoImage,
        logoImage
      );

      // Create invoice HTML content
      tempDiv.innerHTML = `
        <div style="font-family: Arial, sans-serif; color: #1f2937;">
          <!-- Header Section -->
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px;">
            <div style="display: flex; flex-direction: column;">
              <div style="height: 120px; width: 120px; margin-bottom: 16px; display: flex; align-items: center; justify-content: center;">
                ${logoDataUrl ? `<img src="${logoDataUrl}" alt="ATEK" style="max-height: 100%; max-width: 100%; object-fit: contain;" />` : ''}
              </div>

            </div>
            <div style="text-align: right;">
              <h1 style="font-size: 32px; font-weight: bold; margin: 0 0 16px 0;">INVOICE</h1>
              <div style="font-size: 14px; line-height: 1.5;">
                <div><strong>DATE:</strong> ${formatDateUS(invoiceDate)}</div>
                <div><strong>INVOICE #:</strong> ${finalInvoiceNumber}</div>
                <div><strong>Employee Name:</strong> ${selectedConsultant.name}</div>
                <div><strong>Invoice for the Month:</strong> ${new Date(selectedTimesheet.period_start).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</div>
              </div>
            </div>
          </div>

          <!-- Billing Information -->
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 40px;">
            <div>
              <h3 style="font-weight: bold; margin: 0 0 8px 0;">BILL TO</h3>
              <div style="font-size: 14px; line-height: 1.5;">
                <div style="font-weight: 500;">${selectedConsultant.company?.name}</div>
                <div style="white-space: pre-line;">${selectedConsultant.company?.address}</div>
              </div>
            </div>
            <div>
              <h3 style="font-weight: bold; margin: 0 0 8px 0;">SERVICE BY</h3>
              <div style="font-size: 14px; line-height: 1.5;">
                <div style="font-weight: 500;">Atek IT Inc</div>
                <div>7460 Warren Pkwy,</div>
                <div>Suite 100</div>
                <div>Frisco, TX 75034</div>
              </div>
            </div>
          </div>

          <!-- Job Info -->
          <div style="margin-bottom: 24px; font-size: 14px;">
            <strong>Job or Project:</strong> Due on receipt
          </div>

          <!-- Invoice Table -->
          <table style="width: 100%; border-collapse: collapse; border: 1px solid #d1d5db; margin-bottom: 40px;">
            <thead>
              <tr style="background-color: #f9fafb;">
                <th style="padding: 12px 16px; text-align: left; font-weight: bold; border-bottom: 1px solid #d1d5db;">DESCRIPTION</th>
                <th style="padding: 12px 16px; text-align: right; font-weight: bold; border-bottom: 1px solid #d1d5db;">AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding: 16px; border-bottom: 1px solid #d1d5db;">
                  <div style="font-weight: 500; margin-bottom: 4px;">
                    ${new Date(selectedTimesheet.period_start).toLocaleDateString()} -- ${new Date(selectedTimesheet.period_end).toLocaleDateString()}
                  </div>
                  <div style="font-size: 14px; color: #6b7280;">
                    ${selectedTimesheet.hours_worked} hours at ${projectCurrency.symbol}${selectedTimesheet.pay_rate_snapshot.toLocaleString()} per hour
                  </div>
                </td>
                <td style="padding: 16px; text-align: right; border-bottom: 1px solid #d1d5db;">
                  <div style="font-weight: bold;">TOTAL ${projectCurrency.symbol}${selectedTimesheet.total_billed.toLocaleString()}</div>
                </td>
              </tr>
            </tbody>
          </table>

          <!-- Footer -->
          <div style="text-align: center; font-size: 14px; line-height: 1.5;">
            <div style="font-weight: 500;">Make all checks payable to Atek IT Inc. Thank you for your business!</div>
            <div style="color: #6b7280;">10015 Bowling Green Dr, Frisco, TX 75035</div>
            <div style="color: #9ca3af; font-size: 12px; margin-top: 16px;">Powered by PayPilot</div>
          </div>
        </div>
      `;

      document.body.appendChild(tempDiv);

      // Convert to canvas
      const canvas = await html2canvas(tempDiv, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff'
      });

      // Remove temp div
      document.body.removeChild(tempDiv);

      // Create PDF
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      // Download the PDF
      pdf.save(`Invoice_${finalInvoiceNumber}_${selectedConsultant.name.replace(/\s+/g, '_')}.pdf`);

      // Show success toast notification
      setError(null);
      toastService.success(
        'PDF downloaded successfully!',
        `Invoice ${finalInvoiceNumber} PDF has been saved to your downloads.`
      );

    } catch (error) {
      console.error('Error generating PDF:', error);
      setError(error instanceof Error ? error.message : 'Failed to generate PDF. Please try again.');
    } finally {
      setDownloadingPDF(false);
    }
  };



  // Loading state
  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Generate Invoice</h1>
          <nav className="text-sm text-gray-500">
            Dashboard &gt; Invoice Generation
          </nav>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-gray-200 rounded w-1/4"></div>
            <div className="h-10 bg-gray-200 rounded w-full"></div>
            <div className="h-4 bg-gray-200 rounded w-1/4"></div>
            <div className="h-10 bg-gray-200 rounded w-full"></div>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Generate Invoice</h1>
          <nav className="text-sm text-gray-500">
            Dashboard &gt; Invoice Generation
          </nav>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-lg p-6">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <X className="h-5 w-5 text-red-400" />
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800">Error Loading Data</h3>
              <div className="mt-2 text-sm text-red-700">
                <p>{error}</p>
              </div>
              <div className="mt-4">
                <button
                  onClick={() => window.location.reload()}
                  className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm"
                >
                  Retry
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Project context loading or not available
  if (projectLoading || !currentProject) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Generate Invoice</h1>
          <nav className="text-sm text-gray-500">
            Dashboard &gt; Invoice Generation
          </nav>
        </div>
        <div className="bg-white rounded-lg shadow-sm p-8 text-center">
          {projectLoading ? (
            <>
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
              <p className="text-gray-600">Loading project context...</p>
            </>
          ) : (
            <>
              <div className="text-yellow-500 mb-4">
                <svg className="h-12 w-12 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
              <p className="text-gray-600">No project selected. Please select a project to continue.</p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Generate Invoice</h1>
        <nav className="text-sm text-gray-500">
          Dashboard &gt; Invoice Generation
        </nav>
      </div>

      {/* Step Indicator */}
      <StepIndicator
        currentStep={
          !selectedConsultant || !selectedPeriod ? 1 :
          !invoiceGenerated ? 2 :
          3
        }
        steps={[
          'Select Consultant & Period',
          'Generate Invoice',
          'Preview/Download/Email'
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Section */}
        <div className="lg:col-span-2 space-y-6">
          {/* Select Consultant & Period */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium text-gray-900">Select Consultant & Period</h3>
              {hasPersistedData() && (
                <button
                  onClick={clearFormState}
                  className="text-sm text-gray-500 hover:text-gray-700 underline"
                >
                  Clear Form
                </button>
              )}
            </div>
            <div className="space-y-4">
              <div className="relative consultant-dropdown-container" ref={consultantDropdownRef}>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Consultant Name *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={consultantSearch}
                    onChange={(e) => {
                      updateField('consultantSearch', e.target.value);
                      setShowConsultantDropdown(true);
                    }}
                    onFocus={() => setShowConsultantDropdown(true)}
                    placeholder={selectedConsultant ? getConsultantDisplayName(selectedConsultant) : "Search for a consultant..."}
                    className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    disabled={loading}
                  />
                  <div className="absolute inset-y-0 right-0 flex items-center pr-3">
                    {selectedConsultant ? (
                      <button
                        type="button"
                        onClick={handleConsultantClear}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    ) : (
                      <Search className="h-4 w-4 text-gray-400" />
                    )}
                  </div>
                </div>

                {/* Consultant Dropdown */}
                {showConsultantDropdown && !loading && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-auto">
                    {getFilteredConsultants().length > 0 ? (
                      getFilteredConsultants().map((consultant) => (
                        <div
                          key={consultant.id}
                          onClick={() => handleConsultantSelect(consultant)}
                          className="px-3 py-2 cursor-pointer hover:bg-gray-100 border-b border-gray-100 last:border-b-0"
                        >
                          <div className="font-medium text-gray-900">{getConsultantDisplayName(consultant)}</div>
                          <div className="text-sm text-gray-500">{consultant.email}</div>
                        </div>
                      ))
                    ) : (
                      <div className="px-3 py-2 text-gray-500 text-sm">
                        No consultants found
                      </div>
                    )}
                  </div>
                )}

                {loading && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg">
                    <div className="px-3 py-2 text-gray-500 text-sm">
                      Loading consultants...
                    </div>
                  </div>
                )}
              </div>

              {selectedConsultant && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Period *
                  </label>
                  <select
                    value={selectedPeriod}
                    onChange={(e) => handlePeriodSelect(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    disabled={periodLoading}
                  >
                    <option value="">
                      {periodLoading ? "Loading periods..." : "Select period"}
                    </option>
                    {filteredTimesheets.map((timesheet) => (
                      <option
                        key={timesheet.id}
                        value={`${timesheet.period_start}-${timesheet.period_end}`}
                      >
                        {formatPeriodLabel(timesheet)} - {timesheet.hours_worked}h
                      </option>
                    ))}
                  </select>

                  {!periodLoading && filteredTimesheets.length === 0 && (
                    <div className="text-sm text-amber-600 bg-amber-50 p-3 rounded border border-amber-200 mt-2">
                      No uninvoiced timesheet periods found for this consultant. All periods may have already been invoiced.
                    </div>
                  )}
                </div>
              )}

              {!selectedConsultant && (
                <div className="text-sm text-gray-500 bg-yellow-50 p-3 rounded border border-yellow-200">
                  Select a consultant to view available timesheet periods.
                </div>
              )}
            </div>
          </div>

          {/* Invoice Details */}
          {selectedPeriod && (
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Invoice Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Invoice Date
                    {invoiceGenerated && (
                      <span className="text-xs text-gray-500 ml-2"></span>
                    )}
                  </label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => handleInvoiceDateChange(e.target.value)}
                    disabled={invoiceGenerated}
                    className={`w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                      invoiceGenerated
                        ? 'border-gray-200 bg-gray-50 text-gray-500 cursor-not-allowed'
                        : 'border-gray-300'
                    }`}
                    title={invoiceGenerated ? 'Invoice date cannot be changed after invoice generation' : ''}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Invoice Number
                  </label>
                  <input
                    type="text"
                    value={invoiceNumber || (loadingPreviewNumber ? 'Generating preview...' : previewInvoiceNumber || 'ATEK-INV-YYYYMM-000001')}
                    readOnly
                    placeholder="Auto-generated when invoice is created"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600 cursor-not-allowed"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Company Info */}
          {selectedPeriod && selectedConsultant && (
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Bill-To & Company Info</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Bill-To Company
                  </label>
                  <input
                    type="text"
                    value={selectedConsultant.company?.name || 'No company assigned'}
                    readOnly
                    className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Billing Address
                  </label>
                  <textarea
                    rows={3}
                    value={selectedConsultant.company?.address || 'No address available'}
                    readOnly
                    className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Client Contact Emails
                  </label>
                  <div className="space-y-2">
                    {companyContacts.length > 0 ? (
                      companyContacts.map((contact, index) => (
                        <input
                          key={contact.id}
                          type="email"
                          value={contact.email}
                          readOnly
                          className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                          placeholder={`Contact ${index + 1}: ${contact.contact_person_name || 'Unknown'}`}
                        />
                      ))
                    ) : (
                      <input
                        type="email"
                        value=""
                        readOnly
                        placeholder="No contact emails available"
                        className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                      />
                    )}
                    <input
                      type="email"
                      value={additionalCCEmails}
                      onChange={(e) => updateField('additionalCCEmails', e.target.value)}
                      placeholder="Additional CC email (optional)"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}


        </div>

        {/* Actions Panel */}
        <div className="space-y-6">
          {/* Invoice Actions */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Actions</h3>

            {/* Error Display */}
            {error && (
              <div className="mb-4 bg-red-50 border border-red-200 rounded-md p-4">
                <div className="flex">
                  <div className="flex-shrink-0">
                    <X className="h-5 w-5 text-red-400" />
                  </div>
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-red-800">Error</h3>
                    <div className="mt-2 text-sm text-red-700">
                      {error}
                    </div>
                  </div>
                  <div className="ml-auto pl-3">
                    <div className="-mx-1.5 -my-1.5">
                      <button
                        onClick={() => setError(null)}
                        className="inline-flex bg-red-50 rounded-md p-1.5 text-red-500 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-red-50 focus:ring-red-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {/* Generate Invoice Button - Primary Action */}
              <button
                onClick={handleGenerateInvoice}
                disabled={!isFormValid() || invoiceGenerated || generatingInvoice}
                className={`w-full px-4 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
                  isFormValid() && !invoiceGenerated && !generatingInvoice
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                }`}
              >
                {generatingInvoice ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
                <span>
                  {generatingInvoice ? 'Generating...' : invoiceGenerated ? 'Invoice Generated' : 'Generate Invoice'}
                </span>
              </button>

              {/* Secondary Actions - Only enabled after invoice generation */}
              <button
                onClick={handlePreviewInvoice}
                disabled={!isInvoiceActionsEnabled()}
                className={`w-full px-4 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
                  isInvoiceActionsEnabled()
                    ? 'bg-gray-600 text-white hover:bg-gray-700'
                    : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                }`}
              >
                <Eye className="h-4 w-4" />
                <span>Preview Invoice</span>
              </button>

              <button
                onClick={handleOpenEmailModal}
                disabled={!isInvoiceActionsEnabled()}
                className={`w-full px-4 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
                  isInvoiceActionsEnabled()
                    ? 'bg-green-600 text-white hover:bg-green-700'
                    : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                }`}
              >
                <Mail className="h-4 w-4" />
                <span>Send Email</span>
              </button>

              <button
                onClick={handleDownloadPDF}
                disabled={!isInvoiceActionsEnabled() || downloadingPDF}
                className={`w-full px-4 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
                  isInvoiceActionsEnabled() && !downloadingPDF
                    ? 'bg-purple-600 text-white hover:bg-purple-700'
                    : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                }`}
              >
                {downloadingPDF ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>{downloadingPDF ? 'Generating PDF...' : 'Download PDF'}</span>
              </button>
            </div>

            {/* Status Messages */}
            {!isFormValid() && (
              <div className="mt-4 text-sm text-amber-600 bg-amber-50 p-3 rounded border border-amber-200">
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 rounded-full bg-amber-200 flex items-center justify-center">
                    <span className="text-xs font-bold text-amber-700">1</span>
                  </div>
                  <span>Please select a consultant and period to enable invoice generation.</span>
                </div>
              </div>
            )}

            {isFormValid() && !invoiceGenerated && (
              <div className="mt-4 text-sm text-blue-600 bg-blue-50 p-3 rounded border border-blue-200">
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 rounded-full bg-blue-200 flex items-center justify-center">
                    <span className="text-xs font-bold text-blue-700">2</span>
                  </div>
                  <span>Click "Generate Invoice" to create the invoice record, then you can preview, download, or email it.</span>
                </div>
              </div>
            )}

            {invoiceGenerated && (
              <div className="mt-4 text-sm text-green-600 bg-green-50 p-3 rounded border border-green-200">
                <div className="flex items-center space-x-2">
                  <Check className="h-4 w-4" />
                  <span>✓ Invoice {invoiceNumber} generated successfully! You can now preview, download, or email the invoice.</span>
                </div>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Enhanced Email Modal */}
      {showEmailModal && selectedConsultant && selectedTimesheet && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[9999] m-0">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
              <h3 className="text-lg font-medium text-gray-900">Send Invoice Email</h3>
              <button
                onClick={() => setShowEmailModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Error Display */}
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-md p-4">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <X className="h-5 w-5 text-red-400" />
                    </div>
                    <div className="ml-3">
                      <h3 className="text-sm font-medium text-red-800">Error</h3>
                      <div className="mt-2 text-sm text-red-700">
                        {error}
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {/* To Field */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  To <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={emailTo}
                  onChange={(e) => updateField('emailTo', e.target.value)}
                  placeholder="Enter recipient email"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                />
              </div>

              {/* CC Field */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  CC
                </label>
                <input
                  type="email"
                  value={emailCC}
                  onChange={(e) => updateField('emailCC', e.target.value)}
                  placeholder="Add CC recipients (separate with commas)"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Subject Field */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Subject <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => updateField('emailSubject', e.target.value)}
                  placeholder="Enter email subject"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                />
              </div>

              {/* Message Field - Inline Editable Preview */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Message <span className="text-red-500">*</span>
                </label>
                <div className="border border-gray-300 rounded-md">
                  {/* Email Preview Header */}
                  <div className="bg-gray-50 px-3 py-2 border-b border-gray-200 text-xs text-gray-600">
                    📧 Email Preview - Click to edit content directly
                  </div>

                  {/* Editable Email Content */}
                  <textarea
                    rows={15}
                    value={emailMessagePlainText}
                    onChange={(e) => {
                      const plainText = e.target.value;
                      setEmailMessagePlainText(plainText);
                      updateField('emailMessage', plainTextToHtml(plainText)); // Update HTML version
                      // Note: Removed auto-save - edited content is only used for current email send
                    }}
                    placeholder="Enter email message content..."
                    className="w-full px-3 py-3 border-0 rounded-none rounded-b-md focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-sm leading-relaxed"
                    style={{
                      fontFamily: 'system-ui, -apple-system, sans-serif',
                      lineHeight: '1.6'
                    }}
                    required
                  />
                </div>
                <div className="mt-2">
                  <div className="text-xs text-gray-500">
                    💡 Edit the content above directly. Changes will only apply to this email.
                  </div>
                </div>
              </div>

              {/* Attachments Section */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">Attachments</label>

                {/* Invoice PDF Download Link Info */}
                <div className="bg-blue-50 p-3 rounded border border-blue-200 mb-3">
                  <div className="flex items-start space-x-2">
                    <FileText className="h-4 w-4 text-blue-600 mt-0.5" />
                    <div className="flex-1">
                      <span className="text-sm text-blue-800 font-medium">
                        Invoice_{invoiceNumber}_{selectedConsultant.name.replace(/\s+/g, '_')}.pdf
                      </span>
                      <div className="text-xs text-blue-600 mt-1">
                        📄 Will be uploaded to secure storage and download link included in email
                        <br />
                        🔗 No large file attachments • Faster delivery
                      </div>
                    </div>
                  </div>
                </div>

                {/* File Upload for Additional Attachments */}
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
                  <div className="text-center">
                    <FileText className="mx-auto h-12 w-12 text-gray-400" />
                    <div className="mt-4">
                      <label htmlFor="file-upload" className="cursor-pointer">
                        <span className="bg-white py-2 px-3 border border-gray-300 rounded-md shadow-sm text-sm leading-4 font-medium text-gray-700 hover:bg-gray-50">
                          Upload Additional Files
                        </span>
                        <input
                          id="file-upload"
                          name="file-upload"
                          type="file"
                          multiple
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg"
                          className="sr-only"
                          onChange={(e) => {
                            if (e.target.files) {
                              const files = Array.from(e.target.files);

                              // Validate file sizes (max 10MB each)
                              const maxSize = 10 * 1024 * 1024; // 10MB
                              const invalidFiles = files.filter(file => file.size > maxSize);

                              if (invalidFiles.length > 0) {
                                // Show toast notification for file size limit
                                toastService.error(
                                  'File size limit exceeded',
                                  `The following files exceed the 10MB limit: ${invalidFiles.map(f => f.name).join(', ')}. Please choose smaller files.`,
                                  6000
                                );
                                return;
                              }

                              // Validate file types - Restricted to business document formats only
                              const allowedTypes = [
                                'application/pdf',
                                'application/msword',
                                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                                'application/vnd.ms-excel',
                                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                                'text/csv',
                                'application/csv',
                                'image/jpeg',
                                'image/jpg'
                              ];

                              const invalidTypeFiles = files.filter(file => !allowedTypes.includes(file.type));

                              if (invalidTypeFiles.length > 0) {
                                // Show toast notification for unsupported file types
                                toastService.error(
                                  'Unsupported file type',
                                  'This file type is not supported. Please upload PDF, DOC, DOCX, XLS, XLSX, CSV, or JPEG files only.',
                                  6000
                                );
                                return;
                              }

                              setEmailAttachments(files);
                              setError(null); // Clear any previous errors
                            }
                          }}
                        />
                      </label>
                    </div>
                    <p className="mt-2 text-sm text-gray-500">
                      PDF, DOC, DOCX, XLS, XLSX, CSV, JPEG up to 10MB each
                    </p>
                  </div>
                </div>

                {/* Display Selected Files */}
                {emailAttachments.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <p className="text-sm font-medium text-gray-700">Selected Files:</p>
                    {emailAttachments.map((file, index) => (
                      <div key={index} className="flex items-center justify-between bg-gray-50 p-2 rounded">
                        <div className="flex items-center space-x-2">
                          <FileText className="h-4 w-4 text-gray-500" />
                          <span className="text-sm text-gray-700">{file.name}</span>
                          <span className="text-xs text-gray-500">
                            ({(file.size / 1024 / 1024).toFixed(2)} MB)
                          </span>
                        </div>
                        <button
                          onClick={() => {
                            setEmailAttachments(emailAttachments.filter((_, i) => i !== index));
                          }}
                          className="text-red-500 hover:text-red-700"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
              <button
                onClick={() => setShowEmailModal(false)}
                disabled={sendingEmail}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
              
                onClick={handleSendEmail}
                disabled={!emailTo || !emailSubject || !emailMessage || sendingEmail}
                className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 flex items-center space-x-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sendingEmail ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                <span>{sendingEmail ? 'Sending...' : 'Send Invoice'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Preview Modal */}
      {showPreview && selectedConsultant && selectedTimesheet && invoiceNumber && (
        <InvoicePreview
          isOpen={showPreview}
          onClose={() => setShowPreview(false)}
          consultant={selectedConsultant}
          timesheet={selectedTimesheet}
          invoiceNumber={invoiceNumber}
          invoiceDate={invoiceDate}
        />
      )}
    </div>
  );
}