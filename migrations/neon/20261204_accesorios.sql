BEGIN;

-- Preserve the existing accessory category as the TCG accessories catalog.
-- Printers have a separate category so their products never appear in TCG.
ALTER TABLE public.pdh_products
  DROP CONSTRAINT pdh_products_category_check,
  ADD CONSTRAINT pdh_products_category_check
    CHECK (category IN ('board-game', 'tcg', 'accessory', 'printer-accessory'));

COMMIT;
