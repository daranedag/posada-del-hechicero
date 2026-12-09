-- Tienda online con Mercado Pago.
-- El stock de pdh_products es el único inventario: una compra web lo reserva al
-- crear el pedido (con vencimiento) y lo confirma cuando Mercado Pago aprueba el pago.
-- Toda la lógica de stock vive en funciones SQL para que cada cambio sea atómico.
BEGIN;

CREATE TABLE public.pdh_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number bigint GENERATED ALWAYS AS IDENTITY (START WITH 1001) UNIQUE,
  -- pending: stock reservado, esperando pago. paid: pagado. preparing/ready/shipped/delivered: despacho.
  -- expired/cancelled: stock devuelto. paid_no_stock: pagó tarde y ya no había stock (revisar y reembolsar).
  status text NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'paid', 'paid_no_stock', 'preparing', 'ready', 'shipped', 'delivered', 'expired', 'cancelled')),
  customer_name text NOT NULL CHECK (char_length(btrim(customer_name)) BETWEEN 2 AND 120),
  customer_email text NOT NULL CHECK (customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(customer_email) <= 200),
  customer_phone text NOT NULL DEFAULT '' CHECK (char_length(customer_phone) <= 40),
  customer_rut text NOT NULL DEFAULT '' CHECK (char_length(customer_rut) <= 20),
  delivery text NOT NULL CHECK (delivery IN ('retiro', 'envio')),
  address text NOT NULL DEFAULT '' CHECK (char_length(address) <= 300),
  commune text NOT NULL DEFAULT '' CHECK (char_length(commune) <= 80),
  region text NOT NULL DEFAULT '' CHECK (char_length(region) <= 80),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  total_clp integer NOT NULL CHECK (total_clp > 0),
  expires_at timestamptz NOT NULL,
  mp_preference_id text,
  mp_payment_id text,
  mp_status text,
  paid_at timestamptz,
  user_id uuid REFERENCES public.pdh_users(id) ON DELETE SET NULL,
  admin_note text NOT NULL DEFAULT '' CHECK (char_length(admin_note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (delivery = 'retiro' OR (char_length(btrim(address)) > 0 AND char_length(btrim(commune)) > 0))
);
CREATE INDEX pdh_orders_status_idx ON public.pdh_orders(status, created_at DESC);
CREATE UNIQUE INDEX pdh_orders_mp_payment_idx ON public.pdh_orders(mp_payment_id) WHERE mp_payment_id IS NOT NULL;

CREATE TABLE public.pdh_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.pdh_orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.pdh_products(id) ON DELETE SET NULL,
  name text NOT NULL,
  unit_price_clp integer NOT NULL CHECK (unit_price_clp >= 0),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99)
);
CREATE INDEX pdh_order_items_order_idx ON public.pdh_order_items(order_id);

-- Historial de cada cambio de stock hecho por la tienda online.
CREATE TABLE public.pdh_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES public.pdh_products(id) ON DELETE SET NULL,
  delta integer NOT NULL,
  stock_after integer,
  reason text NOT NULL CHECK (reason IN ('web_reserva', 'web_liberada', 'web_repago', 'web_cancelada', 'ajuste')),
  order_id uuid REFERENCES public.pdh_orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pdh_stock_movements_product_idx ON public.pdh_stock_movements(product_id, created_at DESC);

CREATE TRIGGER pdh_orders_updated_at BEFORE UPDATE ON public.pdh_orders
  FOR EACH ROW EXECUTE FUNCTION public.pdh_update_updated_at();

-- Datos personales: sin lectura pública. Solo el servidor (rol administrador) los usa.
ALTER TABLE public.pdh_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdh_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdh_stock_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdh_orders, public.pdh_order_items, public.pdh_stock_movements FROM PUBLIC, pdh_reader;

-- Devuelve al stock lo reservado por un pedido. Solo para pedidos que aún retienen stock.
CREATE FUNCTION public.pdh_shop_restock(p_order uuid, p_reason text) RETURNS void
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT i.product_id, sum(i.quantity)::int AS qty FROM pdh_order_items i
           WHERE i.order_id = p_order AND i.product_id IS NOT NULL GROUP BY i.product_id ORDER BY i.product_id LOOP
    UPDATE pdh_products SET stock = COALESCE(stock, 0) + r.qty WHERE id = r.product_id;
    INSERT INTO pdh_stock_movements(product_id, delta, stock_after, reason, order_id)
      SELECT r.product_id, r.qty, stock, p_reason, p_order FROM pdh_products WHERE id = r.product_id;
  END LOOP;
END;
$$;

