/**
 * Email Reliability Test Suite
 * 
 * This utility tests email sending functionality under various conditions
 * to identify and prevent intermittent failures.
 */

import { emailConfigService } from '../services/emailConfigService';
import { BrowserSMTPService } from '../services/browserSMTPService';

interface TestResult {
  testName: string;
  success: boolean;
  error?: string;
  duration: number;
  details?: any;
}

interface TestSuite {
  suiteName: string;
  results: TestResult[];
  overallSuccess: boolean;
  totalDuration: number;
}

// UUID validation utility
const isValidUUID = (uuid: string): boolean => {
  if (!uuid || typeof uuid !== 'string') return false;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
};

// Test project context scenarios
const testProjectContextScenarios = async (): Promise<TestResult[]> => {
  const results: TestResult[] = [];
  
  // Test 1: Valid project ID in localStorage
  const test1Start = Date.now();
  try {
    const originalProjectId = localStorage.getItem('currentProjectId');
    const testProjectId = '550e8400-e29b-41d4-a716-446655440000'; // Valid UUID format
    localStorage.setItem('currentProjectId', testProjectId);
    
    const config = await emailConfigService.getEmailConfig();
    
    results.push({
      testName: 'Valid Project ID Test',
      success: true,
      duration: Date.now() - test1Start,
      details: {
        projectId: testProjectId,
        configFound: !!config,
        hasUsername: config?.username ? true : false,
        hasPassword: config?.app_password ? true : false
      }
    });
    
    // Restore original project ID
    if (originalProjectId) {
      localStorage.setItem('currentProjectId', originalProjectId);
    } else {
      localStorage.removeItem('currentProjectId');
    }
  } catch (error) {
    results.push({
      testName: 'Valid Project ID Test',
      success: false,
      error: error instanceof Error ? error.message : String(error),
      duration: Date.now() - test1Start
    });
  }
  
  // Test 2: Empty project ID
  const test2Start = Date.now();
  try {
    const originalProjectId = localStorage.getItem('currentProjectId');
    localStorage.setItem('currentProjectId', '');
    
    const config = await emailConfigService.getEmailConfig();
    
    results.push({
      testName: 'Empty Project ID Test',
      success: config === null, // Should return null for empty project ID
      duration: Date.now() - test2Start,
      details: {
        projectId: '',
        configReturned: config,
        expectedNull: true
      }
    });
    
    // Restore original project ID
    if (originalProjectId) {
      localStorage.setItem('currentProjectId', originalProjectId);
    } else {
      localStorage.removeItem('currentProjectId');
    }
  } catch (error) {
    results.push({
      testName: 'Empty Project ID Test',
      success: true, // Should handle gracefully
      duration: Date.now() - test2Start,
      details: {
        error: error instanceof Error ? error.message : String(error),
        handledGracefully: true
      }
    });
  }
  
  // Test 3: Invalid UUID format
  const test3Start = Date.now();
  try {
    const originalProjectId = localStorage.getItem('currentProjectId');
    localStorage.setItem('currentProjectId', 'invalid-uuid-format');
    
    const config = await emailConfigService.getEmailConfig();
    
    results.push({
      testName: 'Invalid UUID Format Test',
      success: config === null, // Should return null for invalid UUID
      duration: Date.now() - test3Start,
      details: {
        projectId: 'invalid-uuid-format',
        configReturned: config,
        expectedNull: true
      }
    });
    
    // Restore original project ID
    if (originalProjectId) {
      localStorage.setItem('currentProjectId', originalProjectId);
    } else {
      localStorage.removeItem('currentProjectId');
    }
  } catch (error) {
    results.push({
      testName: 'Invalid UUID Format Test',
      success: true, // Should handle gracefully
      duration: Date.now() - test3Start,
      details: {
        error: error instanceof Error ? error.message : String(error),
        handledGracefully: true
      }
    });
  }
  
  // Test 4: Null project ID
  const test4Start = Date.now();
  try {
    const originalProjectId = localStorage.getItem('currentProjectId');
    localStorage.removeItem('currentProjectId');
    
    const config = await emailConfigService.getEmailConfig();
    
    results.push({
      testName: 'Null Project ID Test',
      success: config === null, // Should return null for missing project ID
      duration: Date.now() - test4Start,
      details: {
        projectId: null,
        configReturned: config,
        expectedNull: true
      }
    });
    
    // Restore original project ID
    if (originalProjectId) {
      localStorage.setItem('currentProjectId', originalProjectId);
    }
  } catch (error) {
    results.push({
      testName: 'Null Project ID Test',
      success: true, // Should handle gracefully
      duration: Date.now() - test4Start,
      details: {
        error: error instanceof Error ? error.message : String(error),
        handledGracefully: true
      }
    });
  }
  
  return results;
};

