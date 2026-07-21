# GitHub Actions Deployment Guide

## Overview

This guide will help you fix the failing GitHub Actions workflows for PayPilot's automated subscription management, FX rate updates, and USCIS case status updates.

## 🔴 Current Issues

The following workflows are failing with exit code 3:

1. **subscription-automation.yml** - Subscription expiry enforcement and reminders
2. **enhanced-subscription-automation.yml** - Enhanced subscription management with metrics and analytics
3. **update-fx-rates.yml** - Daily USD to INR exchange rate updates
4. **uscis-automation-update.yml** - Automated USCIS case status updates

## 🔧 Root Causes

1. **Missing GitHub Secrets** - Required secrets are not configured in the repository
2. **Missing Edge Functions** - Two Edge Functions were not deployed
3. **Incorrect Error Handling** - Workflows weren't properly parsing HTTP responses

## ✅ Fixes Applied

### 1. Created Missing Edge Functions

Two new Edge Functions have been created:

- **`calculate-subscription-metrics`** - Calculates daily subscription metrics
- **`refresh-subscription-analytics`** - Refreshes the subscription analytics materialized view

These functions wrap the existing database RPC functions to make them accessible via HTTP.

### 2. Updated Workflow Error Handling

All workflows now properly:
- Parse HTTP status codes
- Display detailed error messages
- Handle JSON responses correctly
- Exit with proper error codes

## 📋 Required GitHub Secrets

You need to configure the following secrets in your GitHub repository:

### Navigate to: Repository Settings → Secrets and variables → Actions → New repository secret

