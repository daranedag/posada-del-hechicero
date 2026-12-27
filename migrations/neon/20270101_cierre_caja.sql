BEGIN;

-- Turno de caja: se abre con el efectivo inicial y se cierra contando. Hay un solo cajón,
-- así que solo puede haber un turno abierto a la vez.
CREATE TABLE public.pdh_cash_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  opened_at timestamptz NOT NULL DEFAULT now(),
  opened_by text NOT NULL CHECK (char_length(opened_by) <= 120),
  opening_clp integer NOT NULL CHECK (opening_clp >= 0),
  closed_at timestamptz,
  closed_by text CHECK (char_length(closed_by) <= 120),
  counted_clp integer CHECK (counted_clp >= 0),
  -- Lo que debía haber en efectivo y los totales por medio de pago, tal como estaban al cerrar.
  expected_clp integer,
  totals jsonb,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  CHECK ((closed_at IS NULL) = (counted_clp IS NULL) AND (closed_at IS NULL) = (expected_clp IS NULL) AND (closed_at IS NULL) = (totals IS NULL))
);
CREATE UNIQUE INDEX pdh_cash_sessions_open_idx ON public.pdh_cash_sessions((true)) WHERE closed_at IS NULL;
CREATE INDEX pdh_cash_sessions_opened_idx ON public.pdh_cash_sessions(opened_at DESC);

CREATE TABLE public.pdh_cash_movements (
  id uuid PRIMARY KEY,                               -- lo genera el navegador: reintentar no lo repite
  session_id uuid NOT NULL REFERENCES public.pdh_cash_sessions(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_name text NOT NULL CHECK (char_length(user_name) <= 120),
  kind text NOT NULL CHECK (kind IN ('retiro', 'ingreso')),
  amount_clp integer NOT NULL CHECK (amount_clp > 0),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 2 AND 200)
);
CREATE INDEX pdh_cash_movements_session_idx ON public.pdh_cash_movements(session_id, created_at);

-- Un turno cerrado y un movimiento registrado no se editan ni se borran.
CREATE FUNCTION public.pdh_cash_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF TG_OP = 'DELETE' OR TG_TABLE_NAME = 'pdh_cash_movements' THEN RAISE EXCEPTION 'PDH_CASH_IMMUTABLE' USING ERRCODE = '55000'; END IF;
  IF OLD.closed_at IS NOT NULL THEN RAISE EXCEPTION 'PDH_CASH_IMMUTABLE' USING ERRCODE = '55000'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pdh_cash_sessions_guard BEFORE UPDATE OR DELETE ON public.pdh_cash_sessions FOR EACH ROW EXECUTE FUNCTION public.pdh_cash_guard();
CREATE TRIGGER pdh_cash_movements_guard BEFORE UPDATE OR DELETE ON public.pdh_cash_movements FOR EACH ROW EXECUTE FUNCTION public.pdh_cash_guard();

ALTER TABLE public.pdh_pos_sales
  ADD COLUMN cash_session_id uuid REFERENCES public.pdh_cash_sessions(id),
  -- Solo en pagos divididos: [{method, amount}] suma el total. NULL = todo con payment_method.
  ADD COLUMN payments jsonb CHECK (payments IS NULL OR (jsonb_typeof(payments) = 'array' AND jsonb_array_length(payments) = 2));
CREATE INDEX pdh_pos_sales_session_idx ON public.pdh_pos_sales(cash_session_id);

ALTER TABLE public.pdh_cash_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdh_cash_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_cash_sessions, public.pdh_cash_movements FROM PUBLIC, pdh_reader;
REVOKE ALL ON FUNCTION public.pdh_cash_guard() FROM PUBLIC;

COMMIT;
