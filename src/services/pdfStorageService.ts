import { supabase } from '../lib/supabase';
import { fileAttachmentsService } from './utilityServices';
import type { FileAttachment } from '../types/database';

export interface PDFStorageResult {
  success: boolean;
  downloadUrl?: string;
  filePath?: string;
  fileAttachment?: FileAttachment;
  error?: string;
}

export interface FileGenerationOptions {
  entityType: string;
  entityId: string;
  personName: string;
  documentType: 'invoice' | 'employee_salary' | 'consultant_payment' | 'advance';
  period?: string;
  compress?: boolean;
  replaceExisting?: boolean;
  projectId?: string;
}

export class PDFStorageService {
  private static readonly BUCKET_NAME = 'invoice-pdfs';
  private static readonly URL_EXPIRY_SECONDS = 7 * 24 * 60 * 60; // 7 days

  /**
   * Upload a PDF blob directly to Supabase Storage
   */
  static async uploadPDFBlob(
    pdfBlob: Blob,
    options: FileGenerationOptions,
    filename: string
  ): Promise<PDFStorageResult> {
    try {
      console.log('🔄 Uploading PDF blob to storage:', filename);

      // Generate file path
      const filePath = this.generateFilePath(options.personName, options.documentType, filename, options.projectId);

      // Handle existing files
      const existingFile = await this.checkExistingFile(options.entityType, options.entityId);
      if (existingFile) {
        if (!options.replaceExisting) {
          console.log('📄 File already exists, returning existing file');
          return {
            success: true,
            downloadUrl: existingFile.file_path,
            fileAttachment: existingFile
          };
        } else {
          console.log('🔄 Replacing existing file:', existingFile.file_name);

          // Extract the file path from the existing file record and delete from storage
          try {
            // Extract the storage path from the full URL
            const storageFilePath = this.extractStoragePathFromUrl(existingFile.file_path);
            if (storageFilePath) {
              console.log('🗑️ Deleting old file from storage:', storageFilePath);
              const { error: storageDeleteError } = await supabase.storage
                .from(this.BUCKET_NAME)
                .remove([storageFilePath]);

              if (storageDeleteError) {
                console.warn('⚠️ Failed to delete old file from storage:', storageDeleteError.message);
              } else {
                console.log('✅ Old file deleted from storage successfully');
              }
            }

            // Delete old file attachment record
            await fileAttachmentsService.delete(existingFile.id);
            console.log('✅ Old file attachment record deleted');
          } catch (deleteError) {
            console.warn('⚠️ Failed to delete old file:', deleteError);
          }
        }
      }

      // Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from(this.BUCKET_NAME)
        .upload(filePath, pdfBlob, {
          contentType: 'application/pdf',
          upsert: options.replaceExisting || false
        });

      if (uploadError) {
        console.error('❌ Upload error:', uploadError);
        throw new Error(`Upload failed: ${uploadError.message}`);
      }

      console.log('✅ PDF uploaded successfully:', uploadData.path);

      // Get public URL
      const { data: urlData } = supabase.storage
        .from(this.BUCKET_NAME)
        .getPublicUrl(uploadData.path);

      // Create file attachment record
      const fileAttachment = await fileAttachmentsService.create({
        entity_type: options.entityType,
        entity_id: options.entityId,
        file_name: filename,
        file_path: urlData.publicUrl,
        file_size: pdfBlob.size,
        mime_type: 'application/pdf',
        project_id: options.projectId
      });

      return {
        success: true,
        downloadUrl: urlData.publicUrl,
        filePath: uploadData.path,
        fileAttachment
      };

    } catch (error) {
      console.error('❌ Error uploading PDF blob:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  /**
   * Generate a standardized filename for documents
   */
  private static generateFilename(options: FileGenerationOptions): string {
    const { documentType, personName, period, entityId } = options;
    const sanitizedName = personName.replace(/[^a-zA-Z0-9]/g, '_');
    const sanitizedPeriod = period?.replace(/[^a-zA-Z0-9]/g, '_') || 'Unknown';

    switch (documentType) {
      case 'invoice':
        return `Invoice_${sanitizedName}_${sanitizedPeriod}_${entityId}.pdf`;
      case 'employee_salary':
        return `Salary_${sanitizedName}_${sanitizedPeriod}_${entityId}.pdf`;
      case 'consultant_payment':
        return `Payment_${sanitizedName}_${sanitizedPeriod}_${entityId}.pdf`;
      case 'advance':
        return `Advance_${sanitizedName}_${sanitizedPeriod}_${entityId}.pdf`;
      default:
        return `Document_${sanitizedName}_${sanitizedPeriod}_${entityId}.pdf`;
    }
  }

  /**
   * Check if a file already exists for the given entity
   */
  private static async checkExistingFile(
    entityType: string,
    entityId: string
  ): Promise<FileAttachment | null> {
    try {
      const existingFiles = await fileAttachmentsService.getByEntity(entityType, entityId);
      return existingFiles.length > 0 ? existingFiles[0] : null;
    } catch (error) {
      console.error('Error checking existing file:', error);
      return null;
    }
  }

  /**
   * Extract storage file path from a full Supabase Storage URL
   */
  private static extractStoragePathFromUrl(fullUrl: string): string | null {
    try {
      // Handle both public URLs and direct paths
      if (fullUrl.includes('/storage/v1/object/public/')) {
        // Extract path after the bucket name
        const parts = fullUrl.split('/storage/v1/object/public/' + this.BUCKET_NAME + '/');
        return parts.length > 1 ? parts[1] : null;
      } else if (fullUrl.includes(this.BUCKET_NAME + '/')) {
        // Handle direct bucket paths
        const parts = fullUrl.split(this.BUCKET_NAME + '/');
        return parts.length > 1 ? parts[1] : null;
      } else {
        // Assume it's already a relative path
        return fullUrl;
      }
    } catch (error) {
      console.error('Error extracting storage path from URL:', error);
      return null;
    }
  }

  /**
   * Compress PDF blob to reduce file size
   */
  private static async compressPDF(pdfBlob: Blob): Promise<Blob> {
    try {
      console.log('🗜️ Compressing PDF, original size:', (pdfBlob.size / 1024 / 1024).toFixed(2), 'MB');

      // For client-side compression, we'll use pdf-lib for proper compression
      try {
        const { PDFDocument } = await import('pdf-lib');

        // Load the PDF
        const arrayBuffer = await pdfBlob.arrayBuffer();
        const pdfDoc = await PDFDocument.load(arrayBuffer);

        // Save with compression options
        const compressedPdfBytes = await pdfDoc.save({
          useObjectStreams: false, // Disable object streams for better compression
          addDefaultPage: false,
          objectsPerTick: 50, // Process fewer objects per tick for better compression
        });

        const compressedBlob = new Blob([compressedPdfBytes], {
          type: 'application/pdf'
        });

        console.log('✅ PDF compression completed, final size:', (compressedBlob.size / 1024 / 1024).toFixed(2), 'MB');

        // If the compressed version is still too large, warn but return it anyway
        if (compressedBlob.size > 2 * 1024 * 1024) { // 2MB threshold
          console.warn('⚠️ PDF size is still large after compression:', (compressedBlob.size / 1024 / 1024).toFixed(2), 'MB');
        }

        return compressedBlob;
      } catch (pdfLibError) {
        console.warn('⚠️ pdf-lib compression failed, using original blob:', pdfLibError);

        // Fallback: just return the original blob
        if (pdfBlob.size > 2 * 1024 * 1024) {
          console.warn('⚠️ PDF size is large without compression:', (pdfBlob.size / 1024 / 1024).toFixed(2), 'MB');
        }

        return pdfBlob;
      }
    } catch (error) {
      console.error('❌ PDF compression failed, using original:', error);
      return pdfBlob;
    }
  }

  /**
   * Upload file to Supabase Storage and return a public download URL
   * Supports multiple file formats including PDFs, Excel, CSV, and other document types
   */
  static async uploadPDFAndGetUrl(
    fileBlob: Blob,
    filename: string,
    options?: { compress?: boolean; replaceExisting?: boolean; mimeType?: string }
  ): Promise<PDFStorageResult> {
    try {
      // Determine the MIME type from the blob or options
      const mimeType = options?.mimeType || fileBlob.type || 'application/octet-stream';
      const fileType = this.getFileTypeFromMimeType(mimeType);

      console.log(`📤 Uploading ${fileType} file to Supabase Storage:`, filename);
      console.log(`📋 MIME Type: ${mimeType}`);

      // Compress PDF if requested (only for PDF files)
      let finalBlob = fileBlob;
      if (options?.compress && mimeType === 'application/pdf') {
        finalBlob = await this.compressPDF(fileBlob);
      }

      // Generate filename - use timestamp only if not replacing existing files
      let finalFilename: string;
      if (options?.replaceExisting) {
        // For replacement, use consistent filename without timestamp
        finalFilename = filename;
      } else {
        // For new files, use timestamp to avoid conflicts
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        finalFilename = `${timestamp}_${filename}`;
      }

      // Upload the file to Supabase Storage with correct MIME type
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from(this.BUCKET_NAME)
        .upload(finalFilename, finalBlob, {
          contentType: mimeType,
          cacheControl: '3600',
          upsert: options?.replaceExisting || false
        });

      if (uploadError) {
        console.error('❌ Upload error:', uploadError);
        throw new Error(`Failed to upload ${fileType}: ${uploadError.message}`);
      }

      console.log(`✅ ${fileType} uploaded successfully:`, uploadData.path);

      // Generate a public URL for download (no expiry, accessible to anyone with the link)
      const { data: publicUrlData } = supabase.storage
        .from(this.BUCKET_NAME)
        .getPublicUrl(uploadData.path);

      if (!publicUrlData?.publicUrl) {
        console.error('❌ Public URL generation failed');
        throw new Error('Failed to generate public download URL');
      }

      console.log('✅ Public download URL generated successfully');

      return {
        success: true,
        downloadUrl: publicUrlData.publicUrl,
        filePath: uploadData.path
      };

    } catch (error) {
      console.error(`❌ File storage service error:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  /**
   * Get human-readable file type from MIME type
   */
  private static getFileTypeFromMimeType(mimeType: string): string {
    const mimeTypeMap: Record<string, string> = {
      'application/pdf': 'PDF',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
      'application/vnd.ms-excel': 'Excel',
      'text/csv': 'CSV',
      'application/csv': 'CSV',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word',
      'application/msword': 'Word',
      'text/plain': 'Text',
      'image/png': 'PNG Image',
      'image/jpeg': 'JPEG Image',
      'image/jpg': 'JPG Image',
      'application/zip': 'ZIP Archive',
      'application/x-zip-compressed': 'ZIP Archive'
    };

    return mimeTypeMap[mimeType] || 'Document';
  }

  /**
   * Convert base64 string to Blob
   */
  static base64ToBlob(base64: string, mimeType: string = 'application/pdf'): Blob {
    // Remove data URL prefix if present
    const cleanBase64 = base64.replace(/^data:[^;]+;base64,/, '');
    
    // Convert base64 to binary string
    const binaryString = atob(cleanBase64);
    
    // Create Uint8Array from binary string
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    
    // Create and return Blob
    return new Blob([bytes], { type: mimeType });
  }

  /**
   * Generate PDF from HTML content and upload to storage
   */
  static async generateAndUploadPDF(
    htmlContent: string,
    filename: string
  ): Promise<PDFStorageResult> {
    try {
      // Dynamic import to avoid loading jsPDF and html2canvas unless needed
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas')
      ]);

      console.log('🔄 Generating PDF from HTML content...');

      // Create a temporary div with the HTML content
      const tempDiv = document.createElement('div');
      tempDiv.style.position = 'absolute';
      tempDiv.style.left = '-9999px';
      tempDiv.style.top = '-9999px';
      tempDiv.style.width = '800px';
      tempDiv.style.backgroundColor = 'white';
      tempDiv.style.padding = '40px';
      tempDiv.innerHTML = htmlContent;

      document.body.appendChild(tempDiv);

      try {
        // Convert to canvas with optimized settings for smaller file size
        const canvas = await html2canvas(tempDiv, {
          scale: 1.5, // Reduced scale for smaller file size
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff'
        });

        // Create PDF with JPEG compression for smaller file size
        const imgData = canvas.toDataURL('image/jpeg', 0.8); // Use JPEG with 80% quality
        const pdf = new jsPDF('p', 'mm', 'a4');
        const imgWidth = 210;
        const pageHeight = 295;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        let heightLeft = imgHeight;

        let position = 0;

        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'MEDIUM'); // Use MEDIUM compression
        heightLeft -= pageHeight;

        while (heightLeft >= 0) {
          position = heightLeft - imgHeight;
          pdf.addPage();
          pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'MEDIUM'); // Use JPEG with MEDIUM compression
          heightLeft -= pageHeight;
        }

        // Convert PDF to Blob
        const pdfBlob = pdf.output('blob');

        console.log('✅ PDF generated successfully');

        // Upload to storage and get URL
        return await this.uploadPDFAndGetUrl(pdfBlob, filename);

      } finally {
        // Always remove temp div
        document.body.removeChild(tempDiv);
      }

    } catch (error) {
      console.error('❌ PDF generation and upload error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate and upload PDF'
      };
    }
  }

  /**
   * Generate and store a PDF document with deduplication
   */
  static async generateAndStoreDocument(
    htmlContent: string,
    options: FileGenerationOptions
  ): Promise<PDFStorageResult> {
    try {
      console.log('🔄 Generating and storing document for:', options.entityType, options.entityId);

      // Handle existing files
      const existingFile = await this.checkExistingFile(options.entityType, options.entityId);
      if (existingFile) {
        if (!options.replaceExisting) {
          console.log('📄 File already exists, returning existing file');
          return {
            success: true,
            downloadUrl: existingFile.file_path,
            fileAttachment: existingFile
          };
        } else {
          console.log('🔄 Replacing existing file:', existingFile.file_name);

          // Extract the file path from the existing file record and delete from storage
          try {
            // Extract the storage path from the full URL
            const storageFilePath = this.extractStoragePathFromUrl(existingFile.file_path);
            if (storageFilePath) {
              console.log('🗑️ Deleting old file from storage:', storageFilePath);
              const { error: storageDeleteError } = await supabase.storage
                .from(this.BUCKET_NAME)
                .remove([storageFilePath]);

              if (storageDeleteError) {
                console.warn('⚠️ Failed to delete old file from storage:', storageDeleteError.message);
              } else {
                console.log('✅ Old file deleted from storage successfully');
              }
            }

            // Delete old file attachment record
            await fileAttachmentsService.delete(existingFile.id);
            console.log('✅ Old file attachment record deleted');
          } catch (deleteError) {
            console.warn('⚠️ Failed to delete old file:', deleteError);
          }
        }
      }

      // Generate filename
      const filename = this.generateFilename(options);

      // Generate PDF from HTML
      const pdfResult = await this.generateAndUploadPDF(htmlContent, filename);

      if (!pdfResult.success) {
        return pdfResult;
      }

      // Create file attachment record in database
      const fileAttachment = await fileAttachmentsService.create({
        entity_type: options.entityType,
        entity_id: options.entityId,
        file_name: filename,
        file_path: pdfResult.downloadUrl!,
        file_size: undefined, // We could calculate this if needed
        mime_type: 'application/pdf',
        uploaded_by: undefined, // Could be set to current user if available
        project_id: options.projectId
      });

      console.log('✅ Document generated and stored successfully');

      return {
        success: true,
        downloadUrl: pdfResult.downloadUrl,
        filePath: pdfResult.filePath,
        fileAttachment
      };

    } catch (error) {
      console.error('❌ Error generating and storing document:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate and store document'
      };
    }
  }

  /**
   * Generate file path for storage with project isolation
   */
  private static generateFilePath(personName: string, documentType: string, filename: string, projectId?: string): string {
    const sanitizedPersonName = personName.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_');
    const sanitizedDocumentType = documentType.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_');

    // Include project_id in path for multi-tenant isolation
    if (projectId) {
      return `project_${projectId}/${sanitizedPersonName}/${sanitizedDocumentType}/${filename}`;
    }

    // Fallback for backward compatibility
    return `${sanitizedPersonName}/${sanitizedDocumentType}/${filename}`;
  }

  /**
   * Download existing PDF if available, otherwise return null
   */
  static async downloadExistingPDF(
    entityType: string,
    entityId: string
  ): Promise<{ success: boolean; downloadUrl?: string; filename?: string; error?: string }> {
    try {
      console.log('🔍 Checking for existing PDF:', entityType, entityId);

      // Check if file exists in database
      const existingFile = await this.checkExistingFile(entityType, entityId);

      if (!existingFile) {
        console.log('📄 No existing PDF found');
        return { success: false, error: 'No existing PDF found' };
      }

      // Validate the file path
      if (!existingFile.file_path || existingFile.file_path.includes('placeholder')) {
        console.log('⚠️ Invalid file path found:', existingFile.file_path);
        return { success: false, error: 'Invalid PDF file path' };
      }

      console.log('✅ Found existing PDF:', existingFile.file_name);

      // Return the download URL and filename
      return {
        success: true,
        downloadUrl: existingFile.file_path,
        filename: existingFile.file_name
      };
    } catch (error) {
      console.error('❌ Error checking existing PDF:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to check existing PDF'
      };
    }
  }

  /**
   * Trigger download of a file from URL
   */
  static triggerDownload(downloadUrl: string, filename: string): void {
    try {
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      console.log('✅ Download triggered for:', filename);
    } catch (error) {
      console.error('❌ Download trigger error:', error);
      throw new Error('Failed to trigger download');
    }
  }

  /**
   * Delete a PDF file from storage and database
   */
  static async deletePDF(filename: string, fileAttachmentId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from(this.BUCKET_NAME)
        .remove([filename]);

      if (storageError) {
        console.warn('⚠️ Storage deletion warning:', storageError.message);
      }

      // Delete from database if ID provided
      if (fileAttachmentId) {
        await fileAttachmentsService.delete(fileAttachmentId);
      }

      return { success: true };
    } catch (error) {
      console.error('❌ PDF deletion error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete PDF'
      };
    }
  }
}
