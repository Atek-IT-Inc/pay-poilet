-- Add details column to audit_logs table
-- Migration: Fix user deletion database error by adding missing details column
-- Date: 2025-09-16
-- Description: The user deletion feature requires a details column in audit_logs for comprehensive logging

-- Add details column to audit_logs table
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS details JSONB;

-- Add comment to document the column
COMMENT ON COLUMN audit_logs.details IS 'Additional structured data for audit log entries, used for comprehensive logging of user deletions and other complex operations';

-- Create index for details column for better query performance
CREATE INDEX IF NOT EXISTS idx_audit_logs_details ON audit_logs USING gin(details);

-- Update any existing audit logs to have empty details object if needed
UPDATE audit_logs 
SET details = '{}'::jsonb 
WHERE details IS NULL AND action IN ('USER_PERMANENT_DELETION', 'USER_DELETION_BACKUP_CREATED', 'USER_DELETION_CERTIFICATE_GENERATED');

-- Refresh schema cache to ensure PostgREST recognizes the new column
NOTIFY pgrst, 'reload schema';
