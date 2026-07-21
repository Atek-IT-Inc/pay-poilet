# File Management System Implementation

## Overview

A comprehensive file management system has been implemented for the consultant operations system that automatically generates, stores, and manages PDF documents for all business operations including employee salaries, consultant payments, and invoices.

## Key Features

### 🗂️ **Directory-Based Organization**
- Files are organized by person (consultant/employee names)
- Hierarchical folder structure for easy navigation
- Search and filter capabilities by person name

### 📄 **Automatic PDF Generation**
- **Employee Salary PDFs**: Auto-generated when salary records are created/updated
- **Consultant Payment PDFs**: Auto-generated when payment records are created/updated
- **Invoice PDFs**: Generated through existing invoice generation workflow
- **Deduplication**: Prevents duplicate files by updating existing files when data changes

### 🗄️ **Storage Infrastructure**
- **Supabase Storage**: Multiple buckets for different document types
- **File Compression**: Optional compression to minimize storage size
- **Database Integration**: File metadata stored in `file_attachments` table
- **Public URLs**: Secure, accessible download links

### 🔄 **Migration System**
- **Batch Processing**: Generates missing PDFs for existing database records
- **Performance Optimized**: Processes records in configurable batches
- **Error Handling**: Comprehensive error tracking and reporting
- **Progress Tracking**: Real-time feedback during migration

## Technical Architecture

### Services

#### 1. **FileManagementService** (`src/services/fileManagementService.ts`)
- Main orchestration service for file operations
- Directory organization and file listing
- Migration and batch processing
- File statistics and analytics

#### 2. **AutoPDFService** (`src/services/autoPDFService.ts`)
- HTML template generation for different document types
- Automatic PDF generation for new/updated records
- Standardized document formatting

#### 3. **PDFStorageService** (`src/services/pdfStorageService.ts`)
- PDF generation from HTML content
- Supabase storage upload/download
- File compression and optimization
- URL generation and management

### Database Integration

#### File Attachments Table
```sql
file_attachments (
  id UUID PRIMARY KEY,
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path TEXT NOT NULL,
  file_size INTEGER,
  mime_type VARCHAR(100),
  uploaded_by UUID,
  created_at TIMESTAMP
)
```

#### Storage Buckets
- `invoice-pdfs`: Single bucket for all PDF documents (invoices, employee salaries, consultant payments, advances)
  - Files are organized by filename prefixes to distinguish document types
  - Invoice_*, Salary_*, Payment_*, Advance_* naming convention

### User Interface

#### File Sections Page (`/files`)
- **Directory View**: Browse files by person
- **File Details**: View file metadata and actions
- **Search & Filter**: Find specific files or people
- **Migration Tools**: Generate missing files
- **Statistics Dashboard**: File counts and storage usage

## Implementation Details

### Automatic PDF Generation

#### Employee Salaries
```typescript
// Triggered on create/update in employeeSalariesService
await AutoPDFService.autoGenerateEmployeeSalaryPDF(salaryData);
```

#### Consultant Payments
```typescript
// Triggered on create/update in consultantPaymentsService
await AutoPDFService.autoGenerateConsultantPaymentPDF(paymentData, consultantName);
```

### File Organization Logic

```typescript
// Files are organized by person type and name
const personKey = `${personType}_${personName}`;
const filename = `${documentType}_${sanitizedName}_${period}_${entityId}.pdf`;
```

### Migration Process

1. **Scan Database**: Retrieve all existing records
2. **Check Existing Files**: Query file_attachments table
3. **Generate Missing PDFs**: Create PDFs for records without files
4. **Batch Processing**: Process in configurable batch sizes
5. **Error Handling**: Track and report any failures

## Usage Instructions

### For Users

1. **Access File Sections**: Navigate to `/files` in the application
2. **Browse Files**: Click on person directories to view their files
3. **Download Files**: Click download button next to any file
4. **Search**: Use search bar to find specific people or files
5. **Generate Missing Files**: Use "Generate Missing Files" button for migration

### For Developers

#### Adding New Document Types

1. **Extend AutoPDFService**: Add HTML generation method
2. **Update FileGenerationOptions**: Add new document type
3. **Integrate Auto-Generation**: Add to relevant service create/update methods
4. **Update UI**: Add to file sections display logic

#### Configuration

```typescript
// Batch size for migration
const BATCH_SIZE = 5; // Configurable

// Storage bucket configuration
const BUCKET_NAME = 'invoice-pdfs'; // Single bucket for all PDFs

// File compression
const COMPRESS_PDFS = true;
```

## Security Considerations

- **Row Level Security**: Implement RLS policies for file access
- **User Authentication**: Ensure only authorized users can access files
- **File Validation**: Validate file types and sizes
- **Access Logging**: Track file access and downloads

## Performance Optimizations

- **Batch Processing**: Prevents system overload during migration
- **Lazy Loading**: Files loaded on-demand in UI
- **Compression**: Reduces storage requirements
- **Caching**: Public URLs cached for faster access
- **Error Recovery**: Graceful handling of PDF generation failures

## Monitoring and Maintenance

### File Statistics
- Total files and storage usage
- Files by type and person
- Generation success/failure rates

### Cleanup Tasks
- Remove orphaned files
- Compress old files
- Archive inactive records

## Future Enhancements

1. **Advanced Search**: Full-text search within PDF content
2. **Version Control**: Track file versions and changes
3. **Bulk Operations**: Mass download, delete, or archive
4. **Email Integration**: Automatic email delivery of generated files
5. **Template Customization**: User-configurable PDF templates
6. **Audit Trail**: Detailed logging of all file operations

## Troubleshooting

### Common Issues

1. **PDF Generation Fails**: Check HTML template validity and dependencies
2. **Storage Upload Errors**: Verify Supabase storage configuration
3. **Migration Timeouts**: Reduce batch size or increase timeout limits
4. **File Not Found**: Check file_attachments table consistency

### Debug Commands

```typescript
// Check file statistics
const stats = await FileManagementService.getFileStatistics();

// Test PDF generation
const result = await AutoPDFService.autoGenerateEmployeeSalaryPDF(salaryData);

// Verify storage configuration
const uploadResult = await PDFStorageService.uploadPDFAndGetUrl(blob, filename);
```

## Deployment Notes

1. **Storage Buckets**: Ensure all buckets are created in Supabase
2. **Environment Variables**: Configure storage URLs and keys
3. **Database Migration**: Run any required schema updates
4. **Permission Setup**: Configure RLS policies for file access
5. **Testing**: Verify PDF generation and storage functionality

This file management system provides a robust, scalable solution for document management in the consultant operations system, with automatic generation, organized storage, and comprehensive migration capabilities.
