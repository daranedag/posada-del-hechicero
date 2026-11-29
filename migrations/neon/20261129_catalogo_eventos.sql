BEGIN;

ALTER TABLE public.pdh_products
  ADD COLUMN players text CHECK (char_length(btrim(players)) BETWEEN 1 AND 40),
  ADD COLUMN duration text CHECK (char_length(btrim(duration)) BETWEEN 1 AND 40),
  ADD COLUMN recommended_age smallint CHECK (recommended_age BETWEEN 0 AND 99),
  DROP CONSTRAINT pdh_products_availability_check,
  ADD CONSTRAINT pdh_products_availability_check
    CHECK (availability IN ('disponible', 'preventa', 'agotado', 'consultar', 'por_encargo'));

UPDATE public.pdh_site_items
SET title = 'Dirección', body = 'Aníbal Pinto 1843, Local 3'
WHERE id = '10000000-0000-4000-8000-000000000002'
  AND section_key = 'address' AND item_type = 'address'
  AND title = 'La Posada del Hechicero' AND body = 'Aníbal Pinto 1843, Local 3, Valdivia';

CREATE FUNCTION public.pdh_cancel_calendar_event(p_id uuid, p_expected_updated_at timestamptz, p_from date)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  previous public.pdh_events%ROWTYPE;
  first_date date;
BEGIN
  SELECT * INTO previous FROM public.pdh_events WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR previous.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'EVENT_CONFLICT';
  END IF;

  IF previous.recurrence_days IS NOT NULL THEN
    first_date := (previous.starts_at AT TIME ZONE 'America/Santiago')::date;
    IF p_from IS NULL OR p_from < first_date OR p_from > previous.recurrence_until
      OR NOT (extract(dow FROM p_from)::smallint = ANY(previous.recurrence_days))
    THEN RAISE EXCEPTION 'Invalid occurrence'; END IF;

    IF EXISTS (
      SELECT 1 FROM generate_series(0, 6) AS days(offset_days)
      WHERE first_date + offset_days < p_from
        AND extract(dow FROM first_date + offset_days)::smallint = ANY(previous.recurrence_days)
    ) THEN
      UPDATE public.pdh_events SET recurrence_until = p_from - 1 WHERE id = p_id;
      RETURN p_id;
    END IF;
  ELSIF p_from IS NOT NULL THEN
    RAISE EXCEPTION 'A one-time event has no series cutoff';
  END IF;

  UPDATE public.pdh_events SET status = 'cancelled' WHERE id = p_id;
  UPDATE public.pdh_tournaments SET status = 'cancelled' WHERE id = previous.tournament_id;
  RETURN p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.pdh_cancel_calendar_event(uuid, timestamptz, date) FROM PUBLIC;

COMMIT;
