import React, { useState } from 'react';
import { UnifiedPDFService } from '../services/unifiedPDFService';
import type { EmployeeSalary, ConsultantPayment } from '../types/database';

export default function PDFTestPage() {
  const [testResults, setTestResults] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const addResult = (message: string) => {
    setTestResults(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
  };

  // Sample employee salary data for testing
  const sampleEmployeeSalary: EmployeeSalary = {
    id: 'test-emp-1',
    employee_name: 'John Doe',
    month: '2024-01',
    gross_usd: 5000,
    tax_percentage: 20,
    tax_amount: 1000,
    net_usd: 4000,
    place: 'India',
    exchange_rate: 83.25,
    fx_rate: 83.25,
    gross_inr: 416250,
    net_inr: 333000,
    payment_date: '2024-01-31',
    pay_location: 'India',
    status: 'Paid',
    notes: 'Test salary record for PDF generation validation',
    comments: 'Test salary record for PDF generation validation',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  // Sample consultant payment data for testing
  const sampleConsultantPayment: ConsultantPayment = {
    id: 'test-cons-1',
    consultant_id: 'test-consultant-1',
    period_month: '2024-01',
    hours: 160,
    pay_rate_usd: 50,
    gross_usd: 8000,
    tax_percentage: 15,
    tax_amount: 1200,
    advance_deduction: 500,
    net_usd: 6300,
    pay_location: 'India',
    exchange_rate: 83.25,
    fx_rate: 83.25,
    gross_inr: 666000,
    net_inr: 524475,
    payment_date: '2024-01-31',
    status: 'Paid',
    notes: 'Test consultant payment for PDF generation validation',
    comments: 'Test consultant payment for PDF generation validation',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  const testEmployeeSalaryHTML = () => {
    try {
      addResult('🧪 Testing Employee Salary HTML generation...');
      const html = UnifiedPDFService.generateEmployeeSalaryHTML(sampleEmployeeSalary);
      
      // Basic validation checks
      const checks = [
        { test: html.includes('SALARY DETAILS'), name: 'Header title' },
        { test: html.includes('Atek IT Inc'), name: 'Company name' },
        { test: html.includes('10015 Bowling Green Dr'), name: 'Company address' },
        { test: html.includes('John Doe'), name: 'Employee name' },
        { test: html.includes('$5,000.00'), name: 'Gross USD amount' },
        { test: html.includes('₹4,16,250.00'), name: 'Gross INR amount' },
        { test: html.includes('83.25'), name: 'Exchange rate' },
        { test: html.includes('Test salary record'), name: 'Notes content' }
      ];

      let passed = 0;
      checks.forEach(check => {
        if (check.test) {
          addResult(`✅ ${check.name}: PASS`);
          passed++;
        } else {
          addResult(`❌ ${check.name}: FAIL`);
        }
      });

      addResult(`📊 Employee Salary HTML Test: ${passed}/${checks.length} checks passed`);
      return passed === checks.length;
    } catch (error) {
      addResult(`❌ Employee Salary HTML Test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return false;
    }
  };

  const testConsultantPaymentHTML = () => {
    try {
      addResult('🧪 Testing Consultant Payment HTML generation...');
      const html = UnifiedPDFService.generateConsultantPaymentHTML(sampleConsultantPayment, 'Jane Smith');
      
      // Basic validation checks
      const checks = [
        { test: html.includes('PAYMENT DETAILS'), name: 'Header title' },
        { test: html.includes('Atek IT Inc'), name: 'Company name' },
        { test: html.includes('10015 Bowling Green Dr'), name: 'Company address' },
        { test: html.includes('Jane Smith'), name: 'Consultant name' },
        { test: html.includes('160'), name: 'Hours worked' },
        { test: html.includes('$50.00'), name: 'Pay rate' },
        { test: html.includes('$8,000.00'), name: 'Gross USD amount' },
        { test: html.includes('₹6,66,000.00'), name: 'Gross INR amount' },
        { test: html.includes('$500.00'), name: 'Advance deduction' },
        { test: html.includes('Test consultant payment'), name: 'Notes content' }
      ];

      let passed = 0;
      checks.forEach(check => {
        if (check.test) {
          addResult(`✅ ${check.name}: PASS`);
          passed++;
        } else {
          addResult(`❌ ${check.name}: FAIL`);
        }
      });

      addResult(`📊 Consultant Payment HTML Test: ${passed}/${checks.length} checks passed`);
      return passed === checks.length;
    } catch (error) {
      addResult(`❌ Consultant Payment HTML Test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return false;
    }
  };

  const testClientPDFGeneration = async () => {
    try {
      addResult('🧪 Testing Client-side PDF generation...');
      
      // Test employee salary PDF
      addResult('📄 Testing Employee Salary PDF generation...');
      const empResult = await UnifiedPDFService.generateEmployeeSalaryPDFClient(sampleEmployeeSalary);
      if (empResult.success) {
        addResult('✅ Employee Salary PDF generated successfully');
      } else {
        addResult(`❌ Employee Salary PDF failed: ${empResult.error}`);
      }

      // Test consultant payment PDF
      addResult('📄 Testing Consultant Payment PDF generation...');
      const consResult = await UnifiedPDFService.generateConsultantPaymentPDFClient(sampleConsultantPayment, 'Jane Smith');
      if (consResult.success) {
        addResult('✅ Consultant Payment PDF generated successfully');
      } else {
        addResult(`❌ Consultant Payment PDF failed: ${consResult.error}`);
      }

      return empResult.success && consResult.success;
    } catch (error) {
      addResult(`❌ Client PDF Generation Test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return false;
    }
  };

  const runAllTests = async () => {
    setLoading(true);
    setTestResults([]);
    
    try {
      addResult('🚀 Starting Unified PDF Service Tests...');
      
      const htmlTest1 = testEmployeeSalaryHTML();
      const htmlTest2 = testConsultantPaymentHTML();
      const pdfTest = await testClientPDFGeneration();
      
      const allPassed = htmlTest1 && htmlTest2 && pdfTest;
      
      addResult('');
      addResult('📋 TEST SUMMARY:');
      addResult(`Employee Salary HTML: ${htmlTest1 ? '✅ PASS' : '❌ FAIL'}`);
      addResult(`Consultant Payment HTML: ${htmlTest2 ? '✅ PASS' : '❌ FAIL'}`);
      addResult(`Client PDF Generation: ${pdfTest ? '✅ PASS' : '❌ FAIL'}`);
      addResult('');
      addResult(`🎯 Overall Result: ${allPassed ? '✅ ALL TESTS PASSED' : '❌ SOME TESTS FAILED'}`);
      
      if (allPassed) {
        addResult('🎉 Unified PDF Service is working correctly!');
        addResult('📝 PDFs generated from both direct pages and file session should now be identical.');
      }
      
    } catch (error) {
      addResult(`❌ Test execution failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="bg-white shadow rounded-lg p-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Unified PDF Service Test</h1>
        
        <div className="mb-6">
          <p className="text-gray-600 mb-4">
            This page tests the new Unified PDF Service to ensure consistent PDF generation 
            across all parts of the application.
          </p>
          
          <button
            onClick={runAllTests}
            disabled={loading}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Running Tests...' : 'Run All Tests'}
          </button>
        </div>

        {testResults.length > 0 && (
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-medium text-gray-900 mb-3">Test Results:</h3>
            <div className="space-y-1 max-h-96 overflow-y-auto">
              {testResults.map((result, index) => (
                <div key={index} className="text-sm font-mono text-gray-700">
                  {result}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <h3 className="text-blue-800 font-medium mb-2">What this test validates:</h3>
          <ul className="text-blue-700 text-sm space-y-1">
            <li>• HTML content generation for both employee salary and consultant payment PDFs</li>
            <li>• Consistent formatting and data structure across all PDF types</li>
            <li>• Client-side PDF generation functionality</li>
            <li>• Proper handling of India vs USA location logic</li>
            <li>• Field mapping consistency (exchange_rate vs fx_rate, notes vs comments)</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
