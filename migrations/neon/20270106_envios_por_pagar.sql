BEGIN;

-- Envío por pagar: el courier le cobra al comprador, por eso el total del pedido no cambia.
-- Los pedidos existentes siguen siendo retiro en tienda.
ALTER TABLE public.pdh_orders
  DROP CONSTRAINT pdh_orders_delivery_method_check,
  ADD COLUMN shipping jsonb,
  ADD CONSTRAINT pdh_orders_delivery_method_check CHECK (delivery_method IN ('pickup', 'shipping')),
  ADD CONSTRAINT pdh_orders_shipping_check CHECK (
    CASE WHEN delivery_method = 'shipping'
      THEN shipping IS NOT NULL AND jsonb_typeof(shipping) = 'object' AND shipping ?& ARRAY['courier','destination','rut','region','comuna','address']
      ELSE shipping IS NULL END
  );

COMMIT;
