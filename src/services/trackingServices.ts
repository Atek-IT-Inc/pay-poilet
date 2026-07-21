import { supabase } from '../lib/supabase';
import { consultantsService, companiesService } from './supabaseService';
import type {
  GreenCardTracking,
  GreenCardTrackingWithConsultant,
  H1BTracking,
  H1BTrackingWithConsultant,
  Consultant,
  Company
} from '../types/database';

// Generic error handler
const handleError = (error: any, operation: string) => {
  console.error(`Error in ${operation}:`, error);
  throw error;
};

// Green Card Tracking Service
export const greenCardTrackingService = {
  // Get all green card tracking records with consultant information
  async getAll(): Promise<GreenCardTrackingWithConsultant[]> {
    try {
      const { data, error } = await supabase
        .from('green_card_tracking')
        .select(`
          *,
          consultant:consultants(
            id,
            name,
            email,
            phone,
            status
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data || []).map(item => ({
        ...item,
        consultant_name: item.consultant?.name
      }));
    } catch (error) {
      handleError(error, 'greenCardTrackingService.getAll');
      return [];
    }
  },

  // Get green card tracking record by ID
  async getById(id: string): Promise<GreenCardTrackingWithConsultant | null> {
    try {
      const { data, error } = await supabase
        .from('green_card_tracking')
        .select(`
          *,
          consultant:consultants(
            id,
            name,
            email,
            phone,
            status
          )
        `)
        .eq('id', id)
        .single();

      if (error) throw error;

      return data ? {
        ...data,
        consultant_name: data.consultant?.name
      } : null;
    } catch (error) {
      handleError(error, 'greenCardTrackingService.getById');
      return null;
    }
  },

  // Get green card tracking records by consultant ID
  async getByConsultantId(consultantId: string): Promise<GreenCardTrackingWithConsultant[]> {
    try {
      const { data, error } = await supabase
        .from('green_card_tracking')
        .select(`
          *,
          consultant:consultants(
            id,
            name,
            email,
            phone,
            status
          )
        `)
        .eq('consultant_id', consultantId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data || []).map(item => ({
        ...item,
        consultant_name: item.consultant?.name
      }));
    } catch (error) {
      handleError(error, 'greenCardTrackingService.getByConsultantId');
      return [];
    }
  },

  // Create new green card tracking record
  async create(data: Omit<GreenCardTracking, 'id' | 'created_at' | 'updated_at'>): Promise<GreenCardTracking | null> {
    try {
      const { data: result, error } = await supabase
        .from('green_card_tracking')
        .insert([data])
        .select()
        .single();

      if (error) throw error;
      return result;
    } catch (error) {
      handleError(error, 'greenCardTrackingService.create');
      return null;
    }
  },

  // Update green card tracking record
  async update(id: string, data: Partial<Omit<GreenCardTracking, 'id' | 'created_at' | 'updated_at'>>): Promise<GreenCardTracking | null> {
    try {
      const { data: result, error } = await supabase
        .from('green_card_tracking')
        .update(data)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return result;
    } catch (error) {
      handleError(error, 'greenCardTrackingService.update');
      return null;
    }
  },

  // Delete green card tracking record
  async delete(id: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('green_card_tracking')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return true;
    } catch (error) {
      handleError(error, 'greenCardTrackingService.delete');
      return false;
    }
  },



  // Get summary statistics
  async getStats(): Promise<{
    total: number;
    byStatus: Record<string, number>;
    byCategory: Record<string, number>;
  }> {
    try {
      const { data, error } = await supabase
        .from('green_card_tracking')
        .select('gc_category, i140_status, i485_status');

      if (error) throw error;

      const total = data?.length || 0;
      const byStatus: Record<string, number> = {};
      const byCategory: Record<string, number> = {};

      data?.forEach(item => {
        // Count by category
        byCategory[item.gc_category] = (byCategory[item.gc_category] || 0) + 1;
        
        // Count by overall status (use most advanced status)
        let overallStatus = 'Not Started';
        if (item.i485_status === 'Approved') {
          overallStatus = 'Green Card Approved';
        } else if (item.i485_status !== 'Not Filed') {
          overallStatus = `I-485 ${item.i485_status}`;
        } else if (item.i140_status !== 'Not Filed') {
          overallStatus = `I-140 ${item.i140_status}`;
        }
        
        byStatus[overallStatus] = (byStatus[overallStatus] || 0) + 1;
      });

      return { total, byStatus, byCategory };
    } catch (error) {
      handleError(error, 'greenCardTrackingService.getStats');
      return { total: 0, byStatus: {}, byCategory: {} };
    }
  }
};

// Helper function to create consultant if needed
const createConsultantIfNeeded = async (
  consultantName: string,
  consultantEmail: string = '',
  consultants: Consultant[],
  companies: Company[]
): Promise<string> => {
  // Check if consultant already exists
  const existingConsultant = consultants.find(c =>
    c.name.toLowerCase() === consultantName.toLowerCase()
  );

  if (existingConsultant) {
    return existingConsultant.id;
  }

  // Create new consultant
  try {
    // Parse name into first_name and last_name
    const nameParts = consultantName.trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    // Always create a dedicated "N/A Company" for auto-created consultants
    let defaultCompanyId = '';

    // Check if "N/A Company" already exists to avoid duplicates
    const existingNACompany = companies.find(c => c.name === 'N/A');

    if (existingNACompany) {
      defaultCompanyId = existingNACompany.id;
    } else {
      // Create "N/A Company"
      const naCompany = await companiesService.create({
        name: 'N/A',
        address: 'N/A'
      });
      defaultCompanyId = naCompany.id;
    }

    // Create consultant with only provided data and minimal required fields
    const consultantData = {
      first_name: firstName,
      last_name: lastName || undefined, // Leave undefined if no last name provided
      name: consultantName, // Auto-generated field
      email: consultantEmail || `${firstName.toLowerCase()}@placeholder.com`, // Generate placeholder email if not provided
      phone: undefined, // Leave undefined - no fake phone number
      company_id: defaultCompanyId,
      start_date: new Date().toISOString().split('T')[0], // Today's date - required field
      status: 'Active' as const, // Default status
      frequency: undefined, // Leave undefined - no default frequency
      pay_rate: undefined, // Leave undefined - no default rate
      consultant_rate: undefined, // Leave undefined - no default rate
      adp_charges: undefined, // Leave undefined - no default charges
      payment_terms: undefined // Leave undefined - no default payment terms
    };

    const newConsultant = await consultantsService.create(consultantData);
    return newConsultant.id;
  } catch (error) {
    console.error('Error creating new consultant:', error);
    throw new Error('Failed to create new consultant');
  }
};

// H1B Tracking Service
export const h1bTrackingService = {
  // Get all H1B tracking records with consultant information
  async getAll(): Promise<H1BTrackingWithConsultant[]> {
    try {
      const { data, error } = await supabase
        .from('h1b_tracking')
        .select(`
          *,
          consultant:consultants(
            id,
            name,
            email,
            phone,
            status
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data || []).map(item => ({
        ...item,
        consultant_name: item.consultant?.name
      }));
    } catch (error) {
      handleError(error, 'h1bTrackingService.getAll');
      return [];
    }
  },

  // Get H1B tracking record by ID
  async getById(id: string): Promise<H1BTrackingWithConsultant | null> {
    try {
      const { data, error } = await supabase
        .from('h1b_tracking')
        .select(`
          *,
          consultant:consultants(
            id,
            name,
            email,
            phone,
            status
          )
        `)
        .eq('id', id)
        .single();

      if (error) throw error;

      return data ? {
        ...data,
        consultant_name: data.consultant?.name
      } : null;
    } catch (error) {
      handleError(error, 'h1bTrackingService.getById');
      return null;
    }
  },

  // Get H1B tracking records by consultant ID
  async getByConsultantId(consultantId: string): Promise<H1BTrackingWithConsultant[]> {
    try {
      const { data, error } = await supabase
        .from('h1b_tracking')
        .select(`
          *,
          consultant:consultants(
            id,
            name,
            email,
            phone,
            status
          )
        `)
        .eq('consultant_id', consultantId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data || []).map(item => ({
        ...item,
        consultant_name: item.consultant?.name
      }));
    } catch (error) {
      handleError(error, 'h1bTrackingService.getByConsultantId');
      return [];
    }
  },

  // Create new H1B tracking record
  async create(data: Omit<H1BTracking, 'id' | 'created_at' | 'updated_at'>): Promise<H1BTracking | null> {
    try {
      const { data: result, error } = await supabase
        .from('h1b_tracking')
        .insert([data])
        .select()
        .single();

      if (error) throw error;
      return result;
    } catch (error) {
      handleError(error, 'h1bTrackingService.create');
      return null;
    }
  },

  // Create new H1B tracking record with consultant auto-creation
  async createWithConsultant(
    data: Omit<H1BTracking, 'id' | 'created_at' | 'updated_at'>,
    consultantName?: string,
    consultants: Consultant[] = [],
    companies: Company[] = []
  ): Promise<H1BTracking | null> {
    try {
      let consultantId = data.consultant_id;

      // If consultant_id is not provided but consultantName is, create or find consultant
      if (!consultantId && consultantName?.trim()) {
        consultantId = await createConsultantIfNeeded(
          consultantName,
          data.consultant_email || '',
          consultants,
          companies
        );
      }

      // Create the H1B tracking record with the resolved consultant_id
      const trackingData = {
        ...data,
        consultant_id: consultantId
      };

      const { data: result, error } = await supabase
        .from('h1b_tracking')
        .insert([trackingData])
        .select()
        .single();

      if (error) throw error;
      return result;
    } catch (error) {
      handleError(error, 'h1bTrackingService.createWithConsultant');
      return null;
    }
  },

  // Update H1B tracking record
  async update(id: string, data: Partial<Omit<H1BTracking, 'id' | 'created_at' | 'updated_at'>>): Promise<H1BTracking | null> {
    try {
      const { data: result, error } = await supabase
        .from('h1b_tracking')
        .update(data)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return result;
    } catch (error) {
      handleError(error, 'h1bTrackingService.update');
      return null;
    }
  },

  // Delete H1B tracking record
  async delete(id: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('h1b_tracking')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return true;
    } catch (error) {
      handleError(error, 'h1bTrackingService.delete');
      return false;
    }
  },

  // Get summary statistics
  async getStats(): Promise<{
    total: number;
    byStatus: Record<string, number>;
    byPetitionType: Record<string, number>;
  }> {
    try {
      const { data, error } = await supabase
        .from('h1b_tracking')
        .select('petition_type, status');

      if (error) throw error;

      const total = data?.length || 0;
      const byStatus: Record<string, number> = {};
      const byPetitionType: Record<string, number> = {};

      data?.forEach(item => {
        byStatus[item.status] = (byStatus[item.status] || 0) + 1;
        byPetitionType[item.petition_type] = (byPetitionType[item.petition_type] || 0) + 1;
      });

      return { total, byStatus, byPetitionType };
    } catch (error) {
      handleError(error, 'h1bTrackingService.getStats');
      return { total: 0, byStatus: {}, byPetitionType: {} };
    }
  },


};
