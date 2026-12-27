BEGIN;

-- Quién anuló, con el nombre de ese momento. voided_by_seller distingue lo que deshizo un vendedor.
ALTER TABLE public.pdh_pos_sales
  ADD COLUMN voided_by_name text CHECK (char_length(voided_by_name) <= 120),
  ADD COLUMN voided_by_seller uuid REFERENCES public.pdh_sellers(id) ON DELETE SET NULL;

-- Códigos de barras que guardó un vendedor, para que el administrador los revise.
CREATE TABLE public.pdh_barcode_assignments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  seller_id uuid REFERENCES public.pdh_sellers(id) ON DELETE SET NULL,
  seller_name text NOT NULL CHECK (char_length(seller_name) <= 120),
  product_id uuid REFERENCES public.pdh_products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  barcode text NOT NULL
);
CREATE INDEX pdh_barcode_assignments_created_idx ON public.pdh_barcode_assignments(created_at DESC);
ALTER TABLE public.pdh_barcode_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_barcode_assignments FROM PUBLIC, pdh_reader;

COMMIT;
