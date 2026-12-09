"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CalendarDays, Check, Clipboard, LoaderCircle, LockKeyhole, Plus, RefreshCw, Sparkles, Trophy } from "lucide-react";
import { formatChileDate } from "@/lib/dates";
import { dayLabel } from "@/lib/events/calendar";
import { commanderFormatCode, deckSourceLabels, deckSources, type DeckInput, type PersonalDeck, type PlayerPortal, type PortalMutation, type DeckSummary } from "@/lib/player-portal";
import { EventChoiceButtons } from "./event-choice-buttons";
import { portalRequest, PortalRequestError } from "./portal-client";

export type PortalPanel = "eventos" | "mazos" | "torneos" | "estadisticas" | "logros";
type Mutation = PortalMutation extends infer M ? M extends PortalMutation ? Omit<M,"userId"> : never : never;
const errorMessage=(error:unknown)=>error instanceof Error?error.message:"Ocurrió un error. Inténtalo nuevamente.";
const validationLabels={unchecked:"Sin validar",valid:"Legal al validar",invalid:"Requiere correcciones"};
const tournamentLabels={draft:"Borrador",open:"Abierto",locked:"Listas cerradas",completed:"Finalizado",cancelled:"Cancelado"};
const eventLabels={available:"Próximo / en curso",past:"Finalizado",cancelled:"Cancelado",unavailable:"Fecha no disponible"};
const box="rounded-xl border border-border bg-card p-4 sm:p-5";

