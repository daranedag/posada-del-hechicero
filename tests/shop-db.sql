-- Prueba de la lógica de stock de la tienda online (ejecutar en una base de prueba).
\set ON_ERROR_STOP 1
BEGIN;
INSERT INTO pdh_products(id, slug, category, name, description, price_clp, availability, status, stock) VALUES
 ('00000000-0000-0000-0000-000000000001','a','board-game','Catan','x',40000,'disponible','published',2),
 ('00000000-0000-0000-0000-000000000002','b','board-game','Dixit','x',30000,'disponible','published',1),
 ('00000000-0000-0000-0000-000000000003','c','board-game','Borrador','x',10000,'disponible','draft',5),
 ('00000000-0000-0000-0000-000000000004','d','board-game','Sin stock cargado','x',10000,'disponible','published',NULL);
CREATE TEMP TABLE t(k text, v text);
DO $$
DECLARE o1 uuid; o2 uuid; o3 uuid; s text; c jsonb := '{"name":"Ana Pérez","email":"Ana@Mail.cl","delivery":"retiro"}';
BEGIN
  o1 := pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000001","quantity":2},{"product_id":"00000000-0000-0000-0000-000000000002","quantity":1}]', c, 30, NULL);
  ASSERT (SELECT total_clp FROM pdh_orders WHERE id=o1)=110000, 'total';
  ASSERT (SELECT customer_email FROM pdh_orders WHERE id=o1)='ana@mail.cl', 'email lower';
  ASSERT (SELECT stock FROM pdh_products WHERE slug='a')=0 AND (SELECT stock FROM pdh_products WHERE slug='b')=0, 'reserva';
  -- sin stock
  BEGIN PERFORM pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000001","quantity":1}]', c, 30, NULL); RAISE EXCEPTION 'debió fallar';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='SHOP_STOCK', SQLERRM; END;
  -- borrador y stock nulo no se venden
  BEGIN PERFORM pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000003","quantity":1}]', c, 30, NULL); RAISE EXCEPTION 'debió fallar';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='SHOP_PRODUCT', SQLERRM; END;
  BEGIN PERFORM pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000004","quantity":1}]', c, 30, NULL); RAISE EXCEPTION 'debió fallar';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='SHOP_PRODUCT', SQLERRM; END;
  -- envío requiere dirección
  BEGIN PERFORM pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000002","quantity":1}]', '{"name":"Ana","email":"a@b.cl","delivery":"envio"}', 30, NULL); RAISE EXCEPTION 'debió fallar';
  EXCEPTION WHEN check_violation OR raise_exception THEN NULL; END;
  -- monto incorrecto no paga
  s := pdh_shop_apply_payment(o1, 'p1', 'approved', 100);
  ASSERT s='pending', 'monto';
  -- pago aprobado
  s := pdh_shop_apply_payment(o1, 'p1', 'approved', 110000);
  ASSERT s='paid', s;
  s := pdh_shop_apply_payment(o1, 'p1', 'approved', 110000);
  ASSERT s='paid', 'idempotente';
  ASSERT (SELECT stock FROM pdh_products WHERE slug='a')=0, 'pagado sigue descontado';
  -- cancelar pagado devuelve stock
  s := pdh_shop_admin_set_status(o1, 'cancelled', 'reembolsado');
  ASSERT (SELECT stock FROM pdh_products WHERE slug='a')=2 AND (SELECT stock FROM pdh_products WHERE slug='b')=1, 'cancelado repone';
  s := pdh_shop_admin_set_status(o1, 'cancelled', '');
  ASSERT (SELECT stock FROM pdh_products WHERE slug='a')=2, 'cancelar dos veces no duplica';
  -- rechazo libera
  o2 := pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000002","quantity":1}]', c, 30, NULL);
  ASSERT (SELECT stock FROM pdh_products WHERE slug='b')=0, 'reserva 2';
  s := pdh_shop_apply_payment(o2, 'p2', 'rejected', 30000);
  ASSERT s='pending' AND (SELECT stock FROM pdh_products WHERE slug='b')=0, 'rechazo mantiene la reserva para reintentar';
  s := pdh_shop_apply_payment(o2, 'p2b', 'approved', 30000);
  ASSERT s='paid' AND (SELECT mp_payment_id FROM pdh_orders WHERE id=o2)='p2b', 'reintento aprobado';
  s := pdh_shop_admin_set_status(o2, 'cancelled', '');
  ASSERT (SELECT stock FROM pdh_products WHERE slug='b')=1, 'cancelado repone 2';
  -- vencimiento libera, y pago tardío retoma si hay stock
  o3 := pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000002","quantity":1}]', c, 30, NULL);
  UPDATE pdh_orders SET expires_at = now() - interval '1 minute' WHERE id=o3;
  ASSERT pdh_shop_expire_orders()=1, 'expira';
  ASSERT (SELECT stock FROM pdh_products WHERE slug='b')=1 AND (SELECT status FROM pdh_orders WHERE id=o3)='expired', 'expira libera';
  s := pdh_shop_apply_payment(o3, 'p3', 'approved', 30000);
  ASSERT s='paid' AND (SELECT stock FROM pdh_products WHERE slug='b')=0, 'pago tardío retoma';
  -- pago tardío sin stock
  o2 := pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000001","quantity":1}]', c, 30, NULL);
  UPDATE pdh_orders SET expires_at = now() - interval '1 minute' WHERE id=o2;
  PERFORM pdh_shop_expire_orders();
  UPDATE pdh_products SET stock=0 WHERE slug='a';
  s := pdh_shop_apply_payment(o2, 'p4', 'approved', 40000);
  ASSERT s='paid_no_stock', s;
  ASSERT (SELECT stock FROM pdh_products WHERE slug='a')=0, 'sin stock no negativo';
  -- límite de pedidos pendientes por correo
  UPDATE pdh_products SET stock=10 WHERE slug='a';
  PERFORM pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000001","quantity":1}]', '{"name":"Spam","email":"x@y.cl","delivery":"retiro"}', 30, NULL);
  PERFORM pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000001","quantity":1}]', '{"name":"Spam","email":"x@y.cl","delivery":"retiro"}', 30, NULL);
  PERFORM pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000001","quantity":1}]', '{"name":"Spam","email":"X@y.cl","delivery":"retiro"}', 30, NULL);
  BEGIN PERFORM pdh_shop_create_order('[{"product_id":"00000000-0000-0000-0000-000000000001","quantity":1}]', '{"name":"Spam","email":"x@y.cl","delivery":"retiro"}', 30, NULL); RAISE EXCEPTION 'debió fallar';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='SHOP_LIMIT', SQLERRM; END;
  RAISE NOTICE 'OK: todas las pruebas de stock pasaron';
END $$;
ROLLBACK;
