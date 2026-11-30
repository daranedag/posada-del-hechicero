BEGIN;

ALTER TABLE public.pdh_products
  ADD COLUMN gallery_images jsonb NOT NULL DEFAULT '[]'::jsonb
  CHECK (jsonb_typeof(gallery_images) = 'array');

COMMIT;
