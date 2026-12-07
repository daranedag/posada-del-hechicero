import assert from "node:assert/strict";
import { test } from "node:test";
import { deckInputSchema, eventIntentSchema, levels, playerProgression, playerStatistics, portalMutationSchema, tournamentEditHref, xpRuleSchema, xpRules, type PersonalEvent, type PersonalTournament } from "../lib/player-portal";
import { safeCustomerReturn } from "../lib/mi-posada";

const id="3f2b8c1e-9a4d-4e2f-8b1a-0c9d8e7f6a5b";
const t=(overrides:Partial<PersonalTournament>={}):PersonalTournament=>({
  id,code:"ABC123",name:"Torneo",formatCode:"standard",startsAt:"2026-12-01T20:00:00Z",deadline:"2026-12-01T19:00:00Z",
  status:"completed",registeredAt:"2026-11-30T00:00:00Z",archetype:"Control",version:1,mainCount:60,sideboardCount:15,
  result:{rank:1,wins:3,losses:1,draws:1,matchPoints:10},editHref:null,...overrides,
});
const e=(overrides:Partial<PersonalEvent>={}):PersonalEvent=>({eventId:id,date:"2026-12-01",intent:"going",title:"Evento",startsAt:"2026-12-01T20:00:00Z",endsAt:"2026-12-01T22:00:00Z",location:"Posada",status:"past",attended:true,tournamentId:null,...overrides});

test("estadísticas solo consideran resultados oficiales de torneos finalizados",()=>{
  const stats=playerStatistics([t(),t({status:"open"}),t({status:"cancelled"}),t({result:null}),t({formatCode:"pioneer",result:{rank:7,wins:1,losses:2,draws:0,matchPoints:3}})]);
  assert.equal(stats.tournaments,2);
  assert.equal(stats.wins,4);assert.equal(stats.losses,3);assert.equal(stats.draws,1);
  assert.equal(stats.matches,8);assert.equal(stats.winRate,50);assert.equal(stats.bestRank,1);
  assert.equal(stats.championships,1);assert.equal(stats.top8,2);assert.equal(stats.byFormat.length,2);
  assert.equal(playerStatistics([]).winRate,null);
});
test("la XP no premia intenciones ni duplica eventos vinculados a torneos",()=>{
  const stats=playerStatistics([t()]);
  const events=[e(),e({attended:false}),e({status:"cancelled"}),e({status:"available"}),e({tournamentId:id})];
  const p=playerProgression(stats,events);
  assert.equal(p.verifiedEvents,1);
  assert.equal(p.xp,100+3*20+10+50+50);
  assert.equal(p.level,"Aventurero");
  assert.equal(p.achievements.find(a=>a.id==="champion")?.unlocked,true);
  assert.equal(p.achievements.find(a=>a.id==="five-top8")?.unlocked,false);
  assert.equal(playerProgression(stats,events,{tournament:10,win:1,draw:2,champion:3,event:4}).xp,22);
  assert.equal(playerProgression(playerStatistics([]),[]).level,levels[0].name);
  assert.equal(xpRuleSchema.safeParse({...xpRules,win:0}).success,true);
  assert.equal(xpRuleSchema.safeParse({...xpRules,win:-1}).success,false);
});
test("el enlace de cuenta permanece estable y se habilita solo antes del cierre",()=>{
  const deadline="2026-12-07T22:00:00Z";
  assert.equal(tournamentEditHref("ABC123","open",deadline,Date.parse("2026-12-07T21:00:00Z")),"/torneos/ABC123/mi-lista");
  assert.equal(tournamentEditHref("ABC123","open",deadline,Date.parse(deadline)),null);
  assert.equal(tournamentEditHref("ABC123","locked",deadline,Date.parse("2026-12-07T21:00:00Z")),null);
  assert.equal(safeCustomerReturn("/torneos/ABC123/mi-lista"),"/torneos/ABC123/mi-lista");
  assert.equal(safeCustomerReturn("/torneos/ABC123/editar/ejemplo"),"/mi-posada");
});
test("se validan las fechas, intenciones, mazos y reclamos privados",()=>{
  assert.equal(eventIntentSchema.safeParse({eventId:id,date:"2026-02-30",intent:"going"}).success,false);
  assert.equal(eventIntentSchema.safeParse({eventId:id,date:"2026-12-07",intent:"attended"}).success,false);
  assert.equal(eventIntentSchema.safeParse({eventId:id,date:"2026-12-07",intent:null}).success,true);
  const draft={id:null,revision:0,name:"Mazo",archetype:"Control",formatCode:"standard",source:"plain-text",deckList:"1 Island"};
  assert.equal(deckInputSchema.safeParse(draft).success,true);
  assert.equal(deckInputSchema.safeParse({...draft,archetype:"A\nB"}).success,false);
  assert.equal(portalMutationSchema.safeParse({action:"claim-tournament",userId:id,code:"ABC123",token:"a".repeat(32)}).success,true);
  assert.equal(portalMutationSchema.safeParse({action:"claim-tournament",userId:id,code:"ABC123",token:"email@example.test"}).success,false);
});
