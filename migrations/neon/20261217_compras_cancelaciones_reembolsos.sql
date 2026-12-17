BEGIN;

ALTER TABLE public.pdh_orders
  ADD COLUMN customer_cancel_requested_at timestamptz,
  ADD COLUMN customer_cancel_reason text,
  ADD COLUMN customer_cancel_denied_at timestamptz,
  ADD COLUMN customer_cancel_denial_reason text,
  ADD COLUMN customer_cancel_denied_by uuid REFERENCES public.pdh_users(id),
  ADD COLUMN customer_cancel_sent_at timestamptz,
  ADD COLUMN customer_cancel_admin_sent_at timestamptz,
  ADD COLUMN customer_cancel_denial_sent_at timestamptz,
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancellation_admin_id uuid REFERENCES public.pdh_users(id),
  ADD COLUMN refund_started_at timestamptz,
  ADD COLUMN refund_started_by uuid REFERENCES public.pdh_users(id),
  ADD COLUMN refund_reason text,
  ADD COLUMN refund_started_sent_at timestamptz,
  ADD COLUMN refund_confirmed_at timestamptz,
  ADD COLUMN refund_sent_at timestamptz,
  ADD CONSTRAINT pdh_customer_cancel_reason CHECK (customer_cancel_requested_at IS NULL OR (customer_cancel_reason IS NOT NULL AND length(btrim(customer_cancel_reason)) BETWEEN 1 AND 400)),
  ADD CONSTRAINT pdh_customer_cancel_denial CHECK (customer_cancel_denied_at IS NULL OR (customer_cancel_requested_at IS NOT NULL AND customer_cancel_denial_reason IS NOT NULL AND length(btrim(customer_cancel_denial_reason)) BETWEEN 1 AND 400 AND customer_cancel_denied_by IS NOT NULL)),
  ADD CONSTRAINT pdh_refund_audit CHECK (refund_started_at IS NULL OR (refund_started_by IS NOT NULL AND refund_reason IS NOT NULL AND length(btrim(refund_reason)) BETWEEN 1 AND 400 AND cancellation_requested_at IS NOT NULL AND paid_at IS NOT NULL AND mp_order_id IS NOT NULL));

-- Keep the existing inventory trigger unchanged; add irreversible audit markers and
-- independently block delivery while an unresolved customer request exists.
CREATE FUNCTION public.pdh_order_lifecycle() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public','pg_temp' AS $$
BEGIN
  IF OLD.customer_cancel_requested_at IS NOT NULL AND (NEW.customer_cancel_requested_at, NEW.customer_cancel_reason) IS DISTINCT FROM (OLD.customer_cancel_requested_at, OLD.customer_cancel_reason) THEN RAISE EXCEPTION 'PDH_CUSTOMER_REQUEST_IMMUTABLE'; END IF;
  IF OLD.customer_cancel_denied_at IS NOT NULL AND (NEW.customer_cancel_denied_at, NEW.customer_cancel_denial_reason, NEW.customer_cancel_denied_by) IS DISTINCT FROM (OLD.customer_cancel_denied_at, OLD.customer_cancel_denial_reason, OLD.customer_cancel_denied_by) THEN RAISE EXCEPTION 'PDH_CUSTOMER_DENIAL_IMMUTABLE'; END IF;
  IF OLD.refund_started_at IS NOT NULL AND (NEW.refund_started_at, NEW.refund_started_by, NEW.refund_reason) IS DISTINCT FROM (OLD.refund_started_at, OLD.refund_started_by, OLD.refund_reason) THEN RAISE EXCEPTION 'PDH_REFUND_ATTEMPT_IMMUTABLE'; END IF;
  IF OLD.refund_started_at IS NULL AND NEW.refund_started_at IS NOT NULL AND (OLD.status <> 'paid' OR OLD.fulfilled_at IS NOT NULL OR NOT OLD.stock_reserved) THEN RAISE EXCEPTION 'PDH_INVALID_REFUND_ATTEMPT'; END IF;
  IF OLD.fulfilled_at IS NULL AND NEW.fulfilled_at IS NOT NULL AND NEW.customer_cancel_requested_at IS NOT NULL AND NEW.customer_cancel_denied_at IS NULL THEN RAISE EXCEPTION 'PDH_CUSTOMER_CANCELLATION_PENDING'; END IF;
  IF OLD.status <> 'cancelled' AND NEW.status = 'cancelled' THEN NEW.cancelled_at := COALESCE(OLD.cancelled_at,now()); END IF;
  IF NEW.status = 'refunded' AND NEW.mp_status = 'refunded:refunded' AND (OLD.status <> 'refunded' OR OLD.mp_status IS DISTINCT FROM NEW.mp_status) THEN NEW.refund_confirmed_at := COALESCE(OLD.refund_confirmed_at,now()); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pdh_order_lifecycle_update BEFORE UPDATE ON public.pdh_orders FOR EACH ROW EXECUTE FUNCTION public.pdh_order_lifecycle();

COMMIT;
