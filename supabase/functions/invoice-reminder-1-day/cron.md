# 1-Day Invoice Reminder Cron Configuration

## Overview
This function sends urgent reminder emails when invoices are due in exactly 1 day (tomorrow).

## Function Details
- **Purpose**: Send urgent 1-day payment reminders
- **Trigger**: Automated cron job
- **Frequency**: Daily (recommended at 9:00 AM IST)
- **Target**: Invoices with `due_date` = today + 1 day AND `reminder_1_day_sent` = false

## Deployment
```bash
npx supabase functions deploy invoice-reminder-1-day
```

## Test Function
```bash
# Test locally
supabase functions serve invoice-reminder-1-day

# Test deployed function
curl -X POST https://your-project.supabase.co/functions/v1/invoice-reminder-1-day \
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
name: Invoice Reminder - 1 Day
on:
  schedule:
    # Test: every 2 minutes
    - cron: '*/2 * * * *'
    # Production: daily at 9:00 AM IST
    # - cron: '30 3 * * *'
  workflow_dispatch:

jobs:
  send-1-day-reminders:
    runs-on: ubuntu-latest
    steps:
      - name: Send 1-Day Reminders
        run: |
          curl -X POST ${{ secrets.SUPABASE_URL }}/functions/v1/invoice-reminder-1-day \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"
```

## External Cron Service Configuration

### cron-job.org
- **URL**: `https://your-project.supabase.co/functions/v1/invoice-reminder-1-day`
- **Method**: POST
- **Headers**: 
  - `Authorization: Bearer YOUR_ANON_KEY`
  - `Content-Type: application/json`
- **Schedule**: `30 3 * * *` (daily at 9:00 AM IST)

### EasyCron
- **URL**: `https://your-project.supabase.co/functions/v1/invoice-reminder-1-day`
- **Method**: POST
- **Headers**: `Authorization: Bearer YOUR_ANON_KEY`
- **Cron Expression**: `30 3 * * *`

## Supabase pg_cron (If Available)

```sql
SELECT cron.schedule(
  'invoice-reminder-1-day',
  '30 3 * * *', -- Daily at 9:00 AM IST
  $$
  SELECT net.http_post(
    url := 'https://your-project.supabase.co/functions/v1/invoice-reminder-1-day',
    headers := '{"Authorization": "Bearer YOUR_ANON_KEY", "Content-Type": "application/json"}'::jsonb
  );
  $$
);
```

## Function Logic

1. **Query**: Find invoices where `due_date` = today + 1 day AND `payment_status` = 'Pending' AND `reminder_1_day_sent` = false
2. **Email**: Send urgent reminder with warning styling and "DUE TOMORROW" messaging
3. **Update**: Set `reminder_1_day_sent` = true, increment `reminders_sent`, update `last_reminder_date`

## Email Template Features

- Urgent warning tone with ⚠️ icons
- "DUE TOMORROW" prominent messaging
- Red/orange warning colors
- Enhanced visual urgency
- Complete invoice details
- Immediate action required messaging
- ATEK IT Inc. branding

## Monitoring

### Function Logs
Check Supabase dashboard > Edge Functions > invoice-reminder-1-day > Logs

### Database Queries
```sql
-- Check 1-day reminders sent today
SELECT COUNT(*) FROM invoices 
WHERE reminder_1_day_sent = true 
AND last_reminder_date = CURRENT_DATE;

-- Check pending 1-day reminders
SELECT COUNT(*) FROM invoices 
WHERE payment_status = 'Pending' 
AND due_date = CURRENT_DATE + INTERVAL '1 day'
AND reminder_1_day_sent = false;

-- Check invoices due tomorrow
SELECT invoice_number, consultant_id, amount, due_date
FROM invoices 
WHERE payment_status = 'Pending' 
AND due_date = CURRENT_DATE + INTERVAL '1 day';
```

## Troubleshooting

### No Emails Sent
1. Check environment variables (EMAIL_APP_PASSWORD)
2. Verify SMTP credentials
3. Check function logs for errors
4. Verify invoice data and due dates
5. Ensure invoices exist with due_date = tomorrow

### Database Update Failures
1. Check Supabase service role key
2. Verify database permissions
3. Check for constraint violations
4. Review function logs for SQL errors

### Duplicate Emails
1. Verify `reminder_1_day_sent` is updating correctly
2. Check cron job isn't running multiple times
3. Review function logic for race conditions
4. Ensure proper transaction handling

### Email Delivery Issues
1. Check Gmail SMTP limits
2. Verify recipient email addresses
3. Check spam folders
4. Monitor bounce rates

## Integration with Other Reminders

This function works in sequence with:
1. **10-Day Reminder**: Should run first
2. **1-Day Reminder**: Runs second (this function)
3. **Overdue Reminder**: Runs after due date passes

Ensure proper sequencing in your cron configuration to avoid conflicts.

## Security Notes

- Use environment variables for sensitive data
- Never expose service role keys in client code
- Monitor function usage and costs
- Use HTTPS for all webhook URLs
- Regularly rotate SMTP credentials
- Implement rate limiting if needed

## Performance Considerations

- Function typically processes small batches (invoices due tomorrow)
- Minimal database load with proper indexing
- SMTP rate limits may apply for high-volume scenarios
- Consider batching for large invoice volumes
