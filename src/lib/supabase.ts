import { createClient } from '@supabase/supabase-js'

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

// Function to get current user context for headers
const getCurrentUserContext = () => {
  try {
    const storedSession = localStorage.getItem('consultant_ops_session');
    if (storedSession) {
      const sessionData = JSON.parse(storedSession);

      // Get project_id from session first, then fallback to direct localStorage
      let project_id = sessionData.currentUser?.project_id;
      if (!project_id) {
        project_id = localStorage.getItem('currentProjectId');
      }

      return {
        email: sessionData.currentUser?.email,
        project_id: project_id,
        role: sessionData.currentUser?.role
      };
    }

    // If no session, try to get project_id from direct localStorage
    const directProjectId = localStorage.getItem('currentProjectId');
    if (directProjectId) {
      return {
        project_id: directProjectId
      };
    }
  } catch (error) {
    console.warn('Failed to get user context:', error);
  }
  return {};
};

// Create and export the Supabase client
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Configure auth settings
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  },
  global: {
    // Configure global settings to handle connection limits
    headers: {
      'X-Client-Info': 'consultant-ops-app',
      // Add custom headers for user context
      get 'X-User-Email'() {
        return getCurrentUserContext().email || '';
      },
      get 'X-User-Project-Id'() {
        return getCurrentUserContext().project_id || '';
      },
      get 'X-User-Role'() {
        return getCurrentUserContext().role || '';
      }
    }
  },
  db: {
    // Configure database connection settings
    schema: 'public'
  },
  realtime: {
    // Disable realtime to reduce connection overhead
    params: {
      eventsPerSecond: 10
    }
  }
})

// Export types for TypeScript support
export type { User, Session } from '@supabase/supabase-js'
