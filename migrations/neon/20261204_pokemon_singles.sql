BEGIN;

CREATE TABLE public.pdh_pokemon_singles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  set_name text NOT NULL CHECK (char_length(btrim(set_name)) BETWEEN 1 AND 160),
  collector_number text NOT NULL CHECK (char_length(btrim(collector_number)) BETWEEN 1 AND 40),
  rarity text CHECK (char_length(btrim(rarity)) BETWEEN 1 AND 80),
  language text NOT NULL CHECK (language IN ('es', 'en', 'ja', 'ko', 'pt', 'fr', 'de', 'it', 'zh', 'other')),
  condition text NOT NULL CHECK (condition IN ('NM', 'LP', 'MP', 'HP', 'DMG')),
  variant text NOT NULL DEFAULT 'Normal' CHECK (char_length(btrim(variant)) BETWEEN 1 AND 80),
  price_clp integer CHECK (price_clp >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 600),
  image_url text,
  image_key text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pdh_pokemon_singles_image_pair_check CHECK (
    (image_url IS NULL AND image_key IS NULL) OR
    (image_url IS NOT NULL AND image_key IS NOT NULL AND image_key LIKE 'imagekit:%')
  )
);

CREATE INDEX pdh_pokemon_singles_status_name_idx
  ON public.pdh_pokemon_singles (status, name, id);
CREATE TRIGGER pdh_pokemon_singles_updated_at
  BEFORE UPDATE ON public.pdh_pokemon_singles
  FOR EACH ROW EXECUTE FUNCTION public.pdh_update_updated_at();

ALTER TABLE public.pdh_pokemon_singles ENABLE ROW LEVEL SECURITY;
CREATE POLICY pdh_pokemon_singles_public_read ON public.pdh_pokemon_singles
  FOR SELECT TO pdh_reader USING (status = 'published');
REVOKE ALL ON public.pdh_pokemon_singles FROM PUBLIC;
GRANT SELECT ON public.pdh_pokemon_singles TO pdh_reader;

COMMIT;
