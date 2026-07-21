import { supabase } from '../lib/supabase';
import { userService } from './userService';

export interface InviteUserData {
  email: string;
  full_name: string;
  project_id: string;
  role: 'admin' | 'hr' | 'accountant' | 'immigration_manager';
  redirect_to?: string;
}

export interface InviteResult {
  success: boolean;
  error?: string;
  user_id?: string;
  invitation_sent?: boolean;
}

export class AuthInviteService {
  
  /**
   * Invite a user to set up their account using a custom invitation system
   * This replaces the temporary password system with a secure invitation flow
   */
  static async inviteUserToProject(data: InviteUserData): Promise<InviteResult> {
    try {
      console.log('🚀 Starting user invitation process for:', data.email);

      // Check if user already exists in our custom users table
      const existingUser = await userService.getByEmail(data.email);
      if (existingUser) {
        return {
          success: false,
          error: 'A user with this email already exists'
        };
      }

      // Generate a secure invitation token
      const invitationToken = this.generateInvitationToken();
      const invitationExpiry = new Date();
      invitationExpiry.setDate(invitationExpiry.getDate() + 7); // 7 days expiry

      // Create a placeholder user record with invitation token
      try {
        const username = data.email.split('@')[0];

        const newUser = await userService.create({
          username,
          email: data.email,
          password: 'PENDING_INVITATION', // Placeholder - will be set when invitation is accepted
          full_name: data.full_name,
          role: data.role,
          project_id: data.project_id,
          is_active: false, // Inactive until invitation is accepted
          isTemporaryPassword: false // Using invitation system instead
        });

        // Store invitation token in a separate table or use existing fields
        await supabase
          .from('users')
          .update({
            confirmation_token: invitationToken,
            confirmation_sent_at: new Date().toISOString(),
            invited_at: new Date().toISOString()
          })
          .eq('id', newUser.id);

        console.log('✅ User record created with invitation token');

        // Send invitation email using our existing email service
        await this.sendInvitationEmail({
          email: data.email,
          full_name: data.full_name,
          invitation_token: invitationToken,
          project_id: data.project_id
        });

        return {
          success: true,
          user_id: newUser.id,
          invitation_sent: true
        };

      } catch (userError) {
        console.error('❌ Failed to create user record or send invitation:', userError);
        return {
          success: false,
          error: userError instanceof Error ? userError.message : 'Failed to create invitation'
        };
      }

    } catch (error) {
      console.error('❌ User invitation process failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'An unexpected error occurred'
      };
    }
  }

  /**
   * Handle invitation acceptance and complete user setup
   */
  static async completeInvitationSetup(supabaseUserId: string, password: string): Promise<InviteResult> {
    try {
      console.log('🚀 Completing invitation setup for user:', supabaseUserId);

      // Find the placeholder user record
      const { data: users, error: fetchError } = await supabase
        .from('users')
        .select('*')
        .eq('supabase_user_id', supabaseUserId)
        .single();

      if (fetchError || !users) {
        return {
          success: false,
          error: 'User record not found'
        };
      }

      // Update the user password using the dedicated password update method
      await userService.updatePassword(users.id, password);

      // Update the user record and activate the account
      const updatedUser = await userService.update(users.id, {
        is_active: true,
        first_login_completed: true,
        password_reset_required: false
      });

      if (!updatedUser) {
        return {
          success: false,
          error: 'Failed to update user record'
        };
      }

      console.log('✅ User invitation setup completed successfully');

      return {
        success: true,
        user_id: supabaseUserId
      };

    } catch (error) {
      console.error('❌ Invitation setup completion failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to complete setup'
      };
    }
  }

