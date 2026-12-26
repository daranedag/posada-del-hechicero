BEGIN;
CREATE TABLE public.pdh_shop_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL
);
INSERT INTO public.pdh_shop_settings (id) VALUES (true);
ALTER TABLE public.pdh_shop_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_shop_settings FROM PUBLIC, pdh_reader;

CREATE TABLE public.pdh_shop_rate_limits (
  scope text NOT NULL CHECK (scope IN ('quote-ip', 'confirm-ip', 'confirm-email')),
  key_hash text NOT NULL CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  hits integer NOT NULL CHECK (hits > 0),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (scope, key_hash)
);
CREATE INDEX pdh_shop_rate_limits_expiry_idx ON public.pdh_shop_rate_limits (expires_at);
ALTER TABLE public.pdh_shop_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_shop_rate_limits FROM PUBLIC, pdh_reader;
COMMIT;
