-- Integration assertions for the isolated Neon test branch. All fixture writes
-- roll back within a subtransaction, including on success.
DO $verify$
DECLARE
  first_user uuid := gen_random_uuid();
  second_user uuid := gen_random_uuid();
  product uuid := gen_random_uuid();
  single_id uuid := gen_random_uuid();
  products uuid[] := ARRAY[]::uuid[];
  fixture uuid;
  result_id uuid;
  merged_count integer;
  item_count integer;
  current_price integer;
  current_name text;
  refs jsonb;
BEGIN
  BEGIN
    INSERT INTO public.pdh_users(id,email,email_verified) VALUES
      (first_user, first_user::text || '@example.invalid',true),
      (second_user, second_user::text || '@example.invalid',true);
    INSERT INTO public.pdh_customer_profiles(user_id,display_name,nickname,avatar,interests)
      VALUES (first_user,'Mago de prueba','Mago','wizard',ARRAY['pokemon','comunidad']);
    IF (SELECT nickname FROM public.pdh_customer_profiles WHERE user_id=first_user) <> 'Mago'
       OR EXISTS (SELECT 1 FROM public.pdh_customer_profiles WHERE user_id=second_user) THEN
      RAISE EXCEPTION 'Perfil no aislado';
    END IF;
    FOR i IN 1..31 LOOP
      fixture := gen_random_uuid();
      products := array_append(products,fixture);
      INSERT INTO public.pdh_products(id,slug,name,category,description,price_clp,availability,stock,status)
      VALUES (fixture,'fixture-' || fixture::text,'Producto de prueba','board-game','Fixture Mi Posada',12345,'disponible',3,'published');
    END LOOP;
    product := products[1];
    INSERT INTO public.pdh_pokemon_singles(id,name,set_name,collector_number,language,condition,price_clp,stock,status)
      VALUES(single_id,'Carta de prueba','Set','123','es','NM',500,1,'published');
    EXECUTE $add$INSERT INTO public.pdh_customer_items (user_id,list_kind,product_id,pokemon_single_id)
    SELECT $1,$2,$3::uuid,$4::uuid
    WHERE ($3::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM public.pdh_products WHERE id=$3 AND status='published'))
       OR ($4::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM public.pdh_pokemon_singles WHERE id=$4 AND status='published'))
    ON CONFLICT DO NOTHING RETURNING id$add$ INTO result_id USING first_user,'favorite',product,NULL::uuid;
    IF result_id IS NULL THEN RAISE EXCEPTION 'No se guardó el favorito'; END IF;
    EXECUTE $add$INSERT INTO public.pdh_customer_items (user_id,list_kind,product_id,pokemon_single_id)
    SELECT $1,$2,$3::uuid,$4::uuid
    WHERE ($3::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM public.pdh_products WHERE id=$3 AND status='published'))
       OR ($4::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM public.pdh_pokemon_singles WHERE id=$4 AND status='published'))
    ON CONFLICT DO NOTHING RETURNING id$add$ INTO result_id USING first_user,'favorite',product,NULL::uuid;
    IF result_id IS NOT NULL THEN RAISE EXCEPTION 'Duplicado'; END IF;
    refs := jsonb_build_array(jsonb_build_object('type','product','id',product),jsonb_build_object('type','pokemon-single','id',single_id),jsonb_build_object('type','product','id',gen_random_uuid()));
    EXECUTE $merge$WITH requested AS (
      SELECT value->>'type' AS type, (value->>'id')::uuid AS item_id, ord
      FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS entry(value,ord)
    ), existing AS (
      SELECT r.* FROM requested r JOIN public.pdh_customer_items i
        ON i.user_id=$1 AND i.list_kind='consult'
        AND ((r.type='product' AND i.product_id=r.item_id) OR (r.type='pokemon-single' AND i.pokemon_single_id=r.item_id))
    ), eligible AS (
      SELECT r.* FROM requested r
      WHERE NOT EXISTS (SELECT 1 FROM existing e WHERE e.type=r.type AND e.item_id=r.item_id)
        AND ((r.type='product' AND EXISTS (SELECT 1 FROM public.pdh_products p WHERE p.id=r.item_id AND p.status='published'))
          OR (r.type='pokemon-single' AND EXISTS (SELECT 1 FROM public.pdh_pokemon_singles s WHERE s.id=r.item_id AND s.status='published')))
      ORDER BY r.ord
      LIMIT GREATEST(0, $3 - (SELECT count(*) FROM public.pdh_customer_items WHERE user_id=$1 AND list_kind='consult'))
    ), inserted AS (
      INSERT INTO public.pdh_customer_items (user_id,list_kind,product_id,pokemon_single_id)
      SELECT $1,'consult', CASE WHEN type='product' THEN item_id END, CASE WHEN type='pokemon-single' THEN item_id END
      FROM eligible ON CONFLICT DO NOTHING
      RETURNING product_id,pokemon_single_id
    )
    SELECT type, item_id AS id FROM existing
    UNION ALL
    SELECT CASE WHEN product_id IS NOT NULL THEN 'product' ELSE 'pokemon-single' END, COALESCE(product_id,pokemon_single_id)
    FROM inserted$merge$ USING first_user,refs,30; GET DIAGNOSTICS merged_count = ROW_COUNT;
    IF merged_count <> 2 THEN RAISE EXCEPTION 'Merge incorrecto: %',merged_count; END IF;
    EXECUTE $read$SELECT count(*) FROM (
  SELECT i.list_kind, i.product_id, i.pokemon_single_id,
    p.name AS product_name, p.category, p.game_system, p.price_clp AS product_price,
    p.image_url AS product_image, p.availability, p.stock AS product_stock,
    s.name AS single_name, s.set_name, s.collector_number, s.variant, s.language,
    s.condition, s.price_clp AS single_price, s.image_url AS single_image, s.stock AS single_stock
  FROM public.pdh_customer_items i
  LEFT JOIN public.pdh_products p ON p.id=i.product_id AND p.status='published'
  LEFT JOIN public.pdh_pokemon_singles s ON s.id=i.pokemon_single_id AND s.status='published'
  WHERE i.user_id=$1 ORDER BY i.created_at DESC, i.id) m$read$ INTO item_count USING first_user;
    IF item_count <> 3 THEN RAISE EXCEPTION 'Lectura incorrecta'; END IF;
    EXECUTE $read$SELECT count(*) FROM (
  SELECT i.list_kind, i.product_id, i.pokemon_single_id,
    p.name AS product_name, p.category, p.game_system, p.price_clp AS product_price,
    p.image_url AS product_image, p.availability, p.stock AS product_stock,
    s.name AS single_name, s.set_name, s.collector_number, s.variant, s.language,
    s.condition, s.price_clp AS single_price, s.image_url AS single_image, s.stock AS single_stock
  FROM public.pdh_customer_items i
  LEFT JOIN public.pdh_products p ON p.id=i.product_id AND p.status='published'
  LEFT JOIN public.pdh_pokemon_singles s ON s.id=i.pokemon_single_id AND s.status='published'
  WHERE i.user_id=$1 ORDER BY i.created_at DESC, i.id) m$read$ INTO item_count USING second_user;
    IF item_count <> 0 THEN RAISE EXCEPTION 'Fuga entre usuarios'; END IF;
    SELECT jsonb_agg(jsonb_build_object('type','product','id',id)) INTO refs FROM unnest(products[2:31]) AS id;
    EXECUTE $merge$WITH requested AS (
      SELECT value->>'type' AS type, (value->>'id')::uuid AS item_id, ord
      FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS entry(value,ord)
    ), existing AS (
      SELECT r.* FROM requested r JOIN public.pdh_customer_items i
        ON i.user_id=$1 AND i.list_kind='consult'
        AND ((r.type='product' AND i.product_id=r.item_id) OR (r.type='pokemon-single' AND i.pokemon_single_id=r.item_id))
    ), eligible AS (
      SELECT r.* FROM requested r
      WHERE NOT EXISTS (SELECT 1 FROM existing e WHERE e.type=r.type AND e.item_id=r.item_id)
        AND ((r.type='product' AND EXISTS (SELECT 1 FROM public.pdh_products p WHERE p.id=r.item_id AND p.status='published'))
          OR (r.type='pokemon-single' AND EXISTS (SELECT 1 FROM public.pdh_pokemon_singles s WHERE s.id=r.item_id AND s.status='published')))
      ORDER BY r.ord
      LIMIT GREATEST(0, $3 - (SELECT count(*) FROM public.pdh_customer_items WHERE user_id=$1 AND list_kind='consult'))
    ), inserted AS (
      INSERT INTO public.pdh_customer_items (user_id,list_kind,product_id,pokemon_single_id)
      SELECT $1,'consult', CASE WHEN type='product' THEN item_id END, CASE WHEN type='pokemon-single' THEN item_id END
      FROM eligible ON CONFLICT DO NOTHING
      RETURNING product_id,pokemon_single_id
    )
    SELECT type, item_id AS id FROM existing
    UNION ALL
    SELECT CASE WHEN product_id IS NOT NULL THEN 'product' ELSE 'pokemon-single' END, COALESCE(product_id,pokemon_single_id)
    FROM inserted$merge$ USING first_user,refs,30; GET DIAGNOSTICS merged_count = ROW_COUNT;
    IF merged_count <> 28 THEN RAISE EXCEPTION 'Límite incorrecto: %',merged_count; END IF;
    IF (SELECT count(*) FROM public.pdh_customer_items WHERE user_id=first_user AND list_kind='consult') <> 30 THEN RAISE EXCEPTION 'Capacidad incorrecta'; END IF;
    UPDATE public.pdh_products SET price_clp=15000 WHERE id=product;
    EXECUTE $read$SELECT product_price FROM (
  SELECT i.list_kind, i.product_id, i.pokemon_single_id,
    p.name AS product_name, p.category, p.game_system, p.price_clp AS product_price,
    p.image_url AS product_image, p.availability, p.stock AS product_stock,
    s.name AS single_name, s.set_name, s.collector_number, s.variant, s.language,
    s.condition, s.price_clp AS single_price, s.image_url AS single_image, s.stock AS single_stock
  FROM public.pdh_customer_items i
  LEFT JOIN public.pdh_products p ON p.id=i.product_id AND p.status='published'
  LEFT JOIN public.pdh_pokemon_singles s ON s.id=i.pokemon_single_id AND s.status='published'
  WHERE i.user_id=$1 ORDER BY i.created_at DESC, i.id) m WHERE list_kind='favorite'$read$ INTO current_price USING first_user;
    IF current_price <> 15000 THEN RAISE EXCEPTION 'Precio obsoleto'; END IF;
    UPDATE public.pdh_products SET status='draft' WHERE id=product;
    EXECUTE $read$SELECT product_name FROM (
  SELECT i.list_kind, i.product_id, i.pokemon_single_id,
    p.name AS product_name, p.category, p.game_system, p.price_clp AS product_price,
    p.image_url AS product_image, p.availability, p.stock AS product_stock,
    s.name AS single_name, s.set_name, s.collector_number, s.variant, s.language,
    s.condition, s.price_clp AS single_price, s.image_url AS single_image, s.stock AS single_stock
  FROM public.pdh_customer_items i
  LEFT JOIN public.pdh_products p ON p.id=i.product_id AND p.status='published'
  LEFT JOIN public.pdh_pokemon_singles s ON s.id=i.pokemon_single_id AND s.status='published'
  WHERE i.user_id=$1 ORDER BY i.created_at DESC, i.id) m WHERE list_kind='favorite'$read$ INTO current_name USING first_user;
    IF current_name IS NOT NULL THEN RAISE EXCEPTION 'Se expuso un nombre de borrador'; END IF;
    IF has_table_privilege('pdh_reader','public.pdh_customer_profiles','SELECT') OR has_table_privilege('pdh_reader','public.pdh_customer_items','SELECT') THEN
      RAISE EXCEPTION 'Rol público tiene acceso privado';
    END IF;
    IF (SELECT count(*) FROM pg_class WHERE oid IN ('public.pdh_customer_profiles'::regclass,'public.pdh_customer_items'::regclass) AND relrowsecurity) <> 2 THEN
      RAISE EXCEPTION 'RLS no habilitada';
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='__PDH_TEST_ROLLBACK__';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> '__PDH_TEST_ROLLBACK__' THEN RAISE; END IF;
  END;
END
$verify$;
