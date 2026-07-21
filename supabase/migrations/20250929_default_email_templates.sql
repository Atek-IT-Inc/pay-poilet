-- Insert default email templates for subscription management
-- These templates provide professional, ready-to-use email content with variable substitution

-- Clear any existing default templates to avoid duplicates
DELETE FROM email_templates WHERE name LIKE 'Default %';

-- 1. Renewal Reminder Template
INSERT INTO email_templates (name, subject, content, template_type, is_active) VALUES (
  'Default Renewal Reminder',
  'Subscription Renewal Reminder - {{PROJECT_NAME}}',
  '<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Subscription Renewal Reminder</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
        <h2 style="color: #2563eb; margin-top: 0;">Subscription Renewal Reminder</h2>
        <p style="margin-bottom: 0; color: #6b7280;">PayPilot Subscription Management</p>
    </div>
    
    <p>Dear {{PROJECT_NAME}} Team,</p>
    
    <p>This is a friendly reminder that your <strong>{{PLAN_NAME}}</strong> subscription is approaching its renewal date.</p>
    
    <div style="background-color: #fef3c7; border-left: 4px solid #f59e0b; padding: 16px; margin: 20px 0; border-radius: 4px;">
        <h3 style="margin-top: 0; color: #92400e;">Subscription Details</h3>
        <ul style="margin-bottom: 0;">
            <li><strong>Project:</strong> {{PROJECT_NAME}}</li>
            <li><strong>Plan:</strong> {{PLAN_NAME}} ({{BILLING_PERIOD}})</li>
            <li><strong>Current Status:</strong> {{STATUS}}</li>
            <li><strong>End Date:</strong> {{END_DATE}}</li>
            <li><strong>Days Remaining:</strong> {{DAYS_REMAINING}} days</li>
        </ul>
    </div>
    
    <p>To ensure uninterrupted service, please renew your subscription before the end date. If you have any questions or need assistance with the renewal process, please don''t hesitate to contact our support team.</p>
    
    <div style="background-color: #e0f2fe; padding: 16px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; color: #0277bd;"><strong>Need Help?</strong> Contact our support team for assistance with your subscription renewal.</p>
    </div>
    
    <p>Thank you for choosing PayPilot!</p>
    
    <p>Best regards,<br>
    The PayPilot Team</p>
    
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
    <p style="font-size: 12px; color: #6b7280; text-align: center;">
        This email was sent on {{CURRENT_DATE}} regarding your PayPilot subscription.
    </p>
</body>
</html>',
  'renewal_reminder',
  true
);

-- 2. Invoice Template
INSERT INTO email_templates (name, subject, content, template_type, is_active) VALUES (
  'Default Invoice',
  'Invoice {{INVOICE_NUMBER}} - {{PROJECT_NAME}}',
  '<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Invoice</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
        <h2 style="color: #2563eb; margin-top: 0;">Invoice {{INVOICE_NUMBER}}</h2>
        <p style="margin-bottom: 0; color: #6b7280;">PayPilot Subscription Services</p>
    </div>
    
    <p>Dear {{PROJECT_NAME}} Team,</p>
    
    <p>Thank you for your continued subscription to PayPilot. Please find your invoice details below:</p>
    
    <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #374151;">Invoice Details</h3>
        <table style="width: 100%; border-collapse: collapse;">
            <tr>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db;"><strong>Invoice Number:</strong></td>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db;">{{INVOICE_NUMBER}}</td>
            </tr>
            <tr>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db;"><strong>Project:</strong></td>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db;">{{PROJECT_NAME}}</td>
            </tr>
            <tr>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db;"><strong>Plan:</strong></td>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db;">{{PLAN_NAME}}</td>
            </tr>
            <tr>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db;"><strong>Billing Period:</strong></td>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db;">{{BILLING_PERIOD}}</td>
            </tr>
            <tr>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db;"><strong>Amount:</strong></td>
                <td style="padding: 8px 0; border-bottom: 1px solid #d1d5db; font-weight: bold;">${{AMOUNT}}</td>
            </tr>
            <tr>
                <td style="padding: 8px 0;"><strong>Due Date:</strong></td>
                <td style="padding: 8px 0; color: #dc2626;">{{DUE_DATE}}</td>
            </tr>
        </table>
    </div>
    
    <p>Please process payment by the due date to avoid any service interruptions. If you have any questions about this invoice, please contact our billing department.</p>
    
    <div style="background-color: #dcfce7; border-left: 4px solid #16a34a; padding: 16px; margin: 20px 0; border-radius: 4px;">
        <p style="margin: 0; color: #15803d;"><strong>Payment Instructions:</strong> Please reference invoice number {{INVOICE_NUMBER}} when making payment.</p>
    </div>
    
    <p>Thank you for your business!</p>
    
    <p>Best regards,<br>
    PayPilot Billing Team</p>
    
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
    <p style="font-size: 12px; color: #6b7280; text-align: center;">
        Invoice generated on {{CURRENT_DATE}}
    </p>
</body>
</html>',
  'invoice',
  true
);

