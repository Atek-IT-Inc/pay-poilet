-- Add Not Settled status and comment system to invoices
-- Migration: Add comment and not_settled_date columns, update CHECK constraints for Not Settled status

-- Add new columns to invoices table
ALTER TABLE invoices 
ADD COLUMN IF NOT EXISTS comment TEXT,
ADD COLUMN IF NOT EXISTS not_settled_date TIMESTAMP WITH TIME ZONE;

-- Add comments to document the new columns
COMMENT ON COLUMN invoices.comment IS 'Comment provided when invoice status is changed to Not Settled';
COMMENT ON COLUMN invoices.not_settled_date IS 'Timestamp when invoice was marked as Not Settled';

-- Drop existing constraints to update them
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_payment_status_check;
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_accountant_status_check;

-- Add updated constraints with 'Not Settled' option
ALTER TABLE invoices 
ADD CONSTRAINT invoices_payment_status_check 
CHECK (payment_status IN ('Pending', 'Received', 'Overdue', 'Not Settled'));

ALTER TABLE invoices 
ADD CONSTRAINT invoices_accountant_status_check 
CHECK (accountant_status IN ('Pending', 'Received', 'Overdue', 'Not Settled'));

-- Update timesheets table constraint to include 'Not Settled' for payment_received
ALTER TABLE timesheets DROP CONSTRAINT IF EXISTS timesheets_payment_received_check;

ALTER TABLE timesheets 
ADD CONSTRAINT timesheets_payment_received_check 
CHECK (payment_received IN ('Received', 'Pending', 'Not Received', 'Not Settled'));

-- Add comments to document the constraint changes
COMMENT ON CONSTRAINT invoices_payment_status_check ON invoices IS 'Ensures payment status is one of: Pending, Received, Overdue, Not Settled';
COMMENT ON CONSTRAINT invoices_accountant_status_check ON invoices IS 'Ensures accountant status is one of: Pending, Received, Overdue, Not Settled';
COMMENT ON CONSTRAINT timesheets_payment_received_check ON timesheets IS 'Ensures payment received status is one of: Received, Pending, Not Received, Not Settled';

-- Create indexes for better query performance on new columns
CREATE INDEX IF NOT EXISTS idx_invoices_comment ON invoices(comment) WHERE comment IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_not_settled_date ON invoices(not_settled_date) WHERE not_settled_date IS NOT NULL;
