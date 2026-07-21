// Test file for invoice number generation functionality
// This file tests the sequential invoice numbering system

import { invoiceGenerationService } from '../services/invoiceGenerationService';

/**
 * Test invoice number generation functionality
 * This function tests both preview and actual generation
 */
export const testInvoiceNumberGeneration = async () => {
  console.log('🧪 Testing Invoice Number Generation...\n');

  try {
    // Test 1: Preview invoice number generation
    console.log('📋 Test 1: Preview Invoice Number Generation');
    const previewNumber1 = await invoiceGenerationService.generateInvoiceNumberPreview();
    console.log(`✅ Preview number 1: ${previewNumber1}`);

    const previewNumber2 = await invoiceGenerationService.generateInvoiceNumberPreview();
    console.log(`✅ Preview number 2: ${previewNumber2}`);

    // Preview numbers should be the same (no increment)
    if (previewNumber1 === previewNumber2) {
      console.log('✅ Preview numbers are identical (correct - no increment)');
    } else {
      console.log('❌ Preview numbers differ (incorrect - should not increment)');
    }

    // Test 2: Actual invoice number generation
    console.log('\n📋 Test 2: Actual Invoice Number Generation');
    const actualNumber1 = await invoiceGenerationService.generateInvoiceNumber();
    console.log(`✅ Actual number 1: ${actualNumber1}`);

    const actualNumber2 = await invoiceGenerationService.generateInvoiceNumber();
    console.log(`✅ Actual number 2: ${actualNumber2}`);

    // Test 3: Verify sequential numbering
    console.log('\n📋 Test 3: Sequential Numbering Verification');
    
    // Extract the sequential part from both numbers
    const extractSequentialPart = (invoiceNumber: string): number => {
      const parts = invoiceNumber.split('-');
      return parseInt(parts[parts.length - 1], 10);
    };

    const seq1 = extractSequentialPart(actualNumber1);
    const seq2 = extractSequentialPart(actualNumber2);

    console.log(`Sequential part 1: ${seq1}`);
    console.log(`Sequential part 2: ${seq2}`);

    if (seq2 === seq1 + 1) {
      console.log('✅ Sequential numbering is working correctly');
    } else {
      console.log('❌ Sequential numbering is not working correctly');
    }

    // Test 4: Format validation
    console.log('\n📋 Test 4: Format Validation');
    const formatRegex = /^ATEK-INV-\d{6}-\d{6}$/;
    
    if (formatRegex.test(actualNumber1)) {
      console.log(`✅ Number 1 format is correct: ${actualNumber1}`);
    } else {
      console.log(`❌ Number 1 format is incorrect: ${actualNumber1}`);
    }

    if (formatRegex.test(actualNumber2)) {
      console.log(`✅ Number 2 format is correct: ${actualNumber2}`);
    } else {
      console.log(`❌ Number 2 format is incorrect: ${actualNumber2}`);
    }

    // Test 5: Monthly reset verification (test with different month)
    console.log('\n📋 Test 5: Monthly Reset Verification');
    const nextMonthDate = new Date();
    nextMonthDate.setMonth(nextMonthDate.getMonth() + 1);
    const nextMonthDateString = nextMonthDate.toISOString().split('T')[0];

    const nextMonthPreview = await invoiceGenerationService.generateInvoiceNumberPreview(nextMonthDateString);
    console.log(`✅ Next month preview: ${nextMonthPreview}`);

    // Should end with 000001 for new month
    if (nextMonthPreview.endsWith('000001')) {
      console.log('✅ Monthly reset is working correctly');
    } else {
      console.log('❌ Monthly reset is not working correctly');
    }

    console.log('\n🎉 Invoice number generation tests completed!');
    
    return {
      success: true,
      results: {
        previewNumber1,
        previewNumber2,
        actualNumber1,
        actualNumber2,
        nextMonthPreview,
        sequentialWorking: seq2 === seq1 + 1,
        formatValid: formatRegex.test(actualNumber1) && formatRegex.test(actualNumber2),
        monthlyResetWorking: nextMonthPreview.endsWith('000001')
      }
    };

  } catch (error) {
    console.error('❌ Error during invoice number generation tests:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Run the test when this file is imported
 */
if (typeof window !== 'undefined') {
  // Browser environment - can be called manually
  (window as any).testInvoiceNumberGeneration = testInvoiceNumberGeneration;
  console.log('📝 Invoice number generation test available as window.testInvoiceNumberGeneration()');
}
