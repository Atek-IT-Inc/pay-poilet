# Timesheet Enhancement Testing Guide

## Test Cases for Enhanced Timesheet Functionality

### 1. Database Integration Tests

#### Test 1.1: Consultant Dropdown Population
- **Expected**: Dropdown should show active consultants from database
- **Steps**:
  1. Navigate to Timesheets page
  2. Click "New Timesheet Entry"
  3. Check consultant dropdown
- **Verify**: Shows consultants like "John Smith", "Sarah Johnson", "Michael Brown", etc.

#### Test 1.2: Auto-population of Rates
- **Expected**: Selecting a consultant should auto-populate pay rates
- **Steps**:
  1. Open new timesheet form
  2. Select "John Smith" from consultant dropdown
  3. Check pay rate fields
- **Verify**: 
  - Pay Rate shows $85.00
  - Consultant Rate auto-populated
  - ADP Charges auto-populated

### 2. Auto-calculation Tests

#### Test 2.1: Total Billed Calculation
- **Expected**: Total Billed = Hours × Pay Rate
- **Steps**:
  1. Select consultant "John Smith" (Pay Rate: $85.00)
  2. Enter 40 hours
- **Verify**: Total Billed shows $3,400.00

#### Test 2.2: Consultant Cost Calculation
- **Expected**: Consultant Cost = Hours × Consultant Rate
- **Steps**:
  1. Select consultant "John Smith" (Consultant Rate: $65.00)
  2. Enter 40 hours
- **Verify**: Consultant Cost shows $2,600.00

#### Test 2.3: Project Profit Calculation
- **Expected**: Project Profit = Total Billed - Consultant Cost - ADP Charges
- **Steps**:
  1. With above values (Total: $3,400, Cost: $2,600, ADP: $5.00 × 40 = $200)
- **Verify**: Project Profit shows $600.00

#### Test 2.4: Real-time Updates
- **Expected**: All calculations update immediately when hours change
- **Steps**:
  1. Select consultant and enter 20 hours
  2. Change to 40 hours
  3. Change to 30 hours
- **Verify**: All calculated fields update instantly

### 3. Form Validation Tests

#### Test 3.1: Required Field Validation
- **Expected**: Form should validate required fields
- **Steps**:
  1. Try to submit form without selecting consultant
  2. Try to submit without dates
  3. Try to submit without hours
- **Verify**: Appropriate error messages shown

#### Test 3.2: UUID Validation
- **Expected**: Should prevent invalid consultant selection
- **Steps**:
  1. Inspect form and try to manipulate consultant_id value
- **Verify**: UUID validation prevents submission

#### Test 3.3: Date Validation
- **Expected**: End date must be after start date
- **Steps**:
  1. Set period start: 2024-01-07
  2. Set period end: 2024-01-01
  3. Try to submit
- **Verify**: Error message about date order

#### Test 3.4: Hours Validation
- **Expected**: Hours must be positive and reasonable
- **Steps**:
  1. Try entering 0 hours
  2. Try entering negative hours
  3. Try entering 200 hours
- **Verify**: Appropriate validation messages

### 4. Database Submission Tests

#### Test 4.1: Successful Submission
- **Expected**: Valid timesheet should save to database
- **Steps**:
  1. Fill all required fields with valid data
  2. Submit form
- **Verify**: 
  - Form closes
  - New timesheet appears in list
  - No error messages

#### Test 4.2: Duplicate Prevention
- **Expected**: Should prevent duplicate timesheets for same consultant/period
- **Steps**:
  1. Create timesheet for John Smith, 2024-01-01 to 2024-01-07
  2. Try to create another for same consultant/period
- **Verify**: Appropriate error handling

### 5. UI/UX Tests

#### Test 5.1: Error Display
- **Expected**: Errors should be clearly visible
- **Steps**:
  1. Trigger various validation errors
- **Verify**: Red error box appears with clear message

#### Test 5.2: Error Clearing
- **Expected**: Errors should clear when user starts typing
- **Steps**:
  1. Trigger validation error
  2. Start typing in any field
- **Verify**: Error message disappears

#### Test 5.3: Form Reset
- **Expected**: Form should reset properly when cancelled
- **Steps**:
  1. Fill form partially
  2. Click Cancel
  3. Open form again
- **Verify**: All fields are empty/default

### 6. Edge Cases

#### Test 6.1: Decimal Hours
- **Expected**: Should handle decimal hours correctly
- **Steps**:
  1. Enter 37.5 hours
- **Verify**: Calculations work with decimals

#### Test 6.2: Large Numbers
- **Expected**: Should handle large hour values
- **Steps**:
  1. Enter 100 hours
- **Verify**: Calculations and display work correctly

#### Test 6.3: Network Errors
- **Expected**: Should handle database connection issues gracefully
- **Steps**:
  1. Disconnect network
  2. Try to submit form
- **Verify**: Appropriate error message

## Success Criteria

✅ All consultants load from database
✅ Pay rates auto-populate correctly
✅ All calculations work in real-time
✅ Form validation prevents invalid submissions
✅ UUID errors are resolved
✅ Timesheets save successfully to database
✅ Error handling is user-friendly
✅ UI is responsive and intuitive

## Known Issues to Verify Fixed

1. ❌ "invalid input syntax for type uuid: ''" error
2. ❌ Hardcoded consultant names
3. ❌ Static pay rate values
4. ❌ Missing auto-calculations
5. ❌ Poor error handling

After testing, these should all be ✅ resolved.
