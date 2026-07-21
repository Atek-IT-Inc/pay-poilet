-- Update all email templates to new professional format
-- Run this SQL in Supabase SQL Editor

-- 1. Update Invoice Template
UPDATE email_templates
SET 
  subject = 'Invoice for {{ConsultantName}} - {{Period}}',
  content = '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; line-height: 1.6;">
    <p>Hello Team,</p>
    
    <p>I hope this email finds you well. I wanted to kindly follow up regarding the <strong>{{Period}}</strong> invoice for <strong>{{ConsultantName}}</strong>, which had a due date that has now passed. As the payment is still pending, I would greatly appreciate it if you could process this at your earliest convenience.</p>
    
    <p>If there are any issues or if further details are required to facilitate the payment, please don''t hesitate to let us know.</p>
    
    <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
      <p style="margin: 0; font-weight: bold;">📄 INVOICE PDF DOWNLOAD:</p>
      <p style="margin: 5px 0 0 0;">• Invoice PDF will be available for download</p>
      <p style="margin: 10px 0 0 0; font-size: 12px; color: #6b7280;"><em>Note: The invoice PDF will be included when the email is sent.</em></p>
    </div>
    
    <p>Thank you for your understanding and support. I truly appreciate your attention to this.</p>
    
    <p style="margin-top: 30px;">Best regards,</p>
    
    <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
      <p style="margin: 5px 0; font-weight: bold;">Accounts | Atek IT Inc</p>
      <p style="margin: 5px 0;">M: +1 704.666.1681</p>
      <p style="margin: 5px 0;">Email: <a href="mailto:Accounts@atekit.com">Accounts@atekit.com</a></p>
      <p style="margin: 5px 0;">Website: <a href="http://www.ATEKIT.com">www.ATEKIT.com</a></p>
      <p style="margin: 5px 0;">Address: 7460 Warren Pkwy, Suite 100-148, Frisco, TX 75034</p>
    </div>
  </div>',
  updated_at = NOW()
WHERE template_type = 'invoice';

-- 2. Update Renewal Reminder Template
UPDATE email_templates
SET 
  subject = 'Payment Reminder - {{ConsultantName}} - {{Period}}',
  content = '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; line-height: 1.6;">
    <div style="background-color: #3b82f6; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center;">
      <h2 style="margin: 0;">📋 PAYMENT REMINDER</h2>
    </div>
    
    <div style="padding: 20px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
      <p>Dear Team,</p>
      
      <p>This is a friendly reminder about the following invoice:</p>
      
      <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #1f2937;">Invoice Details</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Invoice Number:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{InvoiceNumber}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Consultant:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{ConsultantName}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Service Period:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{Period}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Amount Due:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{InvoiceAmount}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Due Date:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{DueDate}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Payment Terms:</td>
            <td style="padding: 8px 0; font-weight: bold;">Net 30</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Status:</td>
            <td style="padding: 8px 0; font-weight: bold; color: #f59e0b;">{{DaysRemaining}} days remaining</td>
          </tr>
        </table>
      </div>
      
      <div style="background-color: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0;">
        <p style="margin: 0; font-weight: bold; color: #92400e;">⚠️ Action Required:</p>
        <p style="margin: 5px 0 0 0; color: #92400e;">Please ensure payment is processed by the due date.</p>
      </div>
      
      <p>If payment has already been processed, please disregard this notice and send us confirmation.</p>
      
      <p>If you have any questions or need additional information, please don''t hesitate to contact us.</p>
      
      <p style="margin-top: 30px;">Best regards,</p>
      
      <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
        <p style="margin: 5px 0; font-weight: bold;">ATEK IT Inc.</p>
        <p style="margin: 5px 0;">Email: <a href="mailto:tech.atekdev@gmail.com">tech.atekdev@gmail.com</a></p>
      </div>
    </div>
  </div>',
  updated_at = NOW()
WHERE template_type = 'renewal_reminder';

