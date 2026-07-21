import { supabase } from '../lib/supabase';

export interface EmailConfig {
  id: string;
  project_id: string;
  username: string;
  app_password: string;
  created_at: string;
  updated_at: string;
}

export interface EmailConfigInput {
  username: string;
  app_password: string;
}

// UUID validation utility
const isValidUUID = (uuid: string): boolean => {
  if (!uuid || typeof uuid !== 'string') return false;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
};

// Retry utility with exponential backoff
const retryWithBackoff = async <T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000,
  operationName: string = 'operation'
): Promise<T> => {
  let lastError: Error;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`EmailConfigService: Attempting ${operationName} (attempt ${attempt}/${maxRetries})`);
      return await operation();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt === maxRetries) {
        console.error(`EmailConfigService: ${operationName} failed after ${maxRetries} attempts`, {
          error: lastError.message,
          timestamp: new Date().toISOString()
        });
        throw lastError;
      }

      // Check if error is retryable (network issues, temporary database problems)
      const isRetryable = lastError.message.includes('network') ||
                         lastError.message.includes('timeout') ||
                         lastError.message.includes('connection') ||
                         lastError.message.includes('PGRST301') || // JWT expired
                         lastError.message.includes('PGRST302'); // JWT invalid

      if (!isRetryable) {
        console.warn(`EmailConfigService: ${operationName} failed with non-retryable error`, {
          error: lastError.message,
          attempt,
          timestamp: new Date().toISOString()
        });
        throw lastError;
      }

      const delay = baseDelay * Math.pow(2, attempt - 1);
      console.warn(`EmailConfigService: ${operationName} failed, retrying in ${delay}ms`, {
        error: lastError.message,
        attempt,
        nextAttempt: attempt + 1,
        delay,
        timestamp: new Date().toISOString()
      });

      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError!;
};

class EmailConfigService {
  private getCurrentProjectId(): string | null {
    const projectId = localStorage.getItem('currentProjectId');
    // Validate that we have a proper UUID, not an empty string or null
    if (!projectId || projectId === '' || projectId === 'null' || projectId === 'undefined') {
      console.warn('EmailConfigService: Invalid project ID from localStorage:', projectId);
      return null;
    }
    if (!isValidUUID(projectId)) {
      console.warn('EmailConfigService: Project ID is not a valid UUID:', projectId);
      return null;
    }
    return projectId;
  }

  /**
   * Get email configuration for the current project with retry mechanism
   */
  async getEmailConfig(projectId?: string): Promise<EmailConfig | null> {
    const currentProjectId = projectId || this.getCurrentProjectId();

    // Enhanced validation with detailed logging
    if (!currentProjectId) {
      console.error('EmailConfigService.getEmailConfig: No project ID available', {
        providedProjectId: projectId,
        localStorageProjectId: localStorage.getItem('currentProjectId'),
        timestamp: new Date().toISOString()
      });
      throw new Error('No project ID available for email configuration');
    }

    // Validate UUID format before database query
    if (!isValidUUID(currentProjectId)) {
      console.error('EmailConfigService.getEmailConfig: Invalid project ID format', {
        projectId: currentProjectId,
        isValidUUID: false,
        timestamp: new Date().toISOString()
      });
      throw new Error(`Invalid project ID format: ${currentProjectId}`);
    }

    // Use retry mechanism for database operations
    return await retryWithBackoff(
      async () => {
        console.log('EmailConfigService.getEmailConfig: Fetching email config', {
          projectId: currentProjectId,
          timestamp: new Date().toISOString()
        });

        const { data, error } = await supabase
          .from('emailconfig')
          .select('*')
          .eq('project_id', currentProjectId)
          .maybeSingle(); // Use maybeSingle() to handle no results gracefully

        if (error) {
          console.error('EmailConfigService.getEmailConfig: Database error', {
            error: error.message,
            code: error.code,
            projectId: currentProjectId,
            timestamp: new Date().toISOString()
          });
          throw error;
        }

        if (!data) {
          console.warn('EmailConfigService.getEmailConfig: No email configuration found', {
            projectId: currentProjectId,
            timestamp: new Date().toISOString()
          });
          return null;
        }

        console.log('EmailConfigService.getEmailConfig: Email config retrieved successfully', {
          projectId: currentProjectId,
          hasUsername: !!data.username,
          hasPassword: !!data.app_password,
          timestamp: new Date().toISOString()
        });

        return data;
      },
      3, // maxRetries
      1000, // baseDelay
      `getEmailConfig for project ${currentProjectId}`
    ).catch(error => {
      console.error('EmailConfigService.getEmailConfig: All retry attempts failed', {
        error: error instanceof Error ? error.message : String(error),
        projectId: currentProjectId,
        timestamp: new Date().toISOString()
      });
      return null; // Return null instead of throwing to maintain backward compatibility
    });
  }

