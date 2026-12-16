BEGIN;

ALTER TABLE public.pdh_orders
  ADD COLUMN IF NOT EXISTS request_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS approval_pending_sent_at timestamptz;

COMMIT;