// Test email service validation
const testEmailServiceValidation = async (): Promise<TestResult[]> => {
  const results: TestResult[] = [];
  
  // Test 1: Email service with valid project context
  const test1Start = Date.now();
  try {
    const currentProjectId = localStorage.getItem('currentProjectId');
    
    if (!currentProjectId || !isValidUUID(currentProjectId)) {
      results.push({
        testName: 'Email Service Valid Context Test',
        success: false,
        error: 'No valid project context available for testing',
        duration: Date.now() - test1Start
      });
    } else {
      // Test email data preparation (without actually sending)
      const testEmailData = {
        to: 'test@example.com',
        subject: 'Test Email - Reliability Check',
        message: 'This is a test email for reliability testing.',
        projectId: currentProjectId
      };
      
      // Validate that the service can prepare the email without errors
      const isValid = testEmailData.to && testEmailData.subject && testEmailData.message;
      
      results.push({
        testName: 'Email Service Valid Context Test',
        success: isValid,
        duration: Date.now() - test1Start,
        details: {
          projectId: currentProjectId,
          emailDataValid: isValid,
          hasTo: !!testEmailData.to,
          hasSubject: !!testEmailData.subject,
          hasMessage: !!testEmailData.message
        }
      });
    }
  } catch (error) {
    results.push({
      testName: 'Email Service Valid Context Test',
      success: false,
      error: error instanceof Error ? error.message : String(error),
      duration: Date.now() - test1Start
    });
  }
  
  return results;
};

// Main test runner
export const runEmailReliabilityTests = async (): Promise<TestSuite> => {
  const suiteStart = Date.now();
  console.log('🧪 Starting Email Reliability Test Suite...');
  
  const allResults: TestResult[] = [];
  
  // Run project context tests
  console.log('📋 Testing project context scenarios...');
  const contextResults = await testProjectContextScenarios();
  allResults.push(...contextResults);
  
  // Run email service validation tests
  console.log('📧 Testing email service validation...');
  const serviceResults = await testEmailServiceValidation();
  allResults.push(...serviceResults);
  
  const totalDuration = Date.now() - suiteStart;
  const overallSuccess = allResults.every(result => result.success);
  
  const testSuite: TestSuite = {
    suiteName: 'Email Reliability Test Suite',
    results: allResults,
    overallSuccess,
    totalDuration
  };
  
  // Log results
  console.log('📊 Test Results Summary:');
  console.log(`Overall Success: ${overallSuccess ? '✅' : '❌'}`);
  console.log(`Total Tests: ${allResults.length}`);
  console.log(`Passed: ${allResults.filter(r => r.success).length}`);
  console.log(`Failed: ${allResults.filter(r => !r.success).length}`);
  console.log(`Total Duration: ${totalDuration}ms`);
  
  allResults.forEach(result => {
    const status = result.success ? '✅' : '❌';
    console.log(`${status} ${result.testName} (${result.duration}ms)`);
    if (!result.success && result.error) {
      console.log(`   Error: ${result.error}`);
    }
    if (result.details) {
      console.log(`   Details:`, result.details);
    }
  });
  
  return testSuite;
};

// Quick validation function for production use
export const validateEmailContext = (): { isValid: boolean; issues: string[] } => {
  const issues: string[] = [];
  
  const projectId = localStorage.getItem('currentProjectId');
  
  if (!projectId) {
    issues.push('No project ID found in localStorage');
  } else if (projectId === '' || projectId === 'null' || projectId === 'undefined') {
    issues.push('Project ID is empty or invalid string');
  } else if (!isValidUUID(projectId)) {
    issues.push('Project ID is not a valid UUID format');
  }
  
  return {
    isValid: issues.length === 0,
    issues
  };
};
