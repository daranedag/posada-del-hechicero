-- Ejecutar solo en una rama aislada con 20261227_caja.sql aplicada.
-- Todos los datos de prueba se revierten al terminar, aunque las pruebas pasen.
DO $$
DECLARE game uuid := gen_random_uuid(); loose uuid := gen_random_uuid(); noprice uuid := gen_random_uuid();
  card uuid := gen_random_uuid(); seller uuid; sale jsonb; sale2 jsonb; got text; ok boolean;
BEGIN
  BEGIN
    INSERT INTO public.pdh_users(email, email_verified) VALUES ('caja-test@example.com', true) RETURNING id INTO seller;
    INSERT INTO public.pdh_products(id,slug,name,category,description,price_clp,availability,stock,status,barcode) VALUES
      (game,'pos-'||game,'Catan prueba','board-game','x',40000,'disponible',3,'published','8435407620001'),
      (loose,'pos-'||loose,'Sin stock cargado','accessory','x',5000,'disponible',NULL,'draft',NULL),
      (noprice,'pos-'||noprice,'Sin precio','tcg','x',NULL,'consultar',2,'published',NULL);
    INSERT INTO public.pdh_pokemon_singles(id,name,set_name,collector_number,language,condition,price_clp,stock,status)
      VALUES (card,'Pikachu prueba','Set','1','es','NM',2500,1,'published');

    -- Venta normal: precio de la base de datos, aunque el navegador mande otro.
    sale := public.pdh_pos_create_sale(jsonb_build_array(
      jsonb_build_object('type','product','id',game,'quantity',2,'unit_price_clp',1),
      jsonb_build_object('type','pokemon-single','id',card,'quantity',1),
      jsonb_build_object('type','free','name','Bebida','quantity',2,'unit_price_clp',1200),
      jsonb_build_object('type','product','id',loose,'quantity',1)), 'debito', '12345', 4400, 'nota', seller, 'Victor', false);
    ASSERT (sale->>'total_clp')::int = 80000+2500+2400+5000-4400, 'total ' || sale;
    ASSERT (SELECT stock FROM pdh_products WHERE id=game)=1, 'descuenta juego';
    ASSERT (SELECT stock FROM pdh_pokemon_singles WHERE id=card)=0, 'descuenta single';
    ASSERT (SELECT stock FROM pdh_products WHERE id=loose) IS NULL, 'stock sin cargar no cambia';
    ASSERT (SELECT items->0->>'name' FROM pdh_pos_sales WHERE id=(sale->>'id')::uuid)='Catan prueba', 'orden de escaneo';
    ASSERT (SELECT (items->0->>'unit_price_clp')::int FROM pdh_pos_sales WHERE id=(sale->>'id')::uuid)=40000, 'precio servidor';

    -- Sin stock suficiente: falla y no descuenta nada.
    BEGIN
      PERFORM public.pdh_pos_create_sale(jsonb_build_array(jsonb_build_object('type','product','id',game,'quantity',2)), 'efectivo', '', 0, '', seller, '', false);
      RAISE EXCEPTION 'debió fallar';
    EXCEPTION WHEN raise_exception THEN
      GET STACKED DIAGNOSTICS got = PG_EXCEPTION_DETAIL;
      ASSERT SQLERRM='PDH_POS_SHORT' AND got='Catan prueba', SQLERRM || ' ' || got;
    END;
    ASSERT (SELECT stock FROM pdh_products WHERE id=game)=1, 'falla no descuenta';

    -- Vender igual deja el stock en 0 y anota lo que realmente descontó.
    sale2 := public.pdh_pos_create_sale(jsonb_build_array(jsonb_build_object('type','product','id',game,'quantity',2)), 'efectivo', '', 0, '', seller, '', true);
    ASSERT (SELECT stock FROM pdh_products WHERE id=game)=0, 'vender igual';
    ASSERT (SELECT (items->0->>'stock_taken')::int FROM pdh_pos_sales WHERE id=(sale2->>'id')::uuid)=1, 'taken 1';
    ASSERT jsonb_array_length(sale2->'short')=1, 'reporta faltante';

    -- Anular devuelve exactamente lo descontado, una vez.
    PERFORM public.pdh_pos_void_sale((sale2->>'id')::uuid, seller, 'error');
    PERFORM public.pdh_pos_void_sale((sale2->>'id')::uuid, seller, 'error');
    ASSERT (SELECT stock FROM pdh_products WHERE id=game)=1, 'anular repone 1';
    PERFORM public.pdh_pos_void_sale((sale->>'id')::uuid, seller, '');
    ASSERT (SELECT stock FROM pdh_products WHERE id=game)=3 AND (SELECT stock FROM pdh_pokemon_singles WHERE id=card)=1, 'anular repone todo';

    -- Producto sin precio exige precio; descuentos inválidos y medios desconocidos se rechazan.
    BEGIN PERFORM public.pdh_pos_create_sale(jsonb_build_array(jsonb_build_object('type','product','id',noprice,'quantity',1)), 'efectivo', '', 0, '', seller, '', false);
      RAISE EXCEPTION 'debió fallar'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='PDH_POS_PRICE', SQLERRM; END;
    sale := public.pdh_pos_create_sale(jsonb_build_array(jsonb_build_object('type','product','id',noprice,'quantity',1,'unit_price_clp',3000)), 'otro', '', 0, '', seller, '', false);
    ASSERT (sale->>'total_clp')::int=3000 AND (SELECT stock FROM pdh_products WHERE id=noprice)=1, 'precio manual';
    BEGIN PERFORM public.pdh_pos_create_sale(jsonb_build_array(jsonb_build_object('type','free','name','x','quantity',1,'unit_price_clp',100)), 'efectivo', '', 101, '', seller, '', false);
      RAISE EXCEPTION 'debió fallar'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='PDH_POS_DISCOUNT', SQLERRM; END;
    BEGIN PERFORM public.pdh_pos_create_sale(jsonb_build_array(jsonb_build_object('type','free','name','x','quantity',1,'unit_price_clp',100)), 'cheque', '', 0, '', seller, '', false);
      RAISE EXCEPTION 'debió fallar'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='PDH_POS_INVALID', SQLERRM; END;

    -- Las ventas no se editan ni se borran, y una anulada no vuelve atrás.
    ok := false;
    BEGIN UPDATE pdh_pos_sales SET total_clp = 1 WHERE id=(sale->>'id')::uuid; EXCEPTION WHEN object_not_in_prerequisite_state THEN ok := true; END;
    ASSERT ok, 'inmutable';
    ok := false;
    BEGIN DELETE FROM pdh_pos_sales WHERE id=(sale->>'id')::uuid; EXCEPTION WHEN object_not_in_prerequisite_state THEN ok := true; END;
    ASSERT ok, 'no se borra';
    ok := false;
    BEGIN UPDATE pdh_pos_sales SET status='completed', voided_at=NULL WHERE id=(sale2->>'id')::uuid; EXCEPTION WHEN object_not_in_prerequisite_state THEN ok := true; END;
    ASSERT ok, 'anulada no vuelve';

    -- La caja no toca el stock reservado por pedidos online.
    UPDATE pdh_products SET stock = 1 WHERE id = game;
    ASSERT (SELECT reserved_stock FROM pdh_products WHERE id=game)=0, 'reserva intacta';

    RAISE NOTICE 'OK: pruebas de caja aprobadas';
    RAISE EXCEPTION 'pdh_pos_rollback';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'pdh_pos_rollback' THEN RAISE; END IF;
  END;
END $$;
