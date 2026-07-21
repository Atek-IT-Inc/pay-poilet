import { subscriptionService } from './subscriptionService';
import type { SubscriptionAccessCheck } from '../types/database';

/**
 * Subscription Enforcement Service
 * Handles subscription status checks and user cap enforcement
 * Timezone: America/New_York (EST/EDT)
 */

export interface EnforcementResult {
  allowed: boolean;
  reason?: string;
  subscription_status?: string;
  user_cap?: number;
  users_used?: number;
}

export class SubscriptionEnforcementService {
  
  /**
   * Check if a user can access the system based on subscription status
   * Blocks access for suspended subscriptions
   */
  static async checkUserAccess(projectId: string, userRole: string): Promise<EnforcementResult> {
    try {
      // Super admins always have access
      if (userRole === 'super_admin') {
        return { allowed: true };
      }

      // Check subscription access
      const accessCheck = await subscriptionService.checkSubscriptionAccess(projectId);
      
      if (!accessCheck.access_allowed) {
        return {
          allowed: false,
          reason: accessCheck.reason,
          subscription_status: accessCheck.subscription_status,
          user_cap: accessCheck.user_cap,
          users_used: accessCheck.users_used
        };
      }

      return { 
        allowed: true,
        subscription_status: accessCheck.subscription_status,
        user_cap: accessCheck.user_cap,
        users_used: accessCheck.users_used
      };
    } catch (error) {
      console.error('❌ Error checking user access:', error);
      return {
        allowed: false,
        reason: 'System error during access check'
      };
    }
  }

  /**
   * Check if a new user can be created (enforces user cap across ALL roles including Admins)
   */
  static async checkUserCreationAllowed(projectId: string, newUserRole: string): Promise<EnforcementResult> {
    try {
      // Super admins are not subject to user cap
      if (newUserRole === 'super_admin') {
        return { allowed: true };
      }

      // Check subscription access with user role to trigger cap enforcement
      const accessCheck = await subscriptionService.checkSubscriptionAccess(projectId, newUserRole);
      
      if (!accessCheck.access_allowed) {
        return {
          allowed: false,
          reason: accessCheck.reason,
          subscription_status: accessCheck.subscription_status,
          user_cap: accessCheck.user_cap,
          users_used: accessCheck.users_used
        };
      }

      return { 
        allowed: true,
        subscription_status: accessCheck.subscription_status,
        user_cap: accessCheck.user_cap,
        users_used: accessCheck.users_used
      };
    } catch (error) {
      console.error('❌ Error checking user creation:', error);
      return {
        allowed: false,
        reason: 'System error during user creation check'
      };
    }
  }

  /**
   * Get subscription status for a project
   */
  static async getSubscriptionStatus(projectId: string): Promise<SubscriptionAccessCheck | null> {
    try {
      return await subscriptionService.checkSubscriptionAccess(projectId);
    } catch (error) {
      console.error('❌ Error getting subscription status:', error);
      return null;
    }
  }

  /**
   * Middleware function to check subscription access on each request
   * Usage: Add this to your authentication middleware chain
   */
  static async enforceSubscriptionAccess(
    projectId: string, 
    userRole: string,
    operation: 'access' | 'create_user' = 'access'
  ): Promise<{ success: boolean; error?: string; details?: any }> {
    try {
      let result: EnforcementResult;

      if (operation === 'create_user') {
        result = await this.checkUserCreationAllowed(projectId, userRole);
      } else {
        result = await this.checkUserAccess(projectId, userRole);
      }

      if (!result.allowed) {
        const errorMessages = {
          'Subscription is suspended': 'Your subscription has been suspended. Please contact your administrator or renew your subscription.',
          'Subscription has expired': 'Your subscription has expired. Please renew your subscription to continue using the service.',
          'User cap limit reached': `Cannot add more users. Your subscription allows up to ${result.user_cap} users and you currently have ${result.users_used} users.`,
          'No subscription found for this project': 'No active subscription found for this project. Please contact support.',
          'no_subscription': 'No subscription found for this project. Please contact support.'
        };

        const userFriendlyMessage = errorMessages[result.reason as keyof typeof errorMessages] || result.reason || 'Access denied';

        return {
          success: false,
          error: userFriendlyMessage,
          details: {
            subscription_status: result.subscription_status,
            user_cap: result.user_cap,
            users_used: result.users_used,
            reason: result.reason
          }
        };
      }

      return { 
        success: true,
        details: {
          subscription_status: result.subscription_status,
          user_cap: result.user_cap,
          users_used: result.users_used
        }
      };
    } catch (error) {
      console.error('❌ Subscription enforcement error:', error);
      return {
        success: false,
        error: 'System error during subscription check. Please try again.',
        details: { error: error instanceof Error ? error.message : 'Unknown error' }
      };
    }
  }

