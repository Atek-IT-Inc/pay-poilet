// Input validation utilities for numeric fields

/**
 * Validates and formats numeric input to only allow positive numbers
 * @param value - The input value to validate
 * @param allowDecimals - Whether to allow decimal values (default: true)
 * @param maxDecimals - Maximum number of decimal places (default: 2)
 * @returns Formatted valid value or empty string if invalid
 */
export const validatePositiveNumber = (
  value: string, 
  allowDecimals: boolean = true, 
  maxDecimals: number = 2
): string => {
  // Remove any non-numeric characters except decimal point
  let cleanValue = value.replace(/[^0-9.]/g, '');
  
  // Handle multiple decimal points - keep only the first one
  const decimalParts = cleanValue.split('.');
  if (decimalParts.length > 2) {
    cleanValue = decimalParts[0] + '.' + decimalParts.slice(1).join('');
  }
  
  // If decimals are not allowed, remove decimal point and everything after
  if (!allowDecimals) {
    cleanValue = cleanValue.split('.')[0];
  }
  
  // Limit decimal places
  if (allowDecimals && cleanValue.includes('.')) {
    const [integerPart, decimalPart] = cleanValue.split('.');
    if (decimalPart && decimalPart.length > maxDecimals) {
      cleanValue = integerPart + '.' + decimalPart.substring(0, maxDecimals);
    }
  }
  
  // Don't allow leading zeros unless it's a decimal (0.5 is ok, 01 is not)
  if (cleanValue.length > 1 && cleanValue[0] === '0' && cleanValue[1] !== '.') {
    cleanValue = cleanValue.substring(1);
  }
  
  // Return empty string if the result is just a decimal point or empty
  if (cleanValue === '.' || cleanValue === '') {
    return '';
  }
  
  return cleanValue;
};

/**
 * Validates percentage input (0-100)
 * @param value - The input value to validate
 * @param maxDecimals - Maximum number of decimal places (default: 1)
 * @returns Formatted valid percentage or empty string if invalid
 */
export const validatePercentage = (value: string, maxDecimals: number = 1): string => {
  const cleanValue = validatePositiveNumber(value, true, maxDecimals);
  
  // Convert to number to check range
  const numValue = parseFloat(cleanValue);
  
  // If it's a valid number and within 0-100 range, return it
  if (!isNaN(numValue) && numValue >= 0 && numValue <= 100) {
    return cleanValue;
  }
  
  // If it's over 100, cap it at 100
  if (!isNaN(numValue) && numValue > 100) {
    return '100';
  }
  
  // Return the clean value even if it's empty (user is still typing)
  return cleanValue;
};

/**
 * Validates hours input (positive numbers with decimals)
 * @param value - The input value to validate
 * @returns Formatted valid hours or empty string if invalid
 */
export const validateHours = (value: string): string => {
  return validatePositiveNumber(value, true, 1); // Allow 1 decimal place for hours
};

/**
 * Validates currency/rate input (positive numbers with up to 2 decimal places)
 * @param value - The input value to validate
 * @returns Formatted valid currency amount or empty string if invalid
 */
export const validateCurrency = (value: string): string => {
  return validatePositiveNumber(value, true, 2); // Allow 2 decimal places for currency
};

/**
 * Validates FX rate input (positive numbers with up to 4 decimal places)
 * @param value - The input value to validate
 * @returns Formatted valid FX rate or empty string if invalid
 */
export const validateFXRate = (value: string): string => {
  return validatePositiveNumber(value, true, 4); // Allow 4 decimal places for FX rates
};

/**
 * Validates wage input (positive integers only)
 * @param value - The input value to validate
 * @returns Formatted valid wage or empty string if invalid
 */
export const validateWage = (value: string): string => {
  return validatePositiveNumber(value, false, 0); // No decimals for wages
};

/**
 * Event handler for numeric input fields
 * @param validator - The validation function to use
 * @param onChange - The original onChange handler
 * @returns Event handler function
 */
export const createNumericInputHandler = (
  validator: (value: string) => string,
  onChange: (value: string) => void
) => {
  return (e: React.ChangeEvent<HTMLInputElement>) => {
    const validatedValue = validator(e.target.value);
    onChange(validatedValue);
  };
};

/**
 * Props for numeric input fields with validation
 */
export interface NumericInputProps {
  value: string;
  onChange: (value: string) => void;
  validator: (value: string) => string;
  placeholder?: string;
  required?: boolean;
  className?: string;
  step?: string;
  min?: string;
}

/**
 * Common props for different types of numeric inputs
 */
export const getNumericInputProps = (type: 'currency' | 'percentage' | 'hours' | 'fxrate' | 'wage') => {
  const baseProps = {
    type: 'text', // Use text to have full control over validation
    inputMode: 'decimal' as const,
    pattern: '[0-9]*',
    min: '0'
  };

  switch (type) {
    case 'currency':
      return { ...baseProps, step: '0.01', placeholder: '0.00' };
    case 'percentage':
      return { ...baseProps, step: '0.1', placeholder: '0.0' };
    case 'hours':
      return { ...baseProps, step: '0.1', placeholder: '0.0' };
    case 'fxrate':
      return { ...baseProps, step: '0.0001', placeholder: '0.0000' };
    case 'wage':
      return { ...baseProps, step: '1', placeholder: '0' };
    default:
      return baseProps;
  }
};
