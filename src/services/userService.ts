import { supabase } from '../lib/supabase';
import bcrypt from 'bcryptjs';
import type { User, UserWithoutPassword, CreateUserData } from '../types/database';

// Generic error handler
const handleError = (error: any, operation: string) => {
  // Preserve the original error message and code for better error handling
  if (error.message) {
    const preservedError = new Error(error.message);
    preservedError.code = error.code;
    preservedError.details = error.details;
    throw preservedError;
  }

  throw error;
};

export const userService = {
  // Get all users (excluding password hash)
  async getAll(projectId?: string): Promise<UserWithoutPassword[]> {
    try {
      let query = supabase
        .from('users')
        .select('id, username, email, full_name, role, project_id, is_active, created_at, updated_at');

      // Filter by project_id if provided (for non-super-admin users)
      if (projectId) {
        query = query.eq('project_id', projectId);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAllUsers');
    }
  },

  // Get user by ID (excluding password hash)
  async getById(id: string): Promise<UserWithoutPassword | null> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, username, email, full_name, role, project_id, is_active, created_at, updated_at')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'getUserById');
    }
  },

  // Get user by email (for authentication)
  async getByEmail(email: string): Promise<User | null> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .eq('is_active', true)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // No rows found
        throw error;
      }
      return data;
    } catch (error) {
      return handleError(error, 'getUserByEmail');
    }
  },

  // Create new user
  async create(userData: CreateUserData & { isTemporaryPassword?: boolean }): Promise<UserWithoutPassword> {
    try {
      // Hash password
      const saltRounds = 12;
      const password_hash = await bcrypt.hash(userData.password, saltRounds);

      // Create user data without password
      const { password, isTemporaryPassword, ...userDataWithoutPassword } = userData;
      const newUserData = {
        ...userDataWithoutPassword,
        password_hash,
        is_active: userData.is_active ?? true,
        // Set temporary password fields if this is a temporary password
        password_reset_required: isTemporaryPassword || false,
        first_login_completed: isTemporaryPassword ? false : true,
        temp_password: isTemporaryPassword ? userData.password : null
      };

      const { data, error } = await supabase
        .from('users')
        .insert([newUserData])
        .select('id, username, email, full_name, role, project_id, is_active, password_reset_required, first_login_completed, created_at, updated_at')
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createUser');
    }
  },

  // Update user (excluding password)
  async update(id: string, userData: Partial<Omit<UserWithoutPassword, 'id' | 'created_at' | 'updated_at'>>): Promise<UserWithoutPassword> {
    try {
      const { data, error } = await supabase
        .from('users')
        .update({ ...userData, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id, username, email, full_name, role, project_id, is_active, created_at, updated_at')
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateUser');
    }
  },

  // Update user password
  async updatePassword(id: string, newPassword: string): Promise<void> {
    try {
      const saltRounds = 12;
      const password_hash = await bcrypt.hash(newPassword, saltRounds);

      const { error } = await supabase
        .from('users')
        .update({ 
          password_hash, 
          updated_at: new Date().toISOString() 
        })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'updateUserPassword');
    }
  },

  // Verify password with support for both plain text and bcrypt hashes
  async verifyPassword(email: string, password: string): Promise<User | null> {
    try {
      console.log('🔐 Attempting to verify password for:', email);

      const user = await this.getByEmail(email);
      if (!user) {
        console.log('❌ User not found:', email);
        return null;
      }

      console.log('👤 User found:', {
        id: user.id,
        email: user.email,
        role: user.role,
        is_active: user.is_active,
        hash_length: user.password_hash?.length,
        hash_prefix: user.password_hash?.substring(0, 10)
      });

      // Check if password is already a bcrypt hash (starts with $2a$, $2b$, or $2y$)
      const isBcryptHash = /^\$2[aby]\$/.test(user.password_hash);

      let isValid = false;

      if (isBcryptHash) {
        // Use bcrypt to verify hashed password
        isValid = await bcrypt.compare(password, user.password_hash);
      } else {
        // For plain text passwords (legacy), do direct comparison
        isValid = password === user.password_hash;

        // If valid, migrate to bcrypt hash
        if (isValid) {
          await this.updatePassword(user.id, password);
        }
      }
      return isValid ? user : null;
    } catch (error) {
      return handleError(error, 'verifyPassword');
    }
  },

  // Deactivate user (soft delete)
  async deactivate(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('users')
        .update({ 
          is_active: false, 
          updated_at: new Date().toISOString() 
        })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deactivateUser');
    }
  },

  // Activate user
  async activate(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('users')
        .update({ 
          is_active: true, 
          updated_at: new Date().toISOString() 
        })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'activateUser');
    }
  },

  // Check if email exists
  async emailExists(email: string, excludeId?: string): Promise<boolean> {
    try {
      let query = supabase
        .from('users')
        .select('id')
        .eq('email', email);

      if (excludeId) {
        query = query.neq('id', excludeId);
      }

      const { data, error } = await query;

      if (error) throw error;
      return (data?.length || 0) > 0;
    } catch (error) {
      return handleError(error, 'checkEmailExists');
    }
  },

  // Get users by role
  async getByRole(role: 'admin' | 'hr' | 'accountant' | 'immigration_manager'): Promise<UserWithoutPassword[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, username, email, full_name, role, project_id, is_active, created_at, updated_at')
        .eq('role', role)
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getUsersByRole');
    }
  },

  // Send password reset email
  async sendPasswordResetEmail(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      // First, check if user exists with this email
      const user = await this.getByEmail(email);
      if (!user) {
        return { success: false, error: 'No user found with this email address' };
      }

      // Generate a temporary password
      const tempPassword = Math.random().toString(36).slice(-8) + Math.random().toString(36).slice(-8);

      // Update user's password with the temporary password
      await this.updatePassword(user.id, tempPassword);

      // For now, we'll just log the temporary password and return success
      // In a production environment, you would send this via email
      console.log(`🔑 Temporary password for ${email}: ${tempPassword}`);
      console.log(`📧 Password reset email would be sent to: ${email}`);
      console.log(`👤 User: ${user.full_name || user.username}`);

      // TODO: Implement actual email sending via Edge Function or email service
      // For now, we'll simulate success and show the temp password in the alert

      return {
        success: true,
        tempPassword: tempPassword // Include temp password for now
      };
    } catch (error) {
      console.error('Error in sendPasswordResetEmail:', error);
      return { success: false, error: 'Failed to generate temporary password' };
    }
  }
};
