/**
 * Centralized date formatting utilities for the Super Admin application
 * All dates should be displayed in American format (MM/DD/YYYY) throughout the application
 */

/**
 * Format date to American format (MM/DD/YYYY)
 * @param date - Date object, string, or null/undefined
 * @returns Formatted date string in MM/DD/YYYY format or empty string if invalid
 */
export function formatDateUS(date: Date | string | null | undefined): string {
  if (!date) return '';
  
  try {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    
    // Check if date is valid
    if (isNaN(dateObj.getTime())) {
      return '';
    }
    
    const month = (dateObj.getMonth() + 1).toString().padStart(2, '0');
    const day = dateObj.getDate().toString().padStart(2, '0');
    const year = dateObj.getFullYear();
    
    return `${month}/${day}/${year}`;
  } catch (error) {
    console.warn('Error formatting date:', error);
    return '';
  }
}

/**
 * Format date to American format with time (MM/DD/YYYY HH:MM AM/PM)
 * @param date - Date object, string, or null/undefined
 * @returns Formatted date string with time or empty string if invalid
 */
export function formatDateTimeUS(date: Date | string | null | undefined): string {
  if (!date) return '';
  
  try {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    
    // Check if date is valid
    if (isNaN(dateObj.getTime())) {
      return '';
    }
    
    const dateStr = formatDateUS(dateObj);
    const timeStr = dateObj.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
    
    return `${dateStr} ${timeStr}`;
  } catch (error) {
    console.warn('Error formatting date with time:', error);
    return '';
  }
}

/**
 * Format date for display in tables and lists (MM/DD/YYYY)
 * @param date - Date object, string, or null/undefined
 * @returns Formatted date string or 'N/A' if invalid
 */
export function formatDateForDisplay(date: Date | string | null | undefined): string {
  const formatted = formatDateUS(date);
  return formatted || 'N/A';
}

/**
 * Format date for form inputs (YYYY-MM-DD)
 * @param date - Date object, string, or null/undefined
 * @returns Formatted date string for HTML date inputs
 */
export function formatDateForInput(date: Date | string | null | undefined): string {
  if (!date) return '';
  
  try {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    
    // Check if date is valid
    if (isNaN(dateObj.getTime())) {
      return '';
    }
    
    const year = dateObj.getFullYear();
    const month = (dateObj.getMonth() + 1).toString().padStart(2, '0');
    const day = dateObj.getDate().toString().padStart(2, '0');
    
    return `${year}-${month}-${day}`;
  } catch (error) {
    console.warn('Error formatting date for input:', error);
    return '';
  }
}

/**
 * Calculate days remaining from a date
 * @param endDate - End date to calculate from
 * @returns Number of days remaining (negative if past due)
 */
export function calculateDaysRemaining(endDate: Date | string | null | undefined): number {
  if (!endDate) return 0;
  
  try {
    const endDateObj = typeof endDate === 'string' ? new Date(endDate) : endDate;
    const today = new Date();
    
    // Reset time to start of day for accurate day calculation
    today.setHours(0, 0, 0, 0);
    endDateObj.setHours(0, 0, 0, 0);
    
    const diffTime = endDateObj.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return diffDays;
  } catch (error) {
    console.warn('Error calculating days remaining:', error);
    return 0;
  }
}

/**
 * Format days remaining for display
 * @param endDate - End date to calculate from
 * @returns Formatted string like "5 days left", "Expired 2 days ago", "Today"
 */
export function formatDaysRemaining(endDate: Date | string | null | undefined): string {
  const daysRemaining = calculateDaysRemaining(endDate);
  
  if (daysRemaining === 0) {
    return 'Today';
  } else if (daysRemaining === 1) {
    return '1 day left';
  } else if (daysRemaining > 1) {
    return `${daysRemaining} days left`;
  } else if (daysRemaining === -1) {
    return 'Expired 1 day ago';
  } else {
    return `Expired ${Math.abs(daysRemaining)} days ago`;
  }
}

/**
 * Format date range for display (MM/DD/YYYY - MM/DD/YYYY)
 * @param startDate - Start date
 * @param endDate - End date
 * @returns Formatted date range string
 */
export function formatDateRange(
  startDate: Date | string | null | undefined,
  endDate: Date | string | null | undefined
): string {
  const start = formatDateForDisplay(startDate);
  const end = formatDateForDisplay(endDate);
  
  if (start === 'N/A' && end === 'N/A') {
    return 'N/A';
  } else if (start === 'N/A') {
    return `Until ${end}`;
  } else if (end === 'N/A') {
    return `From ${start}`;
  } else {
    return `${start} - ${end}`;
  }
}

/**
 * Check if a date is in the past
 * @param date - Date to check
 * @returns True if date is in the past
 */
export function isDateInPast(date: Date | string | null | undefined): boolean {
  if (!date) return false;
  
  try {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    const today = new Date();
    
    // Reset time to start of day for accurate comparison
    today.setHours(0, 0, 0, 0);
    dateObj.setHours(0, 0, 0, 0);
    
    return dateObj.getTime() < today.getTime();
  } catch (error) {
    return false;
  }
}

/**
 * Check if a date is expiring soon (within specified days)
 * @param date - Date to check
 * @param withinDays - Number of days to consider as "soon" (default: 10)
 * @returns True if date is expiring within the specified days
 */
export function isExpiringSoon(date: Date | string | null | undefined, withinDays: number = 10): boolean {
  const daysRemaining = calculateDaysRemaining(date);
  return daysRemaining > 0 && daysRemaining <= withinDays;
}

/**
 * Format currency amount with proper locale formatting
 * @param amount - Amount to format
 * @param currency - Currency code (USD or INR)
 * @returns Formatted currency string
 */
export function formatCurrency(amount: number, currency: 'USD' | 'INR' = 'USD'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  } catch (error) {
    console.warn('Error formatting currency:', error);
    return `${currency} ${amount.toFixed(2)}`;
  }
}
