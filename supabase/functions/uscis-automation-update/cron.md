# USCIS Automation Update Cron Job Configuration

## Overview
This document describes how to set up a daily cron job to automatically update USCIS case status information for all H1B and Green Card applications at 2:00 AM IST.

## Supabase Edge Function Setup

### 1. Deploy the Function
```bash
# Deploy the edge function to Supabase
supabase functions deploy uscis-automation-update
```

### 2. Set Environment Variables
In your Supabase dashboard, go to Edge Functions > uscis-automation-update > Settings and add:
- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Your service role key (not anon key)

### 3. Test the Function
```bash
# Test locally
supabase functions serve uscis-automation-update

# Test deployed function
curl -X POST https://your-project.supabase.co/functions/v1/uscis-automation-update \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"
```

## Cron Schedule Options

### Testing Schedule (Every 30 minutes)
```
*/30 * * * *
```

### Production Schedule (Daily at 2:00 AM IST)
```
30 20 * * *
```
*Note: 8:30 PM UTC = 2:00 AM IST (next day)*

## GitHub Actions Configuration (Recommended)

The automation is configured via `.github/workflows/uscis-automation-update.yml`:

```yaml
name: USCIS Case Status Automation Update
on:
  schedule:
    # Production: daily at 2:00 AM IST
    - cron: '30 20 * * *'
  workflow_dispatch: # Allow manual trigger

jobs:
  update-uscis-case-status:
    runs-on: ubuntu-latest
    steps:
      - name: Update USCIS Case Status
        run: |
          curl -X POST ${{ secrets.SUPABASE_URL }}/functions/v1/uscis-automation-update \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"
```

Add these secrets to your GitHub repository:
- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_ANON_KEY`: Your anon key

## External Cron Service Configuration

### cron-job.org
- **URL**: `https://your-project.supabase.co/functions/v1/uscis-automation-update`
- **Method**: POST
- **Headers**: 
  - `Authorization: Bearer YOUR_ANON_KEY`
  - `Content-Type: application/json`
- **Schedule**: `30 20 * * *` (daily at 2:00 AM IST)

### EasyCron
- **URL**: `https://your-project.supabase.co/functions/v1/uscis-automation-update`
- **Method**: POST
- **Headers**: `Authorization: Bearer YOUR_ANON_KEY`
- **Cron Expression**: `30 20 * * *`

## Supabase pg_cron (If Available)

If your Supabase plan supports pg_cron:

```sql
-- Schedule the function to run daily at 2:00 AM IST
SELECT cron.schedule(
  'uscis-automation-update-daily',
  '30 20 * * *', -- 8:30 PM UTC = 2:00 AM IST
  $$
  SELECT net.http_post(
    url := 'https://your-project.supabase.co/functions/v1/uscis-automation-update',
    headers := '{"Authorization": "Bearer YOUR_ANON_KEY", "Content-Type": "application/json"}'::jsonb
  );
  $$
);

-- Check scheduled jobs
SELECT * FROM cron.job WHERE jobname = 'uscis-automation-update-daily';

-- Remove the job if needed
SELECT cron.unschedule('uscis-automation-update-daily');
```

## Manual Trigger

You can manually trigger the automation by:

1. **From GitHub Actions**: Use the "Run workflow" button
2. **From command line**: Use curl as shown above
3. **From Supabase dashboard**: Use the Functions tab to invoke

## Monitoring and Logging

### Function Logs
- Check function logs in Supabase dashboard > Edge Functions > uscis-automation-update > Logs
- Monitor execution time and success rates
- Look for API errors and rate limiting issues

### Database Queries
```sql
-- Check recent automation runs
SELECT 
  run_date,
  status,
  total_cases_processed,
  successful_updates,
  failed_updates,
  api_calls_made,
  execution_duration_seconds,
  summary_log
FROM uscis_automation_runs 
ORDER BY start_time DESC 
LIMIT 10;

-- Check today's updates
SELECT 
  case_type,
  update_result,
  COUNT(*) as count
FROM uscis_case_update_logs 
WHERE DATE(created_at) = CURRENT_DATE
GROUP BY case_type, update_result;

-- Check error patterns
SELECT 
  error_message,
  COUNT(*) as occurrences
FROM uscis_case_update_logs 
WHERE update_result IN ('api_error', 'validation_error')
AND DATE(created_at) >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY error_message
ORDER BY occurrences DESC;
```

### GitHub Actions Monitoring
- Check workflow runs in the Actions tab
- Review execution logs for detailed information
- Monitor success/failure patterns over time

## Error Handling and Troubleshooting

### Common Issues

#### No Cases Updated
1. Check if there are cases with receipt numbers in the database
2. Verify USCIS API credentials are valid
3. Check USCIS API availability (M-F 7:00AM-8:00PM EST)
4. Review function logs for authentication errors

#### High API Error Rates
1. Check USCIS API status and availability
2. Verify rate limiting configuration is appropriate
3. Check for invalid receipt number formats
4. Review API response patterns in logs

#### Database Update Failures
1. Check Supabase service role key permissions
2. Verify database connectivity
3. Check for constraint violations
4. Review database logs for errors

#### Performance Issues
1. Monitor API response times in logs
2. Adjust batch sizes if needed
3. Check concurrent request limits
4. Review database query performance

### Notification Setup

To receive notifications on failures, you can extend the GitHub Actions workflow:

```yaml
- name: Notify on Failure
  if: failure()
  uses: 8398a7/action-slack@v3
  with:
    status: failure
    text: 'USCIS automation update failed. Check logs for details.'
  env:
    SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK_URL }}
```

## Maintenance

### Daily
- Monitor automation run results
- Check for unusual error patterns
- Verify case update counts are reasonable

### Weekly
- Review performance metrics and trends
- Check API usage statistics
- Clean up old automation logs if needed

### Monthly
- Review overall system health
- Update rate limiting if API patterns change
- Verify USCIS API credential validity

## Security Notes

- Never commit API credentials to version control
- Use environment variables for all sensitive data
- Regularly rotate USCIS API credentials
- Monitor for unusual API usage patterns
- Keep audit logs for compliance
