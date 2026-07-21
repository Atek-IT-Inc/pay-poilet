# SuperAdmin Improvements - Deployment Guide

## Overview
This guide covers the deployment of all SuperAdmin improvements including:
- Projects page fixes (view-only modal, plan tier display)
- SMTP Settings removal
- Hardcoded email configuration with Edge Functions
- Automated renewal reminder system (10-5-3 days)

---

## Part 1: Database Migration

### Step 1: Run the Renewal Reminders Migration

```bash
# Navigate to your project directory
cd c:\Users\csp\Desktop\Sathish\For Apps\App Files\atek

# Apply the migration
supabase db push
```

This will create the `renewal_reminders` table.

---

## Part 2: Supabase Edge Functions Setup

### Step 1: Set Supabase Secrets

**IMPORTANT:** Remove all spaces from the Gmail app password.

```bash
supabase secrets set SMTP_HOST="smtp.gmail.com"
supabase secrets set SMTP_PORT="587"
supabase secrets set SMTP_USER="tech.atekdev@gmail.com"
supabase secrets set SMTP_PASS="olkxbsxewleymboi"
supabase secrets set FROM_EMAIL="tech.atekdev@gmail.com"
supabase secrets set FROM_NAME="Paypilot Admin"
```

### Step 2: Deploy Functions

```bash
# Deploy mailer function
supabase functions deploy mailer-send

# Deploy renewal reminders function
supabase functions deploy send-renewal-reminders

# Verify
supabase functions list
```

### Step 3: Test Mailer Function

```bash
curl -X POST "https://<PROJECT-REF>.supabase.co/functions/v1/mailer-send" \
  -H "Content-Type: application/json" \
  -d '{
    "to": "test@example.com",
    "subject": "Test",
    "text": "Test email"
  }'
```

---

## Part 3: Setup Cron Job

### Using Supabase pg_cron:

```sql
SELECT cron.schedule(
  'send-renewal-reminders-daily',
  '0 9 * * *',
  $$
  SELECT net.http_post(
    url:='https://<PROJECT-REF>.supabase.co/functions/v1/send-renewal-reminders',
    headers:='{"Authorization": "Bearer <SERVICE-ROLE-KEY>"}'::jsonb
  );
  $$
);
```

---

## Part 4: Verification

1. ✅ Projects page - Eye icon works, read-only modal opens
2. ✅ SMTP Settings removed from sidebar
3. ✅ Test email sends successfully
4. ✅ Renewal reminders function works
5. ✅ Cron job scheduled

---

## Troubleshooting

### Emails not sending
- Check secrets: `supabase secrets list`
- Check logs: `supabase functions logs mailer-send`
- Verify Gmail app password (no spaces)

### Plan tiers not showing
- Check console logs (F12)
- Verify `plan_tier_id` column exists in projects table
- Run: `SELECT * FROM projects LIMIT 1;`

### Cron not running
- Enable pg_cron extension
- Check: `SELECT * FROM cron.job;`
- Check logs: `SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 5;`

---

**Deployment Checklist:**
- [ ] Migration applied
- [ ] Secrets set
- [ ] Functions deployed
- [ ] Cron configured
- [ ] All tests passed