-- Descuenta el stock de un pedido. Devuelve el nombre del primer producto sin stock suficiente
-- (y no descuenta nada) o NULL si todo se descontó.
CREATE FUNCTION public.pdh_shop_take_stock(p_order uuid, p_reason text) RETURNS text
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE r record; v_detail text;
BEGIN
  FOR r IN SELECT i.product_id, sum(i.quantity)::int AS qty, min(i.name) AS name FROM pdh_order_items i
           WHERE i.order_id = p_order AND i.product_id IS NOT NULL GROUP BY i.product_id ORDER BY i.product_id LOOP
    UPDATE pdh_products SET stock = stock - r.qty
      WHERE id = r.product_id AND stock IS NOT NULL AND stock >= r.qty;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING MESSAGE = 'SHOP_STOCK', DETAIL = r.name;
    END IF;
    INSERT INTO pdh_stock_movements(product_id, delta, stock_after, reason, order_id)
      SELECT r.product_id, -r.qty, stock, p_reason, p_order FROM pdh_products WHERE id = r.product_id;
  END LOOP;
  RETURN NULL;
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM = 'SHOP_STOCK' THEN
    -- El bloque deshace lo descontado en este llamado.
    GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_DETAIL;
    RETURN COALESCE(NULLIF(v_detail, ''), 'un producto');
  END IF;
  RAISE;
END;
$$;

