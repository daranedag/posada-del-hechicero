"use client";

import { AdminActionForm } from "@/components/admin-action-form";
import { useActionState, useState } from "react";
import { importCatalogAction } from "@/app/admin/juegos-de-mesa/actions";
import { boardGameAvailabilityLabels, productCatalogs, type ProductCatalogKey } from "@/lib/board-games";
import { importHeaders, MAX_IMPORT_ROWS, validateCatalogImport, type ImportPreview } from "@/lib/catalog-import";
import { readCatalogSpreadsheet } from "@/lib/catalog-spreadsheet";
import { FormSubmitButton } from "@/components/form-submit-button";

const template = `data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${importHeaders.join(";")}\r\n`)}`;
const currency = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" });

export function CatalogImport({ catalog }: { catalog: ProductCatalogKey }) {
  const [state, action, pending] = useActionState(importCatalogAction, { message: "" });
  const [rows, setRows] = useState<string[][]>([]);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load(file: File) {
    setBusy(true); setError(""); setPreview(null); setRows([]); setFileName(file.name);
    try {
      const data = await readCatalogSpreadsheet(file);
      if (JSON.stringify(data).length > 2 * 1024 * 1024) throw new Error("Los datos de la hoja exceden el límite de importación. Divide el archivo en varios lotes.");
      setRows(data);
      setPreview(validateCatalogImport(data, catalog));
    } catch (error) { setError(error instanceof Error ? error.message : "No se pudo leer el archivo."); }
    finally { setBusy(false); }
  }

  return <details className="pdh-panel mt-6 p-5 sm:p-7">
    <summary className="cursor-pointer text-lg font-bold">Importar productos desde Excel o CSV</summary>
    <div className="mt-4 grid gap-4">
      <p className="text-sm text-muted-foreground">Carga hasta {MAX_IMPORT_ROWS} productos por archivo (.xlsx o .csv, máximo 2 MB). Se crearán productos nuevos, sin modificar los existentes. Podrás agregar sus fotografías después.</p>
      <div className="flex flex-wrap items-center gap-3">
        <a className="pdh-button-secondary" href={template} download="plantilla-catalogo.csv">Descargar plantilla</a>
        <label className="grid min-w-0 gap-2"><span className="pdh-label">Seleccionar archivo</span>
          <input type="file" accept=".csv,.xlsx" className="max-w-full text-sm" disabled={busy || pending} onChange={event => {
            const file = event.target.files?.[0]; event.target.value = ""; if (file) void load(file);
          }} />
        </label>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">Usa la primera hoja de Excel y conserva los encabezados. Solo se importan los campos de la plantilla. Escribe el precio en pesos y el stock como números enteros, sin símbolos. Si dejas catálogo vacío, se usará {productCatalogs[catalog].title}. Valores de catálogo: {Object.keys(productCatalogs).join(", ")}. Para juegos de mesa completa jugadores, duración y edad recomendada. Estado opcional: {Object.keys(boardGameAvailabilityLabels).join(", ")}.</p>
      {busy && <p role="status" className="text-sm">Leyendo archivo…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {preview && <>
        <p className="text-sm font-bold">{fileName} · {preview.products.length} productos válidos · {preview.errors.length} errores</p>
        {preview.errors.length > 0 && <div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
          <p className="font-bold">Corrige el archivo antes de importar. No se guardará ninguna fila si hay errores.</p>
          <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-auto pl-5">{preview.errors.map((message, index) => <li key={index}>{message}</li>)}</ul>
        </div>}
        {!!preview.products.length && <div className="max-h-72 overflow-auto rounded-lg border border-input">
          <table className="w-full text-left text-sm"><thead className="sticky top-0 bg-card"><tr>{["Fila", "Nombre", "Catálogo", "Precio", "Stock", "Estado"].map(name => <th key={name} className="p-3">{name}</th>)}</tr></thead>
            <tbody className="divide-y divide-input">{preview.products.map(product => <tr key={product.row}><td className="p-3">{product.row}</td><td className="min-w-36 p-3 font-semibold">{product.name}</td><td className="p-3">{productCatalogs[product.catalog].title}</td><td className="p-3 whitespace-nowrap">{product.price_clp === null ? "—" : currency.format(product.price_clp)}</td><td className="p-3">{product.stock ?? "—"}</td><td className="p-3">{boardGameAvailabilityLabels[product.availability]}</td></tr>)}</tbody>
          </table>
        </div>}
        {!preview.errors.length && preview.products.length > 0 && <AdminActionForm action={action} className="flex flex-wrap items-center justify-end gap-3">
          <input type="hidden" name="catalog" value={catalog} />
          <input type="hidden" name="rows" value={JSON.stringify(rows)} />
          <input type="hidden" name="confirmation" value="import" />
          <button type="button" className="pdh-button-secondary" disabled={pending} onClick={() => { setPreview(null); setRows([]); }}>Cancelar</button>
          <FormSubmitButton label={`Confirmar importación de ${preview.products.length} productos`} />
        </AdminActionForm>}
        {state.message && <p role="alert" className="text-sm font-bold text-destructive">{state.message}</p>}
      </>}
    </div>
  </details>;
}
