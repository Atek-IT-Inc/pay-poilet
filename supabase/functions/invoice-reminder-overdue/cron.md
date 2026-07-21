# Overdue Invoice Reminder Cron Configuration

## Overview
This function sends daily reminder emails for overdue invoices with escalating urgency based on days overdue and reminder count.

## Function Details
- **Purpose**: Send daily overdue payment reminders with escalating urgency
- **Trigger**: Automated cron job
- **Frequency**: Daily (recommended at 9:00 AM IST)
- **Target**: Invoices with `due_date` < today AND `payment_status` = 'Pending' AND (`overdue_reminder_last_sent_date` IS NULL OR != today)

## Escalation Levels

### Standard Overdue (Default)
- **Trigger**: 1-14 days overdue, ≤3 total reminders
- **Tone**: Professional overdue notice
- **Colors**: Light red background

### Urgent Overdue
- **Trigger**: 15-29 days overdue OR >3 total reminders
- **Tone**: Enhanced urgency with warning styling
- **Colors**: Orange/amber warning colors

### Final Notice
- **Trigger**: 30+ days overdue OR >5 total reminders
- **Tone**: Final collection notice
- **Colors**: Dark gray/black for serious tone

## Deployment
```bash
npx supabase functions deploy invoice-reminder-overdue
```

## Test Function
```bash
# Test locally
supabase functions serve invoice-reminder-overdue

# Test deployed function
curl -X POST https://your-project.supabase.co/functions/v1/invoice-reminder-overdue \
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
name: Invoice Reminder - Overdue
on:
  schedule:
    # Test: every 2 minutes
    - cron: '*/2 * * * *'
    # Production: daily at 9:00 AM IST
    # - cron: '30 3 * * *'
  workflow_dispatch:

jobs:
  send-overdue-reminders:
    runs-on: ubuntu-latest
    steps:
      - name: Send Overdue Reminders
        run: |
          curl -X POST ${{ secrets.SUPABASE_URL }}/functions/v1/invoice-reminder-overdue \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"
```

## External Cron Service Configuration

### cron-job.org
- **URL**: `https://your-project.supabase.co/functions/v1/invoice-reminder-overdue`
- **Method**: POST
- **Headers**: 
  - `Authorization: Bearer YOUR_ANON_KEY`
  - `Content-Type: application/json`
- **Schedule**: `30 3 * * *` (daily at 9:00 AM IST)

### EasyCron
- **URL**: `https://your-project.supabase.co/functions/v1/invoice-reminder-overdue`
- **Method**: POST
- **Headers**: `Authorization: Bearer YOUR_ANON_KEY`
- **Cron Expression**: `30 3 * * *`

## Supabase pg_cron (If Available)

```sql
SELECT cron.schedule(
  'invoice-reminder-overdue',
  '30 3 * * *', -- Daily at 9:00 AM IST
  $$
  SELECT net.http_post(
    url := 'https://your-project.supabase.co/functions/v1/invoice-reminder-overdue',
    headers := '{"Authorization": "Bearer YOUR_ANON_KEY", "Content-Type": "application/json"}'::jsonb
  );
  $$
);
```

## Function Logic

1. **Query**: Find invoices where `due_date` < today AND `payment_status` = 'Pending' AND (`overdue_reminder_last_sent_date` IS NULL OR != today)
2. **Calculate**: Days overdue and determine escalation level
3. **Email**: Send appropriate escalation level reminder
4. **Update**: Set `overdue_reminder_last_sent_date` = today, increment `reminders_sent`, update `last_reminder_date`

## Email Template Features

### Standard Overdue
- Professional overdue notice
- Light red styling
- Clear payment instructions
- Days overdue prominently displayed

### Urgent Overdue
- Enhanced urgency messaging
- Orange/amber warning colors
- "URGENT NOTICE" header
- Stronger call-to-action

### Final Notice
- "FINAL NOTICE" header with 🚨 icon
- Dark gray/serious styling
- Collection warning language
- Immediate action required

## Monitoring

### Function Logs
Check Supabase dashboard > Edge Functions > invoice-reminder-overdue > Logs

### Database Queries
```sql
-- Check overdue reminders sent today
SELECT COUNT(*) FROM invoices 
WHERE overdue_reminder_last_sent_date = CURRENT_DATE;

-- Check pending overdue invoices
SELECT COUNT(*) FROM invoices 
WHERE payment_status = 'Pending' 
AND due_date < CURRENT_DATE
AND (overdue_reminder_last_sent_date IS NULL OR overdue_reminder_last_sent_date != CURRENT_DATE);

-- Analyze overdue invoice distribution
SELECT 
  CASE 
    WHEN CURRENT_DATE - due_date <= 14 THEN '1-14 days'
    WHEN CURRENT_DATE - due_date <= 29 THEN '15-29 days'
    ELSE '30+ days'
  END as overdue_range,
  COUNT(*) as count,
  AVG(reminders_sent) as avg_reminders
FROM invoices 
WHERE payment_status = 'Pending' AND due_date < CURRENT_DATE
GROUP BY 
  CASE 
    WHEN CURRENT_DATE - due_date <= 14 THEN '1-14 days'
    WHEN CURRENT_DATE - due_date <= 29 THEN '15-29 days'
    ELSE '30+ days'
  END;
```

## Troubleshooting

### No Emails Sent
1. Check environment variables (EMAIL_APP_PASSWORD)
2. Verify SMTP credentials
3. Check function logs for errors
4. Verify overdue invoices exist
5. Check `overdue_reminder_last_sent_date` logic

### Database Update Failures
1. Check Supabase service role key
2. Verify database permissions
3. Check for constraint violations
4. Review function logs for SQL errors

### Duplicate Daily Emails
1. Verify `overdue_reminder_last_sent_date` is updating correctly
2. Check cron job timing and frequency
3. Review date comparison logic
4. Ensure proper timezone handling

### Escalation Logic Issues
1. Verify days overdue calculation
2. Check reminder count logic
3. Review escalation thresholds
4. Test with different overdue scenarios

## Daily Frequency Control

The function prevents duplicate emails on the same day using `overdue_reminder_last_sent_date`:

```sql
-- Only send if not sent today
WHERE (overdue_reminder_last_sent_date IS NULL OR overdue_reminder_last_sent_date != CURRENT_DATE)
```

This ensures each overdue invoice gets exactly one reminder per day.

## Integration with Other Reminders

This function works in sequence with:
1. **10-Day Reminder**: Runs first (10 days before due)
2. **1-Day Reminder**: Runs second (1 day before due)
3. **Overdue Reminder**: Runs daily after due date (this function)

Proper sequencing ensures comprehensive coverage of the invoice lifecycle.

## Security Notes

- Use environment variables for sensitive data
- Never expose service role keys in client code
- Monitor function usage and costs
- Use HTTPS for all webhook URLs
- Regularly rotate SMTP credentials
- Implement rate limiting for high-volume scenarios

## Performance Considerations

- Function may process larger batches (all overdue invoices)
- Optimize with proper database indexing
- Consider SMTP rate limits for high volumes
- Monitor execution time for large datasets
- Implement batching for very large invoice volumes

## Business Rules

- **Daily Frequency**: Maximum one reminder per invoice per day
- **Escalation**: Automatic based on days overdue and reminder count
- **No Weekends**: Consider business days only (optional enhancement)
- **Payment Grace**: Consider payment processing time (optional enhancement)
