# Invoice Reminder System Deployment Guide

## 🚀 Overview

This guide covers the deployment of 3 automated invoice reminder Edge Functions that send professional reminder emails at different stages of the invoice lifecycle:

1. **10-Day Reminder**: Courtesy reminder when invoice is due in 10 days
2. **1-Day Reminder**: Urgent reminder when invoice is due tomorrow  
3. **Overdue Reminder**: Daily reminders for overdue invoices with escalating urgency

## 📋 Prerequisites

- Supabase project with Edge Functions enabled
- Gmail SMTP credentials configured
- Database migration applied for reminder tracking columns

## 🗄️ Database Setup

### Step 1: Apply Database Migration

First, apply the database migration to add reminder tracking columns:

```sql
-- Execute this in Supabase SQL Editor
-- File: supabase/migrations/20250713_add_invoice_reminder_columns.sql

ALTER TABLE invoices 
ADD COLUMN IF NOT EXISTS reminder_10_days_sent BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS reminder_1_day_sent BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS overdue_reminder_last_sent_date DATE;

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_invoices_reminder_10_days ON invoices(reminder_10_days_sent) WHERE reminder_10_days_sent = FALSE;
CREATE INDEX IF NOT EXISTS idx_invoices_reminder_1_day ON invoices(reminder_1_day_sent) WHERE reminder_1_day_sent = FALSE;
CREATE INDEX IF NOT EXISTS idx_invoices_overdue_reminder_date ON invoices(overdue_reminder_last_sent_date);
CREATE INDEX IF NOT EXISTS idx_invoices_reminder_status ON invoices(payment_status, due_date, reminder_10_days_sent, reminder_1_day_sent);
```

### Step 2: Verify Database Schema

Confirm the new columns exist:

```sql
SELECT column_name, data_type, is_nullable, column_default 
FROM information_schema.columns 
WHERE table_name = 'invoices' 
AND column_name LIKE '%reminder%'
ORDER BY column_name;
```

## 🚀 Edge Function Deployment

### Step 1: Deploy All Functions

Deploy each function using the Supabase CLI:

```bash
# Deploy 10-day reminder function
npx supabase functions deploy invoice-reminder-10-days

# Deploy 1-day reminder function  
npx supabase functions deploy invoice-reminder-1-day

# Deploy overdue reminder function
npx supabase functions deploy invoice-reminder-overdue
```

### Step 2: Set Environment Variables

In your Supabase dashboard, go to **Edge Functions** > **Settings** and ensure these environment variables are set:

- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Your service role key (not anon key)
- `EMAIL_APP_PASSWORD`: Gmail app password for SMTP authentication

### Step 3: Test Functions Manually

Test each function to ensure they work correctly:

```bash
# Test 10-day reminder
curl -X POST https://your-project.supabase.co/functions/v1/invoice-reminder-10-days \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"

# Test 1-day reminder
curl -X POST https://your-project.supabase.co/functions/v1/invoice-reminder-1-day \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"

# Test overdue reminder
curl -X POST https://your-project.supabase.co/functions/v1/invoice-reminder-overdue \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"
```

## ⏰ Cron Job Setup

### Option 1: GitHub Actions (Recommended)

Create `.github/workflows/invoice-reminders.yml`:

```yaml
name: Invoice Reminder System
on:
  schedule:
    # Test schedule - every 2 minutes (for initial testing)
    - cron: '*/2 * * * *'
    
    # Production schedule (uncomment when ready):
    # - cron: '0 3 * * *'    # Daily at 9:00 AM IST (3:30 AM UTC)
  
  workflow_dispatch: # Allow manual trigger

jobs:
  send-10-day-reminders:
    runs-on: ubuntu-latest
    steps:
      - name: Send 10-Day Reminders
        run: |
          curl -X POST ${{ secrets.SUPABASE_URL }}/functions/v1/invoice-reminder-10-days \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"

  send-1-day-reminders:
    runs-on: ubuntu-latest
    needs: send-10-day-reminders
    steps:
      - name: Send 1-Day Reminders
        run: |
          curl -X POST ${{ secrets.SUPABASE_URL }}/functions/v1/invoice-reminder-1-day \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"

  send-overdue-reminders:
    runs-on: ubuntu-latest
    needs: send-1-day-reminders
    steps:
      - name: Send Overdue Reminders
        run: |
          curl -X POST ${{ secrets.SUPABASE_URL }}/functions/v1/invoice-reminder-overdue \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"
```