  /**
   * Resend invitation email
   */
  static async resendInvitation(email: string): Promise<InviteResult> {
    try {
      const { error } = await supabase.auth.admin.inviteUserByEmail(email);
      
      if (error) {
        return {
          success: false,
          error: error.message
        };
      }

      return {
        success: true,
        invitation_sent: true
      };

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to resend invitation'
      };
    }
  }

  /**
   * Check if a user has a pending invitation
   */
  static async checkInvitationStatus(email: string): Promise<{
    hasPendingInvitation: boolean;
    isActive: boolean;
    error?: string;
  }> {
    try {
      const user = await userService.getByEmail(email);

      if (!user) {
        return { hasPendingInvitation: false, isActive: false };
      }

      return {
        hasPendingInvitation: !user.is_active && !!user.confirmation_token,
        isActive: user.is_active
      };

    } catch (error) {
      return {
        hasPendingInvitation: false,
        isActive: false,
        error: error instanceof Error ? error.message : 'Failed to check status'
      };
    }
  }

  /**
   * Generate a secure invitation token
   */
  private static generateInvitationToken(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let token = '';
    for (let i = 0; i < 32; i++) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
  }

  /**
   * Send invitation email to the user
   */
  private static async sendInvitationEmail(data: {
    email: string;
    full_name: string;
    invitation_token: string;
    project_id: string;
  }): Promise<void> {
    try {
      // Get project details for the email
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('name')
        .eq('id', data.project_id)
        .single();

      if (projectError) {
        throw new Error('Failed to get project details');
      }

      const invitationUrl = `${window.location.origin}/accept-invitation?token=${data.invitation_token}`;

      const emailSubject = `You've been invited to join ${project.name} on PayPilot`;
      const emailContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #333;">You've been invited to join ${project.name}</h2>

          <p>Hello ${data.full_name},</p>

          <p>You have been invited to join <strong>${project.name}</strong> as a project administrator on PayPilot.</p>

          <p>To accept this invitation and set up your account, please click the button below:</p>

          <div style="text-align: center; margin: 30px 0;">
            <a href="${invitationUrl}"
               style="background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
              Accept Invitation & Set Password
            </a>
          </div>

          <p>This invitation will expire in 7 days.</p>

          <p>If you're unable to click the button above, you can copy and paste this link into your browser:</p>
          <p style="word-break: break-all; color: #666;">${invitationUrl}</p>

          <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
          <p style="color: #666; font-size: 12px;">
            If you didn't expect this invitation, you can safely ignore this email.
          </p>
        </div>
      `;

      // Log the invitation details for debugging
      console.log('📧 Sending invitation email to:', data.email);
      console.log('📧 Email subject:', emailSubject);
      console.log('🔗 Invitation URL:', invitationUrl);

      // Use Super Admin SMTP configuration for invitation emails
      // Get Super Admin SMTP configuration
      const { data: smtpConfig, error: smtpError } = await supabase
        .from('super_admin_smtp_config')
        .select('*')
        .eq('is_active', true)
        .single();

      if (smtpError || !smtpConfig) {
        console.error('❌ Failed to get Super Admin SMTP configuration:', smtpError);
        throw new Error('Super Admin SMTP configuration not found');
      }

      // Use the existing BrowserSMTPService to send the invitation email
      const { BrowserSMTPService } = await import('./browserSMTPService');

      const emailResult = await BrowserSMTPService.sendEmailWithoutPDF({
        to: data.email,
        subject: emailSubject,
        message: emailContent,
        projectId: data.project_id,
        fromEmail: smtpConfig.username,
        fromName: smtpConfig.from_name
      });

      if (!emailResult.success) {
        throw new Error(emailResult.error || 'Failed to send invitation email');
      }

      console.log('✅ Invitation email sent successfully!');

    } catch (error) {
      console.error('❌ Failed to send invitation email:', error);
      throw error;
    }
  }

  /**
   * Verify and accept invitation token
   */
  static async acceptInvitation(token: string, password: string): Promise<InviteResult> {
    try {
      console.log('🚀 Accepting invitation with token:', token);

      // Find user by invitation token
      const { data: user, error: userError } = await supabase
        .from('users')
        .select('*')
        .eq('confirmation_token', token)
        .eq('is_active', false)
        .single();

      if (userError || !user) {
        return {
          success: false,
          error: 'Invalid or expired invitation token'
        };
      }

      // Check if invitation has expired (7 days)
      const invitedAt = new Date(user.invited_at);
      const now = new Date();
      const daysDiff = (now.getTime() - invitedAt.getTime()) / (1000 * 3600 * 24);

      if (daysDiff > 7) {
        return {
          success: false,
          error: 'Invitation has expired'
        };
      }

      // Update user password using the dedicated password update method
      await userService.updatePassword(user.id, password);

      // Update user account status and clear invitation token
      const updatedUser = await userService.update(user.id, {
        is_active: true,
        first_login_completed: true,
        password_reset_required: false,
        confirmation_token: null,
        email_confirmed_at: new Date().toISOString()
      });

      if (!updatedUser) {
        return {
          success: false,
          error: 'Failed to activate user account'
        };
      }

      console.log('✅ Invitation accepted successfully');

      return {
        success: true,
        user_id: user.id
      };

    } catch (error) {
      console.error('❌ Failed to accept invitation:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to accept invitation'
      };
    }
  }
}

export default AuthInviteService;
