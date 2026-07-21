import { supabase } from '../lib/supabase';

export interface FxRate {
  id: string;
  from_currency: string;
  to_currency: string;
  rate: number;
  date: string;
  source: string;
  created_at: string;
  updated_at: string;
}

// Generic error handler
const handleError = (error: any, operation: string) => {
  console.error(`Error in ${operation}:`, error);
  throw error;
};

export const fxRateService = {
  // Fetch current USD to INR rate from external API
  async fetchCurrentRate(): Promise<number> {
    try {
      const response = await fetch(
        'https://api.exchangerate.host/convert?access_key=63803b36809fe41bcbf995031d60f9dc&from=USD&to=INR&amount=1'
      );
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data.success && data.result) {
        return parseFloat(data.result.toFixed(2));
      } else {
        throw new Error('Invalid API response format');
      }
    } catch (error) {
      console.error('Error fetching FX rate from API:', error);
      // Return fallback rate
      return 83.25;
    }
  },

  // Store FX rate in database
  async storeFxRate(rate: number, source: string = 'exchangerate.host'): Promise<FxRate> {
    try {
      const today = new Date().toISOString().split('T')[0];
      
      // Check if rate already exists for today
      const { data: existingRate } = await supabase
        .from('fx_rates')
        .select('*')
        .eq('from_currency', 'USD')
        .eq('to_currency', 'INR')
        .eq('date', today)
        .single();

      if (existingRate) {
        // Update existing rate
        const { data, error } = await supabase
          .from('fx_rates')
          .update({ rate, source, updated_at: new Date().toISOString() })
          .eq('id', existingRate.id)
          .select()
          .single();

        if (error) throw error;
        return data;
      } else {
        // Create new rate entry
        const { data, error } = await supabase
          .from('fx_rates')
          .insert([{
            from_currency: 'USD',
            to_currency: 'INR',
            rate,
            date: today,
            source
          }])
          .select()
          .single();

        if (error) throw error;
        return data;
      }
    } catch (error) {
      return handleError(error, 'storeFxRate');
    }
  },

  // Get latest stored FX rate
  async getLatestRate(): Promise<number> {
    try {
      const { data, error } = await supabase
        .from('fx_rates')
        .select('rate')
        .eq('from_currency', 'USD')
        .eq('to_currency', 'INR')
        .order('date', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        console.warn('No stored FX rate found, using fallback');
        return 83.25;
      }

      return data.rate;
    } catch (error) {
      console.error('Error getting latest FX rate:', error);
      return 83.25;
    }
  },

  // Get FX rate for a specific date
  async getRateForDate(date: string): Promise<number> {
    try {
      const { data, error } = await supabase
        .from('fx_rates')
        .select('rate')
        .eq('from_currency', 'USD')
        .eq('to_currency', 'INR')
        .eq('date', date)
        .single();

      if (error) {
        // If no rate for specific date, get the latest available rate
        return await this.getLatestRate();
      }

      return data.rate;
    } catch (error) {
      console.error('Error getting FX rate for date:', error);
      return await this.getLatestRate();
    }
  },

  // Fetch and store current rate (used by scheduled job)
  async updateCurrentRate(): Promise<{ rate: number; stored: boolean }> {
    try {
      const currentRate = await this.fetchCurrentRate();
      await this.storeFxRate(currentRate);
      return { rate: currentRate, stored: true };
    } catch (error) {
      console.error('Error updating current rate:', error);
      const fallbackRate = await this.getLatestRate();
      return { rate: fallbackRate, stored: false };
    }
  },

  // Get all FX rates (for admin/reporting purposes)
  async getAllRates(): Promise<FxRate[]> {
    try {
      const { data, error } = await supabase
        .from('fx_rates')
        .select('*')
        .eq('from_currency', 'USD')
        .eq('to_currency', 'INR')
        .order('date', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAllRates');
    }
  }
};
