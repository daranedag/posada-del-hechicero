BEGIN;

CREATE TABLE public.pdh_customer_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.pdh_users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 80),
  nickname text NOT NULL DEFAULT '' CHECK (char_length(nickname) <= 40),
  avatar text NOT NULL DEFAULT 'initials' CHECK (avatar IN ('initials', 'wizard', 'dice', 'cards', 'flame', 'moon', 'shield', 'sparkles')),
  interests text[] NOT NULL DEFAULT '{}' CHECK (
    cardinality(interests) <= 8 AND
    interests <@ ARRAY['juegos-de-mesa','magic-competitivo','magic-casual','pokemon','singles','accesorios','imprimantes','comunidad']::text[]
    AND array_position(interests, NULL::text) IS NULL
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Both catalogs retain their own IDs and foreign keys.
-- Deleting a catalog entry automatically removes its saved references.
CREATE TABLE public.pdh_customer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.pdh_users(id) ON DELETE CASCADE,
  list_kind text NOT NULL CHECK (list_kind IN ('favorite', 'consult')),
  product_id uuid REFERENCES public.pdh_products(id) ON DELETE CASCADE,
  pokemon_single_id uuid REFERENCES public.pdh_pokemon_singles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(product_id, pokemon_single_id) = 1),
  UNIQUE NULLS NOT DISTINCT (user_id, list_kind, product_id, pokemon_single_id)
);

CREATE INDEX pdh_customer_items_product_idx ON public.pdh_customer_items(product_id) WHERE product_id IS NOT NULL;
CREATE INDEX pdh_customer_items_single_idx ON public.pdh_customer_items(pokemon_single_id) WHERE pokemon_single_id IS NOT NULL;

CREATE TRIGGER pdh_customer_profiles_updated_at
  BEFORE UPDATE ON public.pdh_customer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.pdh_update_updated_at();

ALTER TABLE public.pdh_customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdh_customer_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_customer_profiles, public.pdh_customer_items FROM PUBLIC, pdh_reader;

COMMIT;
