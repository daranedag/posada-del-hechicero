BEGIN;

-- stock remains the units available for sale. reserved_stock counts units
-- committed to an approved order that has not yet been handed over.
ALTER TABLE public.pdh_products ADD COLUMN reserved_stock integer NOT NULL DEFAULT 0;
ALTER TABLE public.pdh_pokemon_singles ADD COLUMN reserved_stock integer NOT NULL DEFAULT 0;
ALTER TABLE public.pdh_orders ADD COLUMN payment_create_started_at timestamptz;
ALTER TABLE public.pdh_orders ADD COLUMN cancellation_requested_at timestamptz;

-- Existing approvals may already have contacted the payment provider. Never
-- assume that a missing Mercado Pago ID means that no payment order exists.
UPDATE public.pdh_orders SET payment_create_started_at = approved_at WHERE approved_at IS NOT NULL;

-- Preserve the previous migration's inventory deductions; backfill only the
-- reservation counter, and fail instead of silently losing an orphan hold.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT line->>'type' AS kind, (line->>'id')::uuid AS id, sum((line->>'quantity')::integer) AS qty
    FROM public.pdh_orders o CROSS JOIN LATERAL jsonb_array_elements(o.items) AS line
    WHERE o.stock_reserved AND o.fulfilled_at IS NULL
    GROUP BY 1, 2 ORDER BY 1, 2
  LOOP
    IF r.qty <= 0 THEN RAISE EXCEPTION 'PDH_INVALID_RESERVATION'; END IF;
    IF r.kind = 'product' THEN
      UPDATE public.pdh_products SET reserved_stock = r.qty WHERE id = r.id AND stock IS NOT NULL;
    ELSIF r.kind = 'pokemon-single' THEN
      UPDATE public.pdh_pokemon_singles SET reserved_stock = r.qty WHERE id = r.id AND stock IS NOT NULL;
    ELSE RAISE EXCEPTION 'PDH_INVALID_RESERVATION_TYPE';
    END IF;
    IF NOT FOUND THEN RAISE EXCEPTION 'PDH_ORPHAN_RESERVATION'; END IF;
  END LOOP;
END $$;

ALTER TABLE public.pdh_products ADD CONSTRAINT pdh_products_reservation_stock_check CHECK (
  reserved_stock >= 0 AND (reserved_stock = 0 OR stock IS NOT NULL)
  AND (stock IS NULL OR stock::bigint + reserved_stock <= 2147483647));
ALTER TABLE public.pdh_pokemon_singles ADD CONSTRAINT pdh_singles_reservation_stock_check CHECK (
  reserved_stock >= 0 AND stock::bigint + reserved_stock <= 2147483647);
ALTER TABLE public.pdh_orders ADD CONSTRAINT pdh_orders_reservation_state_check CHECK (
  (status NOT IN ('creating','awaiting_payment','pending','paid') OR stock_reserved)
  AND (status <> 'cancelled' OR NOT stock_reserved)
  AND (fulfilled_at IS NULL OR (stock_reserved AND paid_at IS NOT NULL))
  AND (payment_create_started_at IS NULL OR approved_at IS NOT NULL));

CREATE FUNCTION public.pdh_guard_reserved_inventory() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.reserved_stock > 0 THEN RAISE EXCEPTION 'PDH_STOCK_RESERVED' USING ERRCODE = '55000'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.reserved_stock <> 0 THEN RAISE EXCEPTION 'PDH_RESERVATION_MANAGED' USING ERRCODE = '55000'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.reserved_stock IS DISTINCT FROM OLD.reserved_stock AND pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'PDH_RESERVATION_MANAGED' USING ERRCODE = '55000';
  END IF;
  IF OLD.reserved_stock > 0 THEN
    IF NEW.stock IS NULL OR NEW.id IS DISTINCT FROM OLD.id OR NEW.name IS DISTINCT FROM OLD.name THEN
      RAISE EXCEPTION 'PDH_STOCK_RESERVED' USING ERRCODE = '55000';
    END IF;
    IF TG_TABLE_NAME = 'pdh_products' THEN
      IF (to_jsonb(NEW)->'category', to_jsonb(NEW)->'game_system') IS DISTINCT FROM
         (to_jsonb(OLD)->'category', to_jsonb(OLD)->'game_system') THEN
        RAISE EXCEPTION 'PDH_STOCK_RESERVED' USING ERRCODE = '55000';
      END IF;
    ELSE
      IF (to_jsonb(NEW)->'set_name', to_jsonb(NEW)->'collector_number', to_jsonb(NEW)->'condition', to_jsonb(NEW)->'language', to_jsonb(NEW)->'variant') IS DISTINCT FROM
         (to_jsonb(OLD)->'set_name', to_jsonb(OLD)->'collector_number', to_jsonb(OLD)->'condition', to_jsonb(OLD)->'language', to_jsonb(OLD)->'variant') THEN
        RAISE EXCEPTION 'PDH_STOCK_RESERVED' USING ERRCODE = '55000';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER pdh_products_guard_reservations BEFORE INSERT OR UPDATE OR DELETE ON public.pdh_products
FOR EACH ROW EXECUTE FUNCTION public.pdh_guard_reserved_inventory();
CREATE TRIGGER pdh_singles_guard_reservations BEFORE INSERT OR UPDATE OR DELETE ON public.pdh_pokemon_singles
FOR EACH ROW EXECUTE FUNCTION public.pdh_guard_reserved_inventory();

