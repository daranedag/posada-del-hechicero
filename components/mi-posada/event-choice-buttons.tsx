"use client";

import { Bookmark, CalendarCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMiPosada } from "./provider";
import type { EventChoice } from "@/lib/player-portal";
import { safeCustomerReturn } from "@/lib/mi-posada";

export function EventChoiceButtons({eventId,date,onChange,allowNew=true}:{
  eventId:string;date:string;allowNew?:boolean;onChange?:()=>void;
}) {
  const {account,status,busy,mutate}=useMiPosada();
  const router=useRouter();
  const current=account?.eventChoices?.find(c=>c.eventId===eventId && c.date===date)?.intent;
  async function select(intent:EventChoice["intent"]|null) {
    if(!account) {
      const next=safeCustomerReturn(window.location.pathname+window.location.search+window.location.hash);
      router.push(`/mi-posada/ingresar?next=${encodeURIComponent(next)}`);
      return;
    }
    if(await mutate({action:"event",event:{eventId,date,intent:current===intent?null:intent}})) onChange?.();
  }
  if(!allowNew && !current) return null;
  return <div className="flex flex-wrap gap-2">
    {allowNew && <>
      <button type="button" aria-pressed={current==="saved"} disabled={busy || status==="loading"} onClick={()=>void select("saved")}
        className={`${current==="saved"?"pdh-button-primary":"pdh-button-secondary"} disabled:opacity-50`}><Bookmark className="size-4"/>{current==="saved"?"Guardado":"Guardar evento"}</button>
      <button type="button" aria-pressed={current==="going"} disabled={busy || status==="loading"} onClick={()=>void select("going")}
        className={`${current==="going"?"pdh-button-primary":"pdh-button-secondary"} disabled:opacity-50`}><CalendarCheck className="size-4"/>{current==="going"?"Asistiré ✓":"Tengo intención de asistir"}</button>
    </>}
    {current && !allowNew && <button type="button" disabled={busy} onClick={()=>void select(null)} className="pdh-button-secondary disabled:opacity-50">Quitar de mi agenda</button>}
    {allowNew && <p className="w-full text-xs text-muted-foreground">No reserva cupo ni confirma asistencia efectiva.</p>}
  </div>;
}
