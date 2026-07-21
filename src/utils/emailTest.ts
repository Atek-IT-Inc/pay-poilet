// Test file for email functionality
// This file can be used to test the browser-compatible email service

export const testEmailService = async () => {
  try {
    console.log('Testing browser-compatible email service...');

    // Import the browser SMTP service
    const { BrowserSMTPService } = await import('../services/browserSMTPService');

    // Create a simple test email (no attachments for testing)
    const testEmailData = {
      to: 'tech.atekdev@gmail.com', // Send to self for testing
      subject: 'Email Service Test - Consultant Operations System',
      message: `Test Email

This is a test email from the consultant operations system.

The email service is working correctly if you receive this message.

Best regards,
Atek IT Inc - Accounts Team`,
      invoicePdfBase64: 'JVBERi0xLjQKJdPr6eEKMSAwIG9iago8PAovVGl0bGUgKFRlc3QpCi9Qcm9kdWNlciAoVGVzdCkKPj4KZW5kb2JqCjIgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDMgMCBSCj4+CmVuZG9iagozIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovS2lkcyBbNCAwIFJdCi9Db3VudCAxCj4+CmVuZG9iago0IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9QYXJlbnQgMyAwIFIKL01lZGlhQm94IFswIDAgNjEyIDc5Ml0KPj4KZW5kb2JqCnhyZWYKMCA1CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDc0IDAwMDAwIG4gCjAwMDAwMDAxMjEgMDAwMDAgbiAKMDAwMDAwMDE3OCAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDUKL1Jvb3QgMiAwIFIKPj4Kc3RhcnR4cmVmCjI3MwolJUVPRgo=', // Simple test PDF
      invoiceFilename: 'test-invoice.pdf'
    };

    console.log('Sending test email...');
    const result = await BrowserSMTPService.sendEmail(testEmailData);

    if (result.success) {
      console.log('✅ Test email process completed successfully');
      return {
        success: true,
        message: result.message || 'Email service test completed successfully'
      };
    } else {
      console.log('❌ Test email failed:', result.error);
      return {
        success: false,
        error: result.error || 'Email service test failed'
      };
    }

  } catch (error) {
    console.error('❌ Email service test failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
};
