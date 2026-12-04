BEGIN;

ALTER TABLE public.pdh_products
  ADD COLUMN stock integer CHECK (stock >= 0);

-- Do not invent stock quantities for existing available products.
UPDATE public.pdh_products SET stock = 0 WHERE availability = 'agotado';

ALTER TABLE public.pdh_event_exceptions
  ADD COLUMN deleted boolean NOT NULL DEFAULT false;

-- Keep a tombstone for an omitted recurring date. The existing occurrence
-- save routine validates the date, locks the series and checks its version.
CREATE FUNCTION public.pdh_delete_calendar_occurrence(
  p_id uuid, p_date date, p_expected_updated_at timestamptz, p_values jsonb
) RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  PERFORM public.pdh_save_calendar_event(p_id, 'occurrence', p_date,
    p_expected_updated_at, p_values || '{"status":"cancelled"}'::jsonb);
  UPDATE public.pdh_event_exceptions SET deleted = true
    WHERE event_id = p_id AND occurrence_date = p_date;
  RETURN p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.pdh_delete_calendar_occurrence(uuid, date, timestamptz, jsonb) FROM PUBLIC;

COMMIT;
