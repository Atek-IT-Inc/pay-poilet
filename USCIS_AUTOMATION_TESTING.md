# USCIS Automation Update System - Testing Guide

## Overview

This document provides comprehensive testing procedures for the automated USCIS case status update system to ensure reliability and proper functionality across various scenarios.

## Pre-Testing Setup

### 1. Deploy the System
```bash
# Deploy the database migration
supabase db push

# Deploy the edge function
supabase functions deploy uscis-automation-update

# Verify deployment
supabase functions list
```

### 2. Prepare Test Data

Create test cases in the database with various scenarios:

```sql
-- Insert test H1B case
INSERT INTO h1b_tracking (
  consultant_id, 
  receipt_number, 
  case_status, 
  status_last_updated,
  date_of_filing,
  petition_type,
  designation_of_applicant,
  consultant_status,
  location,
  withdrawal_status
) VALUES (
  'your-test-consultant-id',
  'MSC2190123456', -- Use a valid format but test receipt number
  'Case Was Received',
  '2024-01-15',
  '2024-01-01',
  'New',
  'Software Engineer',
  'Active',
  'USA',
  'Pending'
);

-- Insert test Green Card I-140 case
INSERT INTO green_card_tracking (
  consultant_id,
  i140_case_number,
  i140_case_status,
  i140_last_modified_date,
  gc_category,
  perm_status
) VALUES (
  'your-test-consultant-id',
  'MSC2190654321', -- Use a valid format but test receipt number
  'Case Was Received',
  '2024-01-15',
  'EB2',
  'Approved'
);

-- Insert test Green Card I-485 case
INSERT INTO green_card_tracking (
  consultant_id,
  i485_case_number,
  i485_case_status,
  i485_last_modified_date,
  gc_category,
  perm_status
) VALUES (
  'your-test-consultant-id',
  'IOE0923724266', -- Use a valid format but test receipt number
  'Case Was Received',
  '2024-01-15',
  'EB2',
  'Approved'
);
```

## Test Scenarios

### 1. Basic Functionality Test

Test the core automation functionality:

```bash
# Test the function manually
curl -X POST https://your-project.supabase.co/functions/v1/uscis-automation-update \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -v
```

**Expected Results:**
- Function executes without errors
- Returns success response with statistics
- Creates automation run record in database
- Processes all cases with receipt numbers

**Verification Queries:**
```sql
-- Check automation run was created
SELECT * FROM uscis_automation_runs ORDER BY start_time DESC LIMIT 1;

-- Check case update logs
SELECT * FROM uscis_case_update_logs ORDER BY created_at DESC LIMIT 10;

-- Verify case updates
SELECT receipt_number, case_status, status_last_updated 
FROM h1b_tracking 
WHERE receipt_number IS NOT NULL;
```

### 2. Rate Limiting Test

Test the rate limiting functionality with multiple cases:

```sql
-- Insert multiple test cases to trigger batching
INSERT INTO h1b_tracking (consultant_id, receipt_number, case_status, date_of_filing, petition_type, designation_of_applicant, consultant_status, location, withdrawal_status)
SELECT 
  'test-consultant-id',
  'MSC219012' || LPAD(generate_series(1000, 1020)::text, 4, '0'),
  'Case Was Received',
  '2024-01-01',
  'New',
  'Test Engineer',
  'Active',
  'USA',
  'Pending';
```

**Expected Results:**
- Function processes cases in batches
- Respects rate limiting delays
- No API rate limit errors
- All cases processed successfully

### 3. Error Handling Test

#### 3.1 Invalid Receipt Number Format
```sql
-- Insert case with invalid receipt number
INSERT INTO h1b_tracking (consultant_id, receipt_number, case_status, date_of_filing, petition_type, designation_of_applicant, consultant_status, location, withdrawal_status)
VALUES ('test-consultant-id', 'INVALID123', 'Filed', '2024-01-01', 'New', 'Test Engineer', 'Active', 'USA', 'Pending');
```

**Expected Results:**
- Case logged with 'validation_error' result
- Error message indicates invalid format
- Other cases continue processing

#### 3.2 Non-existent Receipt Number
```sql
-- Insert case with non-existent receipt number
INSERT INTO h1b_tracking (consultant_id, receipt_number, case_status, date_of_filing, petition_type, designation_of_applicant, consultant_status, location, withdrawal_status)
VALUES ('test-consultant-id', 'MSC9999999999', 'Filed', '2024-01-01', 'New', 'Test Engineer', 'Active', 'USA', 'Pending');
```

**Expected Results:**
- Case logged with 'not_found' result
- Appropriate error message
- Function continues with other cases

### 4. Change Detection Test

#### 4.1 No Changes Scenario
Run the automation twice with the same data:

```bash
# First run
curl -X POST https://your-project.supabase.co/functions/v1/uscis-automation-update \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"

# Second run immediately after
curl -X POST https://your-project.supabase.co/functions/v1/uscis-automation-update \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"
```

