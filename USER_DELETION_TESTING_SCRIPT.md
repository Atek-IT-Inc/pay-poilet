# User Deletion Testing Script

## 🧪 Quick Testing Guide

### **Pre-Test Setup**
1. **Open Browser Console**: Press F12 to monitor for errors
2. **Super Admin Login**: Ensure you have Super Admin access
3. **Test Project**: Use a project with active users for testing

### **Test 1: Verify No More Console Errors**

#### **Steps**:
1. Navigate to User Management
2. Select any user for deletion
3. Click delete button
4. Fill in "DELETE" confirmation
5. Click "Confirm Permanent Deletion"

#### **Expected Results**:
- ❌ **Should NOT see**: `POST /rest/v1/rpc/delete_user_permanently 404 (Not Found)`
- ❌ **Should NOT see**: `TypeError: supabase.raw is not a function`
- ✅ **Should see**: User deletion completes successfully
- ✅ **Should see**: User removed from user list

#### **If Test Fails**:
- Check browser console for specific error messages
- Verify the code changes were deployed correctly
- Check network tab for failed API calls

### **Test 2: Verify Database Cleanup**

#### **Steps**:
1. Note the user ID before deletion (from browser console or database)
2. Perform user deletion as in Test 1
3. Check database to verify cleanup

#### **Database Verification Queries**:
```sql
-- Replace 'DELETED_USER_ID' with actual user ID that was deleted

-- 1. Verify user is deleted
SELECT * FROM users WHERE id = 'DELETED_USER_ID';
-- Expected: No results

-- 2. Verify comments are anonymized
SELECT id, user_id, content FROM comments WHERE user_id IS NULL;
-- Expected: Comments exist but user_id is NULL

-- 3. Verify audit logs are anonymized  
SELECT id, user_id, details FROM audit_logs WHERE details->>'user_email' = '[Deleted User]';
-- Expected: Audit logs exist with anonymized user data

-- 4. Verify file attachments are anonymized
SELECT id, uploaded_by, filename FROM file_attachments WHERE uploaded_by IS NULL;
-- Expected: Files exist but uploaded_by is NULL

-- 5. Verify project suspension records are anonymized
SELECT id, suspended_by FROM projects WHERE suspended_by IS NULL;
-- Expected: Projects exist but suspended_by is NULL
```

#### **Expected Results**:
- ✅ **User Record**: Completely deleted from users table
- ✅ **Comments**: Preserved but user_id set to NULL
- ✅ **Audit Logs**: Preserved but user_id set to NULL, details updated
- ✅ **File Attachments**: Preserved but uploaded_by set to NULL
- ✅ **Projects**: Preserved but suspended_by set to NULL

### **Test 3: Complete User Management Workflow**

#### **Steps**:
1. **Create Validation Error**:
   - Go to Project Settings
   - Try to reduce consultant limit below current count
   - Verify enhanced error message appears

2. **Use Deletion to Resolve**:
   - Click "Manage consultants" button
   - Delete or deactivate a consultant
   - Verify deletion works without errors

3. **Complete Limit Reduction**:
   - Return to Project Settings
   - Reduce consultant limit to desired number
   - Save successfully

#### **Expected Results**:
- ✅ **Enhanced Error Message**: "Cannot reduce consultant limit to X while Y consultants are active. Please remove or deactivate unwanted consultants first, then reduce the user limit to your desired number."
- ✅ **Working Deletion**: User deletion completes without console errors
- ✅ **Successful Save**: Can save reduced user limits after deletion

### **Test 4: Error Handling Verification**

#### **Steps**:
1. **Test with Network Issues**:
   - Open browser dev tools
   - Go to Network tab
   - Set throttling to "Slow 3G"
   - Attempt user deletion
   - Verify graceful handling

2. **Test with Permission Issues**:
   - Try deletion with non-admin user (if possible)
   - Verify proper error messages

#### **Expected Results**:
- ✅ **Network Issues**: Proper error messages, no crashes
- ✅ **Permission Issues**: Clear error messages about insufficient permissions
- ✅ **Graceful Degradation**: System remains stable during errors

## 🚨 Critical Success Criteria

### **Must Pass All Tests**:
- [ ] **No Console Errors**: No 404 or TypeError errors during deletion
- [ ] **Database Cleanup**: All user references properly anonymized
- [ ] **Complete Workflow**: User limit validation → deletion → limit reduction works
- [ ] **Error Handling**: Graceful handling of all error scenarios

### **If Any Test Fails**:
1. **Document the specific error**
2. **Check browser console for details**
3. **Verify code deployment**
4. **Check database permissions**
5. **Report issue for immediate fix**

## 📋 Test Results Template

### **Test 1: Console Errors**
- **Status**: ✅ PASS / ❌ FAIL
- **Notes**: _____________________

### **Test 2: Database Cleanup**
- **Status**: ✅ PASS / ❌ FAIL
- **User ID Tested**: _____________________
- **Cleanup Verified**: _____________________

### **Test 3: Complete Workflow**
- **Status**: ✅ PASS / ❌ FAIL
- **Error Message**: _____________________
- **Deletion Success**: _____________________
- **Limit Reduction**: _____________________

### **Test 4: Error Handling**
- **Status**: ✅ PASS / ❌ FAIL
- **Network Test**: _____________________
- **Permission Test**: _____________________

### **Overall Result**
- **All Tests Passed**: ✅ YES / ❌ NO
- **Ready for Production**: ✅ YES / ❌ NO
- **Issues Found**: _____________________

---

**Testing Completed By**: _____________________
**Date**: _____________________
**Environment**: _____________________
**Notes**: _____________________

## 🎯 Quick Verification Commands

### **Browser Console Commands**:
```javascript
// Check for user deletion errors
console.clear();
// Perform deletion, then check console for errors

// Verify user is removed from UI
document.querySelector('[data-user-id="DELETED_USER_ID"]');
// Should return null if user is properly removed
```

### **Database Quick Check**:
```sql
-- Quick verification that deletion worked
SELECT 
  'users' as table_name, 
  COUNT(*) as count 
FROM users 
WHERE email = 'deleted-user-email@example.com'
UNION ALL
SELECT 
  'audit_logs_anonymized', 
  COUNT(*) 
FROM audit_logs 
WHERE details->>'user_email' = '[Deleted User]';
```

This testing script will quickly verify that both critical issues have been resolved and the user deletion feature is working correctly.
