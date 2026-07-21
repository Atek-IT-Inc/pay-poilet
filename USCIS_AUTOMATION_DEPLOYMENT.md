# USCIS Case Status Automation - Deployment Guide

## 🎯 Overview

This guide provides step-by-step instructions for deploying the automated USCIS case status update system. The system automatically fetches and updates case status information for all H1B and Green Card applications daily.

## 📋 Prerequisites

- Supabase project with Edge Functions enabled
- GitHub repository with Actions enabled
- USCIS API credentials (already configured in existing system)
- Database access with service role permissions

## 🚀 Deployment Steps

### Step 1: Deploy Database Migration

```bash
# Navigate to your project directory
cd /path/to/your/project

# Apply the database migration
supabase db push

# Verify migration was applied
supabase db diff
```

**Verification:**
```sql
-- Check if automation tables were created
SELECT table_name FROM information_schema.tables 
WHERE table_name IN ('uscis_automation_runs', 'uscis_case_update_logs');
```

### Step 2: Deploy Edge Function

```bash
# Deploy the automation function
supabase functions deploy uscis-automation-update

# Verify deployment
supabase functions list
```

**Expected Output:**
```
┌─────────────────────────┬─────────────────┬─────────────────────────┬─────────────┐
│         NAME            │     VERSION     │       CREATED_AT        │   STATUS    │
├─────────────────────────┼─────────────────┼─────────────────────────┼─────────────┤
│ uscis-automation-update │        1        │ 2024-07-24T10:30:00Z    │   ACTIVE    │
└─────────────────────────┴─────────────────┴─────────────────────────┴─────────────┘
```

### Step 3: Configure Environment Variables

In your Supabase dashboard:

1. Go to **Edge Functions** > **uscis-automation-update** > **Settings**
2. Add environment variables:
   - `SUPABASE_URL`: Your Supabase project URL
   - `SUPABASE_SERVICE_ROLE_KEY`: Your service role key

### Step 4: Set Up GitHub Actions

The GitHub Actions workflow is already included in `.github/workflows/uscis-automation-update.yml`.

Add these secrets to your GitHub repository:

1. Go to **Settings** > **Secrets and variables** > **Actions**
2. Add repository secrets:
   - `SUPABASE_URL`: Your Supabase project URL
   - `SUPABASE_ANON_KEY`: Your anon key (for function invocation)

### Step 5: Test the Deployment

#### Manual Test
```bash
# Test the function directly
curl -X POST https://your-project.supabase.co/functions/v1/uscis-automation-update \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -v
```

#### GitHub Actions Test
1. Go to **Actions** tab in your GitHub repository
2. Find "USCIS Case Status Automation Update" workflow
3. Click **Run workflow** > **Run workflow**
4. Monitor the execution logs

## 📊 Monitoring Setup

### Database Monitoring Queries

Create these views for easy monitoring:

```sql
-- Create monitoring view for recent runs
CREATE OR REPLACE VIEW uscis_automation_summary AS
SELECT 
  run_date,
  status,
  total_cases_processed,
  successful_updates,
  failed_updates,
  api_calls_made,
  execution_duration_seconds,
  CASE 
    WHEN failed_updates = 0 THEN '✅ Success'
    WHEN successful_updates > failed_updates THEN '⚠️ Partial'
    ELSE '❌ Failed'
  END as health_status
FROM uscis_automation_runs 
ORDER BY start_time DESC;

-- Create error summary view
CREATE OR REPLACE VIEW uscis_automation_errors AS
SELECT 
  DATE(created_at) as error_date,
  case_type,
  update_result,
  error_message,
  COUNT(*) as occurrences
FROM uscis_case_update_logs 
WHERE update_result IN ('api_error', 'validation_error', 'not_found')
GROUP BY DATE(created_at), case_type, update_result, error_message
ORDER BY error_date DESC, occurrences DESC;
```

### Dashboard Queries

Use these queries to monitor system health:

```sql
-- Daily summary
SELECT * FROM uscis_automation_summary LIMIT 7;

-- Recent errors
SELECT * FROM uscis_automation_errors WHERE error_date >= CURRENT_DATE - INTERVAL '7 days';

-- Performance trends
SELECT 
  DATE(start_time) as date,
  AVG(execution_duration_seconds) as avg_duration,
  AVG(total_cases_processed::float / NULLIF(execution_duration_seconds, 0)) as cases_per_second
FROM uscis_automation_runs 
WHERE start_time >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY DATE(start_time)
ORDER BY date DESC;
```

## ⚙️ Configuration Options

