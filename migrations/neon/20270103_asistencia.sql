BEGIN;

-- Llegadas y salidas que marca cada vendedor en un computador autorizado. La hora es la del servidor.
-- Es un control interno: no reemplaza el registro de asistencia que exige el artículo 33 del Código del Trabajo.
CREATE TABLE public.pdh_attendance (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  seller_id uuid REFERENCES public.pdh_sellers(id) ON DELETE SET NULL,
  seller_name text NOT NULL CHECK (char_length(seller_name) <= 120),
  kind text NOT NULL CHECK (kind IN ('llegada', 'salida')),
  marked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pdh_attendance_seller_idx ON public.pdh_attendance(seller_id, marked_at DESC);
CREATE INDEX pdh_attendance_marked_idx ON public.pdh_attendance(marked_at);

-- Una marca no se edita ni se borra. Solo seller_id puede quedar en NULL al eliminar la cuenta.
CREATE FUNCTION public.pdh_attendance_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.seller_id IS NOT NULL OR (to_jsonb(NEW) - 'seller_id') IS DISTINCT FROM (to_jsonb(OLD) - 'seller_id') THEN
    RAISE EXCEPTION 'PDH_ATTENDANCE_IMMUTABLE' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pdh_attendance_guard BEFORE UPDATE OR DELETE ON public.pdh_attendance FOR EACH ROW EXECUTE FUNCTION public.pdh_attendance_guard();

ALTER TABLE public.pdh_attendance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_attendance FROM PUBLIC, pdh_reader;
REVOKE ALL ON FUNCTION public.pdh_attendance_guard() FROM PUBLIC;

COMMIT;
