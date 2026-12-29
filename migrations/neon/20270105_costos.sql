BEGIN;

-- Historial de costos de compra (con IVA, igual que el precio de venta). Cada venta usa el costo
-- vigente ese día, así un costo nuevo no cambia la ganancia de meses anteriores.
-- Va en tabla aparte porque pdh_reader puede leer pdh_products. Sin FK: borrar un producto no borra su historial.
CREATE TABLE public.pdh_product_costs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- NULL = desde aquí el costo es desconocido.
  cost_clp integer CHECK (cost_clp BETWEEN 0 AND 99999999)
);
CREATE INDEX pdh_product_costs_product_idx ON public.pdh_product_costs(product_id, created_at DESC, id DESC);
ALTER TABLE public.pdh_product_costs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_product_costs FROM PUBLIC, pdh_reader;

COMMIT;
