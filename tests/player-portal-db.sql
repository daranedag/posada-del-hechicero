-- Isolated Neon branch only; fixture changes are rolled back in a subtransaction.
DO $verify$
DECLARE
  u1 uuid := gen_random_uuid();
  u2 uuid := gen_random_uuid();
  tid uuid := gen_random_uuid();
  fixture_player uuid := gen_random_uuid();
  guest_id uuid := gen_random_uuid();
  deck_id uuid;
  fixture_event uuid := gen_random_uuid();
  first_date date := (now() AT TIME ZONE 'America/Santiago')::date - 14;
  new_version int;
  affected int;
  fixture_submission uuid;
  code text := upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
BEGIN
  BEGIN
    INSERT INTO public.pdh_users(id,email,email_verified,neon_auth_user_id) VALUES
      (u1,u1::text||'@example.invalid',true,'fixture-'||u1::text),(u2,u2::text||'@example.invalid',true,'fixture-'||u2::text);
    INSERT INTO public.pdh_tournaments(id,owner_id,code,name,format_code,starts_at,submission_deadline,status)
      VALUES(tid,u1,code,'Fixture','pioneer',now()+interval '2 days',now()+interval '1 day','open');
    INSERT INTO public.pdh_players(id,tournament_id,first_name,last_name,email,token_hash,user_id)
      VALUES(fixture_player,tid,'Jugador','Uno',u1::text||'@example.invalid',repeat('a',64),u1),
      (guest_id,tid,'Invitado','Dos',NULL,repeat('b',64),NULL);
    BEGIN
      INSERT INTO public.pdh_players(tournament_id,first_name,last_name,token_hash,user_id)
        VALUES(tid,'Duplicado','Uno',repeat('c',64),u1);
      RAISE EXCEPTION 'duplicate account registration accepted';
    EXCEPTION WHEN unique_violation THEN NULL; END;
    IF EXISTS(SELECT 1 FROM public.pdh_players WHERE id=guest_id AND user_id IS NOT NULL) THEN RAISE EXCEPTION 'guest linked without proof'; END IF;
    INSERT INTO public.pdh_deck_submissions(tournament_id,player_id,version_number,source,archetype,raw_list,main_count,sideboard_count,validation_status,is_current)
      VALUES(tid,fixture_player,1,'plain-text','Control','60 Island',60,0,'valid',true) RETURNING id INTO fixture_submission;
    EXECUTE $q$INSERT INTO public.pdh_deck_cards(submission_id,board,quantity,card_name,scryfall_id,oracle_id,set_code,collector_number,type_line,legality)
      SELECT $1,c.board,c.quantity,c.card_name,c.scryfall_id,c.oracle_id,c.set_code,c.collector_number,c.type_line,c.legality
      FROM jsonb_to_recordset($2::jsonb) AS c(board text,quantity int,card_name text,scryfall_id uuid,oracle_id uuid,set_code text,collector_number text,type_line text,legality text)$q$
      USING fixture_submission,'[{"board":"main","quantity":60,"card_name":"Island","type_line":"Basic Land","legality":"legal"}]'::jsonb;
    UPDATE public.pdh_deck_submissions SET is_current=false WHERE id=fixture_submission AND player_id=fixture_player;
    INSERT INTO public.pdh_deck_submissions(tournament_id,player_id,version_number,source,archetype,raw_list,main_count,sideboard_count,validation_status,is_current)
      VALUES(tid,fixture_player,2,'plain-text','Control','60 Mountain',60,0,'valid',true);
    IF (SELECT count(*) FROM public.pdh_deck_submissions d WHERE d.tournament_id=tid AND d.is_current) <> 1 THEN RAISE EXCEPTION 'wrong current version'; END IF;
    IF (SELECT count(*) FROM public.pdh_deck_submissions d WHERE d.tournament_id=tid) <> 2 THEN RAISE EXCEPTION 'lost version'; END IF;
    IF (SELECT d.version_number FROM public.pdh_players p JOIN public.pdh_deck_submissions d ON d.player_id=p.id AND d.is_current
        WHERE p.tournament_id=tid AND p.user_id=u1) IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'owner cannot recover current list'; END IF;
    IF EXISTS(SELECT 1 FROM public.pdh_players p JOIN public.pdh_deck_submissions d ON d.player_id=p.id AND d.is_current
        WHERE p.tournament_id=tid AND p.user_id=u2) THEN RAISE EXCEPTION 'other user can recover list'; END IF;
    -- Guest claim using the existing token hash, never an unverified email.
    UPDATE public.pdh_players SET user_id=u2,email=u2::text||'@example.invalid',token_hash=repeat('d',64)
      WHERE id=guest_id AND tournament_id=tid AND user_id IS NULL AND token_hash=repeat('b',64);
    IF EXISTS(SELECT 1 FROM public.pdh_players WHERE id=guest_id AND token_hash=repeat('b',64)) THEN RAISE EXCEPTION 'old token remained active'; END IF;
    IF (SELECT user_id FROM public.pdh_players WHERE id=guest_id) IS DISTINCT FROM u2 THEN RAISE EXCEPTION 'claim failed'; END IF;
    EXECUTE $q$INSERT INTO public.pdh_customer_decks
      (user_id,format_code,name,archetype,source,raw_list,main_count,sideboard_count,validation_status,validation_summary,validated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,CASE WHEN $9='unchecked' THEN NULL ELSE now() END) RETURNING id$q$
      INTO deck_id USING u1,'pioneer','Mazo de prueba','Control','plain-text','60 Island',60,0,'unchecked','{}'::jsonb;
    EXECUTE $q$UPDATE public.pdh_customer_decks SET format_code=$2,name=$3,archetype=$4,source=$5,raw_list=$6,
      main_count=$7,sideboard_count=$8,validation_status=$9,validation_summary=$10::jsonb,
      validated_at=CASE WHEN $9='unchecked' THEN NULL ELSE now() END,revision=revision+1
      WHERE user_id=$1 AND id=$11 AND revision=$12 RETURNING revision$q$
      INTO new_version USING u1,'pioneer','Mazo de prueba','Control','plain-text','60 Plains',60,0,'unchecked','{}'::jsonb,deck_id,1;
    IF new_version IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'deck revision not incremented'; END IF;
    UPDATE public.pdh_customer_decks SET raw_list='otro' WHERE id=deck_id AND user_id=u2;
    GET DIAGNOSTICS affected=ROW_COUNT;
    IF affected<>0 THEN RAISE EXCEPTION 'other account updated deck'; END IF;
    IF (SELECT raw_list FROM public.pdh_deck_submissions WHERE id=fixture_submission)<>'60 Island' THEN RAISE EXCEPTION 'library modified tournament snapshot'; END IF;
    INSERT INTO public.pdh_events(id,slug,title,description,event_type,starts_at,ends_at,status,recurrence_days)
      VALUES(fixture_event,'fixture-'||fixture_event::text,'Actividad','Fixture','community',first_date::timestamp AT TIME ZONE 'America/Santiago',
        (first_date::timestamp+interval '2 hours') AT TIME ZONE 'America/Santiago','published',ARRAY[extract(dow FROM first_date)::smallint]);
    INSERT INTO public.pdh_customer_events(user_id,event_id,occurrence_date,intent) VALUES
      (u1,fixture_event,first_date,'going'),(u1,fixture_event,first_date+7,'saved'),(u2,fixture_event,first_date,'going');
    UPDATE public.pdh_customer_events c SET attended_at=now(),verified_by=u2 WHERE c.user_id=u1 AND c.event_id=fixture_event AND c.occurrence_date=first_date;
    UPDATE public.pdh_customer_events c SET intent=NULL WHERE c.user_id=u1 AND c.event_id=fixture_event AND c.occurrence_date=first_date AND c.attended_at IS NOT NULL;
    IF (SELECT count(*) FROM public.pdh_customer_events c WHERE c.user_id=u1 AND c.attended_at IS NOT NULL)<>1 THEN RAISE EXCEPTION 'attendance lost'; END IF;
    IF (SELECT count(*) FROM public.pdh_customer_events c WHERE c.user_id=u2 AND c.attended_at IS NOT NULL)<>0 THEN RAISE EXCEPTION 'other account attendance updated'; END IF;
    -- The admin's actual upsert is idempotent and supports attendees who never marked intention.
    EXECUTE $q$INSERT INTO public.pdh_customer_events(user_id,event_id,occurrence_date,attended_at,verified_by)
        SELECT id,$3,$4,now(),$1 FROM public.pdh_users WHERE id=$2 AND email_verified AND neon_auth_user_id IS NOT NULL
        ON CONFLICT(user_id,event_id,occurrence_date) DO UPDATE SET attended_at=COALESCE(pdh_customer_events.attended_at,now()),verified_by=EXCLUDED.verified_by$q$
      USING u2,u1,fixture_event,first_date+7;
    IF (SELECT count(*) FROM public.pdh_customer_events c WHERE c.user_id=u1 AND c.attended_at IS NOT NULL)<>2 THEN RAISE EXCEPTION 'manual attendance confirmation failed'; END IF;
    INSERT INTO public.pdh_standings(tournament_id,player_id,rank,match_points,wins,losses,draws)
      VALUES(tid,fixture_player,1,10,3,1,1);
    UPDATE public.pdh_tournaments SET status='completed' WHERE id=tid;
    IF (SELECT s.rank FROM public.pdh_players p JOIN public.pdh_tournaments t ON t.id=p.tournament_id
      JOIN public.pdh_standings s ON s.player_id=p.id AND s.tournament_id=t.id AND t.status='completed'
      WHERE p.user_id=u1 AND t.id=tid) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'official result not found'; END IF;
    UPDATE public.pdh_xp_rules SET tournament=900,win=0,draw=1,champion=7,event=19 WHERE singleton;
    IF (SELECT tournament FROM public.pdh_xp_rules WHERE singleton)<>900 THEN RAISE EXCEPTION 'XP rule not updated'; END IF;
    BEGIN
      UPDATE public.pdh_xp_rules SET tournament=-1 WHERE singleton;
      RAISE EXCEPTION 'negative XP accepted';
    EXCEPTION WHEN check_violation THEN NULL; END;
    IF has_table_privilege('pdh_reader','public.pdh_customer_decks','SELECT')
       OR has_table_privilege('pdh_reader','public.pdh_customer_events','SELECT')
       OR has_table_privilege('pdh_reader','public.pdh_xp_rules','UPDATE')
       OR has_column_privilege('pdh_reader','public.pdh_players','user_id','SELECT') THEN
      RAISE EXCEPTION 'private rows exposed to reader';
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='__PLAYER_PORTAL_ROLLBACK__';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM<>'__PLAYER_PORTAL_ROLLBACK__' THEN RAISE; END IF;
  END;
END
$verify$;