**Expected Results:**
- Second run shows 'no_change' results for all cases
- No database updates on second run
- Proper logging of no-change scenarios

#### 4.2 Status Change Simulation
Manually update a case status to simulate a change:

```sql
-- Simulate a status change
UPDATE h1b_tracking 
SET case_status = 'Case Was Approved', status_last_updated = '2024-07-24'
WHERE receipt_number = 'MSC2190123456';

-- Then run automation to see if it detects the change
```

### 5. Performance Test

#### 5.1 Large Dataset Test
```sql
-- Create a larger dataset for performance testing
INSERT INTO h1b_tracking (consultant_id, receipt_number, case_status, date_of_filing, petition_type, designation_of_applicant, consultant_status, location, withdrawal_status)
SELECT 
  'test-consultant-id',
  'MSC219' || LPAD(generate_series(100000, 100100)::text, 7, '0'),
  'Case Was Received',
  '2024-01-01',
  'New',
  'Performance Test Engineer',
  'Active',
  'USA',
  'Pending';
```

**Expected Results:**
- Function completes within reasonable time (< 10 minutes for 100 cases)
- Memory usage remains stable
- All cases processed successfully
- Proper batching and rate limiting

### 6. API Availability Test

#### 6.1 Test During USCIS API Downtime
Run the automation during USCIS API maintenance hours (outside M-F 7:00AM-8:00PM EST):

**Expected Results:**
- Graceful handling of API unavailability
- Appropriate error messages
- Retry logic functions correctly
- System doesn't crash or hang

### 7. Database Connectivity Test

#### 7.1 Simulate Database Issues
Test with invalid database credentials or connection issues:

**Expected Results:**
- Proper error handling and logging
- Function fails gracefully
- Clear error messages in logs
- No data corruption

## Monitoring and Verification

### 1. Real-time Monitoring
```sql
-- Monitor automation runs in real-time
SELECT 
  id,
  status,
  total_cases_processed,
  successful_updates,
  failed_updates,
  api_calls_made,
  execution_duration_seconds
FROM uscis_automation_runs 
WHERE DATE(start_time) = CURRENT_DATE
ORDER BY start_time DESC;

-- Monitor individual case updates
SELECT 
  case_type,
  update_result,
  COUNT(*) as count,
  AVG(api_response_time_ms) as avg_response_time
FROM uscis_case_update_logs 
WHERE DATE(created_at) = CURRENT_DATE
GROUP BY case_type, update_result;
```

### 2. Error Analysis
```sql
-- Analyze error patterns
SELECT 
  error_message,
  COUNT(*) as occurrences,
  case_type
FROM uscis_case_update_logs 
WHERE update_result IN ('api_error', 'validation_error')
AND DATE(created_at) = CURRENT_DATE
GROUP BY error_message, case_type
ORDER BY occurrences DESC;
```

### 3. Performance Metrics
```sql
-- Check performance metrics
SELECT 
  DATE(start_time) as run_date,
  AVG(execution_duration_seconds) as avg_duration,
  AVG(total_cases_processed) as avg_cases,
  AVG(api_calls_made) as avg_api_calls
FROM uscis_automation_runs 
WHERE start_time >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY DATE(start_time)
ORDER BY run_date DESC;
```

## Test Cleanup

After testing, clean up test data:

```sql
-- Remove test automation runs
DELETE FROM uscis_automation_runs 
WHERE summary_log LIKE '%test%' OR total_cases_processed < 5;

-- Remove test case update logs
DELETE FROM uscis_case_update_logs 
WHERE receipt_number LIKE 'MSC219%' OR receipt_number = 'INVALID123';

-- Remove test H1B cases
DELETE FROM h1b_tracking 
WHERE receipt_number LIKE 'MSC219%' OR receipt_number = 'INVALID123';

-- Remove test Green Card cases
DELETE FROM green_card_tracking 
WHERE i140_case_number LIKE 'MSC219%' OR i485_case_number LIKE 'IOE%';
```

## Success Criteria

The automation system passes testing if:

1. ✅ **Basic Functionality**: Successfully processes all valid cases
2. ✅ **Rate Limiting**: Respects API limits without errors
3. ✅ **Error Handling**: Gracefully handles all error scenarios
4. ✅ **Change Detection**: Correctly identifies when updates are needed
5. ✅ **Performance**: Processes cases within acceptable time limits
6. ✅ **Monitoring**: Provides comprehensive logging and statistics
7. ✅ **Reliability**: Handles API downtime and connectivity issues
8. ✅ **Data Integrity**: No data corruption or inconsistencies

## Troubleshooting Common Issues

### Function Timeout
- Reduce batch size in rate limiting configuration
- Increase function timeout in Supabase settings
- Optimize database queries

### API Rate Limiting
- Increase delays between requests
- Reduce concurrent request limits
- Implement exponential backoff

### Memory Issues
- Process cases in smaller batches
- Clear variables after processing
- Monitor memory usage patterns

### Database Locks
- Implement proper transaction handling
- Add retry logic for database operations
- Monitor for long-running queries