-- All reservation transitions run atomically with the order update, including
-- webhook, administrative cancellation and delivery. Lock items in the same
-- order as the application quote. Delivering consumes the reserved units;
-- cancellation returns them to the saleable stock exactly once.
CREATE FUNCTION public.pdh_sync_order_inventory() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE old_hold boolean; new_hold boolean; r record; target text; free_delta integer; reserve_delta integer; changed integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.stock_reserved OR NEW.fulfilled_at IS NOT NULL THEN RAISE EXCEPTION 'PDH_INVALID_RESERVATION_TRANSITION'; END IF;
    RETURN NEW;
  END IF;
  old_hold := OLD.stock_reserved AND OLD.fulfilled_at IS NULL;
  IF TG_OP = 'DELETE' THEN
    IF old_hold THEN RAISE EXCEPTION 'PDH_STOCK_RESERVED' USING ERRCODE = '55000'; END IF;
    RETURN OLD;
  END IF;
  IF NEW.items IS DISTINCT FROM OLD.items OR NEW.total_clp IS DISTINCT FROM OLD.total_clp THEN
    RAISE EXCEPTION 'PDH_ORDER_SNAPSHOT_IMMUTABLE';
  END IF;
  IF (OLD.payment_create_started_at IS NOT NULL AND NEW.payment_create_started_at IS DISTINCT FROM OLD.payment_create_started_at)
    OR (OLD.cancellation_requested_at IS NOT NULL AND NEW.cancellation_requested_at IS DISTINCT FROM OLD.cancellation_requested_at)
    OR (OLD.mp_order_id IS NOT NULL AND NEW.mp_order_id IS DISTINCT FROM OLD.mp_order_id) THEN
    RAISE EXCEPTION 'PDH_PAYMENT_REFERENCE_IMMUTABLE';
  END IF;
  IF OLD.fulfilled_at IS NOT NULL AND (NEW.fulfilled_at IS DISTINCT FROM OLD.fulfilled_at OR NEW.stock_reserved IS DISTINCT FROM OLD.stock_reserved) THEN
    RAISE EXCEPTION 'PDH_DELIVERY_IMMUTABLE';
  END IF;
  new_hold := NEW.stock_reserved AND NEW.fulfilled_at IS NULL;
  IF OLD.fulfilled_at IS NULL AND NEW.fulfilled_at IS NOT NULL AND
     (NOT old_hold OR OLD.status <> 'paid' OR NEW.status <> 'paid' OR NEW.paid_at IS NULL OR NOT NEW.stock_reserved OR NEW.cancellation_requested_at IS NOT NULL) THEN
    RAISE EXCEPTION 'PDH_INVALID_DELIVERY';
  END IF;
  IF old_hold = new_hold THEN RETURN NEW; END IF;
  IF new_hold THEN
    IF OLD.status <> 'awaiting_approval' OR NEW.status <> 'creating' OR NEW.approved_at IS NULL THEN
      RAISE EXCEPTION 'PDH_INVALID_RESERVATION_TRANSITION';
    END IF;
  ELSIF NEW.fulfilled_at IS NULL THEN
    IF NOT ((NEW.status = 'cancelled' AND OLD.paid_at IS NULL AND NEW.paid_at IS NULL)
      OR (OLD.status = 'refunded' AND NEW.status = 'refunded' AND NEW.mp_status = 'refunded:refunded')) THEN
      RAISE EXCEPTION 'PDH_INVALID_RESERVATION_RELEASE';
    END IF;
    IF NEW.status = 'cancelled' AND (OLD.payment_create_started_at IS NOT NULL OR OLD.mp_order_id IS NOT NULL)
      AND (NEW.mp_order_id IS NULL OR COALESCE(split_part(NEW.mp_status,':',1),'') <> 'canceled') THEN
      RAISE EXCEPTION 'PDH_UNVERIFIED_PAYMENT_CANCELLATION';
    END IF;
  END IF;

  FOR r IN SELECT value AS line FROM jsonb_array_elements(NEW.items) ORDER BY value->>'type', value->>'id' LOOP
    IF r.line->>'type' = 'product' THEN target := 'pdh_products';
    ELSIF r.line->>'type' = 'pokemon-single' THEN target := 'pdh_pokemon_singles';
    ELSE RAISE EXCEPTION 'PDH_INVALID_RESERVATION_TYPE'; END IF;
    reserve_delta := (r.line->>'quantity')::integer;
    IF reserve_delta <= 0 THEN RAISE EXCEPTION 'PDH_INVALID_RESERVATION'; END IF;
    IF new_hold THEN free_delta := -reserve_delta;
    ELSE
      free_delta := CASE WHEN NEW.fulfilled_at IS NULL THEN reserve_delta ELSE 0 END;
      reserve_delta := -reserve_delta;
    END IF;
    EXECUTE format('UPDATE public.%I SET stock = stock + $2, reserved_stock = reserved_stock + $3
      WHERE id = $1 AND stock IS NOT NULL AND stock::bigint + $2 >= 0 AND reserved_stock::bigint + $3 >= 0', target)
      USING (r.line->>'id')::uuid, free_delta, reserve_delta;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 1 THEN RAISE EXCEPTION 'PDH_INVENTORY_CONFLICT' USING ERRCODE = '55000'; END IF;
  END LOOP;
  RETURN NEW;
END $$;

CREATE TRIGGER pdh_orders_sync_inventory BEFORE INSERT OR UPDATE OR DELETE ON public.pdh_orders
FOR EACH ROW EXECUTE FUNCTION public.pdh_sync_order_inventory();
REVOKE ALL ON FUNCTION public.pdh_sync_order_inventory(), public.pdh_guard_reserved_inventory() FROM PUBLIC;

COMMIT;
