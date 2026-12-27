BEGIN;

-- Caja de la tienda física. Las ventas presenciales descuentan el mismo stock
-- disponible (stock) que usa la tienda online; nunca tocan reserved_stock.
-- Cada línea guarda cuántas unidades descontó (stock_taken) para que anular
-- devuelva exactamente lo mismo, una sola vez.

ALTER TABLE public.pdh_products
  ADD COLUMN barcode text CHECK (barcode IS NULL OR barcode ~ '^[0-9A-Za-z._-]{1,64}$');
CREATE INDEX pdh_products_barcode_idx ON public.pdh_products(barcode) WHERE barcode IS NOT NULL;

CREATE TABLE public.pdh_pos_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL,
  seller_name text NOT NULL DEFAULT '' CHECK (char_length(seller_name) <= 120),
  -- [{type: 'product'|'pokemon-single'|'free', id: uuid|null, name, quantity, unit_price_clp, stock_taken}]
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 1 AND 60),
  subtotal_clp integer NOT NULL CHECK (subtotal_clp >= 0),
  discount_clp integer NOT NULL DEFAULT 0 CHECK (discount_clp >= 0 AND discount_clp <= subtotal_clp),
  total_clp integer NOT NULL CHECK (total_clp = subtotal_clp - discount_clp),
  payment_method text NOT NULL CHECK (payment_method IN ('efectivo', 'debito', 'credito', 'transferencia', 'otro')),
  receipt_number text NOT NULL DEFAULT '' CHECK (char_length(receipt_number) <= 40),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'voided')),
  voided_at timestamptz,
  voided_by uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL,
  void_reason text NOT NULL DEFAULT '' CHECK (char_length(void_reason) <= 300),
  CHECK ((status = 'voided') = (voided_at IS NOT NULL))
);
CREATE INDEX pdh_pos_sales_created_idx ON public.pdh_pos_sales(created_at DESC);
CREATE INDEX pdh_pos_sales_receipt_idx ON public.pdh_pos_sales(receipt_number) WHERE receipt_number <> '';
ALTER TABLE public.pdh_pos_sales ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_pos_sales FROM PUBLIC, pdh_reader;

-- Ítems y totales solo cambian por las funciones de abajo; una venta no se borra.
CREATE FUNCTION public.pdh_pos_sales_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'PDH_POS_IMMUTABLE' USING ERRCODE = '55000'; END IF;
  IF NEW.items IS DISTINCT FROM OLD.items OR NEW.total_clp IS DISTINCT FROM OLD.total_clp
     OR NEW.subtotal_clp IS DISTINCT FROM OLD.subtotal_clp OR NEW.discount_clp IS DISTINCT FROM OLD.discount_clp
     OR NEW.created_at IS DISTINCT FROM OLD.created_at OR (OLD.status = 'voided' AND NEW.status <> 'voided') THEN
    RAISE EXCEPTION 'PDH_POS_IMMUTABLE' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pdh_pos_sales_guard BEFORE UPDATE OR DELETE ON public.pdh_pos_sales
  FOR EACH ROW EXECUTE FUNCTION public.pdh_pos_sales_guard();

