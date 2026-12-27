BEGIN;

-- El navegador genera request_id: reenviar una venta tras un corte de conexión no la registra dos veces.
ALTER TABLE public.pdh_pos_sales ADD COLUMN request_id uuid UNIQUE;

-- Códigos del sistema anterior del local (exportación de Almacenes Digitales, se carga desde el admin).
-- Solo sirven para reconocer un código que la web todavía no tiene; no son stock ni catálogo.
CREATE TABLE public.pdh_barcode_reference (
  barcode text PRIMARY KEY CHECK (barcode ~ '^[0-9A-Za-z._-]{1,64}$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  price_clp integer CHECK (price_clp >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pdh_barcode_reference ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_barcode_reference FROM PUBLIC, pdh_reader;

COMMIT;
