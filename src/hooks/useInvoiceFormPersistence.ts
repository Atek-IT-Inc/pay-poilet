import { useState, useEffect, useCallback } from 'react';
import type { ConsultantWithCompany, TimesheetWithConsultant } from '../types/database';

// Define the shape of the form state that needs to be persisted
export interface InvoiceFormState {
  selectedConsultant: ConsultantWithCompany | null;
  selectedPeriod: string;
  selectedTimesheet: TimesheetWithConsultant | null;
  consultantSearch: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceGenerated: boolean;
  generatedInvoiceId: string | null;
  // Email form state
  emailTo: string;
  emailCC: string;
  emailSubject: string;
  emailMessage: string;
  additionalCCEmails: string;
}

// Default form state
const defaultFormState: InvoiceFormState = {
  selectedConsultant: null,
  selectedPeriod: '',
  selectedTimesheet: null,
  consultantSearch: '',
  invoiceNumber: '',
  invoiceDate: new Date().toISOString().split('T')[0],
  invoiceGenerated: false,
  generatedInvoiceId: null,
  emailTo: '',
  emailCC: '',
  emailSubject: '',
  emailMessage: '',
  additionalCCEmails: ''
};

const STORAGE_KEY = 'invoice_generation_form_state';
const STORAGE_EXPIRY_HOURS = 24; // Form state expires after 24 hours

export function useInvoiceFormPersistence() {
  const [formState, setFormState] = useState<InvoiceFormState>(defaultFormState);
  const [isLoaded, setIsLoaded] = useState(false);

  // Load form state from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsedData = JSON.parse(stored);
        
        // Check if the stored data is expired
        const isExpired = Date.now() - parsedData.timestamp > STORAGE_EXPIRY_HOURS * 60 * 60 * 1000;
        
        if (!isExpired && parsedData.formState) {
          console.log('✅ Restored invoice form state from localStorage');
          setFormState({
            ...defaultFormState,
            ...parsedData.formState,
            // Always use current date for invoice date
            invoiceDate: new Date().toISOString().split('T')[0]
          });
        } else {
          // Remove expired data
          localStorage.removeItem(STORAGE_KEY);
          console.log('🕒 Invoice form state expired, using default state');
        }
      }
    } catch (error) {
      console.error('❌ Failed to load invoice form state from localStorage:', error);
      localStorage.removeItem(STORAGE_KEY);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Save form state to localStorage whenever it changes
  const saveFormState = useCallback((newState: Partial<InvoiceFormState>) => {
    const updatedState = { ...formState, ...newState };
    setFormState(updatedState);

    try {
      const dataToStore = {
        formState: updatedState,
        timestamp: Date.now()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToStore));
      console.log('💾 Invoice form state saved to localStorage');
    } catch (error) {
      console.error('❌ Failed to save invoice form state to localStorage:', error);
    }
  }, [formState]);

  // Clear form state (useful for reset or after successful submission)
  const clearFormState = useCallback(() => {
    setFormState(defaultFormState);
    try {
      localStorage.removeItem(STORAGE_KEY);
      console.log('🧹 Invoice form state cleared from localStorage');
    } catch (error) {
      console.error('❌ Failed to clear invoice form state from localStorage:', error);
    }
  }, []);

  // Update specific form fields
  const updateField = useCallback((field: keyof InvoiceFormState, value: any) => {
    saveFormState({ [field]: value });
  }, [saveFormState]);

  // Update multiple fields at once
  const updateFields = useCallback((updates: Partial<InvoiceFormState>) => {
    saveFormState(updates);
  }, [saveFormState]);

  // Check if form has meaningful data (to show restore notification)
  const hasPersistedData = useCallback(() => {
    return !!(
      formState.selectedConsultant ||
      formState.selectedPeriod ||
      formState.consultantSearch ||
      formState.invoiceNumber
    );
  }, [formState]);

  return {
    formState,
    isLoaded,
    updateField,
    updateFields,
    clearFormState,
    hasPersistedData,
    saveFormState
  };
}
