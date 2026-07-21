-- Create email templates table for subscription management
CREATE TABLE IF NOT EXISTS email_templates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  subject VARCHAR(500) NOT NULL,
  content TEXT NOT NULL,
  template_type VARCHAR(50) NOT NULL CHECK (template_type IN ('renewal_reminder', 'invoice', 'suspension', 'welcome', 'overdue', 'reactivation')),
  is_active BOOLEAN DEFAULT true,
  is_default BOOLEAN DEFAULT false,
  variables JSONB DEFAULT '[]'::jsonb, -- Available template variables
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure only one default template per type
  CONSTRAINT unique_default_per_type UNIQUE (template_type, is_default) DEFERRABLE INITIALLY DEFERRED
);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_email_templates_type_active ON email_templates(template_type, is_active);
CREATE INDEX IF NOT EXISTS idx_email_templates_default ON email_templates(template_type, is_default);

-- Insert default renewal reminder template
INSERT INTO email_templates (
  name, 
  subject, 
  content, 
  template_type, 
  is_active, 
  is_default,
  variables,
  metadata
) VALUES (
  'Default Subscription Renewal Reminder',
  '{{URGENCY}} Subscription Renewal - {{PROJECT_NAME}}',
  '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
    <h2 style="color: #333;">Subscription Renewal Reminder</h2>
    
    <p>Dear {{PROJECT_NAME}} Team,</p>
    
    <p>This is a reminder that your PayPilot subscription is approaching its renewal date.</p>
    
    <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
      <h3 style="margin-top: 0;">Subscription Details:</h3>
      <ul style="list-style: none; padding: 0;">
        <li><strong>Plan:</strong> {{PLAN_NAME}}</li>
        <li><strong>Billing Period:</strong> {{BILLING_PERIOD}}</li>
        <li><strong>Price:</strong> {{PRICE}}</li>
        <li><strong>End Date:</strong> {{END_DATE}}</li>
        <li><strong>Days Remaining:</strong> {{DAYS_REMAINING}}</li>
        <li><strong>Status:</strong> {{STATUS}}</li>
      </ul>
    </div>
    
    {{CUSTOM_MESSAGE}}
    
    <p>To ensure uninterrupted service, please renew your subscription before the end date.</p>
    
    <p>If you have any questions or need assistance, please don''t hesitate to contact our support team.</p>
    
    <p>Best regards,<br>
    PayPilot Team</p>
    
    <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
    <p style="font-size: 12px; color: #666;">
      This is an automated reminder. Please do not reply to this email.
    </p>
  </div>',
  'renewal_reminder',
  true,
  true,
  '[
    "PROJECT_NAME",
    "PLAN_NAME", 
    "BILLING_PERIOD",
    "PRICE",
    "START_DATE",
    "END_DATE",
    "DAYS_REMAINING",
    "STATUS",
    "CURRENT_DATE",
    "URGENCY",
    "CUSTOM_MESSAGE"
  ]'::jsonb,
  '{"description": "Default template for subscription renewal reminders", "created_by": "system"}'::jsonb
) ON CONFLICT DO NOTHING;

-- Insert default invoice template
INSERT INTO email_templates (
  name, 
  subject, 
  content, 
  template_type, 
  is_active, 
  is_default,
  variables,
  metadata
) VALUES (
  'Default Subscription Invoice',
  'Invoice {{INVOICE_NUMBER}} - {{PROJECT_NAME}}',
  '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
    <h2 style="color: #333;">Subscription Invoice</h2>
    
    <p>Dear {{PROJECT_NAME}} Team,</p>
    
    <p>Please find your subscription invoice details below:</p>
    
    <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
      <h3 style="margin-top: 0;">Invoice Details:</h3>
      <ul style="list-style: none; padding: 0;">
        <li><strong>Invoice Number:</strong> {{INVOICE_NUMBER}}</li>
        <li><strong>Plan:</strong> {{PLAN_NAME}}</li>
        <li><strong>Amount:</strong> {{AMOUNT}}</li>
        <li><strong>Due Date:</strong> {{DUE_DATE}}</li>
        <li><strong>Billing Period:</strong> {{BILLING_PERIOD_START}} - {{BILLING_PERIOD_END}}</li>
      </ul>
    </div>
    
    {{PAYMENT_LINK}}
    
    <p>Thank you for your business!</p>
    
    <p>Best regards,<br>
    PayPilot Team</p>
  </div>',
  'invoice',
  true,
  true,
  '[
    "PROJECT_NAME",
    "INVOICE_NUMBER",
    "PLAN_NAME",
    "AMOUNT",
    "DUE_DATE",
    "BILLING_PERIOD_START",
    "BILLING_PERIOD_END",
    "PAYMENT_LINK"
  ]'::jsonb,
  '{"description": "Default template for subscription invoices", "created_by": "system"}'::jsonb
) ON CONFLICT DO NOTHING;

-- Insert default suspension notification template
INSERT INTO email_templates (
  name, 
  subject, 
  content, 
  template_type, 
  is_active, 
  is_default,
  variables,
  metadata
) VALUES (
  'Default Subscription Suspension Notice',
  'Subscription Suspended - {{PROJECT_NAME}}',
  '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f8d7da; border: 1px solid #f5c6cb; color: #721c24; padding: 15px; border-radius: 5px; margin-bottom: 20px;">
      <strong>⚠️ SUBSCRIPTION SUSPENDED</strong>
    </div>
    
    <h2 style="color: #333;">Subscription Suspension Notice</h2>
    
    <p>Dear {{PROJECT_NAME}} Team,</p>
    
    <p>Your PayPilot subscription has been suspended due to {{SUSPENSION_REASON}}.</p>
    
    <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
      <h3 style="margin-top: 0;">Subscription Details:</h3>
      <ul style="list-style: none; padding: 0;">
        <li><strong>Plan:</strong> {{PLAN_NAME}}</li>
        <li><strong>Suspension Date:</strong> {{SUSPENSION_DATE}}</li>
        <li><strong>Reason:</strong> {{SUSPENSION_REASON}}</li>
      </ul>
    </div>
    
    <p>To reactivate your subscription, please contact our support team or update your payment information.</p>
    
    {{REACTIVATION_LINK}}
    
    <p>Best regards,<br>
    PayPilot Team</p>
  </div>',
  'suspension',
  true,
  true,
  '[
    "PROJECT_NAME",
    "PLAN_NAME",
    "SUSPENSION_DATE",
    "SUSPENSION_REASON",
    "REACTIVATION_LINK"
  ]'::jsonb,
  '{"description": "Default template for subscription suspension notifications", "created_by": "system"}'::jsonb
) ON CONFLICT DO NOTHING;

-- Add comments for documentation
COMMENT ON TABLE email_templates IS 'Email templates for subscription management communications';
COMMENT ON COLUMN email_templates.variables IS 'JSON array of available template variables for replacement';
COMMENT ON COLUMN email_templates.metadata IS 'Additional template metadata and configuration';

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_email_templates_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
CREATE TRIGGER trigger_email_templates_updated_at
  BEFORE UPDATE ON email_templates
  FOR EACH ROW
  EXECUTE FUNCTION update_email_templates_updated_at();
