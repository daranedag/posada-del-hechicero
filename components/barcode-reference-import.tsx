"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { maxReferenceRows, parseBarcodeReference } from "@/lib/barcode-reference";
import { readCatalogSpreadsheet } from "@/lib/catalog-spreadsheet";

export function BarcodeReferenceImport({ total, save }: { total: number; save: (items: unknown) => Promise<{ ok: boolean; message: string }> }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  function load(file: File) {
    setMessage(null);
    startTransition(async () => {
      try {
        const { items, skipped } = parseBarcodeReference(await readCatalogSpreadsheet(file, maxReferenceRows));
        if (!items.length) throw new Error("El archivo no tiene productos con código de barras.");
        const result = await save(items);
        setMessage({ ok: result.ok, text: result.message + (result.ok && skipped ? ` ${skipped} filas sin código válido quedaron fuera.` : "") });
        if (result.ok) router.refresh();
      } catch (error) { setMessage({ ok: false, text: error instanceof Error ? error.message : "No se pudo leer el archivo." }); }
    });
  }
  return <details className="pdh-panel p-4 sm:p-5" open={total === 0 || !!message || pending}>
    <summary className="cursor-pointer font-semibold">Lista de Almacenes Digitales {total ? `· ${total.toLocaleString("es-CL")} códigos cargados` : "· sin cargar"}</summary>
    <div className="mt-3 grid gap-3 text-sm">
      <p className="max-w-3xl text-muted-foreground">Sube una vez el Excel de inventario que descargas de Almacenes Digitales. Al escanear un código que la web no conoce, aparecerán su nombre y su precio. No cambia el stock ni los precios de la web.</p>
      <label className="grid gap-2 font-semibold">Archivo Excel (.xlsx)<input type="file" accept=".xlsx" disabled={pending} className="max-w-full font-normal"
        onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) load(file); }} /></label>
      {pending && <p role="status" className="flex items-center gap-2"><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" /> Cargando…</p>}
      {message && <p role={message.ok ? "status" : "alert"} className={`font-semibold ${message.ok ? "" : "text-destructive"}`}>{message.text}</p>}
    </div>
  </details>;
}
