-- Short, expiring worker lease: no database connection/transaction is kept
-- open while contacting Meta. The credential table is already admin-only.
BEGIN;
ALTER TABLE public.pdh_instagram_integration
  ADD COLUMN IF NOT EXISTS sync_lease_id uuid,
  ADD COLUMN IF NOT EXISTS sync_lease_until timestamptz;
COMMIT;
