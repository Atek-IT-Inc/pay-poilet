-- Convert all email templates from HTML to plain text format
-- Run this SQL in Supabase SQL Editor

-- 1. Update Renewal Reminder Template to Plain Text
UPDATE email_templates
SET
  subject = 'Payment Reminder - {{ConsultantName}} - {{Period}}',
  content = '📋 PAYMENT REMINDER

Dear Team,

This is a friendly reminder about the following invoice:

Invoice Details
Invoice Number: {{InvoiceNumber}}
Consultant: {{ConsultantName}}
Service Period: {{Period}}
Amount Due: {{InvoiceAmount}}
Due Date: {{DueDate}}
Payment Terms: Net 30
Status: {{DaysRemaining}} days remaining

⚠️ Action Required: Please ensure payment is processed by the due date.

If payment has already been processed, please disregard this notice and send us confirmation.

If you have any questions or need additional information, please don''t hesitate to contact us.

Best regards,

Accounts | Paypilot
M: +1 704.666.1681
Email: accounts@paypilot.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.',
  updated_at = NOW()
WHERE template_type = 'renewal_reminder';

-- 2. Update Invoice Template to Plain Text
UPDATE email_templates
SET
  subject = 'Invoice for {{ConsultantName}} - {{Period}}',
  content = 'Hello Team,

I hope this email finds you well. I wanted to kindly follow up regarding the {{Period}} invoice for {{ConsultantName}}, which had a due date that has now passed. As the payment is still pending, I would greatly appreciate it if you could process this at your earliest convenience.

If there are any issues or if further details are required to facilitate the payment, please don''t hesitate to let us know.

📄 INVOICE PDF DOWNLOAD:
• Invoice PDF will be available for download

Note: The invoice PDF will be included when the email is sent.

Thank you for your understanding and support. I truly appreciate your attention to this.

Best regards,

Accounts | Paypilot
M: +1 704.666.1681
Email: accounts@paypilot.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.',
  updated_at = NOW()
WHERE template_type = 'invoice';

-- 3. Update Overdue Template to Plain Text
UPDATE email_templates
SET
  subject = 'URGENT: Overdue Invoice - {{ConsultantName}} - {{Period}}',
  content = '🚨 URGENT: OVERDUE PAYMENT

Dear Team,

This is an urgent notice regarding an overdue invoice that requires immediate attention.

Overdue Invoice Details
Invoice Number: {{InvoiceNumber}}
Consultant: {{ConsultantName}}
Service Period: {{Period}}
Amount Due: {{InvoiceAmount}}
Original Due Date: {{DueDate}}
Days Overdue: {{DaysOverdue}} days

🚨 IMMEDIATE ACTION REQUIRED:
This invoice is now overdue. Please process payment immediately to avoid any service interruptions.

If payment has already been processed, please send us confirmation immediately.

If there are any issues preventing payment, please contact us urgently to discuss.

Best regards,

Accounts | Paypilot
M: +1 704.666.1681
Email: accounts@paypilot.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.',
  updated_at = NOW()
WHERE template_type = 'overdue';

-- 4. Update Welcome Template to Plain Text
UPDATE email_templates
SET
  subject = 'Welcome to Paypilot - {{ConsultantName}}',
  content = '🎉 Welcome to Paypilot!

Dear {{ConsultantName}} Team,

Welcome! We''re excited to have you on board.

Your account has been successfully set up and you can now start using our services.

Your Subscription Details
Plan: {{PlanName}}
Start Date: {{StartDate}}
Billing Period: {{BillingPeriod}}

If you have any questions or need assistance, please don''t hesitate to contact us.

Best regards,

Accounts | Paypilot
M: +1 704.666.1681
Email: accounts@paypilot.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.',
  updated_at = NOW()
WHERE template_type = 'welcome';

-- 5. Update Suspension Template to Plain Text (if exists)
UPDATE email_templates
SET
  subject = 'Account Suspension Notice - {{ConsultantName}}',
  content = '⚠️ Account Suspension Notice

Dear {{ConsultantName}} Team,

This is to inform you that your account has been suspended due to {{Reason}}.

Account Details
Consultant: {{ConsultantName}}
Plan: {{PlanName}}
Suspension Date: {{CurrentDate}}

To reactivate your account, please contact us immediately.

Best regards,

Accounts | Paypilot
M: +1 704.666.1681
Email: accounts@paypilot.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.',
  updated_at = NOW()
WHERE template_type = 'suspension';

-- 6. Update Reactivation Template to Plain Text (if exists)
UPDATE email_templates
SET
  subject = 'Account Reactivated - {{ConsultantName}}',
  content = '✅ Account Reactivated

Dear {{ConsultantName}} Team,

Great news! Your account has been successfully reactivated.

Account Details
Consultant: {{ConsultantName}}
Plan: {{PlanName}}
Reactivation Date: {{CurrentDate}}

You can now resume using our services.

If you have any questions, please don''t hesitate to contact us.

Best regards,

Accounts | Paypilot
M: +1 704.666.1681
Email: accounts@paypilot.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.',
  updated_at = NOW()
WHERE template_type = 'reactivation';

-- Verify updates
SELECT 
  template_type,
  name,
  subject,
  LEFT(content, 100) as content_preview,
  LENGTH(content) as content_length,
  updated_at
FROM email_templates
ORDER BY template_type;

