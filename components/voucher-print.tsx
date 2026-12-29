"use client";

import { Printer } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { PosSale } from "@/lib/pos";
import { printHtml } from "@/lib/print-html";
import { voucherHtml, voucherPapers, type VoucherPaper } from "@/lib/voucher";

// El papel depende de la impresora de cada equipo, por eso se recuerda en el navegador.
const storageKey = "pdh-comprobante-papel", changed = "pdh-comprobante-papel";
let fallback: VoucherPaper = "80";
function readPaper(): VoucherPaper {
  try { const saved = localStorage.getItem(storageKey); if (saved && saved in voucherPapers) return saved as VoucherPaper; } catch { /* sin almacenamiento */ }
  return fallback;
}
function savePaper(paper: VoucherPaper) {
  fallback = paper;
  try { localStorage.setItem(storageKey, paper); } catch { /* dura hasta recargar */ }
  window.dispatchEvent(new Event(changed));
}
function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  return () => window.removeEventListener(changed, listener);
}
const print = (sale: PosSale) => {
  const paper = readPaper();
  printHtml(voucherHtml(sale, paper), "Comprobante", voucherPapers[paper].width ?? undefined);
};

export function PrintVoucherButton({ sale }: { sale: PosSale }) {
  return <button type="button" onClick={() => print(sale)} aria-label={`Imprimir comprobante N° ${sale.number}`} className="mr-5 mt-2 inline-flex items-center gap-1 align-bottom text-xs font-semibold text-link hover:underline">
    <Printer aria-hidden="true" className="size-3.5" /> Imprimir comprobante</button>;
}

/** Pregunta después de cobrar. Seguir vendiendo también la cierra. */
export function VoucherPrompt({ sale, onClose }: { sale: PosSale; onClose: () => void }) {
  const paper = useSyncExternalStore(subscribe, readPaper, () => "80" as const);
  return <section aria-label="Comprobante" className="grid gap-3 rounded-xl border-2 border-primary bg-card p-4">
    <p className="font-semibold">¿El cliente quiere comprobante de la venta N° {sale.number}?</p>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => { print(sale); onClose(); }} className="pdh-button-primary h-11 px-5"><Printer aria-hidden="true" className="size-4" /> Imprimir</button>
      <button type="button" onClick={onClose} className="pdh-button-secondary h-11 px-5">No, gracias</button>
      <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">Papel
        <select value={paper} onChange={event => savePaper(event.target.value as VoucherPaper)} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground">
          {(Object.keys(voucherPapers) as VoucherPaper[]).map(key => <option key={key} value={key}>{voucherPapers[key].label}</option>)}</select></label>
    </div>
  </section>;
}