-- Crea un pedido con precios del servidor y reserva su stock.
-- p_items: [{"product_id": uuid, "quantity": int}], p_customer: datos de contacto y despacho.
-- Lanza SHOP_STOCK (DETAIL = nombre) si falta stock y SHOP_PRODUCT si un producto no se puede vender.
CREATE FUNCTION public.pdh_shop_create_order(p_items jsonb, p_customer jsonb, p_minutes integer, p_user uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_order uuid := gen_random_uuid();
  v_total bigint := 0;
  r record;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 30 THEN
    RAISE EXCEPTION 'SHOP_PRODUCT';
  END IF;
  PERFORM public.pdh_shop_expire_orders();
  -- Límite simple contra reservas abusivas: hasta 3 pedidos sin pagar por correo a la vez.
  IF (SELECT count(*) FROM pdh_orders WHERE status = 'pending'
      AND customer_email = lower(btrim(p_customer->>'email'))) >= 3 THEN
    RAISE EXCEPTION 'SHOP_LIMIT';
  END IF;
  -- Bloquea los productos en orden fijo para evitar bloqueos cruzados entre compras simultáneas.
  PERFORM 1 FROM pdh_products
    WHERE id IN (SELECT (e->>'product_id')::uuid FROM jsonb_array_elements(p_items) e)
    ORDER BY id FOR UPDATE;
  FOR r IN
    WITH wanted AS (
      SELECT (e->>'product_id')::uuid AS product_id, sum((e->>'quantity')::int)::int AS qty
      FROM jsonb_array_elements(p_items) e GROUP BY 1)
    SELECT w.product_id, w.qty, p.id AS found, p.name, p.price_clp, p.stock, p.status, p.availability
    FROM wanted w LEFT JOIN pdh_products p ON p.id = w.product_id
    ORDER BY w.product_id
  LOOP
    IF r.found IS NULL OR r.status <> 'published' OR r.price_clp IS NULL OR r.price_clp <= 0
       OR r.stock IS NULL OR r.availability NOT IN ('disponible', 'agotado') OR r.qty < 1 OR r.qty > 99 THEN
      RAISE EXCEPTION USING MESSAGE = 'SHOP_PRODUCT', DETAIL = COALESCE(r.name, '');
    END IF;
    IF r.stock < r.qty THEN
      RAISE EXCEPTION USING MESSAGE = 'SHOP_STOCK', DETAIL = r.name;
    END IF;
    v_total := v_total + r.price_clp::bigint * r.qty;
  END LOOP;

  INSERT INTO pdh_orders(id, customer_name, customer_email, customer_phone, customer_rut, delivery,
                         address, commune, region, notes, total_clp, expires_at, user_id)
  VALUES (v_order, btrim(p_customer->>'name'), lower(btrim(p_customer->>'email')), COALESCE(p_customer->>'phone', ''),
          COALESCE(p_customer->>'rut', ''), p_customer->>'delivery', COALESCE(p_customer->>'address', ''),
          COALESCE(p_customer->>'commune', ''), COALESCE(p_customer->>'region', ''), COALESCE(p_customer->>'notes', ''),
          v_total, now() + make_interval(mins => GREATEST(p_minutes, 5)), p_user);

  INSERT INTO pdh_order_items(order_id, product_id, name, unit_price_clp, quantity)
  SELECT v_order, p.id, p.name, p.price_clp, w.qty
  FROM (SELECT (e->>'product_id')::uuid AS product_id, sum((e->>'quantity')::int)::int AS qty
        FROM jsonb_array_elements(p_items) e GROUP BY 1) w
  JOIN pdh_products p ON p.id = w.product_id;

  IF public.pdh_shop_take_stock(v_order, 'web_reserva') IS NOT NULL THEN
    RAISE EXCEPTION 'SHOP_STOCK';
  END IF;
  RETURN v_order;
END;
$$;

-- Libera el stock de los pedidos sin pagar que ya vencieron.
CREATE FUNCTION public.pdh_shop_expire_orders() RETURNS integer
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT id FROM pdh_orders WHERE status = 'pending' AND expires_at < now()
           ORDER BY created_at FOR UPDATE SKIP LOCKED LOOP
    PERFORM public.pdh_shop_restock(r.id, 'web_liberada');
    UPDATE pdh_orders SET status = 'expired' WHERE id = r.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$$;

-- Aplica el resultado de un pago de Mercado Pago ya verificado con su API. Idempotente.
-- Devuelve el estado final del pedido.
CREATE FUNCTION public.pdh_shop_apply_payment(p_order uuid, p_payment_id text, p_mp_status text, p_amount numeric)
RETURNS text LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE o pdh_orders%ROWTYPE;
BEGIN
  SELECT * INTO o FROM pdh_orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SHOP_ORDER'; END IF;
  -- Un pedido ya pagado con otro pago no se toca: se revisa a mano.
  IF o.mp_payment_id IS NOT NULL AND o.mp_payment_id <> p_payment_id AND o.status NOT IN ('pending', 'expired', 'cancelled') THEN
    RETURN o.status;
  END IF;

  IF p_mp_status = 'approved' THEN
    IF p_amount IS NULL OR p_amount < o.total_clp THEN
      UPDATE pdh_orders SET mp_status = 'monto_incorrecto', mp_payment_id = p_payment_id WHERE id = o.id;
      RETURN o.status;
    END IF;
    IF o.status = 'pending' THEN
      UPDATE pdh_orders SET status = 'paid', paid_at = now(), mp_payment_id = p_payment_id, mp_status = p_mp_status WHERE id = o.id;
      RETURN 'paid';
    ELSIF o.status IN ('expired', 'cancelled') THEN
      -- Pagó después del vencimiento: intenta volver a tomar el stock.
      IF public.pdh_shop_take_stock(o.id, 'web_repago') IS NULL THEN
        UPDATE pdh_orders SET status = 'paid', paid_at = now(), mp_payment_id = p_payment_id, mp_status = p_mp_status WHERE id = o.id;
        RETURN 'paid';
      END IF;
      UPDATE pdh_orders SET status = 'paid_no_stock', paid_at = now(), mp_payment_id = p_payment_id, mp_status = p_mp_status WHERE id = o.id;
      RETURN 'paid_no_stock';
    END IF;
    RETURN o.status;
  END IF;

  -- Pago rechazado, en proceso o cancelado: solo se anota. La reserva sigue hasta su vencimiento
  -- para que la persona pueda reintentar con otro medio de pago en el mismo checkout.
  UPDATE pdh_orders SET mp_status = p_mp_status WHERE id = o.id;
  RETURN o.status;
END;
$$;

-- Cambios de estado desde el panel. Cancelar un pedido que retiene stock lo devuelve.
CREATE FUNCTION public.pdh_shop_admin_set_status(p_order uuid, p_status text, p_note text)
RETURNS text LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE o pdh_orders%ROWTYPE;
BEGIN
  SELECT * INTO o FROM pdh_orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SHOP_ORDER'; END IF;
  IF p_status NOT IN ('preparing', 'ready', 'shipped', 'delivered', 'cancelled') THEN RAISE EXCEPTION 'SHOP_STATUS'; END IF;
  IF p_status <> 'cancelled' AND o.status NOT IN ('paid', 'preparing', 'ready', 'shipped', 'delivered') THEN RAISE EXCEPTION 'SHOP_STATUS'; END IF;
  IF p_status = 'cancelled' THEN
    IF o.status IN ('expired', 'cancelled') THEN RETURN o.status; END IF;
    IF o.status <> 'paid_no_stock' THEN PERFORM public.pdh_shop_restock(o.id, 'web_cancelada'); END IF;
  END IF;
  UPDATE pdh_orders SET status = p_status, admin_note = COALESCE(left(p_note, 500), admin_note) WHERE id = o.id;
  RETURN p_status;
END;
$$;

REVOKE ALL ON FUNCTION public.pdh_shop_restock(uuid, text), public.pdh_shop_take_stock(uuid, text),
  public.pdh_shop_create_order(jsonb, jsonb, integer, uuid), public.pdh_shop_expire_orders(),
  public.pdh_shop_apply_payment(uuid, text, text, numeric), public.pdh_shop_admin_set_status(uuid, text, text) FROM PUBLIC;

COMMIT;
