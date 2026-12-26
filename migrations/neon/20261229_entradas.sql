BEGIN;

-- Entradas de mercadería y conteos hechos con el lector. Cambian solo el stock disponible
-- (stock), nunca reserved_stock. El id lo genera el navegador: reenviar la misma entrada
-- después de un corte de conexión no la suma dos veces.
CREATE TABLE public.pdh_stock_entries (
  id uuid PRIMARY KEY,
  number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL,
  user_name text NOT NULL DEFAULT '' CHECK (char_length(user_name) <= 120),
  kind text NOT NULL CHECK (kind IN ('entrada', 'conteo')),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  -- [{type, id, name, quantity, before, after}]; before/after = unidades físicas (disponibles + reservadas), before null = sin cargar
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 1 AND 300)
);
CREATE INDEX pdh_stock_entries_created_idx ON public.pdh_stock_entries(created_at DESC);
ALTER TABLE public.pdh_stock_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_stock_entries FROM PUBLIC, pdh_reader;

-- El historial no se edita ni se borra: un error se corrige con un conteo.
-- Se permite solo que created_by quede en NULL al eliminar el usuario.
CREATE FUNCTION public.pdh_stock_entries_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF TG_OP = 'DELETE' OR (to_jsonb(NEW) - 'created_by') IS DISTINCT FROM (to_jsonb(OLD) - 'created_by') THEN
    RAISE EXCEPTION 'PDH_ENTRY_IMMUTABLE' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pdh_stock_entries_guard BEFORE UPDATE OR DELETE ON public.pdh_stock_entries
  FOR EACH ROW EXECUTE FUNCTION public.pdh_stock_entries_guard();

-- p_items: [{type, id, quantity, seen}]
--   entrada: suma quantity (1..9999). Un stock sin cargar parte de 0.
--   conteo:  deja el stock físico en quantity (0..9999). `seen` es el stock disponible que mostraba la
--            pantalla; si cambió (se vendió algo mientras se contaba) falla con PDH_ENTRY_CHANGED.
CREATE FUNCTION public.pdh_apply_stock_entry(p_id uuid, p_kind text, p_items jsonb, p_note text, p_user uuid, p_name text)
RETURNS bigint LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE r record; v_row record; v_target text; v_id uuid; v_qty integer; v_new bigint; v_number bigint;
  lines jsonb := '[]'::jsonb; changed text[] := '{}'; reserved text[] := '{}';
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  SELECT number INTO v_number FROM pdh_stock_entries WHERE id = p_id;
  IF FOUND THEN RETURN v_number; END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('entrada', 'conteo') OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 300
     OR (SELECT count(*) <> count(DISTINCT (e->>'type') || (e->>'id')) FROM jsonb_array_elements(p_items) e) THEN
    RAISE EXCEPTION 'PDH_ENTRY_INVALID';
  END IF;
  FOR r IN SELECT e AS line, ord FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(e, ord)
           ORDER BY e->>'type', e->>'id' LOOP
    IF COALESCE(r.line->>'quantity', '') !~ '^[0-9]{1,4}$' THEN RAISE EXCEPTION 'PDH_ENTRY_INVALID'; END IF;
    v_qty := (r.line->>'quantity')::int;
    IF p_kind = 'entrada' AND v_qty = 0 THEN RAISE EXCEPTION 'PDH_ENTRY_INVALID'; END IF;
    v_target := CASE r.line->>'type' WHEN 'product' THEN 'pdh_products' WHEN 'pokemon-single' THEN 'pdh_pokemon_singles' END;
    IF v_target IS NULL THEN RAISE EXCEPTION 'PDH_ENTRY_INVALID'; END IF;
    v_id := (r.line->>'id')::uuid;
    EXECUTE format('SELECT id, name, stock, reserved_stock, status FROM public.%I WHERE id = $1 FOR UPDATE', v_target)
      INTO v_row USING v_id;
    IF v_row.id IS NULL OR v_row.status = 'archived' THEN
      RAISE EXCEPTION USING MESSAGE = 'PDH_ENTRY_PRODUCT', DETAIL = COALESCE(v_row.name, '');
    END IF;
    IF p_kind = 'entrada' THEN v_new := COALESCE(v_row.stock, 0)::bigint + v_qty;
    ELSE
      IF v_row.stock IS DISTINCT FROM (r.line->>'seen')::int THEN changed := changed || v_row.name; CONTINUE; END IF;
      v_new := v_qty - v_row.reserved_stock;
      IF v_new < 0 THEN reserved := reserved || v_row.name; CONTINUE; END IF;
    END IF;
    IF v_new > 2147483647 THEN RAISE EXCEPTION 'PDH_ENTRY_INVALID'; END IF;
    EXECUTE format('UPDATE public.%I SET stock = $2 WHERE id = $1', v_target) USING v_id, v_new::int;
    lines := lines || jsonb_build_object('type', r.line->>'type', 'id', v_id, 'name', v_row.name, 'quantity', v_qty,
      'before', v_row.stock + v_row.reserved_stock, 'after', v_new + v_row.reserved_stock, 'ord', r.ord);
  END LOOP;
  -- Cualquiera de estos errores deshace todo el llamado: o se aplica completo o no se aplica nada.
  IF array_length(changed, 1) > 0 THEN RAISE EXCEPTION USING MESSAGE = 'PDH_ENTRY_CHANGED', DETAIL = array_to_string(changed, ' | '); END IF;
  IF array_length(reserved, 1) > 0 THEN RAISE EXCEPTION USING MESSAGE = 'PDH_ENTRY_RESERVED', DETAIL = array_to_string(reserved, ' | '); END IF;
  SELECT jsonb_agg(l - 'ord' ORDER BY (l->>'ord')::int) INTO lines FROM jsonb_array_elements(lines) l;
  INSERT INTO pdh_stock_entries(id, created_by, user_name, kind, note, items)
  VALUES (p_id, p_user, left(COALESCE(p_name, ''), 120), p_kind, left(btrim(COALESCE(p_note, '')), 300), lines)
  RETURNING number INTO v_number;
  RETURN v_number;
END $$;
REVOKE ALL ON FUNCTION public.pdh_apply_stock_entry(uuid, text, jsonb, text, uuid, text), public.pdh_stock_entries_guard() FROM PUBLIC;

COMMIT;
