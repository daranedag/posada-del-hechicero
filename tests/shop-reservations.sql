-- Run only on an isolated branch with 20261210_compras_reservas.sql applied.
-- All fixtures are rolled back by the inner block, even when assertions pass.
DO $$
DECLARE product uuid := gen_random_uuid(); single_id uuid := gen_random_uuid();
  first_id uuid := gen_random_uuid(); other_id uuid := gen_random_uuid();
  paid_id uuid := gen_random_uuid(); refund_id uuid := gen_random_uuid();
  fixture_items jsonb; actual record;
BEGIN
  BEGIN
    INSERT INTO public.pdh_products(id,slug,name,category,description,price_clp,availability,stock,status)
      VALUES (product,'reservation-test-'||product,'Juego prueba','board-game','Fixture',5000,'disponible',3,'published');
    INSERT INTO public.pdh_pokemon_singles(id,name,set_name,collector_number,language,condition,price_clp,stock,status)
      VALUES (single_id,'Carta prueba','Set','123','es','NM',500,3,'published');
    fixture_items := jsonb_build_array(jsonb_build_object('type','product','id',product,'quantity',2),
      jsonb_build_object('type','pokemon-single','id',single_id,'quantity',1));
    INSERT INTO public.pdh_orders(id,guest_hash,customer_name,customer_email,customer_phone,items,total_clp,pickup_details,terms_version,terms_snapshot,privacy_version)
      SELECT id,'fixture','Cliente prueba','prueba@example.invalid','+56912345678',fixture_items,10500,'Retiro','test','test','test'
      FROM unnest(ARRAY[first_id,other_id,paid_id,refund_id]) AS id;

    SELECT stock,reserved_stock INTO actual FROM public.pdh_products WHERE id=product;
    IF (actual.stock,actual.reserved_stock) <> (3,0) THEN RAISE EXCEPTION 'request reserved stock'; END IF;

    UPDATE public.pdh_orders SET status='creating',approved_at=now(),stock_reserved=true WHERE id=first_id;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_products WHERE id=product;
    IF (actual.stock,actual.reserved_stock) <> (1,2) THEN RAISE EXCEPTION 'product reservation incorrect'; END IF;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_pokemon_singles WHERE id=single_id;
    IF (actual.stock,actual.reserved_stock) <> (2,1) THEN RAISE EXCEPTION 'single reservation incorrect'; END IF;
    BEGIN
      UPDATE public.pdh_orders SET status='creating',approved_at=now(),stock_reserved=true WHERE id=other_id;
      RAISE EXCEPTION 'oversell allowed';
    EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
    END;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_pokemon_singles WHERE id=single_id;
    IF (actual.stock,actual.reserved_stock) <> (2,1) THEN RAISE EXCEPTION 'partial reservation not rolled back'; END IF;

    BEGIN DELETE FROM public.pdh_products WHERE id=product; RAISE EXCEPTION 'reserved product deleted';
    EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
    BEGIN DELETE FROM public.pdh_pokemon_singles WHERE id=single_id; RAISE EXCEPTION 'reserved single deleted';
    EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
    BEGIN UPDATE public.pdh_products SET stock=NULL WHERE id=product; RAISE EXCEPTION 'reserved product made unknown';
    EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
    BEGIN UPDATE public.pdh_products SET reserved_stock=0 WHERE id=product; RAISE EXCEPTION 'counter tampered';
    EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
    BEGIN UPDATE public.pdh_pokemon_singles SET condition='LP' WHERE id=single_id; RAISE EXCEPTION 'reserved card identity changed';
    EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
    BEGIN UPDATE public.pdh_products SET name='Otro producto' WHERE id=product; RAISE EXCEPTION 'reserved product identity changed';
    EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;

    -- Count of physical units 4, of which 2 are reserved. A safe admin edit
    -- writes 2 free units, not the total physical stock.
    UPDATE public.pdh_products SET stock=4-reserved_stock WHERE id=product;
    UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false WHERE id=first_id;
    UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false WHERE id=first_id;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_products WHERE id=product;
    IF (actual.stock,actual.reserved_stock) <> (4,0) THEN RAISE EXCEPTION 'cancellation double-restocked'; END IF;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_pokemon_singles WHERE id=single_id;
    IF (actual.stock,actual.reserved_stock) <> (3,0) THEN RAISE EXCEPTION 'single not restored'; END IF;

    UPDATE public.pdh_orders SET status='creating',approved_at=now(),stock_reserved=true WHERE id=other_id;
    UPDATE public.pdh_orders SET payment_create_started_at=now() WHERE id=other_id;
    BEGIN UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false WHERE id=other_id;
      RAISE EXCEPTION 'uncertain payment released'; EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'PDH_UNVERIFIED_PAYMENT_CANCELLATION' THEN RAISE; END IF;
    END;
    UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false,mp_order_id='ORDTST'||replace(other_id::text,'-',''),mp_status='canceled:canceled' WHERE id=other_id;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_products WHERE id=product;
    IF (actual.stock,actual.reserved_stock) <> (4,0) THEN RAISE EXCEPTION 'recovered cancellation not restored'; END IF;

    UPDATE public.pdh_orders SET status='creating',approved_at=now(),stock_reserved=true WHERE id=paid_id;
    UPDATE public.pdh_orders SET status='paid',paid_at=now(),mp_status='processed:accredited' WHERE id=paid_id;
    BEGIN UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false WHERE id=paid_id;
      RAISE EXCEPTION 'paid stock released'; EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'PDH_INVALID_RESERVATION_RELEASE' THEN RAISE; END IF;
    END;
    UPDATE public.pdh_orders SET fulfilled_at=now() WHERE id=paid_id;
    UPDATE public.pdh_orders SET fulfilled_at=now() WHERE id=paid_id AND fulfilled_at IS NULL;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_products WHERE id=product;
    IF (actual.stock,actual.reserved_stock) <> (2,0) THEN RAISE EXCEPTION 'delivery incorrectly restored stock'; END IF;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_pokemon_singles WHERE id=single_id;
    IF (actual.stock,actual.reserved_stock) <> (2,0) THEN RAISE EXCEPTION 'single delivery incorrect'; END IF;

    UPDATE public.pdh_orders SET status='creating',approved_at=now(),stock_reserved=true WHERE id=refund_id;
    UPDATE public.pdh_orders SET cancellation_requested_at=now() WHERE id=refund_id;
    UPDATE public.pdh_orders SET status='paid',paid_at=now(),mp_status='processed:accredited' WHERE id=refund_id;
    BEGIN UPDATE public.pdh_orders SET fulfilled_at=now() WHERE id=refund_id;
      RAISE EXCEPTION 'delivered during cancellation'; EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'PDH_INVALID_DELIVERY' THEN RAISE; END IF;
    END;
    UPDATE public.pdh_orders SET status='refunded',mp_status='refunded:refunded' WHERE id=refund_id;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_products WHERE id=product;
    IF (actual.stock,actual.reserved_stock) <> (0,2) THEN RAISE EXCEPTION 'refund released before physical review'; END IF;
    UPDATE public.pdh_orders SET stock_reserved=false WHERE id=refund_id AND status='refunded' AND fulfilled_at IS NULL;
    SELECT stock,reserved_stock INTO actual FROM public.pdh_products WHERE id=product;
    IF (actual.stock,actual.reserved_stock) <> (2,0) THEN RAISE EXCEPTION 'reviewed refund not restored'; END IF;
    -- No committed stock remains, so the products can now be deleted.
    DELETE FROM public.pdh_products WHERE id=product;
    DELETE FROM public.pdh_pokemon_singles WHERE id=single_id;
    RAISE EXCEPTION 'PDH_TEST_PASSED' USING ERRCODE='P0002';
  EXCEPTION WHEN no_data_found THEN
    IF SQLERRM <> 'PDH_TEST_PASSED' THEN RAISE; END IF;
  END;
END $$;