-- Registra una venta. p_items: [{type, id, quantity, unit_price_clp?, name?}].
-- El precio de un producto del catálogo es el de la base de datos, salvo que no tenga
-- precio: entonces se usa el indicado. Las líneas 'free' (productos que no están en la web)
-- llevan nombre y precio y no tocan stock.
-- Sin stock suficiente lanza PDH_POS_SHORT (DETAIL = nombres), salvo p_allow_short,
-- que vende igual y deja ese stock en 0. Un producto con stock sin cargar (NULL) se vende sin descontar.
CREATE FUNCTION public.pdh_pos_create_sale(p_items jsonb, p_payment text, p_receipt text, p_discount integer,
  p_note text, p_user uuid, p_seller text, p_allow_short boolean)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  r record; lines jsonb := '[]'::jsonb; short text[] := '{}'; v_sub bigint := 0; v_price integer; v_take integer;
  v_target text; v_row record; v_id uuid; v_number bigint;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 60 THEN
    RAISE EXCEPTION 'PDH_POS_INVALID';
  END IF;
  FOR r IN
    SELECT e AS line, ord FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(e, ord)
    ORDER BY (e->>'type'), (e->>'id'), ord
  LOOP
    IF (r.line->>'quantity') !~ '^[0-9]{1,3}$' OR (r.line->>'quantity')::int NOT BETWEEN 1 AND 999 THEN
      RAISE EXCEPTION 'PDH_POS_INVALID';
    END IF;
    IF r.line->>'type' = 'free' THEN
      IF char_length(btrim(COALESCE(r.line->>'name', ''))) NOT BETWEEN 1 AND 160
         OR COALESCE(r.line->>'unit_price_clp', '') !~ '^[0-9]{1,9}$' THEN
        RAISE EXCEPTION 'PDH_POS_INVALID';
      END IF;
      lines := lines || jsonb_build_object('type', 'free', 'id', NULL, 'name', btrim(r.line->>'name'),
        'quantity', (r.line->>'quantity')::int, 'unit_price_clp', (r.line->>'unit_price_clp')::int, 'stock_taken', 0, 'ord', r.ord);
      v_sub := v_sub + (r.line->>'quantity')::bigint * (r.line->>'unit_price_clp')::bigint;
      CONTINUE;
    END IF;
    IF r.line->>'type' = 'product' THEN v_target := 'pdh_products';
    ELSIF r.line->>'type' = 'pokemon-single' THEN v_target := 'pdh_pokemon_singles';
    ELSE RAISE EXCEPTION 'PDH_POS_INVALID'; END IF;
    BEGIN v_id := (r.line->>'id')::uuid; EXCEPTION WHEN others THEN RAISE EXCEPTION 'PDH_POS_INVALID'; END;
    EXECUTE format('SELECT id, name, price_clp, stock, status FROM public.%I WHERE id = $1 FOR UPDATE', v_target)
      INTO v_row USING v_id;
    IF v_row.id IS NULL OR v_row.status = 'archived' THEN
      RAISE EXCEPTION USING MESSAGE = 'PDH_POS_PRODUCT', DETAIL = COALESCE(v_row.name, '');
    END IF;
    v_price := v_row.price_clp;
    IF v_price IS NULL THEN
      IF COALESCE(r.line->>'unit_price_clp', '') !~ '^[0-9]{1,9}$' THEN
        RAISE EXCEPTION USING MESSAGE = 'PDH_POS_PRICE', DETAIL = v_row.name;
      END IF;
      v_price := (r.line->>'unit_price_clp')::int;
    END IF;
    v_take := 0;
    IF v_row.stock IS NOT NULL THEN
      v_take := LEAST(v_row.stock, (r.line->>'quantity')::int);
      IF v_take < (r.line->>'quantity')::int THEN short := short || v_row.name; END IF;
      IF v_take > 0 THEN
        EXECUTE format('UPDATE public.%I SET stock = stock - $2 WHERE id = $1 AND stock >= $2', v_target) USING v_id, v_take;
      END IF;
    END IF;
    lines := lines || jsonb_build_object('type', r.line->>'type', 'id', v_id, 'name', v_row.name,
      'quantity', (r.line->>'quantity')::int, 'unit_price_clp', v_price, 'stock_taken', v_take, 'ord', r.ord);
    v_sub := v_sub + (r.line->>'quantity')::bigint * v_price;
  END LOOP;

  IF array_length(short, 1) > 0 AND NOT COALESCE(p_allow_short, false) THEN
    -- Deshace los descuentos de stock de este llamado.
    RAISE EXCEPTION USING MESSAGE = 'PDH_POS_SHORT', DETAIL = array_to_string(short, ' | ');
  END IF;
  IF p_payment NOT IN ('efectivo', 'debito', 'credito', 'transferencia', 'otro') THEN RAISE EXCEPTION 'PDH_POS_INVALID'; END IF;
  IF COALESCE(p_discount, 0) < 0 OR COALESCE(p_discount, 0) > v_sub OR v_sub > 2147483647 THEN RAISE EXCEPTION 'PDH_POS_DISCOUNT'; END IF;

  -- Las líneas quedan en el orden en que se escanearon.
  SELECT jsonb_agg(l - 'ord' ORDER BY (l->>'ord')::int) INTO lines FROM jsonb_array_elements(lines) l;
  INSERT INTO pdh_pos_sales(created_by, seller_name, items, subtotal_clp, discount_clp, total_clp, payment_method, receipt_number, note)
  VALUES (p_user, left(COALESCE(p_seller, ''), 120), lines, v_sub, COALESCE(p_discount, 0), v_sub - COALESCE(p_discount, 0),
          p_payment, left(btrim(COALESCE(p_receipt, '')), 40), left(btrim(COALESCE(p_note, '')), 300))
  RETURNING id, number INTO v_id, v_number;
  RETURN jsonb_build_object('id', v_id, 'number', v_number, 'total_clp', v_sub - COALESCE(p_discount, 0), 'short', to_jsonb(short));
END $$;

-- Anula una venta y devuelve al stock lo que descontó. Idempotente.
CREATE FUNCTION public.pdh_pos_void_sale(p_sale uuid, p_user uuid, p_reason text) RETURNS text
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE s pdh_pos_sales%ROWTYPE; r record; v_target text;
BEGIN
  SELECT * INTO s FROM pdh_pos_sales WHERE id = p_sale FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PDH_POS_NOT_FOUND'; END IF;
  IF s.status = 'voided' THEN RETURN 'voided'; END IF;
  FOR r IN SELECT e FROM jsonb_array_elements(s.items) e
           WHERE e->>'type' IN ('product', 'pokemon-single') AND (e->>'stock_taken')::int > 0
           ORDER BY e->>'type', e->>'id' LOOP
    v_target := CASE WHEN r.e->>'type' = 'product' THEN 'pdh_products' ELSE 'pdh_pokemon_singles' END;
    -- Si el producto se borró o su stock se dejó sin cargar, no hay a dónde devolver.
    EXECUTE format('UPDATE public.%I SET stock = stock + $2 WHERE id = $1 AND stock IS NOT NULL', v_target)
      USING (r.e->>'id')::uuid, (r.e->>'stock_taken')::int;
  END LOOP;
  UPDATE pdh_pos_sales SET status = 'voided', voided_at = now(), voided_by = p_user,
    void_reason = left(btrim(COALESCE(p_reason, '')), 300) WHERE id = s.id;
  RETURN 'voided';
END $$;

REVOKE ALL ON FUNCTION public.pdh_pos_sales_guard(),
  public.pdh_pos_create_sale(jsonb, text, text, integer, text, uuid, text, boolean),
  public.pdh_pos_void_sale(uuid, uuid, text) FROM PUBLIC;

COMMIT;