-- 3. Update Overdue Template
UPDATE email_templates
SET 
  subject = 'URGENT: Overdue Invoice - {{ConsultantName}} - {{Period}}',
  content = '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; line-height: 1.6;">
    <div style="background-color: #dc2626; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center;">
      <h2 style="margin: 0;">⚠️ URGENT: OVERDUE PAYMENT</h2>
    </div>
    
    <div style="padding: 20px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
      <p>Dear Team,</p>
      
      <p>This is an urgent notice regarding an overdue invoice that requires immediate attention.</p>
      
      <div style="background-color: #fef2f2; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #dc2626;">
        <h3 style="margin-top: 0; color: #991b1b;">Overdue Invoice Details</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Invoice Number:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{InvoiceNumber}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Consultant:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{ConsultantName}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Service Period:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{Period}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Amount Due:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{InvoiceAmount}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Original Due Date:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{DueDate}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Days Overdue:</td>
            <td style="padding: 8px 0; font-weight: bold; color: #dc2626;">{{DaysOverdue}} days</td>
          </tr>
        </table>
      </div>
      
      <div style="background-color: #fee2e2; border-left: 4px solid #dc2626; padding: 15px; margin: 20px 0;">
        <p style="margin: 0; font-weight: bold; color: #991b1b;">🚨 IMMEDIATE ACTION REQUIRED:</p>
        <p style="margin: 5px 0 0 0; color: #991b1b;">This invoice is now overdue. Please process payment immediately to avoid any service interruptions.</p>
      </div>
      
      <p>If payment has already been processed, please send us confirmation immediately.</p>
      
      <p>If there are any issues preventing payment, please contact us urgently to discuss.</p>
      
      <p style="margin-top: 30px;">Best regards,</p>
      
      <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
        <p style="margin: 5px 0; font-weight: bold;">Accounts | Atek IT Inc</p>
        <p style="margin: 5px 0;">M: +1 704.666.1681</p>
        <p style="margin: 5px 0;">Email: <a href="mailto:Accounts@atekit.com">Accounts@atekit.com</a></p>
        <p style="margin: 5px 0;">Website: <a href="http://www.ATEKIT.com">www.ATEKIT.com</a></p>
        <p style="margin: 5px 0;">Address: 7460 Warren Pkwy, Suite 100-148, Frisco, TX 75034</p>
      </div>
    </div>
  </div>',
  updated_at = NOW()
WHERE template_type = 'overdue';

-- 4. Update Welcome Template
UPDATE email_templates
SET 
  subject = 'Welcome to ATEK IT Inc - {{ProjectName}}',
  content = '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; line-height: 1.6;">
    <div style="background-color: #10b981; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center;">
      <h2 style="margin: 0;">🎉 Welcome to ATEK IT Inc!</h2>
    </div>
    
    <div style="padding: 20px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
      <p>Dear {{ProjectName}} Team,</p>
      
      <p>Welcome! We''re excited to have you on board.</p>
      
      <p>Your account has been successfully set up and you can now start using our services.</p>
      
      <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #166534;">Your Subscription Details</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Plan:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{PlanName}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Start Date:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{StartDate}}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Billing Period:</td>
            <td style="padding: 8px 0; font-weight: bold;">{{BillingPeriod}}</td>
          </tr>
        </table>
      </div>
      
      <p>If you have any questions or need assistance, please don''t hesitate to contact us.</p>
      
      <p style="margin-top: 30px;">Best regards,</p>
      
      <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
        <p style="margin: 5px 0; font-weight: bold;">ATEK IT Inc.</p>
        <p style="margin: 5px 0;">Email: <a href="mailto:tech.atekdev@gmail.com">tech.atekdev@gmail.com</a></p>
      </div>
    </div>
  </div>',
  updated_at = NOW()
WHERE template_type = 'welcome';

-- Verify updates
SELECT 
  template_type,
  name,
  subject,
  LENGTH(content) as content_length,
  updated_at
FROM email_templates
ORDER BY template_type;

