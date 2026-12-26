BEGIN;

-- Cuentas de vendedor: solo pueden usar /caja. Los administradores se siguen
-- definiendo en PDH_ADMIN_EMAILS; una fila aquí nunca da acceso a /admin.
CREATE TABLE public.pdh_sellers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 5 AND 150),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL
);
ALTER TABLE public.pdh_sellers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_sellers FROM PUBLIC, pdh_reader;
CREATE INDEX pdh_pos_sales_user_idx ON public.pdh_pos_sales(created_by, created_at DESC);

COMMIT;
