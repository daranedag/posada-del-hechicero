BEGIN;

-- Credentials and operational diagnostics are server/admin only.
CREATE TABLE public.pdh_instagram_integration (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  token_ciphertext text,
  token_saved_at timestamptz,
  last_renewal_at timestamptz,
  expires_at timestamptz,
  last_renewal_attempt_at timestamptz,
  sync_error text,
  renewal_error text
);
INSERT INTO public.pdh_instagram_integration DEFAULT VALUES;
ALTER TABLE public.pdh_instagram_integration ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_instagram_integration FROM PUBLIC, pdh_reader;

-- Only already validated, public Instagram content is available to pdh_reader.
CREATE TABLE public.pdh_instagram_feed (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  posts jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(posts) = 'array' AND jsonb_array_length(posts) <= 3),
  last_attempt_at timestamptz,
  last_success_at timestamptz
);
INSERT INTO public.pdh_instagram_feed DEFAULT VALUES;
ALTER TABLE public.pdh_instagram_feed ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_instagram_feed FROM PUBLIC, pdh_reader;
GRANT SELECT ON public.pdh_instagram_feed TO pdh_reader;
CREATE POLICY pdh_instagram_feed_public_read ON public.pdh_instagram_feed FOR SELECT TO pdh_reader USING (true);

COMMIT;