**Required GitHub Secrets:**
- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_ANON_KEY`: Your anon key

### Option 2: External Cron Service

Use services like **cron-job.org** or **EasyCron**:

**For Testing (2-minute intervals):**
- Schedule: `*/2 * * * *`
- URLs to call sequentially:
  1. `https://your-project.supabase.co/functions/v1/invoice-reminder-10-days`
  2. `https://your-project.supabase.co/functions/v1/invoice-reminder-1-day`
  3. `https://your-project.supabase.co/functions/v1/invoice-reminder-overdue`

**For Production (daily at 9:00 AM IST):**
- Schedule: `30 3 * * *` (3:30 AM UTC = 9:00 AM IST)

### Option 3: Supabase pg_cron (If Available)

If your Supabase plan supports pg_cron:

```sql
-- Schedule 10-day reminders
SELECT cron.schedule(
  'invoice-reminder-10-days',
  '*/2 * * * *', -- Test: every 2 minutes
  -- '30 3 * * *', -- Production: daily at 9:00 AM IST
  $$
  SELECT net.http_post(
    url := 'https://your-project.supabase.co/functions/v1/invoice-reminder-10-days',
    headers := '{"Authorization": "Bearer YOUR_ANON_KEY", "Content-Type": "application/json"}'::jsonb
  );
  $$
);

-- Schedule 1-day reminders
SELECT cron.schedule(
  'invoice-reminder-1-day',
  '*/2 * * * *', -- Test: every 2 minutes
  $$
  SELECT net.http_post(
    url := 'https://your-project.supabase.co/functions/v1/invoice-reminder-1-day',
    headers := '{"Authorization": "Bearer YOUR_ANON_KEY", "Content-Type": "application/json"}'::jsonb
  );
  $$
);

-- Schedule overdue reminders
SELECT cron.schedule(
  'invoice-reminder-overdue',
  '*/2 * * * *', -- Test: every 2 minutes
  $$
  SELECT net.http_post(
    url := 'https://your-project.supabase.co/functions/v1/invoice-reminder-overdue',
    headers := '{"Authorization": "Bearer YOUR_ANON_KEY", "Content-Type": "application/json"}'::jsonb
  );
  $$
);
```

## 🧪 Testing Phase

### Initial Testing (2-minute intervals)

1. **Deploy functions** with test cron schedule (every 2 minutes)
2. **Create test invoices** with due dates 10 days, 1 day, and overdue
3. **Monitor function logs** in Supabase dashboard
4. **Verify emails** are sent correctly
5. **Check database updates** for reminder tracking columns

### Test Data Setup

Create test invoices for verification:

```sql
-- Test invoice due in 10 days
INSERT INTO invoices (invoice_number, consultant_id, timesheet_id, invoice_date, period_start, period_end, hours, amount, payment_terms, due_date, payment_status, accountant_status, reminders_sent)
VALUES ('TEST-10DAY-001', 'your-consultant-id', 'your-timesheet-id', CURRENT_DATE, CURRENT_DATE - INTERVAL '7 days', CURRENT_DATE, 40, 5000, 'Net 15', CURRENT_DATE + INTERVAL '10 days', 'Pending', 'Active', 0);

-- Test invoice due in 1 day
INSERT INTO invoices (invoice_number, consultant_id, timesheet_id, invoice_date, period_start, period_end, hours, amount, payment_terms, due_date, payment_status, accountant_status, reminders_sent)
VALUES ('TEST-1DAY-001', 'your-consultant-id', 'your-timesheet-id', CURRENT_DATE, CURRENT_DATE - INTERVAL '7 days', CURRENT_DATE, 40, 5000, 'Net 15', CURRENT_DATE + INTERVAL '1 day', 'Pending', 'Active', 0);

-- Test overdue invoice
INSERT INTO invoices (invoice_number, consultant_id, timesheet_id, invoice_date, period_start, period_end, hours, amount, payment_terms, due_date, payment_status, accountant_status, reminders_sent)
VALUES ('TEST-OVERDUE-001', 'your-consultant-id', 'your-timesheet-id', CURRENT_DATE, CURRENT_DATE - INTERVAL '7 days', CURRENT_DATE, 40, 5000, 'Net 15', CURRENT_DATE - INTERVAL '5 days', 'Pending', 'Active', 0);
```

