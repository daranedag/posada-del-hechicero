"use client";

import { Clock, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { chileHour, type AttendanceKind, type AttendanceResult, type AttendanceToday } from "@/lib/attendance";

export function AttendanceButton({ today, mark }: { today: AttendanceToday; mark: (kind: AttendanceKind) => Promise<AttendanceResult> }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function send(kind: AttendanceKind) {
    setError(null);
    startTransition(async () => {
      const result = await mark(kind).catch((): AttendanceResult => ({ ok: false, error: "Se cortó la conexión. Inténtalo otra vez." }));
      if (!result.ok) setError(result.error);
      setConfirming(false);
      router.refresh();
    });
  }
  const icon = pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : <Clock aria-hidden="true" className="size-4" />;
  return <div className="flex flex-wrap items-center gap-2">
    {today.arrivedAt && <span className="text-muted-foreground">Llegada {chileHour(today.arrivedAt)}{today.leftAt ? ` · Salida ${chileHour(today.leftAt)}` : ""}</span>}
    {today.next === "llegada" ? <button type="button" disabled={pending} onClick={() => send("llegada")} className={`${today.arrivedAt ? "pdh-button-secondary" : "pdh-button-primary"} h-10 px-4`}>{icon} {today.arrivedAt ? "Volví" : "Marcar llegada"}</button>
      : confirming ? <><button type="button" disabled={pending} onClick={() => send("salida")} className="pdh-button-primary h-10 px-4">{icon} Sí, me voy</button>
        <button type="button" disabled={pending} onClick={() => setConfirming(false)} className="h-10 rounded-lg px-3 font-semibold hover:bg-secondary">No</button></>
      : <button type="button" onClick={() => setConfirming(true)} className="pdh-button-secondary h-10 px-4">{icon} Marcar salida</button>}
    {error && <span role="alert" className="font-semibold text-destructive">{error}</span>}
  </div>;
}
