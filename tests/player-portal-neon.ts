import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { queryDatabase, withDatabaseTransaction } from "../lib/db/server";
import { getOwnedTournamentDeck, mutatePlayerPortal, readDeckSummaries, readPersonalDeck, readPlayerPortal } from "../lib/data/player-portal";
import { mutateCustomerAccount } from "../lib/data/mi-posada";
import { verifyAttendanceByEmail } from "../lib/data/portal-events";
import { submissionSchema, submitTournamentDeck } from "../lib/data/tournament-submission";
import { chileDate } from "../lib/events/calendar";
import type { CustomerIdentity } from "../lib/auth/customer";

const host=process.env.PDH_PLAYER_PORTAL_TEST_HOST;
if(!host || !process.env.DATABASE_URL || new URL(process.env.DATABASE_URL).hostname!==host) {
  throw new Error("Configura DATABASE_URL y PDH_PLAYER_PORTAL_TEST_HOST para una rama aislada con las migraciones nuevas.");
}
const identity=(name:string):CustomerIdentity=>{const id=randomUUID();return {id,name,email:`${id}@example.invalid`};};
const first=identity("Primer jugador"),second=identity("Segundo jugador");
const tournamentId=randomUUID(),pastEventId=randomUUID(),futureEventId=randomUUID();
const code=randomUUID().replaceAll("-","").slice(0,10).toUpperCase();
const cardId=randomUUID(),oracleId=randomUUID();
const rawList="Deck\n60 Island\n\nSideboard\n1 Island";
const input=submissionSchema.parse({firstName:"Primer",lastName:"Jugador",email:"",archetype:"Control",source:"plain-text",deckList:rawList});

