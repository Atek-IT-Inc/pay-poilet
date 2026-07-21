import { supabase } from '../lib/supabase';
import { PlanTier, TierComparison, DiscountCode, TierUsageStats } from '../types/database';

export class TierManagementService {
  
  // =====================================================
  // TIER CRUD OPERATIONS
  // =====================================================

  /**
   * Get all plan tiers with optional filtering
   */
  async getAllTiers(options: {
    includeInactive?: boolean;
    onlyInactive?: boolean;
    sortBy?: 'sort_order' | 'price_usd' | 'created_at';
    sortDirection?: 'asc' | 'desc';
  } = {}): Promise<PlanTier[]> {
    const { includeInactive = false, onlyInactive = false, sortBy = 'sort_order', sortDirection = 'asc' } = options;

    let query = supabase
      .from('plan_tiers')
      .select('*');

    if (onlyInactive) {
      query = query.eq('is_active', false);
    } else if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    query = query.order(sortBy, { ascending: sortDirection === 'asc' });
    
    const { data, error } = await query;
    
    if (error) {
      throw new Error(`Failed to fetch plan tiers: ${error.message}`);
    }
    
    return data || [];
  }

  /**
   * Get a specific tier by ID
   */
  async getTierById(id: string): Promise<PlanTier | null> {
    const { data, error } = await supabase
      .from('plan_tiers')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw new Error(`Failed to fetch tier: ${error.message}`);
    }

