import { supabase } from '../lib/supabase';
import type {
  User,
  Company,
  CompanyContact,
  Consultant,
  ConsultantWithCompany,
  Timesheet,
  TimesheetWithConsultant,
  Invoice,
  InvoiceWithDetails,
  ConsultantPayment,
  ConsultantPaymentWithDetails,
  Employee,
  EmployeeSalary,
  EmployeeSalaryWithDetails,
  Advance,
  AdvanceWithDetails,
  Comment,
  CommentWithUser,
  Setting,
  AuditLog,
  FileAttachment
} from '../types/database';

// Generic error handler
const handleError = (error: any, operation: string) => {
  throw error;
};

// Users Service
export const usersService = {
  async getAll(): Promise<User[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getUsers');
    }
  },

  async getById(id: string): Promise<User | null> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'getUserById');
    }
  },

  async create(userData: Omit<User, 'id' | 'created_at' | 'updated_at'>): Promise<User> {
    try {
      const { data, error } = await supabase
        .from('users')
        .insert([userData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createUser');
    }
  },

  async update(id: string, userData: Partial<User>): Promise<User> {
    try {
      const { data, error } = await supabase
        .from('users')
        .update(userData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateUser');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('users')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteUser');
    }
  }
};

// Companies Service
export const companiesService = {
  async getAll(): Promise<Company[]> {
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getCompanies');
    }
  },

  async getById(id: string): Promise<Company | null> {
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .eq('id', id)
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'getCompanyById');
    }
  },

  async create(companyData: Omit<Company, 'id' | 'created_at' | 'updated_at'>): Promise<Company> {
    try {
      const { data, error } = await supabase
        .from('companies')
        .insert([companyData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createCompany');
    }
  },

  async update(id: string, companyData: Partial<Company>): Promise<Company> {
    try {
      const { data, error } = await supabase
        .from('companies')
        .update(companyData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateCompany');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('companies')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteCompany');
    }
  }
};

// Company Contacts Service
export const companyContactsService = {
  async getByCompanyId(companyId: string): Promise<CompanyContact[]> {
    try {
      const { data, error } = await supabase
        .from('company_contacts')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at');
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getCompanyContacts');
    }
  },

  async create(contactData: Omit<CompanyContact, 'id' | 'created_at'>): Promise<CompanyContact> {
    try {
      const { data, error } = await supabase
        .from('company_contacts')
        .insert([contactData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createCompanyContact');
    }
  },

  async update(id: string, contactData: Partial<CompanyContact>): Promise<CompanyContact> {
    try {
      const { data, error } = await supabase
        .from('company_contacts')
        .update(contactData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateCompanyContact');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('company_contacts')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteCompanyContact');
    }
  }
};

// Consultants Service
export const consultantsService = {
  async getAll(): Promise<ConsultantWithCompany[]> {
    try {
      const { data, error } = await supabase
        .from('consultants')
        .select(`
          *,
          company:companies(
            *,
            company_contacts(*)
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Flatten company_contacts for easier access
      const consultantsWithContacts = data?.map(consultant => ({
        ...consultant,
        company_contacts: consultant.company?.company_contacts || []
      })) || [];

      return consultantsWithContacts;
    } catch (error) {
      return handleError(error, 'getConsultants');
    }
  },

  async getById(id: string): Promise<ConsultantWithCompany | null> {
    try {
      const { data, error } = await supabase
        .from('consultants')
        .select(`
          *,
          company:companies(
            *,
            company_contacts(*)
          )
        `)
        .eq('id', id)
        .single();

      if (error) throw error;

      // Flatten company_contacts for easier access (same as getAll function)
      if (data) {
        return {
          ...data,
          company_contacts: data.company?.company_contacts || []
        };
      }

      return data;
    } catch (error) {
      return handleError(error, 'getConsultantById');
    }
  },

  async create(consultantData: Omit<Consultant, 'id' | 'created_at' | 'updated_at'>): Promise<Consultant> {
    try {
      const { data, error } = await supabase
        .from('consultants')
        .insert([consultantData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createConsultant');
    }
  },

  async update(id: string, consultantData: Partial<Consultant>): Promise<Consultant> {
    try {
      const { data, error } = await supabase
        .from('consultants')
        .update(consultantData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateConsultant');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('consultants')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteConsultant');
    }
  }
};