| Secret Name | Description | Where to Find |
|------------|-------------|---------------|
| `SUPABASE_URL` | Your Supabase project URL | Supabase Dashboard → Project Settings → API |
| `SUPABASE_ANON_KEY` | Supabase anonymous key | Supabase Dashboard → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (⚠️ Keep secret!) | Supabase Dashboard → Project Settings → API |
| `FRONTEND_URL` | Your frontend application URL | Your deployment URL (e.g., https://paypilot.com) |
| `SLACK_WEBHOOK_URL` | (Optional) Slack webhook for notifications | Slack → Apps → Incoming Webhooks |
| `EMAIL_SERVICE_API_KEY` | (Optional) Email service API key | Your email service provider |

### How to Add Secrets

1. Go to your GitHub repository
2. Click **Settings** → **Secrets and variables** → **Actions**
3. Click **New repository secret**
4. Enter the secret name and value
5. Click **Add secret**

## 🚀 Deployment Steps

### Step 1: Deploy Edge Functions to Supabase

You need to deploy all Edge Functions to Supabase. Run these commands:

```powershell
# Deploy the new Edge Functions
supabase functions deploy calculate-subscription-metrics
supabase functions deploy refresh-subscription-analytics

# Deploy existing Edge Functions (if not already deployed)
supabase functions deploy subscription-expiry-enforcement
supabase functions deploy subscription-reminder-job
supabase functions deploy enhanced-subscription-expiry
supabase functions deploy enhanced-subscription-reminder
supabase functions deploy update-fx-rates
supabase functions deploy uscis-automation-update
```

### Step 2: Verify Edge Functions

Check that all functions are deployed:

```powershell
supabase functions list
```

You should see all 8 functions listed.

### Step 3: Test Edge Functions Locally (Optional)

Before deploying, you can test functions locally:

```powershell
# Start local Supabase
supabase start

# Serve a function locally
supabase functions serve calculate-subscription-metrics

# Test with curl (in another terminal)
curl -X POST http://localhost:54321/functions/v1/calculate-subscription-metrics \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"date": "2025-11-03"}'
```

### Step 4: Configure GitHub Secrets

Add all required secrets as described in the "Required GitHub Secrets" section above.

### Step 5: Test Workflows Manually

After deploying functions and configuring secrets, test each workflow manually:

1. Go to **Actions** tab in your GitHub repository
2. Select a workflow (e.g., "Enhanced Subscription Management Automation")
3. Click **Run workflow**
4. Select options and click **Run workflow**
5. Monitor the execution and check for errors

## 📊 Workflow Schedules

### Subscription Automation (subscription-automation.yml)
- **Reminders**: Daily at 9:00 AM EST
- **Expiry Enforcement**: Every hour during business hours (9 AM - 5 PM EST)

### Enhanced Subscription Automation (enhanced-subscription-automation.yml)
- **Reminders**: Every 2 hours during business hours (9 AM - 5 PM EST, Mon-Fri)
- **Expiry Enforcement**: Every hour during extended hours (8 AM - 6 PM EST, Mon-Fri)
- **Metrics Calculation**: Daily at 6 AM EST
- **Analytics Refresh**: Twice daily (6 AM and 6 PM EST)
- **Weekend Maintenance**: 11 AM EST on weekends

### FX Rate Updates (update-fx-rates.yml)
- **Schedule**: Daily at 9:00 AM IST (3:30 AM UTC)

### USCIS Automation (uscis-automation-update.yml)
- **Schedule**: Daily at 2:00 AM IST (8:30 PM UTC previous day)

## 🧪 Testing Checklist

- [ ] All GitHub Secrets are configured
- [ ] All Edge Functions are deployed to Supabase
- [ ] Edge Functions can be invoked successfully
- [ ] Workflows run without errors
- [ ] Database migrations are applied
- [ ] Email notifications are working (if configured)
- [ ] Slack notifications are working (if configured)

## 🔍 Troubleshooting

### Workflow fails with "exit code 3"

**Cause**: Edge Function returned non-200 HTTP status code

**Solution**:
1. Check Supabase Edge Function logs: Dashboard → Edge Functions → [Function Name] → Logs
2. Verify the function is deployed: `supabase functions list`
3. Check GitHub Secrets are correctly set
4. Test the function manually using curl or Postman

### "Authorization failed" errors

**Cause**: Missing or incorrect `SUPABASE_SERVICE_ROLE_KEY`

**Solution**:
1. Get the correct service role key from Supabase Dashboard → Project Settings → API
2. Update the GitHub Secret
3. Re-run the workflow

### "Function not found" errors

**Cause**: Edge Function not deployed to Supabase

**Solution**:
```powershell
supabase functions deploy [function-name]
```

### Database RPC function errors

**Cause**: Database migrations not applied

**Solution**:
```powershell
supabase db push
```

## 📝 Edge Function Environment Variables

Edge Functions automatically receive these environment variables from Supabase:

- `SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key for admin operations
- `SUPABASE_ANON_KEY` - Anonymous key for public operations

No additional configuration needed in Supabase Dashboard.

## 🎯 Next Steps

1. **Configure GitHub Secrets** (most important!)
2. **Deploy all Edge Functions**
3. **Test workflows manually**
4. **Monitor first automated runs**
5. **Set up Slack notifications** (optional but recommended)

## 📚 Additional Resources

- [Supabase Edge Functions Documentation](https://supabase.com/docs/guides/functions)
- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [GitHub Secrets Documentation](https://docs.github.com/en/actions/security-guides/encrypted-secrets)

## 🆘 Support

If you encounter issues:

1. Check Edge Function logs in Supabase Dashboard
2. Check GitHub Actions workflow logs
3. Verify all secrets are correctly configured
4. Ensure database migrations are applied
5. Test Edge Functions manually using curl

## ✨ Success Indicators

When everything is working correctly, you should see:

- ✅ All workflows showing green checkmarks in GitHub Actions
- ✅ Subscription reminders being sent automatically
- ✅ Expired subscriptions being suspended
- ✅ FX rates updating daily
- ✅ USCIS case statuses updating daily
- ✅ Metrics and analytics being calculated
- ✅ No error notifications in logs