-- 3. Suspension Notice Template
INSERT INTO email_templates (name, subject, content, template_type, is_active) VALUES (
  'Default Suspension Notice',
  'Service Suspension Notice - {{PROJECT_NAME}}',
  '<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Service Suspension Notice</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #fef2f2; padding: 20px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #dc2626;">
        <h2 style="color: #dc2626; margin-top: 0;">Service Suspension Notice</h2>
        <p style="margin-bottom: 0; color: #991b1b;">Important: Action Required</p>
    </div>
    
    <p>Dear {{PROJECT_NAME}} Team,</p>
    
    <p>We regret to inform you that your PayPilot subscription services have been suspended due to an overdue payment or expired subscription.</p>
    
    <div style="background-color: #fef2f2; border: 1px solid #fecaca; padding: 16px; margin: 20px 0; border-radius: 8px;">
        <h3 style="margin-top: 0; color: #dc2626;">Suspension Details</h3>
        <ul style="margin-bottom: 0;">
            <li><strong>Project:</strong> {{PROJECT_NAME}}</li>
            <li><strong>Plan:</strong> {{PLAN_NAME}}</li>
            <li><strong>Status:</strong> {{STATUS}}</li>
            <li><strong>Suspension Date:</strong> {{CURRENT_DATE}}</li>
            <li><strong>Days Overdue:</strong> {{DAYS_REMAINING}} days</li>
        </ul>
    </div>
    
    <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 16px; margin: 20px 0; border-radius: 4px;">
        <h3 style="margin-top: 0; color: #92400e;">What This Means</h3>
        <ul style="margin-bottom: 0; color: #92400e;">
            <li>Your project access has been temporarily suspended</li>
            <li>Data remains secure and will not be deleted</li>
            <li>Service can be restored immediately upon payment</li>
        </ul>
    </div>
    
    <p><strong>To restore your service:</strong></p>
    <ol>
        <li>Process the outstanding payment for your subscription</li>
        <li>Contact our support team to confirm payment</li>
        <li>Your service will be restored within 24 hours</li>
    </ol>
    
    <p>If you believe this suspension is in error or need assistance with payment, please contact our support team immediately.</p>
    
    <div style="background-color: #e0f2fe; padding: 16px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; color: #0277bd;"><strong>Need Help?</strong> Contact our support team immediately to resolve this issue and restore your service.</p>
    </div>
    
    <p>We value your business and look forward to restoring your service soon.</p>
    
    <p>Best regards,<br>
    PayPilot Support Team</p>
    
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
    <p style="font-size: 12px; color: #6b7280; text-align: center;">
        This notice was sent on {{CURRENT_DATE}}
    </p>
</body>
</html>',
  'suspension',
  true
);

