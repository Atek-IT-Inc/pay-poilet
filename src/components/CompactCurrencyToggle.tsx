import React from 'react';
import { Currency } from '../context/CurrencyContext';

interface CompactCurrencyToggleProps {
  currency: Currency;
  onCurrencyChange: (currency: Currency) => void;
  className?: string;
  size?: 'xs' | 'sm' | 'md';
  storageKey?: string;
}

export default function CompactCurrencyToggle({ 
  currency, 
  onCurrencyChange, 
  className = '',
  size = 'sm',
  storageKey
}: CompactCurrencyToggleProps) {
  
  const handleCurrencyChange = (newCurrency: Currency) => {
    onCurrencyChange(newCurrency);
    
    // Save to localStorage if storageKey is provided
    if (storageKey) {
      localStorage.setItem(storageKey, newCurrency);
    }
  };

  const sizeClasses = {
    xs: 'text-xs',
    sm: 'text-xs',
    md: 'text-sm'
  };

  const buttonSizeClasses = {
    xs: 'px-1.5 py-0.5 text-xs',
    sm: 'px-2 py-1 text-xs',
    md: 'px-2.5 py-1 text-sm'
  };

  return (
    <div className={`flex items-center bg-gray-100 rounded-md p-0.5 ${className}`}>
      <button
        onClick={() => handleCurrencyChange('USD')}
        className={`${buttonSizeClasses[size]} rounded font-medium transition-colors ${
          currency === 'USD'
            ? 'bg-blue-600 text-white shadow-sm'
            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200'
        }`}
      >
        USD
      </button>
      <button
        onClick={() => handleCurrencyChange('INR')}
        className={`${buttonSizeClasses[size]} rounded font-medium transition-colors ${
          currency === 'INR'
            ? 'bg-blue-600 text-white shadow-sm'
            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200'
        }`}
      >
        INR
      </button>
    </div>
  );
}

// Hook for managing independent currency state with localStorage persistence
export function useIndependentCurrency(storageKey: string, defaultCurrency: Currency = 'USD') {
  const [currency, setCurrency] = React.useState<Currency>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(storageKey) as Currency;
      return saved && ['USD', 'INR'].includes(saved) ? saved : defaultCurrency;
    }
    return defaultCurrency;
  });

  const handleCurrencyChange = React.useCallback((newCurrency: Currency) => {
    setCurrency(newCurrency);
    localStorage.setItem(storageKey, newCurrency);
  }, [storageKey]);

  return { currency, setCurrency: handleCurrencyChange };
}
