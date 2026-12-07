BEGIN;

-- The seven existing tournaments were checked on 2026-12-07 in preview
-- and production. Their playing dates and submission deadlines have passed.
-- Restrict the migration to these IDs; tournaments created later are untouched.
UPDATE public.pdh_tournaments
SET status = 'completed'
WHERE id IN (
  'fe13854d-7b90-4718-a844-b142d898a3a0',
  'c6a74b04-177b-4a32-845c-5979f39cadc3',
  '395bfb51-20c3-454c-b353-b3ff620731f2',
  '83c02822-3f65-4e1b-bfc0-9c8ab80eb59f',
  '8d2ac7f5-7453-4ca9-89d8-baa9fa364ee7',
  'fb54dece-3567-48b4-98d2-cf438058e6b1',
  '31f6e5b4-d979-4edd-a080-1d9ab1cdfe95'
)
AND status IN ('open', 'locked')
AND starts_at < TIMESTAMPTZ '2026-12-07 00:00:00-03'
AND submission_deadline < TIMESTAMPTZ '2026-12-07 00:00:00-03';

COMMIT;