## 🔄 Moving to Production

### Step 1: Update Cron Schedule

Once testing is complete, update your cron schedule from 2-minute intervals to daily:

**GitHub Actions:**
```yaml
schedule:
  # Remove test schedule
  # - cron: '*/2 * * * *'
  
  # Enable production schedule
  - cron: '30 3 * * *'    # Daily at 9:00 AM IST
```

**External Cron Services:**
- Change from `*/2 * * * *` to `30 3 * * *`

**pg_cron:**
```sql
-- Update existing cron jobs
SELECT cron.alter_job('invoice-reminder-10-days', schedule := '30 3 * * *');
SELECT cron.alter_job('invoice-reminder-1-day', schedule := '30 3 * * *');
SELECT cron.alter_job('invoice-reminder-overdue', schedule := '30 3 * * *');
```

### Step 2: Clean Up Test Data

Remove test invoices:

```sql
DELETE FROM invoices WHERE invoice_number LIKE 'TEST-%';
```

## 📊 Monitoring and Maintenance

### Function Logs

Monitor function execution in Supabase dashboard:
- **Edge Functions** > **Function Name** > **Logs**
- Look for successful executions and any errors
- Check email sending confirmations

### Database Monitoring

Track reminder activity:

```sql
-- Check reminder statistics
SELECT 
  COUNT(*) as total_invoices,
  SUM(CASE WHEN reminder_10_days_sent THEN 1 ELSE 0 END) as ten_day_reminders_sent,
  SUM(CASE WHEN reminder_1_day_sent THEN 1 ELSE 0 END) as one_day_reminders_sent,
  SUM(CASE WHEN overdue_reminder_last_sent_date IS NOT NULL THEN 1 ELSE 0 END) as overdue_reminders_sent,
  AVG(reminders_sent) as avg_reminders_per_invoice
FROM invoices 
WHERE payment_status = 'Pending';

-- Check recent reminder activity
SELECT 
  invoice_number,
  due_date,
  reminders_sent,
  last_reminder_date,
  reminder_10_days_sent,
  reminder_1_day_sent,
  overdue_reminder_last_sent_date
FROM invoices 
WHERE last_reminder_date >= CURRENT_DATE - INTERVAL '7 days'
ORDER BY last_reminder_date DESC;
```

### Email Delivery Monitoring

- Monitor Gmail SMTP usage and limits
- Check spam folder for reminder emails
- Verify recipient email addresses are valid
- Monitor bounce rates and delivery failures

## 🔧 Troubleshooting

### Common Issues

1. **No emails sent**: Check environment variables and SMTP credentials
2. **Database errors**: Verify migration was applied correctly
3. **Cron not triggering**: Check cron service configuration and secrets
4. **Duplicate emails**: Verify reminder tracking columns are updating correctly

### Debug Commands

```bash
# Check function deployment status
npx supabase functions list

# View function logs
npx supabase functions logs invoice-reminder-10-days

# Test function locally
npx supabase functions serve invoice-reminder-10-days
```

## 📧 Email Templates

The system includes three professional email templates:

1. **10-Day Reminder**: Professional courtesy notice with invoice details
2. **1-Day Reminder**: Urgent notice with warning styling
3. **Overdue Reminder**: Escalating urgency based on days overdue and reminder count
   - Standard: Basic overdue notice
   - Urgent: Enhanced urgency for 15+ days or 3+ reminders
   - Final: Final notice for 30+ days or 5+ reminders

All templates use denomailer to avoid Unicode character issues and include:
- Professional ATEK IT Inc. branding
- Complete invoice details
- Clear call-to-action
- Escalating visual urgency
- Contact information

## 🔒 Security Notes

- Use environment variables for sensitive data
- Never expose service role keys in client-side code
- Regularly rotate API keys and passwords
- Monitor function usage and costs
- Implement rate limiting if needed
- Use HTTPS for all webhook URLs

## 📝 Maintenance Schedule

- **Weekly**: Review function logs and email delivery rates
- **Monthly**: Analyze reminder effectiveness and adjust templates if needed
- **Quarterly**: Review and rotate SMTP credentials
- **Annually**: Audit cron job configurations and update as needed
