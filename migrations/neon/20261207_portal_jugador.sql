BEGIN;

-- Stable owner relation; guest registrations and their existing token hashes
-- remain valid. One registration per authenticated player and tournament.
ALTER TABLE public.pdh_players ADD COLUMN user_id uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX pdh_players_tournament_user_idx
  ON public.pdh_players(tournament_id, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX pdh_players_user_idx ON public.pdh_players(user_id) WHERE user_id IS NOT NULL;
-- Existing RLS already denied public player rows. Remove the old blanket
-- reader grant too so the new account association cannot be queried publicly.
REVOKE SELECT ON public.pdh_players FROM PUBLIC, pdh_reader;

CREATE TABLE public.pdh_customer_decks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.pdh_users(id) ON DELETE CASCADE,
  format_code text NOT NULL REFERENCES public.pdh_formats(code),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  archetype text NOT NULL CHECK (char_length(btrim(archetype)) BETWEEN 1 AND 120 AND archetype !~ '[\r\n]'),
  source text NOT NULL CHECK (source IN ('moxfield','manabox','arena','mtgo','plain-text','other')),
  raw_list text NOT NULL CHECK (char_length(raw_list) BETWEEN 1 AND 100000),
  main_count integer NOT NULL DEFAULT 0 CHECK (main_count >= 0),
  sideboard_count integer NOT NULL DEFAULT 0 CHECK (sideboard_count >= 0),
  validation_status text NOT NULL DEFAULT 'unchecked' CHECK (validation_status IN ('unchecked','valid','invalid')),
  validation_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  validated_at timestamptz,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pdh_customer_decks_owner_idx ON public.pdh_customer_decks(user_id, updated_at DESC);
CREATE TRIGGER pdh_customer_decks_updated_at BEFORE UPDATE ON public.pdh_customer_decks
  FOR EACH ROW EXECUTE FUNCTION public.pdh_update_updated_at();

-- A selection belongs to a particular occurrence, not an entire recurring series.
-- Verified attendance is independent of intention and cannot be set by a client.
CREATE TABLE public.pdh_customer_events (
  user_id uuid NOT NULL REFERENCES public.pdh_users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.pdh_events(id) ON DELETE CASCADE,
  occurrence_date date NOT NULL,
  intent text CHECK (intent IN ('saved','going')),
  attended_at timestamptz,
  verified_by uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,event_id,occurrence_date),
  CHECK (intent IS NOT NULL OR attended_at IS NOT NULL)
);
CREATE INDEX pdh_customer_events_occurrence_idx ON public.pdh_customer_events(event_id,occurrence_date);
CREATE TRIGGER pdh_customer_events_updated_at BEFORE UPDATE ON public.pdh_customer_events
  FOR EACH ROW EXECUTE FUNCTION public.pdh_update_updated_at();

-- One configurable set of rules; XP is derived from official historical data.
CREATE TABLE public.pdh_xp_rules (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  tournament integer NOT NULL DEFAULT 100 CHECK (tournament BETWEEN 0 AND 1000000),
  win integer NOT NULL DEFAULT 20 CHECK (win BETWEEN 0 AND 1000000),
  draw integer NOT NULL DEFAULT 10 CHECK (draw BETWEEN 0 AND 1000000),
  champion integer NOT NULL DEFAULT 50 CHECK (champion BETWEEN 0 AND 1000000),
  event integer NOT NULL DEFAULT 50 CHECK (event BETWEEN 0 AND 1000000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.pdh_xp_rules DEFAULT VALUES;
CREATE TRIGGER pdh_xp_rules_updated_at BEFORE UPDATE ON public.pdh_xp_rules
  FOR EACH ROW EXECUTE FUNCTION public.pdh_update_updated_at();

ALTER TABLE public.pdh_customer_decks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdh_customer_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdh_xp_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_customer_decks, public.pdh_customer_events, public.pdh_xp_rules FROM PUBLIC, pdh_reader;

COMMIT;
