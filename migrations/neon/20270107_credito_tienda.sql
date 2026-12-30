BEGIN;

-- Saldo a favor de un cliente (por ejemplo, al comprarle singles). Se gasta en la caja.
CREATE TABLE public.pdh_credit_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 30),
  -- Siempre igual a la suma de sus movimientos. Nunca queda bajo cero.
  balance_clp integer NOT NULL DEFAULT 0 CHECK (balance_clp BETWEEN 0 AND 99999999)
);
CREATE UNIQUE INDEX pdh_credit_customers_name_idx ON public.pdh_credit_customers(lower(name), phone);

CREATE TABLE public.pdh_credit_movements (
  -- Lo genera quien registra: repetir el envío no suma dos veces.
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.pdh_credit_customers(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL CHECK (kind IN ('carga', 'ajuste', 'uso', 'devolucion')),
  amount_clp integer NOT NULL,
  sale_id uuid REFERENCES public.pdh_pos_sales(id) ON DELETE RESTRICT,
  user_name text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  CHECK (CASE WHEN kind IN ('carga', 'devolucion') THEN amount_clp > 0 ELSE amount_clp < 0 END),
  CHECK ((kind IN ('uso', 'devolucion')) = (sale_id IS NOT NULL))
);
CREATE INDEX pdh_credit_movements_customer_idx ON public.pdh_credit_movements(customer_id, created_at DESC);
-- Una venta usa el saldo una vez y lo devuelve a lo más una vez.
CREATE UNIQUE INDEX pdh_credit_movements_sale_idx ON public.pdh_credit_movements(sale_id, kind) WHERE sale_id IS NOT NULL;

ALTER TABLE public.pdh_credit_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdh_credit_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_credit_customers, public.pdh_credit_movements FROM PUBLIC, pdh_reader;

ALTER TABLE public.pdh_pos_sales DROP CONSTRAINT pdh_pos_sales_payment_method_check;
ALTER TABLE public.pdh_pos_sales ADD CONSTRAINT pdh_pos_sales_payment_method_check
  CHECK (payment_method IN ('efectivo', 'debito', 'credito', 'transferencia', 'saldo', 'otro'));

COMMIT;