  /**
   * Create or update email configuration for the current project
   */
  async upsertEmailConfig(configData: EmailConfigInput, projectId?: string): Promise<EmailConfig> {
    try {
      const currentProjectId = projectId || this.getCurrentProjectId();

      if (!currentProjectId) {
        console.error('EmailConfigService.upsertEmailConfig: No project ID available', {
          providedProjectId: projectId,
          timestamp: new Date().toISOString()
        });
        throw new Error('No project ID available for email configuration');
      }

      // Validate UUID format
      if (!isValidUUID(currentProjectId)) {
        console.error('EmailConfigService.upsertEmailConfig: Invalid project ID format', {
          projectId: currentProjectId,
          timestamp: new Date().toISOString()
        });
        throw new Error(`Invalid project ID format: ${currentProjectId}`);
      }

      console.log('EmailConfigService.upsertEmailConfig: Upserting email config', {
        projectId: currentProjectId,
        hasUsername: !!configData.username,
        hasPassword: !!configData.app_password,
        timestamp: new Date().toISOString()
      });

      const { data, error } = await supabase
        .from('emailconfig')
        .upsert(
          {
            project_id: currentProjectId,
            username: configData.username,
            app_password: configData.app_password,
            updated_at: new Date().toISOString()
          },
          {
            onConflict: 'project_id',
            ignoreDuplicates: false
          }
        )
        .select()
        .single();

      if (error) {
        console.error('EmailConfigService.upsertEmailConfig: Database error', {
          error: error.message,
          code: error.code,
          projectId: currentProjectId,
          timestamp: new Date().toISOString()
        });
        throw error;
      }

      console.log('EmailConfigService.upsertEmailConfig: Email config upserted successfully', {
        projectId: currentProjectId,
        timestamp: new Date().toISOString()
      });

      return data;
    } catch (error) {
      console.error('EmailConfigService.upsertEmailConfig: Unexpected error', {
        error: error instanceof Error ? error.message : String(error),
        projectId: projectId || 'not provided',
        timestamp: new Date().toISOString()
      });
      throw error;
    }
  }

  /**
   * Delete email configuration for the current project
   */
  async deleteEmailConfig(projectId?: string): Promise<void> {
    try {
      const currentProjectId = projectId || this.getCurrentProjectId();
      if (!currentProjectId) {
        throw new Error('No project ID available');
      }

      const { error } = await supabase
        .from('emailconfig')
        .delete()
        .eq('project_id', currentProjectId);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting email config:', error);
      throw error;
    }
  }

  /**
   * Test email configuration by attempting to validate credentials
   * This is a placeholder - actual validation would require backend implementation
   */
  async testEmailConfig(configData: EmailConfigInput): Promise<{ success: boolean; message: string }> {
    try {
      // Basic validation
      if (!configData.username || !configData.app_password) {
        return {
          success: false,
          message: 'Username and app password are required'
        };
      }

      // Email format validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(configData.username)) {
        return {
          success: false,
          message: 'Please enter a valid email address'
        };
      }

      // For now, just return success if basic validation passes
      // In a real implementation, you might want to test SMTP connection
      return {
        success: true,
        message: 'Email configuration appears valid'
      };
    } catch (error) {
      console.error('Error testing email config:', error);
      return {
        success: false,
        message: 'Failed to test email configuration'
      };
    }
  }
}

export const emailConfigService = new EmailConfigService();
