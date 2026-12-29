BEGIN;

-- min_stock: avisar en «Por reponer» cuando queden estas unidades o menos. NULL = avisar solo al agotarse.
-- quick_sale: botón directo en la caja, para lo que se vende sin código de barras.
ALTER TABLE public.pdh_products
  ADD COLUMN min_stock integer CHECK (min_stock BETWEEN 0 AND 99999),
  ADD COLUMN quick_sale boolean NOT NULL DEFAULT false;

COMMIT;
