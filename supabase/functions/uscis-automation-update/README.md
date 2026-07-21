# USCIS Case Status Automation Update

## Overview

This Supabase Edge Function provides automated daily updates of USCIS case status information for all H1B and Green Card applications in the database. It fetches the latest case status from the USCIS API and updates the database records only when changes are detected.

## Features

- **Automated Daily Updates**: Runs daily during off-peak hours (2:00 AM IST)
- **Comprehensive Coverage**: Updates H1B, I-140, and I-485 case statuses
- **Change Detection**: Only updates database when actual changes are detected
- **Rate Limiting**: Respects USCIS API rate limits with intelligent batching
- **Error Handling**: Robust error handling with retry logic and detailed logging
- **Monitoring**: Comprehensive logging and statistics tracking
- **Audit Trail**: Complete audit trail of all updates and API calls

## Database Schema

The automation system uses two new tables for tracking:

### `uscis_automation_runs`
Tracks each automation run with summary statistics:
- `run_date`: Date of the automation run
- `start_time`/`end_time`: Execution timestamps
- `status`: Overall run status (running, completed, failed, partial)
- `total_cases_processed`: Number of cases processed
- `successful_updates`/`failed_updates`: Update statistics
- `api_calls_made`: Number of USCIS API calls
- `execution_duration_seconds`: Total execution time
- `summary_log`: Human-readable summary
- `error_details`: JSON object with detailed error information

### `uscis_case_update_logs`
Detailed logs for each individual case update:
- `automation_run_id`: Reference to the automation run
- `case_type`: Type of case (h1b, green_card_i140, green_card_i485)
- `receipt_number`: USCIS receipt number
- `previous_status`/`new_status`: Status before and after update
- `update_result`: Result of the update attempt
- `api_response_time_ms`: API response time
- `error_message`: Error details if applicable

## Configuration

### Environment Variables
Set these in your Supabase Edge Functions environment:
- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Service role key (not anon key)

### Rate Limiting Configuration
The function includes configurable rate limiting:
```typescript
const RATE_LIMIT_CONFIG = {
  maxConcurrentRequests: 5,     // Max concurrent API calls
  delayBetweenRequests: 1000,   // 1 second delay between requests
  maxRetries: 3,                // Max retry attempts
  retryDelay: 2000              // 2 seconds delay between retries
}
```

## Deployment

### 1. Deploy the Edge Function
```bash
# Deploy to Supabase
supabase functions deploy uscis-automation-update
```

### 2. Run Database Migration
```bash
# Apply the automation tracking tables
supabase db push
```

### 3. Set Up GitHub Actions
The automation runs via GitHub Actions workflow:
- **Schedule**: Daily at 2:00 AM IST (8:30 PM UTC)
- **Manual Trigger**: Available via GitHub Actions tab
- **Secrets Required**:
  - `SUPABASE_URL`: Your Supabase project URL
  - `SUPABASE_ANON_KEY`: Your anon key for function invocation

### 4. Test the Function
```bash
# Test locally
supabase functions serve uscis-automation-update

# Test deployed function
curl -X POST https://your-project.supabase.co/functions/v1/uscis-automation-update \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"
```

## Monitoring and Maintenance

### Function Logs
Monitor execution in Supabase dashboard:
- **Edge Functions** > **uscis-automation-update** > **Logs**
- Look for successful executions and error patterns
- Check API response times and rate limiting

### Database Monitoring
Query automation results:
```sql
-- Check recent automation runs
SELECT * FROM uscis_automation_runs 
ORDER BY start_time DESC 
LIMIT 10;

-- Check successful updates today
SELECT COUNT(*) FROM uscis_case_update_logs 
WHERE DATE(created_at) = CURRENT_DATE 
AND update_result = 'updated';

-- Check error patterns
SELECT error_message, COUNT(*) 
FROM uscis_case_update_logs 
WHERE update_result IN ('api_error', 'validation_error')
AND DATE(created_at) = CURRENT_DATE
GROUP BY error_message;
```

### GitHub Actions Monitoring
- Check workflow runs in GitHub Actions tab
- Review logs for execution details and error messages
- Monitor success/failure patterns

## Error Handling

The system handles various error scenarios:

### API Errors
- **503 Service Unavailable**: Automatic retry with exponential backoff
- **404 Not Found**: Logged as 'not_found' result
- **401 Unauthorized**: Token refresh and retry
- **Rate Limiting**: Intelligent batching and delays

### Database Errors
- Connection failures logged and reported
- Update conflicts handled gracefully
- Transaction rollback on critical errors

### Validation Errors
- Invalid receipt number formats logged
- Missing data handled appropriately
- Constraint violations reported

## Troubleshooting

### No Updates Occurring
1. Check USCIS API credentials and token validity
2. Verify receipt numbers are properly formatted
3. Check USCIS API availability (M-F 7:00AM-8:00PM EST)
4. Review function logs for authentication errors

### High Error Rates
1. Check USCIS API status and availability
2. Review rate limiting configuration
3. Verify database connectivity
4. Check for data quality issues

### Performance Issues
1. Monitor API response times
2. Adjust batch sizes and delays
3. Check database query performance
4. Review concurrent request limits

## Security Considerations

- Uses service role key for database operations
- USCIS API credentials stored securely in environment
- No sensitive data exposed in logs
- Audit trail maintains data integrity
- Rate limiting prevents API abuse

## Maintenance Schedule

### Daily
- Monitor automation run results
- Check for error patterns
- Verify successful case updates

### Weekly
- Review performance metrics
- Check API usage statistics
- Clean up old log entries if needed

### Monthly
- Review error trends and patterns
- Update rate limiting if needed
- Verify USCIS API credential validity