### Rate Limiting Configuration

Modify these values in the Edge Function if needed:

```typescript
const RATE_LIMIT_CONFIG = {
  maxConcurrentRequests: 5,     // Reduce if hitting rate limits
  delayBetweenRequests: 1000,   // Increase for slower processing
  maxRetries: 3,                // Increase for unreliable networks
  retryDelay: 2000              // Increase for better retry spacing
}
```

### Schedule Configuration

Modify the cron schedule in `.github/workflows/uscis-automation-update.yml`:

```yaml
schedule:
  # Current: Daily at 2:00 AM IST (8:30 PM UTC)
  - cron: '30 20 * * *'
  
  # Alternative schedules:
  # - cron: '0 21 * * *'    # 2:30 AM IST
  # - cron: '30 21 * * *'   # 3:00 AM IST
  # - cron: '0 0 * * 1'     # Weekly on Monday at 5:30 AM IST
```

## 🔍 Verification Checklist

After deployment, verify these items:

### ✅ Database Setup
- [ ] Migration applied successfully
- [ ] Tables `uscis_automation_runs` and `uscis_case_update_logs` exist
- [ ] Indexes created properly
- [ ] Triggers functioning

### ✅ Edge Function
- [ ] Function deployed and active
- [ ] Environment variables configured
- [ ] Manual test returns success
- [ ] Function logs show proper execution

### ✅ GitHub Actions
- [ ] Workflow file exists in `.github/workflows/`
- [ ] Repository secrets configured
- [ ] Manual workflow run succeeds
- [ ] Scheduled execution works

### ✅ USCIS API Integration
- [ ] API credentials valid
- [ ] Token caching working
- [ ] Rate limiting respected
- [ ] Error handling functional

### ✅ Data Processing
- [ ] H1B cases processed correctly
- [ ] Green Card I-140 cases processed
- [ ] Green Card I-485 cases processed
- [ ] Change detection working
- [ ] Database updates accurate

## 🚨 Troubleshooting

### Common Deployment Issues

#### Function Deployment Fails
```bash
# Check function syntax
supabase functions serve uscis-automation-update

# Check logs for errors
supabase functions logs uscis-automation-update
```

#### Database Migration Issues
```bash
# Check migration status
supabase db diff

# Reset and reapply if needed
supabase db reset
supabase db push
```

#### GitHub Actions Failures
1. Check repository secrets are set correctly
2. Verify Supabase URL and keys
3. Check function deployment status
4. Review workflow logs for specific errors

#### API Authentication Issues
1. Verify USCIS API credentials in environment
2. Check token caching in settings table
3. Test manual API calls
4. Review function logs for auth errors

### Performance Issues

#### Slow Execution
- Reduce batch size in rate limiting config
- Increase delays between requests
- Check database query performance
- Monitor API response times

#### Memory Issues
- Process fewer cases per batch
- Clear variables after processing
- Monitor function memory usage
- Consider function timeout adjustments

#### Rate Limiting Errors
- Increase delays between requests
- Reduce concurrent request limits
- Implement exponential backoff
- Check USCIS API status

## 📈 Monitoring and Maintenance

### Daily Monitoring
- Check automation run status
- Review error counts and patterns
- Verify case update counts
- Monitor API response times

### Weekly Monitoring
- Review performance trends
- Check error patterns
- Verify data consistency
- Update rate limiting if needed

### Monthly Maintenance
- Clean up old automation logs
- Review and optimize queries
- Check API credential validity
- Update documentation if needed

## 🔒 Security Considerations

- Service role key stored securely in environment
- USCIS API credentials not exposed in logs
- Audit trail maintained for all operations
- Rate limiting prevents API abuse
- Error messages don't expose sensitive data

## 📞 Support and Escalation

### For Issues Contact:
1. **Database Issues**: Check Supabase dashboard and logs
2. **API Issues**: Review USCIS API status and credentials
3. **GitHub Actions Issues**: Check workflow logs and secrets
4. **Performance Issues**: Monitor function logs and metrics

### Escalation Path:
1. Check function logs and error messages
2. Review database monitoring queries
3. Test individual components manually
4. Contact Supabase support if infrastructure issues
5. Review USCIS API documentation for API changes

## 🎉 Success Metrics

The deployment is successful when:
- ✅ Daily automation runs complete successfully
- ✅ Case status updates are accurate and timely
- ✅ Error rates are minimal (< 5%)
- ✅ Performance is acceptable (< 5 minutes for typical loads)
- ✅ Monitoring and alerting are functional
- ✅ Documentation is complete and accessible
