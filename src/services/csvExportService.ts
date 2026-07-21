// CSV Export Service for tracking data
import type { H1BTrackingWithConsultant, GreenCardTrackingWithConsultant } from '../types/database';

// Generic CSV export utility
export const csvExportService = {
  // Convert camelCase to Title Case with spaces
  camelCaseToTitleCase(str: string): string {
    // Handle snake_case first (convert to camelCase)
    const camelCase = str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

    // Insert space before capital letters and convert to Title Case
    const result = camelCase
      .replace(/([A-Z])/g, ' $1') // Add space before capital letters
      .trim() // Remove leading/trailing spaces
      .split(' ') // Split into words
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()) // Title case each word
      .join(' '); // Join with spaces

    return result;
  },

  // Convert array of objects to CSV string
  convertToCSV(data: any[], headers: string[]): string {
    if (!data || data.length === 0) {
      return '';
    }

    // Create header row with Title Case formatting
    const csvHeaders = headers.map(h => this.camelCaseToTitleCase(h)).join(',');

    // Create data rows
    const csvRows = data.map(row => {
      return headers.map(header => {
        const value = this.getNestedValue(row, header);
        // Escape quotes and wrap in quotes if contains comma, quote, or newline
        const stringValue = String(value || '');
        if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
          return `"${stringValue.replace(/"/g, '""')}"`;
        }
        return stringValue;
      }).join(',');
    });

    return [csvHeaders, ...csvRows].join('\n');
  },

  // Get nested object value using dot notation
  getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => {
      return current && current[key] !== undefined ? current[key] : '';
    }, obj);
  },

  // Download CSV file
  downloadCSV(csvContent: string, filename: string): void {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', filename);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  },

  // Export H1B tracking data to CSV
  exportH1BTrackingCSV(data: H1BTrackingWithConsultant[]): void {
    const headers = [
      'consultant_name',
      'consultant_email',
      'designation_of_applicant',
      'date_of_filing',
      'petition_type',
      'consultant_status',
      'location',
      'withdrawal_status',
      'client_address',
      'home_address',
      'wages',
      'receipt_number',
      'status',
      'status_last_updated',
      'notes',
      'created_at'
    ];

    const csvData = data.map(item => ({
      consultant_name: item.consultant_name || `${item.consultant?.first_name || ''} ${item.consultant?.last_name || ''}`.trim(),
      consultant_email: item.consultant_email || item.consultant?.email || '',
      designation_of_applicant: item.designation_of_applicant || '',
      date_of_filing: item.date_of_filing || '',
      petition_type: item.petition_type || '',
      consultant_status: item.consultant_status || '',
      location: item.location || '',
      withdrawal_status: item.withdrawal_status || '',
      client_address: item.client_address || '',
      home_address: item.home_address || '',
      wages: item.wages || '',
      receipt_number: item.receipt_number || '',
      status: item.status || '',
      status_last_updated: item.status_last_updated || '',
      notes: item.notes || '',
      created_at: item.created_at ? new Date(item.created_at).toLocaleDateString() : ''
    }));

    const csvContent = this.convertToCSV(csvData, headers);
    const filename = `h1b_tracking_export_${new Date().toISOString().split('T')[0]}.csv`;
    this.downloadCSV(csvContent, filename);
  },

  // Export Green Card tracking data to CSV
  exportGreenCardTrackingCSV(data: GreenCardTrackingWithConsultant[]): void {
    const headers = [
      'consultant_name',
      'consultant_email',
      'gc_category',
      'priority_date',
      'case_number',
      'job_title',
      'perm_status',
      'i140_status',
      'i485_status',
      'notes',
      'created_at'
    ];

    const csvData = data.map(item => ({
      consultant_name: item.consultant_name || `${item.consultant?.first_name || ''} ${item.consultant?.last_name || ''}`.trim(),
      consultant_email: item.consultant?.email || '',
      gc_category: item.gc_category || '',
      priority_date: item.priority_date || '',
      case_number: item.case_number || '',
      job_title: item.job_title || '',
      perm_status: item.perm_status || '',
      i140_status: item.i140_status || '',
      i485_status: item.i485_status || '',
      notes: item.notes || '',
      created_at: item.created_at ? new Date(item.created_at).toLocaleDateString() : ''
    }));

    const csvContent = this.convertToCSV(csvData, headers);
    const filename = `green_card_tracking_export_${new Date().toISOString().split('T')[0]}.csv`;
    this.downloadCSV(csvContent, filename);
  },

  // Export Invoice Log data to CSV
  exportInvoiceLogCSV(data: any[]): void {
    const headers = [
      'invoice_number',
      'consultant_name',
      'company_name',
      'invoice_date',
      'due_date',
      'amount',
      'payment_terms',
      'payment_status',
      'accountant_status',
      'days_pending',
      'reminders_sent',
      'last_reminder_date',
      'payment_received_date',
      'created_at'
    ];

    const csvData = data.map(item => ({
      invoice_number: item.invoice_number || '',
      consultant_name: item.consultant_name || '',
      company_name: item.company_name || '',
      invoice_date: item.invoice_date ? new Date(item.invoice_date).toLocaleDateString() : '',
      due_date: item.due_date ? new Date(item.due_date).toLocaleDateString() : '',
      amount: item.amount || 0,
      payment_terms: item.payment_terms || '',
      payment_status: item.payment_status || '',
      accountant_status: item.accountant_status || '',
      days_pending: item.days_pending || '',
      reminders_sent: item.reminders_sent || 0,
      last_reminder_date: item.last_reminder_date ? new Date(item.last_reminder_date).toLocaleDateString() : '',
      payment_received_date: item.payment_received_date ? new Date(item.payment_received_date).toLocaleDateString() : '',
      created_at: item.created_at ? new Date(item.created_at).toLocaleDateString() : ''
    }));

    const csvContent = this.convertToCSV(csvData, headers);
    const filename = `invoice_log_export_${new Date().toISOString().split('T')[0]}.csv`;
    this.downloadCSV(csvContent, filename);
  }
};
