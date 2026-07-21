# PayPilot Multi-Tenant System Testing Guide

## Overview
This guide provides comprehensive testing instructions for the PayPilot multi-tenant system implementation. The system has been transformed from a single-tenant ATEK application to a multi-tenant platform supporting multiple projects with isolated data.

## Pre-Testing Setup

### 1. Database Migration Status
The following changes have been implemented:
- ✅ Projects table created
- ✅ All operational tables updated with `project_id` columns
- ✅ Super admin role added to users table
- ✅ Project-aware invoice numbering functions created
- ✅ Existing ATEK data migrated to first project
- ✅ Super admin user (tech.atekdev@gmail.com) upgraded

### 2. Application Changes
- ✅ Application rebranded to "PayPilot"
- ✅ Project context system implemented
- ✅ Super Admin Dashboard created
- ✅ Project-specific settings and branding
- ✅ Data isolation mechanisms

## Testing Workflow

### Phase 1: Basic System Verification

#### Test 1.1: Super Admin Login
1. **Login as Super Admin**
   - Email: `tech.atekdev@gmail.com`
   - Password: [existing password]
   - Expected: Redirected to `/super-admin` dashboard

2. **Verify Super Admin Dashboard**
   - Should see "PayPilot Super Admin" title
   - Should display system overview with project statistics
   - Should show ATEK IT Inc project in projects list
   - Should have "Test System" and "Create Project" buttons

#### Test 1.2: Multi-Tenant Schema Validation
1. **Access Test Page**
   - Navigate to `/test-multi-tenant` (or click "Test System" button)
   - Click "Run Basic Test"
   - Expected results:
     ```
     ✅ Found 1 projects: ATEK IT Inc (atek-it-inc) - Active
     ✅ ATEK project found: ATEK IT Inc
     ✅ Found 1 super admin users: [Super Admin Name]
     ✅ Found [X] consultants in ATEK project
     ✅ Found [X] timesheets in ATEK project
     ✅ Found [X] invoices in ATEK project
     ✅ Invoice number preview: ATEK-INV-YYYYMM-000001
     ```

### Phase 2: Project Creation and Admin Assignment

#### Test 2.1: Create New Project
1. **Create Test Project**
   - In Super Admin Dashboard, click "Create Project"
   - Fill in project details:
     - Display Name: "Test Company Inc"
     - Invoice Prefix: "TEST"
     - Description: "Test project for validation"
   - Click "Create Project"
   - Expected: Project creation modal closes, admin creation modal appears

2. **Create Project Admin**
   - Fill in admin details:
     - Full Name: "Test Admin"
     - Username: "testadmin"
     - Email: "admin@testcompany.com"
     - Check "Generate secure password automatically"
   - Click "Create Admin"
   - Expected: Success message with generated credentials

#### Test 2.2: Verify Project Creation
1. **Check Projects List**
   - Should now show 2 projects in Super Admin Dashboard
   - Test Company Inc should be listed as Active
   - Should show "No admin assigned" initially, then show "Test Admin" after creation

2. **Run Project Creation Test**
   - In test page, click "Create Test Project"
   - Should create another test project successfully

### Phase 3: Data Isolation Testing

#### Test 3.1: Super Admin Project Switching
1. **Test Project Selector**
   - In sidebar, should see project selector dropdown (if multiple projects)
   - Switch between ATEK and Test projects
   - Verify dashboard data changes based on selected project

2. **Verify Data Isolation**
   - When ATEK project selected: Should see existing consultants, timesheets, invoices
   - When Test project selected: Should see empty or minimal data
   - Run "Run All Tests" in test page to verify isolation

#### Test 3.2: Project Admin Login
1. **Login as Project Admin**
   - Logout from super admin
   - Login with test admin credentials
   - Expected: Redirected to `/dashboard` (not super admin)
   - Should only see Test Company Inc data
   - Should NOT have access to ATEK data

2. **Verify Access Restrictions**
   - Project admin should not see super admin menu items
   - Should not be able to access `/super-admin` route
   - Should only see data for their assigned project

### Phase 4: Functional Testing

#### Test 4.1: ATEK Project Functionality
1. **Login as Super Admin, Select ATEK Project**
2. **Test Core Functions**:
   - Navigate to Consultants: Should see existing consultants
   - Navigate to Timesheets: Should see existing timesheets
   - Navigate to Invoice Generation: Should work with ATEK prefix
   - Navigate to Dashboard: Should show ATEK project metrics

#### Test 4.2: New Project Functionality
1. **Login as Project Admin (Test Company)**
2. **Test Core Functions**:
   - Create new consultant: Should be associated with Test project
   - Create new timesheet: Should use Test project data
   - Generate invoice: Should use TEST prefix
   - Check dashboard: Should show Test project metrics only

#### Test 4.3: Invoice Numbering
1. **Test Project-Specific Prefixes**
   - ATEK project invoices should use "ATEK-INV-" prefix
   - Test project invoices should use "TEST-INV-" prefix
   - Each project should have independent numbering sequences

### Phase 5: Settings and Branding

#### Test 5.1: Project Settings
1. **Access Project Settings**
   - As project admin, go to Settings → Project Settings
   - Should see project-specific configuration options
   - Test updating project information, payment settings

2. **Super Admin Project Management**
   - As super admin, access project settings through project list
   - Should be able to modify any project's settings
   - Test project activation/deactivation

#### Test 5.2: Branding Verification
1. **Application Branding**
   - Login page should show "PayPilot" branding
   - Application title should be "PayPilot - Multi-Tenant Operations Platform"
   - Header should show current project name for non-super admins

2. **Project-Specific Branding**
   - Logo should change based on current project (if configured)
   - Invoice generation should use project-specific settings

## Expected Test Results

### ✅ Success Criteria
- [ ] Super admin can create projects and assign admins
- [ ] Project admins can only access their assigned project data
- [ ] Data isolation works correctly between projects
- [ ] ATEK project retains all existing functionality
- [ ] Invoice numbering is project-specific
- [ ] Project settings work independently
- [ ] Application branding shows PayPilot
- [ ] All existing ATEK data is preserved and accessible

### ❌ Failure Indicators
- Project admin can see data from other projects
- Super admin cannot create new projects
- ATEK data is missing or inaccessible
- Invoice numbering conflicts between projects
- Authentication/authorization issues
- Database constraint violations

## Troubleshooting

### Common Issues
1. **"No project selected" errors**: Ensure user has proper project assignment
2. **Data not showing**: Check project_id associations in database
3. **Invoice numbering errors**: Verify project-aware functions are working
4. **Access denied**: Check user roles and project assignments

### Database Verification Queries
```sql
-- Check project setup
SELECT * FROM projects;

-- Check user project assignments
SELECT id, email, full_name, role, project_id FROM users;

-- Check data migration
SELECT COUNT(*) as count, project_id FROM consultants GROUP BY project_id;
SELECT COUNT(*) as count, project_id FROM timesheets GROUP BY project_id;
SELECT COUNT(*) as count, project_id FROM invoices GROUP BY project_id;
```

## Post-Testing Cleanup

### Optional: Remove Test Data
If you want to clean up test projects after validation:
```sql
-- Remove test projects (this will cascade delete all related data)
DELETE FROM projects WHERE name LIKE 'test-%';
DELETE FROM users WHERE email LIKE '%testcompany.com';
```

## Conclusion

This testing guide ensures the multi-tenant PayPilot system is working correctly with proper data isolation, user access controls, and preserved functionality for the original ATEK project. All tests should pass before considering the implementation complete.
