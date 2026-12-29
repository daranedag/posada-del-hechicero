import { LabelPrinter } from "@/components/label-printer";
import { requireAdmin } from "@/lib/auth/admin";
import { listPosCatalog } from "@/lib/data/pos";
import type { PosCatalogItem } from "@/lib/pos";
import { createBarcodesAction } from "./actions";

export const metadata = { title: "Etiquetas", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LabelsPage() {
  await requireAdmin();
  let catalog: PosCatalogItem[] = [], failed = false;
  try { catalog = (await listPosCatalog()).filter(item => item.type === "product"); } catch { failed = true; }
  return <div className="grid gap-6 p-4 sm:p-8">
    <header><h1 className="text-4xl">Etiquetas</h1><p className="mt-1 text-sm text-muted-foreground">Imprime códigos de barras para pegar en los productos que no traen, o precios para la vitrina.</p></header>
    {failed ? <p role="alert" className="text-sm text-destructive">No se pudo cargar el catálogo.</p> : <LabelPrinter catalog={catalog} createCodes={createBarcodesAction} />}
  </div>;
}
