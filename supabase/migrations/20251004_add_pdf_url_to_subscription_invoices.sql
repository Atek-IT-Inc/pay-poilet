-- Add pdf_url column to subscription_invoices if it does not exist
BEGIN;

ALTER TABLE public.subscription_invoices
  ADD COLUMN IF NOT EXISTS pdf_url text;

COMMENT ON COLUMN public.subscription_invoices.pdf_url IS 'Public download URL for the generated invoice PDF stored in Supabase Storage';

COMMIT;
