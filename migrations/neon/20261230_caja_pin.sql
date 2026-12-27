BEGIN;

-- El vendedor deja de usar Google: elige su nombre y escribe un PIN, solo en computadores
-- autorizados por un administrador. Ningún PIN, código ni token se guarda en claro.
ALTER TABLE public.pdh_sellers
  DROP COLUMN email,
  ADD COLUMN pin_hash text,                          -- NULL = sin PIN: no puede ingresar
  ADD COLUMN failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  ADD COLUMN locked_until timestamptz;
CREATE UNIQUE INDEX pdh_sellers_name_idx ON public.pdh_sellers(lower(btrim(name)));

-- Un computador nace con un código de un solo uso (10 minutos). Al usarlo, el código se
-- borra y queda el hash del token guardado en la cookie de ese navegador.
CREATE TABLE public.pdh_pos_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 60),
  code_hash text UNIQUE,
  code_expires_at timestamptz,
  token_hash text UNIQUE,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL,
  CHECK ((code_hash IS NULL) = (code_expires_at IS NULL)),
  CHECK (code_hash IS NULL OR token_hash IS NULL)
);

CREATE TABLE public.pdh_pos_sessions (
  token_hash text PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES public.pdh_sellers(id) ON DELETE CASCADE,
  device_id uuid NOT NULL REFERENCES public.pdh_pos_devices(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX pdh_pos_sessions_seller_idx ON public.pdh_pos_sessions(seller_id);
CREATE INDEX pdh_pos_sessions_device_idx ON public.pdh_pos_sessions(device_id);

ALTER TABLE public.pdh_pos_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdh_pos_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_pos_devices, public.pdh_pos_sessions FROM PUBLIC, pdh_reader;

-- Las ventas del vendedor apuntan a su cuenta de caja; created_by sigue siendo para administradores.
ALTER TABLE public.pdh_pos_sales ADD COLUMN seller_id uuid REFERENCES public.pdh_sellers(id) ON DELETE SET NULL;
CREATE INDEX pdh_pos_sales_seller_idx ON public.pdh_pos_sales(seller_id, created_at DESC);

COMMIT;
