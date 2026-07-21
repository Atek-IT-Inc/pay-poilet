-- Migration: Reset Subscription Invoices and Counters for Fresh Start
-- Date: 2025-02-04
-- Purpose: Clear all existing subscription invoices and reset invoice number counters
--          to start fresh with PAYPILOT-INV-YYYYMM-XXXX format

-- Step 1: Delete all existing subscription invoices
-- This gives us a clean slate for the new invoice numbering system
DELETE FROM subscription_invoices;

-- Step 2: Reset the invoice number counters
-- This ensures the next invoice will be PAYPILOT-INV-202502-0001 (or current month)
DELETE FROM subscription_invoice_counters;

-- Step 3: Verify the tables are empty
DO $$
DECLARE
  invoice_count INTEGER;
  counter_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO invoice_count FROM subscription_invoices;
  SELECT COUNT(*) INTO counter_count FROM subscription_invoice_counters;
  
  RAISE NOTICE 'Subscription invoices remaining: %', invoice_count;
  RAISE NOTICE 'Invoice counters remaining: %', counter_count;
  
  IF invoice_count = 0 AND counter_count = 0 THEN
    RAISE NOTICE '✅ Successfully reset subscription invoices and counters';
  ELSE
    RAISE WARNING '⚠️ Some records may still exist';
  END IF;
END $$;

-- Step 4: Add comment for documentation
COMMENT ON TABLE subscription_invoices IS 'Subscription invoices with PAYPILOT-INV-YYYYMM-XXXX numbering format (reset on 2025-02-04)';
COMMENT ON TABLE subscription_invoice_counters IS 'Monthly counters for subscription invoice numbering (reset on 2025-02-04)';

