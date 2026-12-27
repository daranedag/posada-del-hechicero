-- Ejecutar solo en una rama aislada con 20261229_entradas.sql aplicada. Se revierte al terminar.
DO $$
DECLARE a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); held uuid := gen_random_uuid(); card uuid := gen_random_uuid();
  usr uuid; e1 uuid := gen_random_uuid(); n bigint; got text; failed boolean;
BEGIN
  BEGIN
    INSERT INTO pdh_users(email, email_verified) VALUES ('entrada-test@example.com', true) RETURNING id INTO usr;
    INSERT INTO pdh_products(id,slug,name,category,description,price_clp,availability,stock,status) VALUES
      (a,'ent-'||a,'Con stock','board-game','x',1000,'agotado',0,'published'),
      (b,'ent-'||b,'Sin cargar','accessory','x',1000,'disponible',NULL,'draft'),
      (held,'ent-'||held,'Reservado','accessory','x',1000,'disponible',3,'published');
    INSERT INTO pdh_pokemon_singles(id,name,set_name,collector_number,language,condition,price_clp,stock,status)
      VALUES (card,'Single','Set','1','es','NM',2500,1,'published');
    PERFORM set_config('session_replication_role', 'replica', true);
    UPDATE pdh_products SET reserved_stock = 2 WHERE id = held;
    PERFORM set_config('session_replication_role', 'origin', true);

    n := pdh_apply_stock_entry(e1, 'entrada', jsonb_build_array(
      jsonb_build_object('type','product','id',b,'quantity',4), jsonb_build_object('type','product','id',a,'quantity',5),
      jsonb_build_object('type','pokemon-single','id',card,'quantity',2)), 'Proveedor', usr, 'Victor');
    ASSERT (SELECT stock FROM pdh_products WHERE id=a)=5 AND (SELECT stock FROM pdh_products WHERE id=b)=4, 'suma';
    ASSERT (SELECT stock FROM pdh_pokemon_singles WHERE id=card)=3, 'suma single';
    ASSERT (SELECT items->0->>'name'='Sin cargar' AND items->0->'before'='null'::jsonb AND (items->0->>'after')::int=4 FROM pdh_stock_entries WHERE id=e1), 'historial';
    -- Reenviar la misma entrada no suma de nuevo.
    ASSERT pdh_apply_stock_entry(e1, 'entrada', jsonb_build_array(jsonb_build_object('type','product','id',a,'quantity',5)), '', usr, '') = n, 'mismo número';
    ASSERT (SELECT stock FROM pdh_products WHERE id=a)=5, 'idempotente';

    -- Conteo: físico 9 con 2 reservadas deja 7 disponibles y no toca la reserva.
    PERFORM pdh_apply_stock_entry(gen_random_uuid(), 'conteo', jsonb_build_array(jsonb_build_object('type','product','id',held,'quantity',9,'seen',3)), '', usr, '');
    ASSERT (SELECT stock=7 AND reserved_stock=2 FROM pdh_products WHERE id=held), 'conteo con reserva';
    PERFORM pdh_apply_stock_entry(gen_random_uuid(), 'conteo', jsonb_build_array(jsonb_build_object('type','product','id',a,'quantity',0,'seen',5)), '', usr, '');
    ASSERT (SELECT stock FROM pdh_products WHERE id=a)=0, 'conteo en cero';

    -- Conteo desactualizado, o menor que lo reservado: no cambia nada, tampoco las otras líneas.
    FOR got IN SELECT unnest(ARRAY['PDH_ENTRY_CHANGED','PDH_ENTRY_RESERVED']) LOOP
      failed := false;
      BEGIN
        PERFORM pdh_apply_stock_entry(gen_random_uuid(), 'conteo', jsonb_build_array(
          jsonb_build_object('type','product','id',a,'quantity',8,'seen',0),
          jsonb_build_object('type','product','id',held,'quantity',1,'seen',CASE got WHEN 'PDH_ENTRY_CHANGED' THEN 3 ELSE 7 END)), '', usr, '');
      EXCEPTION WHEN raise_exception THEN failed := true; ASSERT SQLERRM = got, SQLERRM; END;
      ASSERT failed AND (SELECT stock FROM pdh_products WHERE id=a)=0, got;
    END LOOP;

    -- Entrada en cero, línea repetida e historial inmutable.
    failed := false;
    BEGIN PERFORM pdh_apply_stock_entry(gen_random_uuid(), 'entrada', jsonb_build_array(jsonb_build_object('type','product','id',a,'quantity',0)), '', usr, '');
    EXCEPTION WHEN raise_exception THEN failed := true; END; ASSERT failed, 'cero';
    failed := false;
    BEGIN PERFORM pdh_apply_stock_entry(gen_random_uuid(), 'entrada', jsonb_build_array(jsonb_build_object('type','product','id',a,'quantity',1),jsonb_build_object('type','product','id',a,'quantity',1)), '', usr, '');
    EXCEPTION WHEN raise_exception THEN failed := true; END; ASSERT failed, 'repetida';
    failed := false;
    BEGIN UPDATE pdh_stock_entries SET note='x' WHERE id=e1; EXCEPTION WHEN object_not_in_prerequisite_state THEN failed := true; END; ASSERT failed, 'inmutable';
    failed := false;
    BEGIN DELETE FROM pdh_stock_entries WHERE id=e1; EXCEPTION WHEN object_not_in_prerequisite_state THEN failed := true; END; ASSERT failed, 'no se borra';
    RAISE EXCEPTION 'pdh_entries_rollback';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'pdh_entries_rollback' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'OK: pruebas de entradas aprobadas';
END $$;
