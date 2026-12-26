BEGIN;

-- Release the stock of links that can no longer be paid. Mercado Pago only cancels
-- orders in created/action_required, so a declined payment stayed reserved forever.
-- 1. A verified "failed" order is released once its 24-hour link has expired.
-- 2. An administrator may close an order that the provider no longer finds, 48 hours
--    after approval and with the same audit as other cancellations without payment.
-- Every other rule of 20261216_compras_cancelacion_sin_orden.sql is unchanged.
CREATE OR REPLACE FUNCTION public.pdh_sync_order_inventory() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE old_hold boolean; new_hold boolean; r record; target text; free_delta integer; reserve_delta integer; changed integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.no_payment_cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'PDH_INVALID_MANUAL_CANCELLATION'; END IF;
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
  IF OLD.no_payment_cancelled_at IS NOT NULL AND
    (NEW.no_payment_cancelled_at, NEW.no_payment_cancelled_by, NEW.no_payment_evidence) IS DISTINCT FROM
    (OLD.no_payment_cancelled_at, OLD.no_payment_cancelled_by, OLD.no_payment_evidence) THEN
    RAISE EXCEPTION 'PDH_MANUAL_CANCELLATION_IMMUTABLE';
  END IF;
  IF OLD.no_payment_cancelled_at IS NULL AND NEW.no_payment_cancelled_at IS NOT NULL AND (
    OLD.status = 'review' AND OLD.stock_reserved AND NOT NEW.stock_reserved AND NEW.status = 'cancelled'
    AND OLD.payment_create_started_at IS NOT NULL AND OLD.cancellation_requested_at <= now() - interval '1 minute'
    AND ((OLD.mp_order_id IS NULL AND NEW.mp_order_id IS NULL AND OLD.mp_checkout_url IS NULL AND NEW.mp_checkout_url IS NULL
        AND OLD.decision_sent_at IS NULL AND NEW.decision_sent_at IS NULL)
      OR (OLD.mp_order_id IS NOT NULL AND OLD.approved_at <= now() - interval '48 hours'))
    AND OLD.paid_at IS NULL AND NEW.paid_at IS NULL
    AND OLD.fulfilled_at IS NULL AND NEW.fulfilled_at IS NULL AND NEW.no_payment_cancelled_by IS NOT NULL
    AND NEW.no_payment_cancelled_at >= OLD.cancellation_requested_at AND NEW.no_payment_cancelled_at <= now()
    AND COALESCE(length(btrim(NEW.no_payment_evidence)),0) >= 10 AND COALESCE(length(btrim(NEW.decision_note)),0) > 0
  ) IS NOT TRUE THEN RAISE EXCEPTION 'PDH_INVALID_MANUAL_CANCELLATION'; END IF;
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
      AND (NEW.mp_order_id IS NULL OR COALESCE(split_part(NEW.mp_status,':',1),'') <> 'canceled')
      AND NOT (OLD.no_payment_cancelled_at IS NULL AND NEW.no_payment_cancelled_at IS NOT NULL)
      AND NOT COALESCE(NEW.mp_order_id IS NOT NULL AND split_part(NEW.mp_status,':',1) = 'failed'
        AND OLD.payment_create_started_at <= now() - interval '24 hours', false) THEN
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

COMMIT;
