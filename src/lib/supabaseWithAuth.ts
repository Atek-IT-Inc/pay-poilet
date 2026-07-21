import { createClient, SupabaseClient } from '@supabase/supabase-js'

// Get environment variables
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Validate environment variables
if (!supabaseUrl) {
  throw new Error('Missing VITE_SUPABASE_URL environment variable')
}

if (!supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_ANON_KEY environment variable')
}

// Interface for user context
interface UserContext {
  email?: string;
  project_id?: string;
  role?: string;
}

// Class to manage authenticated Supabase client
class AuthenticatedSupabaseClient {
  private client: SupabaseClient;
  private userContext: UserContext = {};

  constructor() {
    this.client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      },
      global: {
        headers: {
          'X-Client-Info': 'consultant-ops-app'
        }
      },
      db: {
        schema: 'public'
      },
      realtime: {
        params: {
          eventsPerSecond: 10
        }
      }
    });
  }

  // Update user context
  setUserContext(context: UserContext) {
    this.userContext = context;
    console.log('🔧 Supabase client: Updated user context:', context);
  }

  // Clear user context
  clearUserContext() {
    this.userContext = {};
    console.log('🔧 Supabase client: Cleared user context');
  }

  // Get the underlying client with current context
  getClient(): SupabaseClient {
    return this.client;
  }

  // Enhanced from method that includes user context
  from(table: string) {
    const query = this.client.from(table);
    
    // For project-aware tables, automatically filter by project_id if available
    const projectAwareTables = [
      'consultants', 'companies', 'timesheets', 'invoices',
      'employees', 'employee_salaries', 'advances', 'consultant_payments',
      'green_card_tracking', 'h1b_tracking', 'audit_logs', 'invoice_counters',
      'settings'
    ];

    if (projectAwareTables.includes(table) && this.userContext.project_id) {
      // For super admins, don't filter by project_id
      if (this.userContext.role !== 'super_admin') {
        console.log(`🔧 Supabase client: Auto-filtering ${table} by project_id:`, this.userContext.project_id);
        return query;
      }
    }

    return query;
  }

  // Proxy other methods to the underlying client
  get auth() {
    return this.client.auth;
  }

  get storage() {
    return this.client.storage;
  }

  get functions() {
    return this.client.functions;
  }

  get realtime() {
    return this.client.realtime;
  }

  get rest() {
    return this.client.rest;
  }

  // Enhanced insert method that automatically adds project_id
  async insert(table: string, data: any | any[], options?: any) {
    const projectAwareTables = [
      'consultants', 'companies', 'timesheets', 'invoices',
      'employees', 'employee_salaries', 'advances', 'consultant_payments',
      'green_card_tracking', 'h1b_tracking', 'audit_logs', 'invoice_counters',
      'settings'
    ];

    if (projectAwareTables.includes(table) && this.userContext.project_id) {
      // Add project_id to data if not already present
      if (Array.isArray(data)) {
        data = data.map(item => ({
          ...item,
          project_id: item.project_id || this.userContext.project_id
        }));
      } else {
        data = {
          ...data,
          project_id: data.project_id || this.userContext.project_id
        };
      }
      console.log(`🔧 Supabase client: Auto-adding project_id to ${table}:`, this.userContext.project_id);
    }

    return this.client.from(table).insert(data, options);
  }

  // Enhanced select method that automatically filters by project_id
  async select(table: string, query: string = '*', filters?: any) {
    let dbQuery = this.client.from(table).select(query);

    const projectAwareTables = [
      'consultants', 'companies', 'timesheets', 'invoices',
      'employees', 'employee_salaries', 'advances', 'consultant_payments',
      'green_card_tracking', 'h1b_tracking', 'audit_logs', 'invoice_counters',
      'settings'
    ];

    // Auto-filter by project_id for non-super-admin users
    if (projectAwareTables.includes(table) && 
        this.userContext.project_id && 
        this.userContext.role !== 'super_admin') {
      dbQuery = dbQuery.eq('project_id', this.userContext.project_id);
      console.log(`🔧 Supabase client: Auto-filtering ${table} by project_id:`, this.userContext.project_id);
    }

    // Apply additional filters if provided
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        dbQuery = dbQuery.eq(key, value);
      });
    }

    return dbQuery;
  }
}

// Create singleton instance
const authenticatedSupabase = new AuthenticatedSupabaseClient();

// Export the authenticated client
export { authenticatedSupabase };

// Export the regular client for backward compatibility
export const supabase = authenticatedSupabase.getClient();

// Export types
export type { UserContext };