function EventPanel({portal,reload}:{portal:PlayerPortal;reload:()=>void}) {
  const events=[...portal.events].sort((a,b)=>Number(a.status!=="available")-Number(b.status!=="available") || (a.status==="available"?a.date.localeCompare(b.date):b.date.localeCompare(a.date)));
  return <div className="grid gap-4">
    <p className="text-sm text-muted-foreground">Guarda fechas del calendario o confirma tu intención de asistir. Esto no reserva cupos.</p>
    <Link href="/#calendario" className="pdh-button-secondary w-fit"><CalendarDays className="size-4"/>Explorar calendario</Link>
    {!events.length && <div className={box}><p>Tu agenda está vacía.</p><p className="mt-1 text-sm text-muted-foreground">Elige una fecha en el calendario para agregarla aquí.</p></div>}
    {events.map(event=><article key={`${event.eventId}:${event.date}`} className={box}>
      <div className="flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-full bg-secondary px-3 py-1">{eventLabels[event.status]}</span>
        {event.attended && <span className="rounded-full bg-secondary px-3 py-1 text-success">Asistencia verificada ✓</span>}
        {event.intent && <span className="rounded-full bg-secondary px-3 py-1">{event.intent==="going"?"Asistiré":"Guardado"}</span>}
      </div>
      <h3 className="mt-3 text-xl">{event.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{event.startsAt ? formatChileDate(event.startsAt):dayLabel(event.date)}{event.location && ` · ${event.location}`}</p>
      <div className="mt-4"><EventChoiceButtons eventId={event.eventId} date={event.date} allowNew={event.status==="available"} onChange={reload}/></div>
    </article>)}
  </div>;
}

function toInput(deck:PersonalDeck):DeckInput {
  return {id:deck.id,revision:deck.revision,name:deck.name,archetype:deck.archetype,formatCode:deck.formatCode,source:deck.source,deckList:deck.deckList};
}
function DeckEditor({initial,formats,onSave,onClose,busy}:{initial:PersonalDeck|null;formats:PlayerPortal["formats"];onSave:(input:DeckInput,validate:boolean)=>Promise<PersonalDeck|undefined>;onClose:()=>void;busy:boolean}) {
  const [draft,setDraft]=useState<DeckInput>(initial?toInput(initial):{id:null,revision:0,name:"",archetype:"",formatCode:formats[0]?.code??"",source:"plain-text",deckList:""});
  const [saved,setSaved]=useState<PersonalDeck|null>(initial);
  const [dirty,setDirty]=useState(false);
  const [validating,setValidating]=useState(false);
  const isCommander=draft.formatCode===commanderFormatCode;
  function update<K extends keyof DeckInput>(key:K,value:DeckInput[K]) {setDraft(current=>({...current,[key]:value}));setDirty(true);}
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validate=(event.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="validate";
    setValidating(validate);
    try {const deck=await onSave(draft,validate);if(deck){setDraft(toInput(deck));setSaved(deck);setDirty(false);}}
    finally {setValidating(false);}
  }
  return <form onSubmit={save} className={`${box} grid gap-4`}>
    <div className="flex items-center justify-between gap-2"><h3 className="text-xl">{draft.id?"Editar mazo":"Nuevo mazo"}</h3><button type="button" disabled={busy} className="text-sm font-bold text-link" onClick={onClose}>Cerrar editor</button></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="pdh-label">Nombre<input className="pdh-input mt-1" required maxLength={120} value={draft.name} onChange={e=>update("name",e.target.value)}/></label>
      <label className="pdh-label">Arquetipo<input className="pdh-input mt-1" required maxLength={120} value={draft.archetype} onChange={e=>update("archetype",e.target.value)}/></label>
      <label className="pdh-label">Formato<select className="pdh-input mt-1" required value={draft.formatCode} onChange={e=>update("formatCode",e.target.value)}>
        {!formats.some(f=>f.code===draft.formatCode) && <option value={draft.formatCode} disabled>Formato no activo: {draft.formatCode}</option>}
        {formats.map(f=><option value={f.code} key={f.code}>{f.label}</option>)}
      </select></label>
      <label className="pdh-label">Origen<select className="pdh-input mt-1" value={draft.source} onChange={e=>update("source",e.target.value as DeckInput["source"])}>{deckSources.map(s=><option key={s} value={s}>{deckSourceLabels[s]}</option>)}</select></label>
    </div>
    {isCommander && <div className="rounded-lg border border-border bg-secondary/30 p-3 text-sm">
      <p className="font-bold">Commander · Solo en tu biblioteca personal</p>
      <p className="mt-1 text-muted-foreground">Escribe el comandante (o una pareja permitida) bajo el encabezado Commander y las demás cartas bajo Deck. Deben sumar 100 cartas en total, respetar la identidad de color y no incluir sideboard. Puedes guardar listas incompletas como borrador.</p>
    </div>}
    <label className="pdh-label">Decklist<textarea rows={13} className="pdh-input mt-1 min-h-[20rem] resize-y py-3 font-mono" required maxLength={100000} value={draft.deckList} onChange={e=>update("deckList",e.target.value)} placeholder={isCommander?"Commander\n1 Krenko, Mob Boss\n\nDeck\n35 Mountain\n...":"Deck\n4 Opt\n...\n\nSideboard\n2 Negate"}/></label>
    {saved && !dirty && <div className="rounded-lg border border-border bg-secondary/30 p-3 text-sm">
      <p className="font-bold">{validationLabels[saved.validationStatus]} · {isCommander?`${saved.mainCount}/100 cartas (incluye comandante)${saved.sideboardCount?` + ${saved.sideboardCount} side`:""}`:`${saved.mainCount} main + ${saved.sideboardCount} side`}</p>
      {saved.validatedAt && <p className="mt-1 text-xs text-muted-foreground">Validado: {formatChileDate(saved.validatedAt)}. {isCommander?"Este formato no participa en la inscripción de mazos a torneos.":"La legalidad se vuelve a comprobar al inscribir un torneo."}</p>}
      {!!saved.validation.errors?.length && <ul className="mt-3 list-disc space-y-1 pl-5 text-destructive">{saved.validation.errors.map((error,i)=><li key={i}>{error}</li>)}</ul>}
      {!!saved.validation.warnings?.length && <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">{saved.validation.warnings.map((warning,i)=><li key={i}>{warning}</li>)}</ul>}
    </div>}
    {dirty && <p className="text-xs text-muted-foreground">Cambios sin guardar. Puedes guardar un borrador aunque todavía no sea legal.</p>}
    <div className="flex flex-wrap items-center gap-2">
      <button type="submit" value="draft" disabled={busy} className="pdh-button-secondary disabled:opacity-50">Guardar borrador</button>
      <button type="submit" value="validate" disabled={busy} className="pdh-button-primary disabled:opacity-50">{busy&&validating?<LoaderCircle className="size-4 animate-spin"/>:<Check className="size-4"/>}{busy&&validating?"Validando…":"Validar y guardar"}</button>
    </div>
  </form>;
}

function DeckPanel({portal,userId,run,refresh,busy}:{portal:PlayerPortal;userId:string;run:(mutation:Mutation)=>Promise<Awaited<ReturnType<typeof portalRequest>>|null>;refresh:()=>void;busy:boolean}) {
  const [editor,setEditor]=useState<{key:string;deck:PersonalDeck|null}|null>(null);
  const [openError,setOpenError]=useState("");
  const [opening,setOpening]=useState(false);
  async function open(id:string) {
    setOpening(true);setOpenError("");
    try {const reply=await portalRequest(userId,`deckId=${encodeURIComponent(id)}`);if(reply.deck)setEditor({key:id,deck:reply.deck});}
    catch(error){setOpenError(errorMessage(error));}finally{setOpening(false);}
  }
  async function remove(deck:DeckSummary) {
    if(!window.confirm(`¿Eliminar «${deck.name}» de tu biblioteca? Tus inscripciones a torneos no se modificarán.`))return;
    if(await run({action:"delete-deck",id:deck.id,revision:deck.revision})) {if(editor?.deck?.id===deck.id)setEditor(null);refresh();}
  }
  return <div className="grid gap-4">
    <p className="text-sm text-muted-foreground">Tu biblioteca privada de Magic. Guarda borradores, valida su legalidad y carga una copia de los formatos compatibles al inscribirte en torneos. Commander es exclusivo de tu biblioteca personal.</p>
    <div className="flex flex-wrap gap-2"><button disabled={busy||opening} type="button" className="pdh-button-primary" onClick={()=>setEditor({key:`new-${Date.now()}`,deck:null})}><Plus className="size-4"/>Nuevo mazo</button><Link href="/torneos" className="pdh-button-secondary">Ver torneos</Link></div>
    {openError && <p role="alert" className="text-sm text-destructive">{openError}</p>}
    {editor && <DeckEditor key={editor.key} initial={editor.deck} formats={portal.formats} busy={busy} onClose={()=>setEditor(null)}
      onSave={async(deck,validate)=>{const reply=await run({action:"save-deck",deck,validate});if(reply?.deck){setEditor(current=>current?{...current,deck:reply.deck!}:current);refresh();return reply.deck;}}}/>}
    {!portal.decks.length && !editor && <p className={box}>Todavía no has guardado mazos.</p>}
    <ul className="grid gap-3 sm:grid-cols-2">
      {portal.decks.map(deck=><li key={deck.id} className={box}>
        <div className="flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-full bg-secondary px-2 py-1">{deck.formatCode===commanderFormatCode?"Commander":deck.formatCode}</span><span className={`rounded-full bg-secondary px-2 py-1 ${deck.validationStatus==="valid"?"text-success":deck.validationStatus==="invalid"?"text-destructive":""}`}>{validationLabels[deck.validationStatus]}</span></div>
        <h3 className="mt-3 break-words text-xl">{deck.name}</h3><p className="mt-1 text-sm text-muted-foreground">{deck.archetype} · {deck.formatCode===commanderFormatCode?`${deck.mainCount}/100 cartas`:`${deck.mainCount} + ${deck.sideboardCount}`}</p>
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={busy||opening} onClick={()=>void open(deck.id)} className="pdh-button-secondary">Editar / validar</button><button type="button" disabled={busy||opening} onClick={()=>void remove(deck)} className="text-sm font-bold text-destructive">Eliminar</button></div>
      </li>)}
    </ul>
  </div>;
}

function TournamentPanel({portal,run,refresh,busy}:{portal:PlayerPortal;run:(mutation:Mutation)=>Promise<Awaited<ReturnType<typeof portalRequest>>|null>;refresh:()=>void;busy:boolean}) {
  const [claimLink,setClaimLink]=useState("");
  const [note,setNote]=useState("");
  async function claim(event:FormEvent) {
    event.preventDefault();setNote("");
    try {
      const url=new URL(claimLink,window.location.origin);
      const parts=/^\/torneos\/([A-Z0-9]{6,12})\/editar\/([A-Za-z0-9_-]{16,128})\/?$/.exec(url.pathname);
      if(!parts)throw new Error("Ingresa el enlace privado original de edición.");
      if(await run({action:"claim-tournament",code:parts[1],token:parts[2]})){setClaimLink("");setNote("Inscripción vinculada. Utiliza ahora el enlace de tu cuenta.");refresh();}
    }catch(error){setNote(errorMessage(error));}
  }
  return <div className="grid gap-4">
    <p className="text-sm text-muted-foreground">Inscripciones vinculadas a tu cuenta, sus plazos, listas y resultados oficiales.</p>
    <Link href="/torneos" className="pdh-button-secondary w-fit">Ver torneos disponibles</Link>
    <details className={box}><summary className="cursor-pointer text-sm font-bold">Vincular un torneo en curso inscrito como invitado</summary>
      <p className="mt-2 text-xs text-muted-foreground">Solo mientras la recepción esté abierta. Debes tener el enlace original; al vincularlo se sustituye por un enlace protegido por tu cuenta.</p>
      <form onSubmit={claim} className="mt-3 flex flex-wrap gap-2"><input type="text" aria-label="Enlace privado de edición" placeholder="https://…/torneos/…/editar/…" value={claimLink} onChange={e=>setClaimLink(e.target.value)} required maxLength={1000} className="pdh-input min-w-0 flex-1"/><button disabled={busy} className="pdh-button-primary">Vincular</button></form>
    </details>
    {note && <p role="status" className="text-sm text-muted-foreground">{note}</p>}
    {!portal.tournaments.length && <p className={box}>Aún no tienes inscripciones vinculadas. Inscríbete con tu cuenta abierta para comenzar tu historial.</p>}
    {portal.tournaments.map(t=><article key={t.id} className={box}>
      <div className="flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-full bg-secondary px-3 py-1">{tournamentLabels[t.status]}</span><span className="rounded-full bg-secondary px-3 py-1">{t.formatCode}</span></div>
      <h3 className="mt-3 text-xl break-words">{t.name}</h3><p className="mt-1 text-sm text-muted-foreground">{formatChileDate(t.startsAt)} · {t.code}</p>
      <p className="mt-2 text-sm">Cierre de listas: {formatChileDate(t.deadline)}</p>
      {t.version!==null && <p className="mt-2 text-sm font-bold">{t.archetype ?? "Mazo"} · Versión {t.version} · {t.mainCount} + {t.sideboardCount}</p>}
      {t.result && <div className="mt-3 rounded-lg bg-secondary/50 p-3 text-sm"><strong>Posición #{t.result.rank}</strong> · {t.result.wins} V / {t.result.losses} D / {t.result.draws} E · {t.result.matchPoints} puntos</div>}
      {t.status==="completed" && !t.result && <p className="mt-2 text-xs text-muted-foreground">Sin resultado oficial registrado.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {t.editHref && <><Link href={t.editHref} className="pdh-button-primary">Editar mi decklist</Link><button type="button" className="pdh-button-secondary" onClick={async()=>{try{await navigator.clipboard.writeText(new URL(t.editHref!,window.location.origin).href);setNote("Enlace de edición copiado.");}catch{setNote("No se pudo copiar. Abre el enlace y cópialo desde tu navegador.");}}}><Clipboard className="size-4"/>Copiar enlace</button></>}
        {!t.editHref && t.version!==null && <Link href={`/torneos/${t.code}/mi-lista`} className="pdh-button-secondary">Ver mi lista</Link>}
        {t.version!==null && <button type="button" disabled={busy} className="pdh-button-secondary" onClick={async()=>{if(await run({action:"import-tournament-deck",tournamentId:t.id})){setNote("Mazo copiado a Mis mazos. La inscripción original no cambió.");refresh();}}}>Guardar copia en Mis mazos</button>}
      </div>
    </article>)}
  </div>;
}

function Statistics({portal}:{portal:PlayerPortal}) {
  const s=portal.stats;
  const metrics=[["Torneos con resultado",s.tournaments],["Victorias",s.wins],["Derrotas",s.losses],["Empates",s.draws],["% victorias",s.winRate===null?"—":`${s.winRate}%`],["Mejor posición",s.bestRank===null?"—":`#${s.bestRank}`],["Campeonatos",s.championships],["Top 8",s.top8],["Puntos de partida",s.matchPoints]];
  return <div className="grid gap-5"><p className="text-sm text-muted-foreground">Solo cuentan torneos finalizados con resultados oficiales. El porcentaje es victorias dividido por todas las partidas (incluidos empates).</p>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{metrics.map(([label,value])=><div key={label} className={box}><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{value}</p></div>)}</div>
    <h3 className="text-xl">Rendimiento por formato</h3>
    {!s.byFormat.length?<p className="text-sm text-muted-foreground">Aún no tienes resultados.</p>:<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left"><th className="p-2">Formato</th><th className="p-2">Torneos</th><th className="p-2">V/D/E</th><th className="p-2">Victorias</th></tr></thead><tbody>{s.byFormat.map(f=><tr key={f.formatCode} className="border-b border-border"><td className="p-2 font-bold">{f.formatCode}</td><td className="p-2">{f.tournaments}</td><td className="p-2">{f.wins}/{f.losses}/{f.draws}</td><td className="p-2">{f.winRate===null?"—":`${f.winRate}%`}</td></tr>)}</tbody></table></div>}
  </div>;
}

function Achievements({portal}:{portal:PlayerPortal}) {
  const p=portal.progression;
  const percent=p.nextThreshold===null?100:Math.max(0,Math.min(100,(p.xp-p.levelFloor)/(p.nextThreshold-p.levelFloor)*100));
  return <div className="grid gap-5">
    <div className="pdh-art pdh-starfield rounded-xl bg-brand-night p-5 text-brand-parchment"><div className="flex items-center gap-3"><Sparkles className="size-8 text-brand-lavender"/><div><p className="text-xs font-bold uppercase tracking-widest text-brand-lavender">Rango del gremio</p><h3 className="text-3xl">{p.level}</h3></div><span className="ml-auto text-xl font-bold tabular-nums">{p.xp.toLocaleString("es-CL")} XP</span></div>
      <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Experiencia hacia el siguiente rango" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}><div style={{width:`${percent}%`}} className="h-full rounded-full bg-brand-lavender"/></div>
      <p className="mt-2 text-xs text-brand-parchment/90">{p.nextLevel?`${(p.nextThreshold!-p.xp).toLocaleString("es-CL")} XP para ${p.nextLevel}`:"Has alcanzado el rango máximo."}</p>
    </div>
    <p className="text-sm text-muted-foreground">XP calculada con las reglas vigentes: {p.rules.tournament} por torneo, {p.rules.win} por victoria, {p.rules.draw} por empate, {p.rules.champion} por campeón y {p.rules.event} por actividad verificada. Guardar o marcar intención de asistir no otorga XP.</p>
    <div className="grid gap-3 sm:grid-cols-2">{p.achievements.map(a=><div key={a.id} className={`${box} ${a.unlocked?"border-primary":"opacity-75"}`}><div className="flex items-center gap-3">{a.unlocked?<Trophy className="size-7 text-ornament"/>:<LockKeyhole className="size-6 text-muted-foreground"/>}<div><h3 className="text-lg">{a.title}</h3><p className="text-xs text-muted-foreground">{a.unlocked?"Desbloqueado":`${a.progress} / ${a.target}`}</p></div></div><p className="mt-3 text-sm">{a.description}</p></div>)}</div>
  </div>;
}

export function PlayerPortalPanel({userId,panel}:{userId:string;panel:PortalPanel}) {
  const [portal,setPortal]=useState<PlayerPortal|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const busyRef=useRef(false);
  const requestRef=useRef(0);
  const invalidate=useCallback(()=>{requestRef.current++;},[]);
  const refresh=useCallback(async()=>{
    const request=++requestRef.current;
    try {const reply=await portalRequest(userId);if(request===requestRef.current && reply.portal){setPortal(reply.portal);}}
    catch(error){if(request===requestRef.current){if(error instanceof PortalRequestError && [401,403].includes(error.status))setPortal(null);setError(errorMessage(error));}}
  },[userId]);
  useEffect(()=>{
    const timer=window.setTimeout(()=>void refresh(),0);
    const focus=()=>{if(document.visibilityState==="visible"&&!busyRef.current)void refresh();};
    window.addEventListener("focus",focus);
    return()=>{window.clearTimeout(timer);window.removeEventListener("focus",focus);invalidate();};
  },[refresh,invalidate]);
  async function run(mutation:Mutation) {
    if(busyRef.current)return null;
    busyRef.current=true;setBusy(true);setError("");
    try{return await portalRequest(userId,"",{...mutation,userId} as PortalMutation);}
    catch(error){setError(errorMessage(error));return null;}
    finally{busyRef.current=false;setBusy(false);}
  }
  if(!portal)return <div aria-live="polite" className="grid gap-3">
    {error?<><p role="alert" className="text-sm text-destructive">{error}</p><button type="button" className="pdh-button-secondary w-fit" onClick={()=>{setError("");void refresh();}}><RefreshCw className="size-4"/>Reintentar</button></>:<p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Preparando tu aventura…</p>}
  </div>;
  const reload=()=>void refresh();
  return <div className="grid gap-4">
    <button type="button" disabled={busy} className="ml-auto inline-flex items-center gap-2 text-xs font-bold text-link disabled:opacity-50" onClick={()=>{setError("");void refresh();}}><RefreshCw className="size-3.5"/>Actualizar</button>
    {error&&<p role="alert" className="rounded-lg bg-secondary p-3 text-sm text-destructive">{error}</p>}
    {panel==="eventos"&&<EventPanel portal={portal} reload={reload}/>}
    {panel==="mazos"&&<DeckPanel portal={portal} userId={userId} run={run} refresh={reload} busy={busy}/>}
    {panel==="torneos"&&<TournamentPanel portal={portal} run={run} refresh={reload} busy={busy}/>}
    {panel==="estadisticas"&&<Statistics portal={portal}/>}
    {panel==="logros"&&<Achievements portal={portal}/>}
  </div>;
}
