import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export type Currency = 'USD' | 'INR';

interface CurrencyContextType {
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  formatCurrency: (amount: number, currencyOverride?: Currency) => string;
  availableCurrencies: Currency[];
  setAvailableCurrencies: (currencies: Currency[]) => void;
  toggleCurrency: () => void;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

interface CurrencyProviderProps {
  children: ReactNode;
}

export function CurrencyProvider({ children }: CurrencyProviderProps) {
  const [currency, setCurrencyState] = useState<Currency>('USD');
  const [availableCurrencies, setAvailableCurrencies] = useState<Currency[]>(['USD', 'INR']);

  // Load currency preference from localStorage on mount
  useEffect(() => {
    const savedCurrency = localStorage.getItem('preferred-currency') as Currency;
    if (savedCurrency && ['USD', 'INR'].includes(savedCurrency)) {
      setCurrencyState(savedCurrency);
    }
  }, []);

  // Save currency preference to localStorage when it changes
  const setCurrency = (newCurrency: Currency) => {
    setCurrencyState(newCurrency);
    localStorage.setItem('preferred-currency', newCurrency);
  };

  // Toggle between available currencies
  const toggleCurrency = () => {
    if (availableCurrencies.length > 1) {
      const currentIndex = availableCurrencies.indexOf(currency);
      const nextIndex = (currentIndex + 1) % availableCurrencies.length;
      setCurrency(availableCurrencies[nextIndex]);
    }
  };

  // Format currency with proper locale formatting
  const formatCurrency = (amount: number, currencyOverride?: Currency): string => {
    const currencyToUse = currencyOverride || currency;
    
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currencyToUse,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      }).format(amount);
    } catch (error) {
      console.warn('Error formatting currency:', error);
      return `${currencyToUse} ${amount.toFixed(2)}`;
    }
  };

  const value: CurrencyContextType = {
    currency,
    setCurrency,
    formatCurrency,
    availableCurrencies,
    setAvailableCurrencies,
    toggleCurrency
  };

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const context = useContext(CurrencyContext);
  if (context === undefined) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return context;
}

// Helper function to get the correct price and currency for a plan tier
export function getPlanTierPriceAndCurrency(planTier: {
  price_usd: number;
  price_inr: number;
  currency?: string;
}): { price: number; currency: Currency } {
  // Use plan tier's designated currency as primary source
  const tierCurrency = planTier.currency as Currency;

  if (tierCurrency === 'INR' && planTier.price_inr > 0) {
    return { price: planTier.price_inr, currency: 'INR' };
  } else if (tierCurrency === 'USD' && planTier.price_usd > 0) {
    return { price: planTier.price_usd, currency: 'USD' };
  }

  // Fallback: determine by which price is set
  if (planTier.price_inr > 0 && planTier.price_usd === 0) {
    return { price: planTier.price_inr, currency: 'INR' };
  } else {
    return { price: planTier.price_usd, currency: 'USD' };
  }
}

// Helper function to get price from plan tier based on currency (for backward compatibility)
export function getPriceForCurrency(planTier: { price_usd: number; price_inr: number }, currency: Currency): number {
  return currency === 'USD' ? planTier.price_usd : planTier.price_inr;
}

// Helper function to check if a plan tier belongs to a specific currency
export function isPlanTierInCurrency(planTier: {
  price_usd: number;
  price_inr: number;
  currency?: string;
}, targetCurrency: Currency): boolean {
  const { currency } = getPlanTierPriceAndCurrency(planTier);
  return currency === targetCurrency;
}

// Helper function to determine available currencies from plan tiers
export function detectAvailableCurrencies(items: Array<{
  price_usd?: number;
  price_inr?: number;
  currency?: string;
}>): Currency[] {
  const currencies = new Set<Currency>();

  items.forEach(item => {
    const { currency } = getPlanTierPriceAndCurrency({
      price_usd: item.price_usd || 0,
      price_inr: item.price_inr || 0,
      currency: item.currency
    });
    currencies.add(currency);
  });

  // Default to USD if no currencies detected
  if (currencies.size === 0) {
    currencies.add('USD');
  }

  return Array.from(currencies);
}
