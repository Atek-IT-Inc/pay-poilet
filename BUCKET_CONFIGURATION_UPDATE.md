# Supabase Storage Bucket Configuration Update

## Issue
The `invoice-pdfs` storage bucket is currently configured to only accept `application/pdf` MIME types, which prevents uploading Excel, CSV, and other document formats as email attachments.

## Solution
Update the bucket configuration to accept multiple file formats.

## Manual Update Steps

### Option 1: Supabase Dashboard (Recommended)
1. Go to your Supabase Dashboard: https://supabase.com/dashboard
2. Select your project: `atekdev's Project`
3. Navigate to **Storage** → **Buckets**
4. Find the `invoice-pdfs` bucket
5. Click on the bucket settings (gear icon or settings button)
6. Update the **Allowed MIME types** field to include:

```
application/pdf
application/msword
application/vnd.openxmlformats-officedocument.wordprocessingml.document
application/vnd.ms-excel
application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
text/csv
application/csv
text/plain
application/rtf
application/vnd.ms-powerpoint
application/vnd.openxmlformats-officedocument.presentationml.presentation
image/png
image/jpeg
image/jpg
image/gif
image/bmp
application/zip
application/x-zip-compressed
application/octet-stream
```

7. Save the configuration

### Option 2: SQL Update (Alternative)
If the dashboard doesn't allow MIME type updates, you can run this SQL in the SQL Editor:

```sql
-- Update the bucket configuration
UPDATE storage.buckets 
SET allowed_mime_types = ARRAY[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'application/csv',
  'text/plain',
  'application/rtf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/bmp',
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream'
]
WHERE name = 'invoice-pdfs';
```

## Verification
After updating the bucket configuration, verify it worked by:

1. Check the bucket settings in the dashboard
2. Try uploading a test Excel or CSV file through the invoice generation page
3. The error "mime type application/vnd.openxmlformats-officedocument.spreadsheetml.sheet is not supported" should no longer appear

## Code Changes Made
The following code changes have been implemented to support multiple file formats:

### 1. Updated PDFStorageService (`src/services/pdfStorageService.ts`)
- Modified `uploadPDFAndGetUrl` method to accept `mimeType` option
- Added dynamic MIME type detection from file blob
- Added `getFileTypeFromMimeType` helper method
- Updated error messages to be more descriptive

### 2. Updated Invoice Generation Page (`src/pages/InvoiceGeneration.tsx`)
- Pass correct MIME type when uploading additional attachments
- Updated file input accept attribute to include CSV and other formats
- Enhanced error messages to show specific file types and supported formats

### 3. Updated Local Configuration (`supabase/config.toml`)
- Added comprehensive list of allowed MIME types to the `invoice-pdfs` bucket configuration

## Supported File Formats
After this update, the following file formats will be supported for email attachments:

- **Documents**: PDF, DOC, DOCX, RTF, TXT
- **Spreadsheets**: XLS, XLSX, CSV
- **Presentations**: PPT, PPTX
- **Images**: PNG, JPG, JPEG, GIF, BMP
- **Archives**: ZIP
- **Generic**: Any binary file (application/octet-stream)

## Testing
Use the `test-file-upload.html` file to test MIME type detection and validation before uploading to the actual application.
