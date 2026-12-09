BEGIN;

-- Commander is available to the private deck library, not to tournament
-- registration. Keep it inactive in the public formats policy.
INSERT INTO public.pdh_formats
  (code, label, scryfall_key, min_main_cards, max_sideboard_cards, max_copies, is_active)
VALUES ('commander', 'Commander', 'commander', 100, 0, 1, false);

-- The formats table also backs the foreign key on tournaments. Prevent this
-- personal-only format from being used there, even outside the admin forms.
ALTER TABLE public.pdh_tournaments
  ADD CONSTRAINT pdh_tournaments_no_commander CHECK (format_code <> 'commander');

COMMIT;