  /**
   * Check if subscription is expiring soon (for dashboard indicators)
   */
  static async checkExpiringSubscriptions(daysAhead: number = 10): Promise<any[]> {
    try {
      return await subscriptionService.getExpiringSubscriptions(daysAhead);
    } catch (error) {
      console.error('❌ Error checking expiring subscriptions:', error);
      return [];
    }
  }

  /**
   * Update subscription statuses (for scheduled jobs)
   */
  static async updateSubscriptionStatuses(): Promise<{ updated_count: number; suspended_count: number }> {
    try {
      return await subscriptionService.updateSubscriptionStatuses();
    } catch (error) {
      console.error('❌ Error updating subscription statuses:', error);
      return { updated_count: 0, suspended_count: 0 };
    }
  }

  /**
   * Format subscription status for UI display
   */
  static formatSubscriptionStatus(status: string): { label: string; color: string; description: string } {
    const statusMap = {
      'active': {
        label: 'Active',
        color: 'green',
        description: 'Subscription is active and users can access the system'
      },
      'expiring': {
        label: 'Expiring Soon',
        color: 'yellow',
        description: 'Subscription expires within 30 days'
      },
      'expired': {
        label: 'Expired',
        color: 'red',
        description: 'Subscription has expired'
      },
      'suspended': {
        label: 'Suspended',
        color: 'red',
        description: 'Subscription is suspended - users cannot access the system'
      },
      'no_subscription': {
        label: 'No Subscription',
        color: 'gray',
        description: 'No subscription found for this project'
      }
    };

    return statusMap[status as keyof typeof statusMap] || {
      label: 'Unknown',
      color: 'gray',
      description: 'Unknown subscription status'
    };
  }

  /**
   * Get user cap utilization percentage
   */
  static calculateUserCapUtilization(usersUsed: number, userCap: number): number {
    if (userCap === 0) return 0;
    return Math.round((usersUsed / userCap) * 100);
  }

  /**
   * Check if user cap is near limit (80% or more)
   */
  static isUserCapNearLimit(usersUsed: number, userCap: number): boolean {
    return this.calculateUserCapUtilization(usersUsed, userCap) >= 80;
  }

  /**
   * Check if user cap is at limit
   */
  static isUserCapAtLimit(usersUsed: number, userCap: number): boolean {
    return usersUsed >= userCap;
  }

  /**
   * Check if user can be added to subscription (for testing)
   */
  static canAddUser(subscription: any): boolean {
    return subscription.users_used < subscription.user_cap;
  }

  /**
   * Get user cap utilization percentage (for testing)
   */
  static getUserCapUtilization(subscription: any): number {
    if (subscription.user_cap === 0) return 0;
    return Math.round((subscription.users_used / subscription.user_cap) * 100);
  }

  /**
   * Validate user creation against subscription caps (for testing)
   */
  static validateUserCreation(subscription: any): { allowed: boolean; remainingSlots: number; message?: string } {
    const remainingSlots = subscription.user_cap - subscription.users_used;

    if (subscription.status !== 'active') {
      return {
        allowed: false,
        remainingSlots: 0,
        message: `Cannot add users: subscription is ${subscription.status}`
      };
    }

    if (remainingSlots <= 0) {
      return {
        allowed: false,
        remainingSlots: 0,
        message: 'User cap reached. Please upgrade your subscription to add more users.'
      };
    }

    return {
      allowed: true,
      remainingSlots,
      message: `${remainingSlots} user slot${remainingSlots !== 1 ? 's' : ''} remaining`
    };
  }
}