-- 4. Welcome Template
INSERT INTO email_templates (name, subject, content, template_type, is_active) VALUES (
  'Default Welcome',
  'Welcome to PayPilot - {{PROJECT_NAME}}',
  '<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Welcome to PayPilot</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f0f9ff; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
        <h2 style="color: #2563eb; margin-top: 0;">Welcome to PayPilot! 🎉</h2>
        <p style="margin-bottom: 0; color: #1e40af;">Your subscription is now active</p>
    </div>
    
    <p>Dear {{PROJECT_NAME}} Team,</p>
    
    <p>Welcome to PayPilot! We''re excited to have you on board. Your subscription has been successfully activated and you can now access all the features of your {{PLAN_NAME}} plan.</p>
    
    <div style="background-color: #f0fdf4; border-left: 4px solid #16a34a; padding: 16px; margin: 20px 0; border-radius: 4px;">
        <h3 style="margin-top: 0; color: #15803d;">Your Subscription Details</h3>
        <ul style="margin-bottom: 0;">
            <li><strong>Project:</strong> {{PROJECT_NAME}}</li>
            <li><strong>Plan:</strong> {{PLAN_NAME}}</li>
            <li><strong>Billing Period:</strong> {{BILLING_PERIOD}}</li>
            <li><strong>Start Date:</strong> {{START_DATE}}</li>
            <li><strong>Next Renewal:</strong> {{END_DATE}}</li>
            <li><strong>Status:</strong> {{STATUS}}</li>
        </ul>
    </div>
    
    <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #374151;">Getting Started</h3>
        <ul style="margin-bottom: 0;">
            <li>Access your dashboard to explore all features</li>
            <li>Set up your team members and permissions</li>
            <li>Configure your project settings</li>
            <li>Explore our documentation and tutorials</li>
        </ul>
    </div>
    
    <p>If you have any questions or need assistance getting started, our support team is here to help. We''re committed to ensuring you get the most out of your PayPilot experience.</p>
    
    <div style="background-color: #e0f2fe; padding: 16px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; color: #0277bd;"><strong>Need Help?</strong> Our support team is available to help you get started and answer any questions.</p>
    </div>
    
    <p>Thank you for choosing PayPilot. We look forward to supporting your success!</p>
    
    <p>Best regards,<br>
    The PayPilot Team</p>
    
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
    <p style="font-size: 12px; color: #6b7280; text-align: center;">
        Welcome email sent on {{CURRENT_DATE}}
    </p>
</body>
</html>',
  'welcome',
  true
);

-- 5. Overdue Payment Template
INSERT INTO email_templates (name, subject, content, template_type, is_active) VALUES (
  'Default Overdue Notice',
  'Overdue Payment Notice - {{PROJECT_NAME}}',
  '<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Overdue Payment Notice</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #fef2f2; padding: 20px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #dc2626;">
        <h2 style="color: #dc2626; margin-top: 0;">Overdue Payment Notice</h2>
        <p style="margin-bottom: 0; color: #991b1b;">Immediate Action Required</p>
    </div>
    
    <p>Dear {{PROJECT_NAME}} Team,</p>
    
    <p>This is an urgent notice that your PayPilot subscription payment is now <strong>{{DAYS_REMAINING}} days overdue</strong>. To avoid service interruption, please process your payment immediately.</p>
    
    <div style="background-color: #fef2f2; border: 1px solid #fecaca; padding: 16px; margin: 20px 0; border-radius: 8px;">
        <h3 style="margin-top: 0; color: #dc2626;">Overdue Account Details</h3>
        <ul style="margin-bottom: 0;">
            <li><strong>Project:</strong> {{PROJECT_NAME}}</li>
            <li><strong>Plan:</strong> {{PLAN_NAME}}</li>
            <li><strong>Amount Due:</strong> ${{AMOUNT}}</li>
            <li><strong>Original Due Date:</strong> {{DUE_DATE}}</li>
            <li><strong>Days Overdue:</strong> {{DAYS_REMAINING}} days</li>
            <li><strong>Current Status:</strong> {{STATUS}}</li>
        </ul>
    </div>
    
    <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 16px; margin: 20px 0; border-radius: 4px;">
        <h3 style="margin-top: 0; color: #92400e;">Important Notice</h3>
        <p style="margin-bottom: 0; color: #92400e;">If payment is not received within the next 48 hours, your service may be suspended to prevent further charges. Your data will remain secure during any suspension period.</p>
    </div>
    
    <p><strong>To resolve this immediately:</strong></p>
    <ol>
        <li>Process payment for the outstanding amount</li>
        <li>Contact our billing team to confirm payment</li>
        <li>Ensure your account information is up to date</li>
    </ol>
    
    <p>If you have already made payment, please contact our billing department immediately with your payment confirmation details.</p>
    
    <div style="background-color: #e0f2fe; padding: 16px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; color: #0277bd;"><strong>Need Help?</strong> Contact our billing team immediately to resolve this overdue payment and avoid service interruption.</p>
    </div>
    
    <p>We value your business and want to resolve this matter quickly.</p>
    
    <p>Best regards,<br>
    PayPilot Billing Team</p>
    
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
    <p style="font-size: 12px; color: #6b7280; text-align: center;">
        Overdue notice sent on {{CURRENT_DATE}}
    </p>
</body>
</html>',
  'overdue',
  true
);

