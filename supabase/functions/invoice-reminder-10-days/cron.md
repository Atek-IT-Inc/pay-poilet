# 10-Day Invoice Reminder Cron Configuration

## Overview
This function sends professional courtesy reminder emails when invoices are due in exactly 10 days.

## Function Details
- **Purpose**: Send 10-day advance payment reminders
- **Trigger**: Automated cron job
- **Frequency**: Daily (recommended at 9:00 AM IST)
- **Target**: Invoices with `due_date` = today + 10 days AND `reminder_10_days_sent` = false

## Deployment
```bash
npx supabase functions deploy invoice-reminder-10-days
```

## Test Function
```bash
# Test locally
supabase functions serve invoice-reminder-10-days

# Test deployed function
curl -X POST https://your-project.supabase.co/functions/v1/invoice-reminder-10-days \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"
```

## Cron Schedule Options

### Testing Schedule (Every 2 minutes)
```
*/2 * * * *
```

### Production Schedule (Daily at 9:00 AM IST)
```
30 3 * * *
```
*Note: 3:30 AM UTC = 9:00 AM IST*

## GitHub Actions Configuration

Add to `.github/workflows/invoice-reminders.yml`:

```yaml
name: Invoice Reminder - 10 Days
on:
  schedule:
    # Test: every 2 minutes
    - cron: '*/2 * * * *'
    # Production: daily at 9:00 AM IST
    # - cron: '30 3 * * *'
  workflow_dispatch:

jobs:
  send-10-day-reminders:
    runs-on: ubuntu-latest
    steps:
      - name: Send 10-Day Reminders
        run: |
          curl -X POST ${{ secrets.SUPABASE_URL }}/functions/v1/invoice-reminder-10-days \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"
```

## External Cron Service Configuration

### cron-job.org
- **URL**: `https://your-project.supabase.co/functions/v1/invoice-reminder-10-days`
- **Method**: POST
- **Headers**: 
  - `Authorization: Bearer YOUR_ANON_KEY`
  - `Content-Type: application/json`
- **Schedule**: `30 3 * * *` (daily at 9:00 AM IST)

### EasyCron
- **URL**: `https://your-project.supabase.co/functions/v1/invoice-reminder-10-days`
- **Method**: POST
- **Headers**: `Authorization: Bearer YOUR_ANON_KEY`
- **Cron Expression**: `30 3 * * *`

## Supabase pg_cron (If Available)

```sql
SELECT cron.schedule(
  'invoice-reminder-10-days',
  '30 3 * * *', -- Daily at 9:00 AM IST
  $$
  SELECT net.http_post(
    url := 'https://your-project.supabase.co/functions/v1/invoice-reminder-10-days',
    headers := '{"Authorization": "Bearer YOUR_ANON_KEY", "Content-Type": "application/json"}'::jsonb
  );
  $$
);
```

## Function Logic

1. **Query**: Find invoices where `due_date` = today + 10 days AND `payment_status` = 'Pending' AND `reminder_10_days_sent` = false
2. **Email**: Send professional courtesy reminder with invoice details
3. **Update**: Set `reminder_10_days_sent` = true, increment `reminders_sent`, update `last_reminder_date`

## Email Template Features

- Professional courtesy tone
- Complete invoice details
- 10-day advance notice
- ATEK IT Inc. branding
- Clear payment instructions
- Contact information

## Monitoring

### Function Logs
Check Supabase dashboard > Edge Functions > invoice-reminder-10-days > Logs

### Database Queries
```sql
-- Check 10-day reminders sent today
SELECT COUNT(*) FROM invoices 
WHERE reminder_10_days_sent = true 
AND last_reminder_date = CURRENT_DATE;

-- Check pending 10-day reminders
SELECT COUNT(*) FROM invoices 
WHERE payment_status = 'Pending' 
AND due_date = CURRENT_DATE + INTERVAL '10 days'
AND reminder_10_days_sent = false;
```

## Troubleshooting

### No Emails Sent
1. Check environment variables (EMAIL_APP_PASSWORD)
2. Verify SMTP credentials
3. Check function logs for errors
4. Verify invoice data and due dates

### Database Update Failures
1. Check Supabase service role key
2. Verify database permissions
3. Check for constraint violations
4. Review function logs

### Duplicate Emails
1. Verify `reminder_10_days_sent` is updating correctly
2. Check cron job isn't running multiple times
3. Review function logic for race conditions

## Security Notes

- Use environment variables for sensitive data
- Never expose service role keys in client code
- Monitor function usage and costs
- Use HTTPS for all webhook URLs
- Regularly rotate SMTP credentials
