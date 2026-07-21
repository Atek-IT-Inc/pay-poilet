-- Remove role column from company_contacts table
-- Migration: Remove role column and related logic

-- Drop the role column from company_contacts table
ALTER TABLE company_contacts 
DROP COLUMN IF EXISTS role;

-- Add a comment to document the change
COMMENT ON TABLE company_contacts IS 'Company contact information without role assignments - contacts are independent of consultant roles';
