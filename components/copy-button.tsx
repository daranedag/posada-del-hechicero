"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"" | "ok" | "error">("");
  return <button type="button" className="pdh-button-primary h-10 px-4" onClick={async () => {
    try { await navigator.clipboard.writeText(text); setState("ok"); } catch { setState("error"); }
    setTimeout(() => setState(""), 2500);
  }}>{state === "ok" ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}<span role="status">{state === "ok" ? "Copiado" : state === "error" ? "No se pudo copiar" : label}</span></button>;
}
