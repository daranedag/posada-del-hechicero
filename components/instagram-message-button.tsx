"use client";

import { useState } from "react";
import { ArrowUpRight, Copy } from "lucide-react";
import { instagramChatUrl } from "@/lib/contact";

const instagram = instagramChatUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL);

export function InstagramMessageButton({ message, label, accessibleLabel, secondary = false }: {
  message: string;
  label: string;
  accessibleLabel?: string;
  secondary?: boolean;
}) {
  const [status, setStatus] = useState("");

  async function consult() {
    let copying: Promise<void> | undefined;
    try { copying = navigator.clipboard.writeText(message); } catch {}
    window.open(instagram, "_blank", "noopener,noreferrer");
    try {
      if (!copying) throw new Error("Clipboard unavailable");
      await copying;
      setStatus("Mensaje copiado. Pégalo en Instagram y pulsa enviar.");
    } catch {
      setStatus("Copia el mensaje de abajo y pégalo en Instagram para enviarlo.");
    }
  }

  return (
    <div className="grid gap-2">
      <button type="button" className={`${secondary ? "pdh-button-secondary" : "pdh-button-primary"} pdh-consult-button`} aria-label={accessibleLabel} onClick={consult}>
        <Copy className="size-4 shrink-0" aria-hidden="true" /> {label}
      </button>
      <p role="status" className={status ? "text-sm" : "sr-only"}>{status}</p>
      {status && (
        <div className="grid gap-2">
          <textarea aria-label="Mensaje para Instagram" className="pdh-input min-h-24 w-full" readOnly value={message}
            onFocus={event => event.currentTarget.select()} />
          <a href={instagram} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-bold text-link">
            Abrir Instagram <ArrowUpRight className="size-4" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
}
