# Invoice Session Storage Fix - Test Guide

## Issues Fixed

### Issue 1: QuotaExceededError
**Problem**: Session storage was trying to store full base64 PDF data (several MB), exceeding the ~5-10MB quota limit.
**Solution**: Store only lightweight metadata (filename, downloadUrl) in session storage, excluding base64 data.

### Issue 2: Email Send Failure After Quota Error
**Problem**: When quota error occurred, pending data wasn't saved, causing "Invoice data not found" error.
**Solution**: Lightweight metadata storage ensures data is always saved successfully.

## Changes Made

### 1. Modified `savePendingDataToSession()` Function
```javascript
// OLD: Stored full PDF info including base64 (several MB)
sessionStorage.setItem(PENDING_PDF_KEY, JSON.stringify(pdfInfo));

// NEW: Store only lightweight metadata (<1KB)
const lightweightPdfInfo = {
  filename: pdfInfo.filename,
  downloadUrl: pdfInfo.downloadUrl
  // Explicitly exclude base64 data
};
sessionStorage.setItem(PENDING_PDF_KEY, JSON.stringify(lightweightPdfInfo));
```

### 2. Enhanced `loadPendingDataFromSession()` Function
- Handles missing base64 data gracefully
- Sets base64 to empty string if not stored
- Maintains compatibility with existing code

### 3. Added `retrievePdfFromStorage()` Helper Function
- Fallback mechanism to retrieve PDF from Supabase Storage if base64 is needed
- Currently not used since email sending only needs download URL
- Available for future use if base64 data is required

### 4. Added Storage Usage Logging
- Logs the size of data being stored in session storage
- Helps monitor and debug storage usage
- Alerts if QuotaExceededError still occurs

## Testing Steps

### Test Case 1: Normal Invoice Generation (No Quota Error)
1. Navigate to Generate Invoice page
2. Select consultant and timesheet
3. Click "Generate Invoice"
4. **Expected**: No QuotaExceededError in console
5. **Expected**: Console shows storage usage logs with small byte counts
6. **Expected**: Invoice generation completes successfully

### Test Case 2: Immediate Email Send (Should work as before)
1. Complete Test Case 1
2. Click "Send Email" immediately
3. **Expected**: Email sends successfully
4. **Expected**: No errors in console

### Test Case 3: Email Send After Navigation (Previously failed)
1. Complete Test Case 1
2. Navigate to another page (e.g., Dashboard)
3. Navigate back to Generate Invoice page
4. Click "Send Email"
5. **Expected**: Email sends successfully
6. **Expected**: No "Invoice data not found" error
7. **Expected**: PDF is retrieved from Supabase Storage URL

### Test Case 4: Email Send After Page Refresh
1. Complete Test Case 1
2. Refresh the page (F5)
3. Click "Send Email"
4. **Expected**: Email sends successfully
5. **Expected**: Session storage data is restored correctly

### Test Case 5: Multiple Invoice Generations
1. Generate multiple invoices in sequence
2. **Expected**: No accumulation of large data in session storage
3. **Expected**: Each invoice generation works without quota errors

## Console Log Monitoring

### Success Indicators
Look for these logs:
```
💾 Saved pending data to session storage (lightweight metadata only)
📊 Session storage usage - Invoice data: XXX bytes, PDF info: YYY bytes
📥 Restored pending PDF info from session storage (metadata only)
✅ Using existing PDF from storage, download URL: [URL]
```

### Error Indicators (Should NOT appear)
```
❌ Failed to save pending data to session storage: QuotaExceededError
💾 Session storage quota exceeded. This should not happen with lightweight data.
```

## Expected Storage Usage

### Before Fix (Problematic)
- Invoice data: ~500-1000 bytes
- PDF info with base64: ~3-8 MB (causes quota error)
- **Total**: 3-8 MB per invoice

### After Fix (Optimal)
- Invoice data: ~500-1000 bytes  
- PDF info (metadata only): ~200-300 bytes
- **Total**: <1KB per invoice

## Verification Commands

### Check Session Storage Usage (Browser DevTools Console)
```javascript
// Check what's stored
console.log('Invoice data:', sessionStorage.getItem('invoice_generation_pending_data'));
console.log('PDF info:', sessionStorage.getItem('invoice_generation_pending_pdf'));

// Check sizes
const invoiceData = sessionStorage.getItem('invoice_generation_pending_data');
const pdfInfo = sessionStorage.getItem('invoice_generation_pending_pdf');
console.log('Invoice data size:', invoiceData ? invoiceData.length : 0, 'bytes');
console.log('PDF info size:', pdfInfo ? pdfInfo.length : 0, 'bytes');
```

## Rollback Plan

If issues occur, revert these changes:
1. `savePendingDataToSession()` - Remove lightweightPdfInfo filtering
2. `loadPendingDataFromSession()` - Remove base64 defaulting
3. Remove `retrievePdfFromStorage()` helper function
4. Remove storage usage logging

## Success Criteria

✅ No QuotaExceededError during invoice generation
✅ Email sending works immediately after generation  
✅ Email sending works after page navigation
✅ Email sending works after page refresh
✅ Session storage usage stays under 1KB per invoice
✅ PDF attachments work correctly in emails
✅ No degradation in existing functionality
