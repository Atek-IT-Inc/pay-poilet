-- Create renewal_reminders table for tracking automated renewal reminder emails
CREATE TABLE IF NOT EXISTS renewal_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  reminder_type TEXT NOT NULL CHECK (reminder_type IN ('10_days', '5_days', '3_days')),
  days_before_expiry INTEGER NOT NULL,
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  email_status TEXT DEFAULT 'sent' CHECK (email_status IN ('sent', 'failed', 'bounced')),
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better query performance
CREATE INDEX idx_renewal_reminders_subscription ON renewal_reminders(subscription_id);
CREATE INDEX idx_renewal_reminders_project ON renewal_reminders(project_id);
CREATE INDEX idx_renewal_reminders_sent_at ON renewal_reminders(sent_at);
CREATE INDEX idx_renewal_reminders_type ON renewal_reminders(reminder_type);

-- Add comment to table
COMMENT ON TABLE renewal_reminders IS 'Tracks automated renewal reminder emails sent to project admins at 10, 5, and 3 days before subscription expiry';

