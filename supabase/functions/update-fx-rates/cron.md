# FX Rate Update Cron Job Configuration

## Overview
This document describes how to set up a daily cron job to automatically update USD to INR exchange rates at 9:00 AM IST.

## Supabase Edge Function Setup

### 1. Deploy the Function
```bash
# Deploy the edge function to Supabase
supabase functions deploy update-fx-rates
```

### 2. Set Environment Variables
In your Supabase dashboard, go to Edge Functions > update-fx-rates > Settings and add:
- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Your service role key (not anon key)

### 3. Test the Function
```bash
# Test locally
supabase functions serve update-fx-rates

# Test deployed function
curl -X POST https://your-project.supabase.co/functions/v1/update-fx-rates \
  -H "Authorization: Bearer YOUR_ANON_KEY"
```

## Cron Job Configuration

### Option 1: Using GitHub Actions (Recommended)
Create `.github/workflows/update-fx-rates.yml`:

```yaml
name: Update FX Rates
on:
  schedule:
    # Run daily at 9:00 AM IST (3:30 AM UTC)
    - cron: '30 3 * * *'
  workflow_dispatch: # Allow manual trigger

jobs:
  update-fx-rates:
    runs-on: ubuntu-latest
    steps:
      - name: Call Supabase Edge Function
        run: |
          curl -X POST ${{ secrets.SUPABASE_URL }}/functions/v1/update-fx-rates \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"
```

Add these secrets to your GitHub repository:
- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_ANON_KEY`: Your anon key

### Option 2: Using External Cron Service
Use services like:
- **Cron-job.org**: Free web-based cron service
- **EasyCron**: Reliable cron service
- **Zapier**: Automation platform with scheduling

Configure to call:
- URL: `https://your-project.supabase.co/functions/v1/update-fx-rates`
- Method: POST
- Headers: `Authorization: Bearer YOUR_ANON_KEY`
- Schedule: Daily at 9:00 AM IST

### Option 3: Using Supabase Cron (If Available)
If your Supabase plan supports pg_cron:

```sql
-- Schedule the function to run daily at 9:00 AM IST
SELECT cron.schedule(
  'update-fx-rates-daily',
  '30 3 * * *', -- 3:30 AM UTC = 9:00 AM IST
  $$
  SELECT net.http_post(
    url := 'https://your-project.supabase.co/functions/v1/update-fx-rates',
    headers := '{"Authorization": "Bearer YOUR_ANON_KEY", "Content-Type": "application/json"}'::jsonb
  );
  $$
);
```

## Manual Trigger
You can manually trigger the FX rate update by:

1. **From your application**: Call the edge function directly
2. **From Supabase dashboard**: Use the Functions tab to invoke
3. **From command line**: Use curl as shown above

## Monitoring and Logging
- Check function logs in Supabase dashboard > Edge Functions > update-fx-rates > Logs
- Monitor the `fx_rates` table for new entries
- Check the `settings` table for the `current_fx_rate_usd_inr` key

## Error Handling
The function includes multiple fallback mechanisms:
1. Primary: Exchange Rate API
2. Secondary: Estimated rate based on last known rate
3. Tertiary: Hard-coded fallback rate (83.25)

## Security Notes
- Use environment variables for sensitive data
- Never expose service role keys in client-side code
- Regularly rotate API keys
- Monitor function usage and costs
