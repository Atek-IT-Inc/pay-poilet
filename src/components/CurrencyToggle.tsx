import React from 'react';
import { useCurrency, Currency } from '../context/CurrencyContext';

interface CurrencyToggleProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'buttons' | 'select' | 'tabs';
  showLabel?: boolean;
  disabled?: boolean;
}

export default function CurrencyToggle({ 
  className = '', 
  size = 'md',
  variant = 'buttons',
  showLabel = true,
  disabled = false
}: CurrencyToggleProps) {
  const { currency, setCurrency, availableCurrencies } = useCurrency();

  // Don't render if only one currency is available
  if (availableCurrencies.length <= 1 || disabled) {
    return null;
  }

  const sizeClasses = {
    sm: 'px-2 py-1 text-xs',
    md: 'px-3 py-1 text-sm',
    lg: 'px-4 py-2 text-base'
  };

  const labelSizeClasses = {
    sm: 'text-xs',
    md: 'text-sm',
    lg: 'text-base'
  };

  if (variant === 'select') {
    return (
      <div className={`flex items-center space-x-2 ${className}`}>
        {showLabel && (
          <span className={`text-gray-600 ${labelSizeClasses[size]}`}>
            Currency:
          </span>
        )}
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value as Currency)}
          className={`border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${sizeClasses[size]}`}
        >
          {availableCurrencies.includes('USD') && (
            <option value="USD">USD ($)</option>
          )}
          {availableCurrencies.includes('INR') && (
            <option value="INR">INR (₹)</option>
          )}
        </select>
      </div>
    );
  }

  if (variant === 'tabs') {
    return (
      <div className={`flex items-center space-x-2 ${className}`}>
        {showLabel && (
          <span className={`text-gray-600 ${labelSizeClasses[size]}`}>
            Currency:
          </span>
        )}
        <div className="flex bg-gray-100 rounded-lg p-1">
          {availableCurrencies.includes('USD') && (
            <button
              onClick={() => setCurrency('USD')}
              className={`${sizeClasses[size]} rounded-md font-medium transition-colors ${
                currency === 'USD'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              USD
            </button>
          )}
          {availableCurrencies.includes('INR') && (
            <button
              onClick={() => setCurrency('INR')}
              className={`${sizeClasses[size]} rounded-md font-medium transition-colors ${
                currency === 'INR'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              INR
            </button>
          )}
        </div>
      </div>
    );
  }

  // Default: buttons variant
  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      {showLabel && (
        <span className={`text-gray-600 ${labelSizeClasses[size]}`}>
          Currency:
        </span>
      )}
      {availableCurrencies.includes('USD') && (
        <button
          onClick={() => setCurrency('USD')}
          className={`${sizeClasses[size]} rounded-md font-medium transition-colors border ${
            currency === 'USD'
              ? 'bg-blue-100 text-blue-700 border-blue-300'
              : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200'
          }`}
        >
          USD
        </button>
      )}
      {availableCurrencies.includes('INR') && (
        <button
          onClick={() => setCurrency('INR')}
          className={`${sizeClasses[size]} rounded-md font-medium transition-colors border ${
            currency === 'INR'
              ? 'bg-blue-100 text-blue-700 border-blue-300'
              : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200'
          }`}
        >
          INR
        </button>
      )}
    </div>
  );
}