-- 6. Reactivation Template
INSERT INTO email_templates (name, subject, content, template_type, is_active) VALUES (
  'Default Reactivation',
  'Service Reactivated - Welcome Back {{PROJECT_NAME}}',
  '<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Service Reactivated</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #16a34a;">
        <h2 style="color: #16a34a; margin-top: 0;">Welcome Back! 🎉</h2>
        <p style="margin-bottom: 0; color: #15803d;">Your service has been reactivated</p>
    </div>
    
    <p>Dear {{PROJECT_NAME}} Team,</p>
    
    <p>Great news! Your PayPilot subscription has been successfully reactivated. Thank you for resolving the payment issue. You now have full access to all features of your {{PLAN_NAME}} plan.</p>
    
    <div style="background-color: #f0fdf4; border-left: 4px solid #16a34a; padding: 16px; margin: 20px 0; border-radius: 4px;">
        <h3 style="margin-top: 0; color: #15803d;">Reactivated Subscription Details</h3>
        <ul style="margin-bottom: 0;">
            <li><strong>Project:</strong> {{PROJECT_NAME}}</li>
            <li><strong>Plan:</strong> {{PLAN_NAME}}</li>
            <li><strong>Status:</strong> {{STATUS}}</li>
            <li><strong>Reactivation Date:</strong> {{CURRENT_DATE}}</li>
            <li><strong>Next Renewal:</strong> {{END_DATE}}</li>
        </ul>
    </div>
    
    <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #374151;">What''s Restored</h3>
        <ul style="margin-bottom: 0;">
            <li>✅ Full access to your dashboard and features</li>
            <li>✅ All your data and settings preserved</li>
            <li>✅ Team member access restored</li>
            <li>✅ All integrations and configurations active</li>
        </ul>
    </div>
    
    <p>Your account is now fully operational and all services have been restored. If you experience any issues or have questions about your reactivated service, please don''t hesitate to contact our support team.</p>
    
    <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 16px; margin: 20px 0; border-radius: 4px;">
        <p style="margin-bottom: 8px; color: #92400e;"><strong>Reminder:</strong> To avoid future service interruptions:</p>
        <ul style="margin-bottom: 0; color: #92400e;">
            <li>Keep your payment information up to date</li>
            <li>Monitor renewal dates and payment notifications</li>
            <li>Contact us if you have any billing questions</li>
        </ul>
    </div>
    
    <p>Thank you for your continued trust in PayPilot. We''re here to support your success!</p>
    
    <div style="background-color: #e0f2fe; padding: 16px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; color: #0277bd;"><strong>Need Help?</strong> Our support team is available to assist you with any questions about your reactivated service.</p>
    </div>
    
    <p>Welcome back!</p>
    
    <p>Best regards,<br>
    The PayPilot Team</p>
    
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
    <p style="font-size: 12px; color: #6b7280; text-align: center;">
        Reactivation confirmation sent on {{CURRENT_DATE}}
    </p>
</body>
</html>',
  'reactivation',
  true
);

-- Add comment
COMMENT ON TABLE email_templates IS 'Email templates for subscription management with default templates for all communication types';
