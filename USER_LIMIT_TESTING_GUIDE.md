# User Limit Enforcement Testing Guide

## Overview
This guide provides step-by-step instructions to test the improved user limit enforcement system that now properly restricts both consultant and employee user creation.

## Changes Implemented

### ✅ 1. Fixed User Limit Enforcement for Non-Consultant Users
- **Before**: Only consultant limits were enforced
- **After**: Employee limits now apply to admin, HR, accountant, and immigration_manager roles
- **Error Message**: "This project has reached the maximum users limit that has been set by the Super Admin. Please contact your Super Admin if you want to increase the users count."

### ✅ 2. Updated Default User Limits
- **Before**: New projects defaulted to 20 consultants and 5 employees
- **After**: New projects default to 0 consultants and 0 employees
- **Impact**: Forces explicit limit setting for each project

### ✅ 3. Dynamic Limit Display
- **Before**: Static fallback values (50/20) shown in project list
- **After**: Actual project-specific limits displayed dynamically
- **Format**: "Consultants: X/Y, Employees: A/B"

### ✅ 4. Cleaned Up Project Settings
- **Removed**: "(Super Admin View)" text from password field
- **Removed**: Eye icon from current password field
- **Updated**: Password field always shows dots, no visibility toggle
- **Improved**: Better explanatory text for read-only fields

### ✅ 5. Removed Total Users Tile
- **Before**: Dashboard showed 4 tiles including "Total Users"
- **After**: Dashboard shows 3 tiles: Total Projects, Active Projects, Suspended Projects

## Testing Instructions

### Test 1: Employee User Limit Enforcement

1. **Go to Super Admin Dashboard**
2. **Find a project with low employee limits** (e.g., "faya" project with 1 employee limit)
3. **Try to create a new admin user**:
   - Click on the project
   - Go to User Management
   - Click "Add User"
   - Select role: "Admin"
   - Fill in required fields
   - Click "Create User"
4. **Expected Result**: Should show error message about reaching maximum users limit

### Test 2: Consultant Limit Enforcement

1. **Find a project with low consultant limits**
2. **Try to create a new consultant**:
   - Go to Consultants section
   - Click "Add Consultant"
   - Fill in required fields
   - Click "Create Consultant"
3. **Expected Result**: Should show error message about reaching consultant limit

### Test 3: Dynamic Limit Display

1. **Go to Super Admin Dashboard**
2. **Check the "User Limits and Usage" column**
3. **Verify**: Each project shows actual limits, not static 50/20 values
4. **Expected Format**: 
   - "Consultants: 3/3" (current/limit)
   - "Employees: 3/1" (current/limit)

### Test 4: New Project Creation

1. **Click "Create New Project"**
2. **Check default values in User Limits section**
3. **Expected**: Max Consultants = 0, Max Employees = 0
4. **Set appropriate limits** before creating project
5. **Verify**: Project creation works with custom limits

### Test 5: Project Settings Password Field

1. **Go to any project settings**
2. **Check "Project Administrator Credentials" section**
3. **Verify**:
   - No "(Super Admin View)" text
   - No eye icon on current password field
   - Password field shows dots
   - Proper explanatory text below field

### Test 6: Dashboard Tiles

1. **Go to Super Admin Dashboard**
2. **Count the dashboard tiles**
3. **Expected**: Only 3 tiles visible:
   - Total Projects
   - Active Projects  
   - Suspended Projects
4. **Verify**: No "Total Users" tile

## Database Verification

Run these queries in Supabase SQL Editor to verify backend changes:

```sql
-- Test 1: Check user counts for a project
SELECT * FROM get_project_user_counts('fe093ebe-d8b6-4d1d-a8a0-dfc2ac7bc6f3');

-- Test 2: Test employee limit validation
SELECT validate_project_user_limits('fe093ebe-d8b6-4d1d-a8a0-dfc2ac7bc6f3', 'employee') as can_create_employee;

-- Test 3: Check project limits
SELECT name, display_name, max_consultants, max_employees FROM projects ORDER BY name;

-- Test 4: Verify triggers exist
SELECT trigger_name, event_object_table FROM information_schema.triggers 
WHERE trigger_schema = 'public' AND trigger_name = 'users_limit_check';
```

## Expected Database Results

### User Counts (faya project):
- consultant_count: 3
- employee_count: 3 (includes admin users)
- admin_count: 1
- total_users: 6

### Limit Validation (faya project):
- can_create_employee: false (3 current > 1 limit)

## Troubleshooting

### If Employee Limits Not Working:
1. Check if `users_limit_check` trigger exists on users table
2. Verify `validate_project_user_limits` function counts admin roles as employees
3. Check project's max_employees value

### If UI Shows Wrong Limits:
1. Verify project data in database
2. Check if fallback values removed from code
3. Refresh browser cache

### If Default Limits Wrong:
1. Check formData initialization in SuperAdminDashboard.tsx
2. Verify database column defaults set to 0
3. Test with new project creation

## Success Criteria

✅ **Employee user creation blocked when limit reached**  
✅ **Consultant user creation blocked when limit reached**  
✅ **Dynamic limits displayed in project list**  
✅ **New projects default to 0/0 limits**  
✅ **Password field cleaned up in project settings**  
✅ **Total Users tile removed from dashboard**  
✅ **Database functions properly enforce all limits**  

The user limit enforcement system now provides consistent protection for both consultant and employee user types while maintaining a clean, intuitive interface for Super Admins.
