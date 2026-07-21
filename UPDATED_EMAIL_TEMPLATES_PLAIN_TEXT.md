# ✅ Updated Email Templates - Plain Text Format

All email templates have been updated to use the new plain text format with Paypilot branding.

---

## 📋 Template 1: Invoice Template

**Template Type:** `invoice`

**Subject:** `Invoice for {{ConsultantName}} - {{Period}}`

**Content:**
```
Hello Team,

I hope this email finds you well. I wanted to kindly follow up regarding the {{Period}} invoice for {{ConsultantName}}, which had a due date that has now passed. As the payment is still pending, I would greatly appreciate it if you could process this at your earliest convenience.

If there are any issues or if further details are required to facilitate the payment, please don't hesitate to let us know.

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
Suite 100-148, Frisco, TX 75034.
```

**Variables:**
- `{{ConsultantName}}` - Consultant/Project name
- `{{Period}}` - Service period

---

## 📋 Template 2: Renewal Reminder Template

**Template Type:** `renewal_reminder`

**Subject:** `Payment Reminder - {{ConsultantName}} - {{Period}}`

**Content:**
```
📋 PAYMENT REMINDER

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

If you have any questions or need additional information, please don't hesitate to contact us.

Best regards,

Accounts | Paypilot
M: +1 704.666.1681
Email: accounts@paypilot.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.
```

**Variables:**
- `{{InvoiceNumber}}` - Invoice number
- `{{ConsultantName}}` - Consultant/Project name
- `{{Period}}` - Service period
- `{{InvoiceAmount}}` - Amount due
- `{{DueDate}}` - Payment due date
- `{{DaysRemaining}}` - Days until due date

---

## 🚨 Template 3: Overdue Template

**Template Type:** `overdue`

**Subject:** `URGENT: Overdue Invoice - {{ConsultantName}} - {{Period}}`

**Content:**
```
🚨 URGENT: OVERDUE PAYMENT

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
Suite 100-148, Frisco, TX 75034.
```

**Variables:**
- `{{InvoiceNumber}}` - Invoice number
- `{{ConsultantName}}` - Consultant/Project name
- `{{Period}}` - Service period
- `{{InvoiceAmount}}` - Amount due
- `{{DueDate}}` - Original due date
- `{{DaysOverdue}}` - Days overdue

---

## 🎉 Template 4: Welcome Template

**Template Type:** `welcome`

**Subject:** `Welcome to Paypilot - {{ConsultantName}}`

**Content:**
```
🎉 Welcome to Paypilot!

Dear {{ConsultantName}} Team,

Welcome! We're excited to have you on board.

Your account has been successfully set up and you can now start using our services.

Your Subscription Details
Plan: {{PlanName}}
Start Date: {{StartDate}}
Billing Period: {{BillingPeriod}}

If you have any questions or need assistance, please don't hesitate to contact us.

Best regards,

Accounts | Paypilot
M: +1 704.666.1681
Email: accounts@paypilot.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.
```

**Variables:**
- `{{ConsultantName}}` - Consultant/Project name
- `{{PlanName}}` - Subscription plan name
- `{{StartDate}}` - Subscription start date
- `{{BillingPeriod}}` - Billing period (monthly/quarterly/yearly)

---

## ⚠️ Template 5: Suspension Template

**Template Type:** `suspension`

**Subject:** `Account Suspension Notice - {{ConsultantName}}`

**Content:**
```
⚠️ Account Suspension Notice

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
Suite 100-148, Frisco, TX 75034.
```

**Variables:**
- `{{ConsultantName}}` - Consultant/Project name
- `{{Reason}}` - Suspension reason
- `{{PlanName}}` - Subscription plan name
- `{{CurrentDate}}` - Current date

---

## ✅ Template 6: Reactivation Template

**Template Type:** `reactivation`

**Subject:** `Account Reactivated - {{ConsultantName}}`

**Content:**
```
✅ Account Reactivated

Dear {{ConsultantName}} Team,

Great news! Your account has been successfully reactivated.

Account Details
Consultant: {{ConsultantName}}
Plan: {{PlanName}}
Reactivation Date: {{CurrentDate}}

You can now resume using our services.

If you have any questions, please don't hesitate to contact us.

Best regards,

Accounts | Paypilot
M: +1 704.666.1681
Email: accounts@paypilot.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.
```

**Variables:**
- `{{ConsultantName}}` - Consultant/Project name
- `{{PlanName}}` - Subscription plan name
- `{{CurrentDate}}` - Current date

---

## 📝 Key Changes Made

### 1. **Removed HTML Formatting**
- ✅ All templates now use plain text format
- ✅ No HTML tags or styling
- ✅ Easy to read and edit

### 2. **Updated Branding**
- ✅ Changed from "ATEK IT Inc" to "Paypilot"
- ✅ Updated contact information
- ✅ Consistent signature across all templates

### 3. **Updated Variable Names**
- ✅ Changed `{{ProjectName}}` to `{{ConsultantName}}` (primary)
- ✅ Added `{{InvoiceAmount}}` (in addition to `{{Amount}}`)
- ✅ Added `{{DaysOverdue}}` for overdue template
- ✅ Maintained backward compatibility with old variable names

### 4. **Added Visual Indicators**
- ✅ 📋 for payment reminders
- ✅ 🚨 for urgent/overdue notices
- ✅ 🎉 for welcome messages
- ✅ ⚠️ for suspension notices
- ✅ ✅ for reactivation confirmations
- ✅ 📄 for invoice PDF download

### 5. **Improved Structure**
- ✅ Clear section headers (e.g., "Invoice Details", "Account Details")
- ✅ Consistent formatting across all templates
- ✅ Professional yet friendly tone

---

## 🚀 How to Apply These Templates

### Step 1: Run SQL Script
```bash
# Go to Supabase Dashboard → SQL Editor
# Copy content from CONVERT_TEMPLATES_TO_PLAIN_TEXT.sql
# Run the script
# Expected: "6 rows updated"
```

### Step 2: Verify Templates
```bash
# Navigate to SuperAdmin → Email Templates
# Check each template to verify plain text format
# Verify Paypilot branding is present
```

### Step 3: Test Email Sending
```bash
# Test Invoice Email:
# - SuperAdmin → Invoicing → Select project → Generate invoice → Send email

# Test Renewal Reminder:
# - SuperAdmin → Subscriptions → Click Mail icon → Send email
```

---

## ✅ All Templates Updated!

All 6 email templates have been updated to use the new plain text format with Paypilot branding and consistent contact information.

