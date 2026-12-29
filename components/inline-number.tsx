"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useState, useTransition } from "react";

/** Número editable dentro de una tabla. Vacío = sin valor. */
export function InlineNumber({ id, label, value, digits, wide = false, save }: {
  id: string; label: string; value: number | null; digits: number; wide?: boolean;
  save: (id: string, value: number | null) => Promise<{ ok: boolean }>;
}) {
  const [text, setText] = useState(value?.toString() ?? "");
  const [saved, setSaved] = useState(value?.toString() ?? "");
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const changed = text !== saved;
  return <form className="inline-flex items-center justify-end gap-1" onSubmit={event => {
    event.preventDefault();
    if (!changed || pending) return;
    startTransition(async () => {
      const result = await save(id, text === "" ? null : Number(text)).catch(() => ({ ok: false }));
      setFailed(!result.ok);
      if (result.ok) setSaved(text);
    });
  }}>
    {failed && <span role="alert" className="text-xs text-destructive">No se guardó</span>}
    <button type="submit" disabled={pending} aria-label={`Guardar: ${label}`}
      className={`grid size-9 place-items-center rounded-md bg-primary text-primary-foreground ${changed || pending ? "" : "invisible"}`}>
      {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}</button>
    <input inputMode="numeric" aria-label={label} value={text} placeholder="—" disabled={pending}
      onChange={event => { setText(event.target.value.replace(/\D/g, "").slice(0, digits)); setFailed(false); }}
      className={`h-9 rounded-md border border-input bg-background px-2 text-right tabular-nums ${wide ? "w-24" : "w-16"}`} />
  </form>;
}
