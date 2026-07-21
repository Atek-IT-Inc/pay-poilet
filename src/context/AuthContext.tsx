import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase, User as SupabaseUser, Session } from '../lib/supabase';
import { authenticatedSupabase } from '../lib/supabaseWithAuth';
import { userService } from '../services/userService';
import { projectService } from '../services/projectService';
import type { User, UserWithoutPassword } from '../types/database';

interface AuthContextType {
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  superAdminLogin: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  user: SupabaseUser | null;
  session: Session | null;
  loading: boolean;
  currentUser: UserWithoutPassword | null;
  userRole: 'super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager' | null;
  hasRole: (role: 'super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager') => boolean;
  hasAnyRole: (roles: ('super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager')[]) => boolean;
  canAccess: (requiredRoles: ('super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager')[]) => boolean;
  refreshCurrentUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserWithoutPassword | null>(null);
  const [projectSuspensionChannel, setProjectSuspensionChannel] = useState<any>(null);

  const isAuthenticated = !!session;
  const userRole = currentUser?.role || null;

  // Session persistence helpers
  const STORAGE_KEY = 'consultant_ops_session';

  const saveSessionToStorage = (sessionData: any, userData: UserWithoutPassword) => {
    try {
      const sessionInfo = {
        session: sessionData,
        currentUser: userData,
        timestamp: Date.now()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessionInfo));
      console.log('✅ Session saved to localStorage');
    } catch (error) {
      console.error('❌ Failed to save session to localStorage:', error);
    }
  };

  const loadSessionFromStorage = (): { session: any; currentUser: UserWithoutPassword } | null => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return null;

      const sessionInfo = JSON.parse(stored);

      // Check if session is expired (24 hours)
      const isExpired = Date.now() - sessionInfo.timestamp > 24 * 60 * 60 * 1000;
      if (isExpired) {
        localStorage.removeItem(STORAGE_KEY);
        console.log('🕒 Stored session expired, removing from localStorage');
        return null;
      }

      console.log('✅ Session loaded from localStorage');
      return {
        session: sessionInfo.session,
        currentUser: sessionInfo.currentUser
      };
    } catch (error) {
      console.error('❌ Failed to load session from localStorage:', error);
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  };

  const clearSessionFromStorage = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      console.log('✅ Session cleared from localStorage');
    } catch (error) {
      console.error('❌ Failed to clear session from localStorage:', error);
    }
  };

  // Role checking functions
  const hasRole = (role: 'super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager'): boolean => {
    return currentUser?.role === role;
  };

  const hasAnyRole = (roles: ('super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager')[]): boolean => {
    return currentUser ? roles.includes(currentUser.role) : false;
  };

  // Set up real-time subscription for project suspension monitoring
  const setupProjectSuspensionMonitoring = (projectId: string) => {
    if (!projectId || userRole === 'super_admin') {
      // Don't monitor super admins or users without project_id
      return;
    }

    console.log('🔔 Setting up project suspension monitoring for project:', projectId);

    // Clean up existing subscription
    if (projectSuspensionChannel) {
      projectSuspensionChannel.unsubscribe();
    }

    // Create new subscription to monitor project changes
    const channel = supabase
      .channel(`project-suspension-${projectId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'projects',
          filter: `id=eq.${projectId}`
        },
        async (payload) => {
          console.log('🚨 Project status change detected:', payload);

          const newProject = payload.new as any;
          const oldProject = payload.old as any;

          // Check if project was suspended
          const wasSuspended = !oldProject.is_active || oldProject.suspended_at;
          const isSuspended = !newProject.is_active || newProject.suspended_at;

          if (!wasSuspended && isSuspended) {
            console.log('🚫 Project has been suspended - forcing logout');

            // Show suspension message
            alert('Your project has been suspended. You will be logged out automatically.');

            // Force logout
            await logout();

            // Redirect to login page
            window.location.href = '/login';
          } else if (wasSuspended && !isSuspended) {
            console.log('✅ Project has been reactivated');
            // Optionally show a success message or refresh the page
          }
        }
      )
      .subscribe((status) => {
        console.log('📡 Project suspension monitoring status:', status);
      });

    setProjectSuspensionChannel(channel);
  };

  // Clean up project suspension monitoring
  const cleanupProjectSuspensionMonitoring = () => {
    if (projectSuspensionChannel) {
      console.log('🧹 Cleaning up project suspension monitoring');
      projectSuspensionChannel.unsubscribe();
      setProjectSuspensionChannel(null);
    }
  };

  const canAccess = (requiredRoles: ('super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager')[]): boolean => {
    // If we're still loading or don't have currentUser yet, deny access to prevent flash
    if (loading || !currentUser) {
      return false;
    }
    // Super admin can access everything
    if (currentUser.role === 'super_admin') return true;
    return hasAnyRole(requiredRoles);
  };

  // Refresh current user data from custom users table
  const refreshCurrentUser = async () => {
    if (user?.email) {
      try {
        console.log('🔍 AuthContext: Refreshing user data for:', user.email);
        const userData = await userService.getByEmail(user.email);
        if (userData) {
          const { password_hash, ...userWithoutPassword } = userData;
          console.log('🔍 AuthContext: Refreshed user data:', {
            id: userWithoutPassword.id,
            email: userWithoutPassword.email,
            role: userWithoutPassword.role,
            project_id: userWithoutPassword.project_id
          });
          setCurrentUser(userWithoutPassword);

          // Update authenticated Supabase client with refreshed user context
          authenticatedSupabase.setUserContext({
            email: userWithoutPassword.email,
            project_id: userWithoutPassword.project_id,
            role: userWithoutPassword.role
          });
        } else {
          console.log('🔍 AuthContext: No user data found during refresh');
          setCurrentUser(null);
          authenticatedSupabase.clearUserContext();
        }
      } catch (error) {
        console.error('🔍 AuthContext: Error fetching current user:', error);
        setCurrentUser(null);
      }
    } else {
      console.log('🔍 AuthContext: No user email for refresh');
      setCurrentUser(null);
    }
  };

  useEffect(() => {
    // First, try to restore session from localStorage
    const storedSession = loadSessionFromStorage();
    if (storedSession) {
      console.log('🔄 Restoring session from localStorage');
      setSession(storedSession.session);
      setUser(storedSession.session.user);
      setCurrentUser(storedSession.currentUser);

      // Restore user context in authenticated Supabase client
      authenticatedSupabase.setUserContext({
        email: storedSession.currentUser.email,
        project_id: storedSession.currentUser.project_id,
        role: storedSession.currentUser.role
      });

      // Set up project suspension monitoring for restored sessions
      if (storedSession.currentUser.project_id && storedSession.currentUser.role !== 'super_admin') {
        setupProjectSuspensionMonitoring(storedSession.currentUser.project_id);
      }

      setLoading(false);
      return;
    }

    // If no stored session, check Supabase auth (fallback)
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      // Don't set loading to false here - wait for currentUser to be set
      if (!session) {
        setLoading(false);
      }
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      // Don't set loading to false here - wait for currentUser to be set
      if (!session) {
        setLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
      cleanupProjectSuspensionMonitoring();
    };
  }, []);

  // Fetch current user data when user changes (but skip if we already have currentUser from localStorage)
  useEffect(() => {
    if (user?.email && !currentUser) {
      refreshCurrentUser().finally(() => {
        // Set loading to false after currentUser is fetched
        setLoading(false);
      });
    } else if (!user?.email) {
      setCurrentUser(null);
      setLoading(false);
    } else if (user?.email && currentUser) {
      // If we have both user and currentUser (e.g., from localStorage), ensure loading is false
      setLoading(false);
    }
  }, [user, currentUser]);

  const login = async (email: string, password: string) => {
    try {
      console.log('🚀 Starting regular login process for:', email);

      // First verify with custom users table
      const userData = await userService.verifyPassword(email, password);
      if (!userData) {
        console.log('❌ Custom user verification failed');
        return { success: false, error: 'Invalid email or password' };
      }

      console.log('✅ Custom user verification successful');

      // Block superadmin users from regular login
      if (userData.role === 'super_admin') {
        console.log('❌ SuperAdmin user attempting regular login');
        return { success: false, error: 'SuperAdmin users must use the dedicated SuperAdmin login portal' };
      }

      if (!userData.is_active) {
        console.log('❌ User account is deactivated');
        return { success: false, error: 'Account is deactivated' };
      }

      // Check if this is a first login with temporary password
      if (userData.password_reset_required && !userData.first_login_completed) {
        console.log('🔑 First login detected - password reset required');
        return {
          success: false,
          error: 'FIRST_LOGIN_REQUIRED',
          tempPassword: userData.temp_password,
          userEmail: userData.email
        };
      }

      // Check if user's project is active (skip for super_admin)
      if (userData.role !== 'super_admin') {
        // Special handling for admin users without project_id (legacy users)
        if (userData.role === 'admin' && !userData.project_id) {
          // Allow admin users without project_id to login
          // This handles legacy admin users who were created before the multi-tenant system
        } else {
          // For users with project_id or non-admin users, check project status
          const isProjectActive = await projectService.isUserProjectActive(userData.id);

          if (!isProjectActive) {
            // Get project details for better error messaging
            let projectName = 'your project';
            if (userData.project_id) {
              try {
                const { data: projectData } = await supabase
                  .from('projects')
                  .select('display_name, is_active')
                  .eq('id', userData.project_id)
                  .single();

                if (projectData) {
                  projectName = `"${projectData.display_name}"`;
                }
              } catch (error) {
                console.log('Could not fetch project details for error message');
              }
            }

            if (userData.role === 'admin') {
              return {
                success: false,
                error: `🚫 Access Denied: Project Suspended\n\nYour project ${projectName} is currently suspended due to subscription expiry. Please contact your SuperAdmin to renew your subscription plan and reactivate your project.\n\n💳 Subscription renewal is required to restore access.\n\n📧 Contact: SuperAdmin Support\n\n🔒 All users in your project are currently blocked from accessing the system.`
              };
            } else {
              return {
                success: false,
                error: `🚫 Access Denied: Project Inactive\n\nYour project ${projectName} is currently inactive. Please contact your Project Admin to resolve the subscription issue and reactivate your project.\n\n📧 Contact: Your Project Administrator\n\n🔒 All users in your project are currently blocked from accessing the system.`
              };
            }
          }
        }
      }

      // Create a mock session for our custom authentication
      // Since we're using a custom users table, we'll bypass Supabase auth
      const mockUser = {
        id: userData.id,
        email: userData.email,
        user_metadata: {
          full_name: userData.full_name,
          role: userData.role
        },
        app_metadata: {},
        aud: 'authenticated',
        created_at: userData.created_at,
        updated_at: userData.updated_at
      };

      const mockSession = {
        access_token: 'mock-token-' + userData.id,
        refresh_token: 'mock-refresh-' + userData.id,
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: 'bearer',
        user: mockUser
      };

      // Set the session manually
      setSession(mockSession as any);
      setUser(mockUser as any);

      // Set current user data
      const { password_hash, ...userWithoutPassword } = userData;
      console.log('🔍 AuthContext: Setting currentUser with data:', {
        id: userWithoutPassword.id,
        email: userWithoutPassword.email,
        role: userWithoutPassword.role,
        project_id: userWithoutPassword.project_id
      });
      setCurrentUser(userWithoutPassword);

      // Update authenticated Supabase client with user context
      authenticatedSupabase.setUserContext({
        email: userWithoutPassword.email,
        project_id: userWithoutPassword.project_id,
        role: userWithoutPassword.role
      });

      // Save session to localStorage for persistence
      saveSessionToStorage(mockSession, userWithoutPassword);

      // Set up project suspension monitoring for non-super-admin users
      if (userWithoutPassword.project_id && userWithoutPassword.role !== 'super_admin') {
        setupProjectSuspensionMonitoring(userWithoutPassword.project_id);
      }

      console.log('✅ Login process completed successfully');
      return { success: true };
    } catch (error) {
      console.error('❌ Login error:', error);
      return { success: false, error: 'An unexpected error occurred' };
    }
  };

  const superAdminLogin = async (email: string, password: string) => {
    try {
      console.log('🚀 Starting superadmin login process for:', email);

      // First verify with custom users table
      const userData = await userService.verifyPassword(email, password);
      if (!userData) {
        console.log('❌ SuperAdmin user verification failed');
        return { success: false, error: 'Invalid superadmin credentials' };
      }

      console.log('✅ SuperAdmin user verification successful');

      // Only allow superadmin users
      if (userData.role !== 'super_admin') {
        console.log('❌ Non-superadmin user attempting superadmin login');
        return { success: false, error: 'Access denied. This portal is restricted to SuperAdmin users only.' };
      }

      if (!userData.is_active) {
        console.log('❌ SuperAdmin account is deactivated');
        return { success: false, error: 'SuperAdmin account is deactivated' };
      }

      // Create mock session for superadmin (same as regular login)
      const mockUser = {
        id: userData.id,
        email: userData.email,
        user_metadata: {},
        app_metadata: {},
        aud: 'authenticated',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const mockSession = {
        access_token: `mock_token_${userData.id}`,
        refresh_token: `mock_refresh_${userData.id}`,
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: 'bearer',
        user: mockUser
      };

      // Set the session manually
      setSession(mockSession as any);
      setUser(mockUser as any);

      // Set current user data
      const { password_hash, ...userWithoutPassword } = userData;
      console.log('🔍 AuthContext: Setting superadmin currentUser with data:', {
        id: userWithoutPassword.id,
        email: userWithoutPassword.email,
        role: userWithoutPassword.role,
        project_id: userWithoutPassword.project_id
      });
      setCurrentUser(userWithoutPassword);

      // Update authenticated Supabase client with user context
      authenticatedSupabase.setUserContext({
        email: userWithoutPassword.email,
        project_id: userWithoutPassword.project_id,
        role: userWithoutPassword.role
      });

      // Save session to localStorage for persistence
      saveSessionToStorage(mockSession, userWithoutPassword);

      console.log('✅ SuperAdmin login process completed successfully');
      return { success: true };
    } catch (error) {
      console.error('❌ SuperAdmin login error:', error);
      return { success: false, error: 'An unexpected error occurred' };
    }
  };

  const signUp = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: 'An unexpected error occurred' };
    }
  };

  const logout = async () => {
    console.log('🚪 Logging out user');

    // Clean up project suspension monitoring
    cleanupProjectSuspensionMonitoring();

    // Clear session from localStorage
    clearSessionFromStorage();

    // Clear authenticated Supabase client context
    authenticatedSupabase.clearUserContext();

    // Clear state
    setCurrentUser(null);
    setSession(null);
    setUser(null);

    // Also try to sign out from Supabase in case there's a session
    try {
      await supabase.auth.signOut();
    } catch (error) {
      console.log('Note: Supabase signout failed (expected for custom auth)');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        login,
        superAdminLogin,
        logout,
        signUp,
        user,
        session,
        loading,
        currentUser,
        userRole,
        hasRole,
        hasAnyRole,
        canAccess,
        refreshCurrentUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}