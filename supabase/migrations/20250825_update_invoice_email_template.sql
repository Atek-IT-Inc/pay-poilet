-- Update invoice email template to new professional format
-- This migration updates the existing invoice email template with a more professional and courteous tone

-- Update the invoice_email_template setting for all projects
UPDATE settings 
SET 
  value = 'Hello Team,

I hope this email finds you well. I wanted to kindly follow up regarding the {{Period}} invoice for {{ConsultantName}}, which had a due date that has now passed. As the payment is still pending, I would greatly appreciate it if you could process this at your earliest convenience.

If there are any issues or if further details are required to facilitate the payment, please don''t hesitate to let us know.

📄 INVOICE PDF DOWNLOAD:
• Invoice PDF will be available for download

Note: The invoice PDF will be included when the email is sent.

Thank you for your understanding and support. I truly appreciate your attention to this.

Best regards,

Accounts | Atek IT Inc
M: +1 704.666.1681
Email: Accounts@atekit.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.',
  updated_at = NOW()
WHERE key = 'invoice_email_template';

-- Note: project_settings table does not exist in current schema, only updating settings table

-- Insert the new template if it doesn't exist in any project
INSERT INTO settings (project_id, key, value, description, created_at, updated_at)
SELECT 
  p.id as project_id,
  'invoice_email_template',
  'Hello Team,

I hope this email finds you well. I wanted to kindly follow up regarding the {{Period}} invoice for {{ConsultantName}}, which had a due date that has now passed. As the payment is still pending, I would greatly appreciate it if you could process this at your earliest convenience.

If there are any issues or if further details are required to facilitate the payment, please don''t hesitate to let us know.

📄 INVOICE PDF DOWNLOAD:
• Invoice PDF will be available for download

Note: The invoice PDF will be included when the email is sent.

Thank you for your understanding and support. I truly appreciate your attention to this.

Best regards,

Accounts | Atek IT Inc
M: +1 704.666.1681
Email: Accounts@atekit.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.',
  'Professional invoice email template',
  NOW(),
  NOW()
FROM projects p
WHERE NOT EXISTS (
  SELECT 1 FROM settings s 
  WHERE s.project_id = p.id 
    AND s.key = 'invoice_email_template'
);