async function main() {
  const originalFetch=globalThis.fetch;
  try {
    await withDatabaseTransaction("admin",async client=>{
      for(const user of [first,second])await client.query("INSERT INTO public.pdh_users(id,email,email_verified,neon_auth_user_id) VALUES($1,$2,true,$3)",[user.id,user.email,`fixture-${user.id}`]);
      await client.query(`INSERT INTO public.pdh_tournaments(id,owner_id,code,name,format_code,starts_at,submission_deadline,status,max_players)
        VALUES($1,$2,$3,'Torneo de prueba','pioneer',now()+interval '2 days',now()+interval '1 day','open',4)`,[tournamentId,first.id,code]);
      for(const [id,offset] of [[pastEventId,-2],[futureEventId,2]] as const)await client.query(`INSERT INTO public.pdh_events(id,slug,title,description,event_type,starts_at,ends_at,status)
        VALUES($1,$2,'Actividad de prueba','Fixture','community',now()+$3::int*interval '1 day',now()+$3::int*interval '1 day'+interval '1 hour','published')`,[id,`fixture-${id}`,offset]);
    });
    // Deterministic Scryfall fixture: no dependency on live external card data.
    globalThis.fetch=async (url,init)=>{
      if(String(url)==="https://api.scryfall.com/cards/collection" && init?.method==="POST")return new Response(JSON.stringify({data:[{
        id:cardId,oracle_id:oracleId,name:"Island",set:"test",collector_number:"1",type_line:"Basic Land - Island",legalities:{pioneer:"legal",commander:"legal"},color_identity:["U"],
      },{
        id:"commander-fixture",oracle_id:"commander-fixture-oracle",name:"Talrand, Sky Summoner",set:"test",collector_number:"2",type_line:"Legendary Creature — Merfolk Wizard",legalities:{commander:"legal"},color_identity:["U"],
      }],not_found:[]}),{status:200});
      throw new Error("Unexpected external request in fixture");
    };
    const {deck}=await mutatePlayerPortal(first,{action:"save-deck",userId:first.id,validate:true,deck:{id:null,revision:0,name:"Mazo",archetype:"Control",formatCode:"pioneer",source:"plain-text",deckList:rawList}});
    assert.ok(deck);assert.equal(deck.validationStatus,"valid");assert.equal(deck.mainCount,60);
    assert.equal(await readPersonalDeck(second.id,deck.id),null);
    // Commander exists in the private library but cannot become a registration format.
    assert.ok((await readPlayerPortal(first.id)).formats.some(format=>format.code==="commander"));
    assert.equal((await queryDatabase("public","SELECT code FROM public.pdh_formats WHERE code='commander'")).rowCount,0);
    await assert.rejects(queryDatabase("admin",`INSERT INTO public.pdh_tournaments(owner_id,code,name,format_code,starts_at,submission_deadline,status)
      VALUES($1,$2,'Commander fixture','commander',now()+interval '2 days',now()+interval '1 day','open')`,[first.id,`C${code}`]),/pdh_tournaments_no_commander/);
    const commanderList="Commander\n1 Talrand, Sky Summoner\nDeck\n99 Island";
    const commanderInput={id:null,revision:0,name:"Commander de prueba",archetype:"Talrand",formatCode:"commander",source:"plain-text" as const,deckList:commanderList};
    const draft=await mutatePlayerPortal(first,{action:"save-deck",userId:first.id,validate:false,deck:commanderInput});
    assert.ok(draft.deck);assert.equal(draft.deck.mainCount,100);assert.equal(draft.deck.validationStatus,"unchecked");
    const commanderDeck=await mutatePlayerPortal(first,{action:"save-deck",userId:first.id,validate:true,
      deck:{...commanderInput,id:draft.deck.id,revision:draft.deck.revision}});
    assert.ok(commanderDeck.deck);assert.equal(commanderDeck.deck.validationStatus,"valid");
    assert.equal((await readPersonalDeck(first.id,commanderDeck.deck.id))?.deckList,commanderList);
    assert.equal(await readPersonalDeck(second.id,commanderDeck.deck.id),null);
    assert.deepEqual((await readDeckSummaries(first.id,"pioneer")).map(deck=>deck.formatCode),["pioneer"]);
    assert.deepEqual((await readDeckSummaries(first.id,"commander")).map(deck=>deck.formatCode),["commander"]);
    await assert.rejects(submitTournamentDeck(code,{...input,deckList:commanderList},first),/lista aún no es legal/);
    const result=await submitTournamentDeck(code,input,first);
    assert.equal(result.linked,true);assert.equal(result.editPath,`/torneos/${code}/mi-lista`);assert.equal(result.editToken,undefined);
    await assert.rejects(submitTournamentDeck(code,input,first),/Ya tienes/);
    await assert.rejects(submitTournamentDeck(code,{...input,accountEdit:true},second),/No tienes/);
    assert.equal((await getOwnedTournamentDeck(first.id,code))?.version,1);
    const revised=await submitTournamentDeck(code,{...input,accountEdit:true,expectedUserId:first.id},first);
    assert.equal(revised.version,2);assert.equal(revised.editPath,result.editPath);
    const guest=await submitTournamentDeck(code,input,null);
    assert.ok(guest.editToken);assert.equal(guest.linked,false);
    await mutatePlayerPortal(second,{action:"claim-tournament",userId:second.id,code,token:guest.editToken});
    assert.ok(await getOwnedTournamentDeck(second.id,code));
    await assert.rejects(submitTournamentDeck(code,{...input,editToken:guest.editToken},null),/enlace/);
    const futureDate=chileDate(Date.now()+2*86400000),pastDate=chileDate(Date.now()-2*86400000);
    const choice=await mutateCustomerAccount(first,{action:"event",userId:first.id,event:{eventId:futureEventId,date:futureDate,intent:"going"}});
    assert.equal(choice.account.eventChoices.length,1);
    assert.equal((await readPlayerPortal(first.id)).progression.xp,0);
    await verifyAttendanceByEmail(first.id,first.email,pastEventId,pastDate);
    await queryDatabase("admin",`INSERT INTO public.pdh_standings(tournament_id,player_id,rank,match_points,wins,losses,draws)
      SELECT tournament_id,id,1,10,3,1,1 FROM public.pdh_players WHERE tournament_id=$1 AND user_id=$2`,[tournamentId,first.id]);
    await queryDatabase("admin","UPDATE public.pdh_tournaments SET status='completed' WHERE id=$1",[tournamentId]);
    const portal=await readPlayerPortal(first.id);
    assert.equal(portal.stats.tournaments,1);assert.equal(portal.stats.winRate,60);assert.equal(portal.progression.verifiedEvents,1);
    assert.equal(portal.tournaments[0].editHref,null);
    const rules=portal.progression.rules;
    assert.equal(portal.progression.xp,rules.tournament+3*rules.win+rules.draw+rules.champion+rules.event);
    await assert.rejects(submitTournamentDeck(code,{...input,accountEdit:true},first),/no está abierta/);
    await assert.rejects(mutatePlayerPortal(second,{action:"claim-tournament",userId:second.id,code,token:guest.editToken}),/recepción de listas abierta/);
    const imported=await mutatePlayerPortal(first,{action:"import-tournament-deck",userId:first.id,tournamentId});
    assert.ok(imported.deckId);assert.equal((await readPersonalDeck(first.id,imported.deckId))?.validationStatus,"unchecked");
    console.log("Portal del jugador: mazos, propiedad, inscripción privada, recuperación, versiones, asistencia, estadísticas y XP verificados.");
  } finally {
    globalThis.fetch=originalFetch;
    await withDatabaseTransaction("admin",async client=>{
      // Only remove generated fixture IDs from the isolated branch.
      await client.query("DELETE FROM public.pdh_tournaments WHERE id=$1",[tournamentId]);
      await client.query("DELETE FROM public.pdh_events WHERE id=ANY($1::uuid[])",[[pastEventId,futureEventId]]);
      await client.query("DELETE FROM public.pdh_users WHERE id=ANY($1::uuid[])",[[first.id,second.id]]);
    });
  }
}
main().catch(error=>{console.error("Prueba del portal falló:",error instanceof Error?error.message:"error desconocido");process.exitCode=1;});