    return data;
  }

  /**
   * Get projects that are using a specific tier
   */
  async getProjectsUsingTier(tierId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('subscriptions')
      .select(`
        project_id,
        projects!inner(id, name, display_name)
      `)
      .eq('plan_tier_id', tierId)
      .eq('status', 'active');

    if (error) {
      throw new Error(`Failed to check tier usage: ${error.message}`);
    }

    return data?.map(sub => sub.projects) || [];
  }

  /**
   * Create a new plan tier
   */
  async createTier(tierData: Omit<PlanTier, 'id' | 'created_at' | 'updated_at'>): Promise<PlanTier> {
    // Get the next sort order
    const { data: maxSortOrderResult } = await supabase
      .from('plan_tiers')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1);

    const maxSortOrder = maxSortOrderResult && maxSortOrderResult.length > 0 ? maxSortOrderResult[0] : null;
    const nextSortOrder = (maxSortOrder?.sort_order || 0) + 1;
    
    const { data, error } = await supabase
      .from('plan_tiers')
      .insert({
        ...tierData,
        sort_order: tierData.sort_order || nextSortOrder,
        version: 1,
        features: tierData.features || [],
        metadata: tierData.metadata || {}
      })
      .select()
      .single();
    
    if (error) {
      throw new Error(`Failed to create tier: ${error.message}`);
    }
    
    return data;
  }

  /**
   * Update an existing tier
   */
  async updateTier(id: string, updates: Partial<PlanTier>): Promise<PlanTier> {
    const { data, error } = await supabase
      .from('plan_tiers')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) {
      throw new Error(`Failed to update tier: ${error.message}`);
    }
    
    return data;
  }

  /**
   * Create a new version of an existing tier
   */
  async createTierVersion(originalId: string, updates: Partial<PlanTier>): Promise<PlanTier> {
    const originalTier = await this.getTierById(originalId);
    if (!originalTier) {
      throw new Error('Original tier not found');
    }
    
    const newVersion = {
      ...originalTier,
      ...updates,
      parent_tier_id: originalId,
      version: originalTier.version + 1,
      id: undefined, // Will be generated
      created_at: undefined,
      updated_at: undefined
    };
    
    return this.createTier(newVersion);
  }

  /**
   * Soft delete a tier (mark as inactive)
   */
  async deactivateTier(id: string): Promise<void> {
    // Check if tier is assigned to any projects
    const assignedProjects = await this.getProjectsUsingTier(id);

    if (assignedProjects.length > 0) {
      const projectNames = assignedProjects.map(p => p.display_name || p.name).join(', ');
      throw new Error(`Cannot deactivate this plan tier. It is currently assigned to existing projects. Please remove it from those projects first by updating that project to a different plan and you can delete it directly after reassignment.\n\nProjects using this tier: ${projectNames}`);
    }

    const { error } = await supabase
      .from('plan_tiers')
      .update({ is_active: false })
      .eq('id', id);

    if (error) {
      throw new Error(`Failed to deactivate tier: ${error.message}`);
    }
  }

  /**
   * Reactivate a tier
   */
  async reactivateTier(id: string): Promise<void> {
    const { error } = await supabase
      .from('plan_tiers')
      .update({ is_active: true })
      .eq('id', id);

    if (error) {
      throw new Error(`Failed to reactivate tier: ${error.message}`);
    }
  }

  /**
   * Permanently delete a tier from the database
   */
  async deleteTier(id: string): Promise<void> {
    // Check if tier is assigned to any projects
    const assignedProjects = await this.getProjectsUsingTier(id);

    if (assignedProjects.length > 0) {
      const projectNames = assignedProjects.map(p => p.display_name || p.name).join(', ');
      throw new Error(`Cannot delete this plan tier. The following projects are currently subscribed to it: ${projectNames}. Please reassign these projects to a different plan tier before deleting this one.`);
    }

    const { error } = await supabase
      .from('plan_tiers')
      .delete()
      .eq('id', id);

    if (error) {
      throw new Error(`Failed to delete tier: ${error.message}`);
    }
  }

  // =====================================================
  // BULK OPERATIONS
  // =====================================================

  /**
   * Update sort order for multiple tiers
   */
  async updateTierOrder(tierOrders: { id: string; sort_order: number }[]): Promise<void> {
    const updates = tierOrders.map(({ id, sort_order }) => 
      supabase
        .from('plan_tiers')
        .update({ sort_order })
        .eq('id', id)
    );
    
    const results = await Promise.all(updates);
    
    const errors = results.filter(result => result.error);
    if (errors.length > 0) {
      throw new Error(`Failed to update tier order: ${errors[0].error?.message}`);
    }
  }

  /**
   * Bulk activate/deactivate tiers
   */
  async bulkUpdateTierStatus(tierIds: string[], isActive: boolean): Promise<void> {
    const { error } = await supabase
      .from('plan_tiers')
      .update({ is_active: isActive })
      .in('id', tierIds);
    
    if (error) {
      throw new Error(`Failed to bulk update tier status: ${error.message}`);
    }
  }

  /**
   * Duplicate a tier
   */
  async duplicateTier(id: string, newName: string): Promise<PlanTier> {
    const originalTier = await this.getTierById(id);
    if (!originalTier) {
      throw new Error('Original tier not found');
    }
    
    const duplicatedTier = {
      ...originalTier,
      name: newName,
      is_active: false, // Start as inactive
      id: undefined,
      created_at: undefined,
      updated_at: undefined,
      parent_tier_id: undefined,
      version: 1
    };
    
    return this.createTier(duplicatedTier);
  }

  // =====================================================
  // TIER COMPARISON AND ANALYTICS
  // =====================================================

  /**
   * Compare tiers for upgrade/downgrade decisions
   */
  async compareTiers(currentTierId?: string): Promise<TierComparison[]> {
    const tiers = await this.getAllTiers({ sortBy: 'price_usd' });
    
    return tiers.map(tier => {
      const comparison: TierComparison = {
        tier,
        is_current: tier.id === currentTierId,
        is_recommended: tier.is_featured
      };
      
      if (currentTierId) {
        const currentTier = tiers.find(t => t.id === currentTierId);
        if (currentTier) {
          comparison.price_difference = tier.price_usd - currentTier.price_usd;
          comparison.feature_differences = this.calculateFeatureDifferences(currentTier, tier);
        }
      }
      
      return comparison;
    });
  }

  /**
   * Get tier usage statistics
   */
  async getTierUsageStats(): Promise<Array<{
    tier_id: string;
    tier_name: string;
    active_subscriptions: number;
    total_subscriptions: number;
    revenue_usd: number;
    revenue_inr: number;
  }>> {
    const { data, error } = await supabase
      .from('plan_tiers')
      .select(`
        id,
        name,
        subscriptions!inner(
          id,
          status,
          currency
        )
      `);
    
    if (error) {
      throw new Error(`Failed to fetch tier usage stats: ${error.message}`);
    }
    
    return data?.map(tier => ({
      tier_id: tier.id,
      tier_name: tier.name,
      active_subscriptions: tier.subscriptions?.filter((s: any) => s.status === 'active').length || 0,
      total_subscriptions: tier.subscriptions?.length || 0,
      revenue_usd: tier.subscriptions?.filter((s: any) => s.currency === 'USD' && s.status === 'active').length * tier.price_usd || 0,
      revenue_inr: tier.subscriptions?.filter((s: any) => s.currency === 'INR' && s.status === 'active').length * tier.price_inr || 0
    })) || [];
  }

  // =====================================================
  // DISCOUNT CODE MANAGEMENT
  // =====================================================

  /**
   * Create a discount code
   */
  async createDiscountCode(discountData: Omit<DiscountCode, 'id' | 'created_at' | 'updated_at'>): Promise<DiscountCode> {
    const { data, error } = await supabase
      .from('discount_codes')
      .insert(discountData)
      .select()
      .single();
    
    if (error) {
      throw new Error(`Failed to create discount code: ${error.message}`);
    }
    
    return data;
  }

  /**
   * Validate a discount code
   */
  async validateDiscountCode(code: string, tierId?: string, amount?: number): Promise<{
    valid: boolean;
    discount?: DiscountCode;
    error?: string;
  }> {
    const { data, error } = await supabase
      .from('discount_codes')
      .select('*')
      .eq('code', code.toUpperCase())
      .eq('is_active', true)
      .single();
    
    if (error || !data) {
      return { valid: false, error: 'Invalid discount code' };
    }
    
    const now = new Date();
    const validFrom = new Date(data.valid_from);
    const validUntil = new Date(data.valid_until);
    
    if (now < validFrom || now > validUntil) {
      return { valid: false, error: 'Discount code has expired' };
    }
    
    if (data.max_uses && data.current_uses >= data.max_uses) {
      return { valid: false, error: 'Discount code usage limit reached' };
    }
    
    if (data.applicable_tiers && tierId && !data.applicable_tiers.includes(tierId)) {
      return { valid: false, error: 'Discount code not applicable to this tier' };
    }
    
    if (amount && amount < data.minimum_amount) {
      return { valid: false, error: `Minimum amount of ${data.minimum_amount} required` };
    }
    
    return { valid: true, discount: data };
  }

  // =====================================================
  // UTILITY METHODS
  // =====================================================

  private calculateFeatureDifferences(currentTier: PlanTier, compareTier: PlanTier): string[] {
    const currentFeatures = new Set(currentTier.features);
    const compareFeatures = new Set(compareTier.features);
    
    const differences: string[] = [];
    
    // Features in compare tier but not in current
    for (const feature of compareFeatures) {
      if (!currentFeatures.has(feature)) {
        differences.push(`+ ${feature}`);
      }
    }
    
    // Features in current tier but not in compare
    for (const feature of currentFeatures) {
      if (!compareFeatures.has(feature)) {
        differences.push(`- ${feature}`);
      }
    }
    
    return differences;
  }

  /**
   * Calculate pricing for different billing periods
   */
  calculatePricingForPeriod(tier: PlanTier, billingPeriod: 'monthly' | 'quarterly' | 'yearly'): {
    price_usd: number;
    price_inr: number;
    discount_percentage?: number;
  } {
    let multiplier = 1;
    let discountPercentage = 0;
    
    switch (billingPeriod) {
      case 'quarterly':
        multiplier = 3;
        discountPercentage = 5; // 5% discount for quarterly
        break;
      case 'yearly':
        multiplier = 12;
        discountPercentage = 15; // 15% discount for yearly
        break;
    }
    
    const baseUsd = tier.price_usd * multiplier;
    const baseInr = tier.price_inr * multiplier;
    
    const discountMultiplier = (100 - discountPercentage) / 100;
    
    return {
      price_usd: Math.round(baseUsd * discountMultiplier * 100) / 100,
      price_inr: Math.round(baseInr * discountMultiplier * 100) / 100,
      discount_percentage: discountPercentage > 0 ? discountPercentage : undefined
    };
  }


}

export const tierManagementService = new TierManagementService();
