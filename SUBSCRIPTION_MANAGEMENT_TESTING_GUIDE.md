# Subscription Management System - Testing Guide

## 🎯 Overview

This guide provides comprehensive testing procedures for the enhanced subscription management system implemented in PayPilot.

## 📋 Prerequisites

Before testing, ensure the following are set up:

1. **Database Migrations Applied**:
   ```bash
   # Apply the subscription schema migrations
   supabase db push --include-all
   
   # Or manually run the migration files:
   # - 20250929_create_subscription_schema.sql
   # - 20250929_enhanced_subscription_schema.sql
   # - 20250929_create_email_templates.sql
   # - 20250929_subscription_integration_functions.sql
   ```

2. **Email Configuration**:
   - Ensure SMTP settings are configured in Supabase Edge Functions
   - Verify email templates are created in the database
   - Test email sending functionality

3. **Plan Tiers Setup**:
   - Verify default plan tiers are created
   - Ensure pricing and billing periods are configured correctly

## 🧪 Test Scenarios

### 1. Project Creation with Plan Assignment

**Test Case**: Create a new project and assign a plan tier

**Steps**:
1. Navigate to Super Admin Dashboard
2. Click "Create Project"
3. Fill in project details:
   - Display Name: "Test Project 1"
   - Company Email: "test@example.com"
   - Select a Plan Tier (e.g., "Professional")
4. Fill in admin user details
5. Submit the form

**Expected Results**:
- Project is created successfully
- Subscription record is created with:
  - Start date = today
  - End date = start date + billing period
  - Status = "active"
  - Correct plan tier assignment

**Validation**:
```sql
-- Check project creation
SELECT * FROM projects WHERE display_name = 'Test Project 1';

-- Check subscription creation
SELECT s.*, pt.name as plan_name, pt.billing_period
FROM subscriptions s
JOIN plan_tiers pt ON s.plan_tier_id = pt.id
JOIN projects p ON s.project_id = p.id
WHERE p.display_name = 'Test Project 1';
```

### 2. Subscription Management UI

**Test Case**: View and manage subscriptions in the dashboard

**Steps**:
1. Navigate to Super Admin Dashboard
2. Click on "Subscriptions" tab
3. Verify subscription list displays correctly
4. Test search functionality
5. Test status filtering
6. Check date calculations

**Expected Results**:
- All subscriptions are displayed with correct information
- Days until renewal are calculated correctly
- Search and filters work properly
- Status badges display appropriate colors

### 3. Email Reminder System

**Test Case**: Send renewal reminder emails

**Steps**:
1. In Subscriptions tab, find a subscription
2. Click the email icon (Mail button)
3. Confirm the reminder dialog
4. Check email delivery

**Expected Results**:
- Confirmation dialog shows correct subscription details
- Email is sent successfully
- Reminder is logged in `reminder_logs` table
- Email content includes proper subscription details

**Validation**:
```sql
-- Check reminder logs
SELECT * FROM reminder_logs 
ORDER BY sent_at DESC 
LIMIT 5;
```

### 4. Email Templates Management

**Test Case**: Create and manage email templates

**Steps**:
1. Navigate to "Email Templates" tab
2. Click "Create Template"
3. Fill in template details:
   - Name: "Test Renewal Template"
   - Type: "Renewal Reminder"
   - Subject: "Test - {{PROJECT_NAME}} Renewal"
   - Content: Include template variables
4. Save the template
5. Test template preview

**Expected Results**:
- Template is created successfully
- Template variables are properly highlighted
- Preview shows template with placeholders
- Template can be edited and deleted

### 5. Date Calculations

**Test Case**: Verify date calculations for different billing periods

**Steps**:
1. Create subscriptions with different billing periods:
   - Monthly plan
   - Quarterly plan  
   - Yearly plan
2. Check calculated end dates
3. Verify days remaining calculations

**Expected Results**:
- Monthly: End date = Start date + 1 month
- Quarterly: End date = Start date + 3 months
- Yearly: End date = Start date + 1 year
- Days remaining calculated correctly (negative for overdue)

**Test Script**:
```javascript
// Test date calculation function
const subscriptionService = require('./src/services/subscriptionService');

// Test monthly billing
const monthlyEndDate = subscriptionService.calculateEndDate(new Date('2024-01-15'), 'monthly');
console.log('Monthly end date:', monthlyEndDate); // Should be 2024-02-15

// Test yearly billing
const yearlyEndDate = subscriptionService.calculateEndDate(new Date('2024-01-15'), 'yearly');
console.log('Yearly end date:', yearlyEndDate); // Should be 2025-01-15
```

