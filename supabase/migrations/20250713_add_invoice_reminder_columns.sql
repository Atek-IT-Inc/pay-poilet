-- Add invoice reminder tracking columns
-- Migration: Add specific reminder tracking columns for automated invoice reminders

-- Add reminder tracking columns to the invoices table
ALTER TABLE invoices 
ADD COLUMN IF NOT EXISTS reminder_10_days_sent BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS reminder_1_day_sent BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS overdue_reminder_last_sent_date DATE;

-- Add comments to document the new columns
COMMENT ON COLUMN invoices.reminder_10_days_sent IS 'Tracks if 10-day reminder email has been sent for this invoice';
COMMENT ON COLUMN invoices.reminder_1_day_sent IS 'Tracks if 1-day reminder email has been sent for this invoice';
COMMENT ON COLUMN invoices.overdue_reminder_last_sent_date IS 'Tracks the last date an overdue reminder was sent to prevent duplicate daily emails';

-- Create indexes for better query performance on reminder columns
CREATE INDEX IF NOT EXISTS idx_invoices_reminder_10_days ON invoices(reminder_10_days_sent) WHERE reminder_10_days_sent = FALSE;
CREATE INDEX IF NOT EXISTS idx_invoices_reminder_1_day ON invoices(reminder_1_day_sent) WHERE reminder_1_day_sent = FALSE;
CREATE INDEX IF NOT EXISTS idx_invoices_overdue_reminder_date ON invoices(overdue_reminder_last_sent_date);

-- Create a composite index for efficient reminder queries
CREATE INDEX IF NOT EXISTS idx_invoices_reminder_status ON invoices(payment_status, due_date, reminder_10_days_sent, reminder_1_day_sent);
