// Network utility functions for handling connection issues

export interface RetryOptions {
  maxRetries?: number;
  baseDelay?: number;
  maxDelay?: number;
  backoffFactor?: number;
}

/**
 * Retry a function with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    baseDelay = 1000,
    maxDelay = 10000,
    backoffFactor = 2
  } = options;

  let lastError: Error;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      // Don't retry on certain types of errors
      if (isNonRetryableError(error)) {
        throw error;
      }
      
      // If this was the last attempt, throw the error
      if (attempt === maxRetries) {
        throw error;
      }
      
      // Calculate delay with exponential backoff
      const delay = Math.min(
        baseDelay * Math.pow(backoffFactor, attempt),
        maxDelay
      );
      
      console.warn(`Request failed (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${delay}ms:`, error);
      
      // Wait before retrying
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw lastError!;
}

/**
 * Check if an error should not be retried
 */
function isNonRetryableError(error: any): boolean {
  // Don't retry on authentication errors
  if (error?.code === 'PGRST301' || error?.code === 'PGRST302') {
    return true;
  }
  
  // Don't retry on permission errors
  if (error?.code === 'PGRST116' || error?.code === 'PGRST117') {
    return true;
  }
  
  // Don't retry on aborted requests
  if (error?.message === 'Request aborted') {
    return true;
  }
  
  // Don't retry on validation errors (4xx status codes)
  if (error?.status >= 400 && error?.status < 500) {
    return true;
  }
  
  return false;
}

/**
 * Check if the current error is a network/resource error
 */
export function isNetworkError(error: any): boolean {
  if (!error) return false;
  
  const errorMessage = error.message?.toLowerCase() || '';
  
  // Check for common network error patterns
  const networkErrorPatterns = [
    'failed to fetch',
    'network error',
    'insufficient_resources',
    'connection refused',
    'timeout',
    'network request failed',
    'load failed'
  ];
  
  return networkErrorPatterns.some(pattern => 
    errorMessage.includes(pattern)
  );
}

/**
 * Get a user-friendly error message for network issues
 */
export function getNetworkErrorMessage(error: any): string {
  if (isNetworkError(error)) {
    return 'Network connection issue. Please check your internet connection and try again.';
  }
  
  if (error?.code === 'PGRST301') {
    return 'Authentication required. Please log in again.';
  }
  
  if (error?.code === 'PGRST116') {
    return 'The requested data was not found.';
  }
  
  return error?.message || 'An unexpected error occurred.';
}

/**
 * Simple debounce function to prevent rapid successive calls
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout;
  
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

/**
 * Throttle function to limit the rate of function calls
 */
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle: boolean;
  
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}
