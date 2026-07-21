-- Fix RLS policies for subscription management
-- This migration adds service role policies to allow Super Admin operations

-- Add service role policy for subscriptions table
CREATE POLICY "Service role can manage subscriptions" ON subscriptions
  FOR ALL USING (
    auth.role() = 'service_role'
  );

-- Add service role policy for plan_tiers table  
CREATE POLICY "Service role can manage plan tiers" ON plan_tiers
  FOR ALL USING (
    auth.role() = 'service_role'
  );

-- Add service role policy for subscription_invoices table
CREATE POLICY "Service role can manage subscription invoices" ON subscription_invoices
  FOR ALL USING (
    auth.role() = 'service_role'
  );

-- Add service role policy for reminder_logs table
CREATE POLICY "Service role can manage reminder logs" ON reminder_logs
  FOR ALL USING (
    auth.role() = 'service_role'
  );

-- Add service role policy for audit_events table
CREATE POLICY "Service role can manage audit events" ON audit_events
  FOR ALL USING (
    auth.role() = 'service_role'
  );

-- Add service role policy for super_admin_smtp_config table
CREATE POLICY "Service role can manage super admin smtp config" ON super_admin_smtp_config
  FOR ALL USING (
    auth.role() = 'service_role'
  );