### 6. Status Management

**Test Case**: Verify subscription status updates

**Steps**:
1. Create test subscriptions with different end dates:
   - One expiring in 2 days
   - One expiring in 10 days
   - One expired (past date)
2. Run status update function
3. Check status changes

**Expected Results**:
- Subscriptions expiring within 7 days: status = "expiring"
- Subscriptions past end date: status = "expired"
- Active subscriptions remain "active"

**SQL Test**:
```sql
-- Run status update function
SELECT * FROM update_subscription_statuses();

-- Check updated statuses
SELECT 
  p.display_name,
  s.status,
  s.end_date,
  (s.end_date - CURRENT_DATE) as days_remaining
FROM subscriptions s
JOIN projects p ON s.project_id = p.id
ORDER BY s.end_date;
```

### 7. Integration with Automation Workflows

**Test Case**: Verify GitHub Actions integration

**Steps**:
1. Manually trigger the subscription automation workflow
2. Check workflow logs
3. Verify function calls succeed

**Expected Results**:
- Workflow runs without errors
- Supabase functions are called successfully
- Reminder emails are sent (if applicable)

**Manual Trigger**:
```bash
# Go to GitHub Actions tab in your repository
# Find "Subscription Management Automation" workflow
# Click "Run workflow" and select job type
```

### 8. Database Functions

**Test Case**: Test all database functions

**SQL Tests**:
```sql
-- Test expiring subscriptions function
SELECT * FROM get_expiring_subscriptions(7);

-- Test subscription access check
SELECT * FROM check_subscription_access('project-uuid-here', 'admin');

-- Test dashboard summary
SELECT * FROM get_subscription_dashboard_summary('USD');

-- Test invoice number generation
SELECT generate_subscription_invoice_number();
```

## 🔍 Validation Checklist

### Database Validation
- [ ] All migration files applied successfully
- [ ] Tables created with proper constraints
- [ ] Default data inserted correctly
- [ ] Functions execute without errors

### UI Validation
- [ ] Subscription Management panel loads correctly
- [ ] Email Templates management works
- [ ] Search and filtering functional
- [ ] Date calculations display properly
- [ ] Status badges show correct colors

### Email System Validation
- [ ] Email templates created successfully
- [ ] Reminder emails send correctly
- [ ] Email content includes proper variables
- [ ] SMTP configuration working

### Integration Validation
- [ ] GitHub workflows execute successfully
- [ ] Supabase functions respond correctly
- [ ] Database functions return expected results
- [ ] Error handling works properly

## 🐛 Common Issues and Solutions

### Issue: Email not sending
**Solution**: 
- Check SMTP configuration in Supabase Edge Functions
- Verify email app password is correct
- Check project email configuration

### Issue: Date calculations incorrect
**Solution**:
- Verify timezone handling in calculations
- Check billing period configuration in plan tiers
- Ensure date format consistency

### Issue: Subscription not created
**Solution**:
- Check plan tier exists and is active
- Verify project creation succeeded
- Check database constraints and foreign keys

### Issue: UI not loading
**Solution**:
- Check browser console for errors
- Verify component imports
- Check Supabase client configuration

## 📊 Performance Testing

### Load Testing
1. Create multiple projects with subscriptions
2. Test UI performance with large datasets
3. Verify database query performance

### Email Performance
1. Test bulk email sending
2. Monitor email delivery rates
3. Check for rate limiting issues

## 🚀 Deployment Verification

After deployment to production:

1. **Smoke Tests**:
   - Create a test project
   - Send a test reminder email
   - Verify automation workflows

2. **Data Migration**:
   - Backup existing data
   - Run migration scripts
   - Verify data integrity

3. **Monitoring**:
   - Set up alerts for failed workflows
   - Monitor email delivery rates
   - Track subscription status changes

## 📝 Test Results Documentation

Document test results in the following format:

```
Test Case: [Name]
Date: [Date]
Tester: [Name]
Result: [PASS/FAIL]
Notes: [Any observations]
Issues Found: [List any issues]
```

## 🎯 Success Criteria

The subscription management system is considered successfully implemented when:

- [ ] All test cases pass
- [ ] No critical bugs found
- [ ] Performance meets requirements
- [ ] Email delivery works reliably
- [ ] Automation workflows execute successfully
- [ ] UI is responsive and user-friendly
- [ ] Data integrity is maintained
