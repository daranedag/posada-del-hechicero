BEGIN;

-- Orders keep product and contract snapshots, even if the catalogue changes.
CREATE TABLE public.pdh_orders (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL,
  guest_hash text NOT NULL,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text NOT NULL,
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 1 AND 30),
  total_clp integer NOT NULL CHECK (total_clp > 0),
  delivery_method text NOT NULL DEFAULT 'pickup' CHECK (delivery_method = 'pickup'),
  pickup_details text NOT NULL,
  terms_version text NOT NULL,
  terms_snapshot text NOT NULL,
  privacy_version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'awaiting_approval' CHECK (status IN ('awaiting_approval','declined','creating','awaiting_payment','pending','paid','cancelled','refunded','review')),
  stock_reserved boolean NOT NULL DEFAULT false,
  approved_at timestamptz,
  approved_by uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL,
  decision_note text,
  decision_sent_at timestamptz,
  mp_order_id text UNIQUE,
  mp_checkout_url text,
  mp_status text,
  mp_version bigint NOT NULL DEFAULT 0,
  paid_at timestamptz,
  fulfilled_at timestamptz,
  receipt_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pdh_orders_approval_gate CHECK (
    (status NOT IN ('awaiting_approval','declined') OR (NOT stock_reserved AND approved_at IS NULL AND mp_order_id IS NULL))
    AND (mp_order_id IS NULL OR approved_at IS NOT NULL)
    AND (NOT stock_reserved OR approved_at IS NOT NULL)
  )
);
CREATE INDEX pdh_orders_user_idx ON public.pdh_orders(user_id, created_at DESC);
CREATE INDEX pdh_orders_guest_idx ON public.pdh_orders(guest_hash, created_at DESC);
CREATE INDEX pdh_orders_status_idx ON public.pdh_orders(status, updated_at);
ALTER TABLE public.pdh_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_orders FROM PUBLIC, pdh_reader;

COMMIT;
