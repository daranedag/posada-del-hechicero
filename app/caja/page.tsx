import { LogOut } from "lucide-react";
import Link from "next/link";
import { AdminActionForm } from "@/components/admin-action-form";
import { BrandMark } from "@/components/brand-mark";
import { PosTerminal } from "@/components/pos-terminal";
import { ThemeToggle } from "@/components/theme-toggle";
import { requirePosUser } from "@/lib/auth/pos";
import { listPosCatalog, listTodaySales } from "@/lib/data/pos";
import type { PosCatalogItem, PosSale } from "@/lib/pos";
import { posLogoutAction, sellAction } from "./actions";

export const dynamic = "force-dynamic";

/** Caja del vendedor: vender y ver sus propias ventas del día. Nada más. */
export default async function PosApp() {
  const user = await requirePosUser();
  let catalog: PosCatalogItem[] = [], sales: PosSale[] = [], failed = false;
  try {
    [catalog, sales] = await Promise.all([listPosCatalog(), listTodaySales(user.id)]);
  } catch {
    failed = true;
  }
  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2 sm:px-6">
        <span className="flex items-center gap-3"><BrandMark className="h-12" /><b>Caja</b></span>
        <div className="flex items-center gap-3 text-sm">
          <span>{user.name}</span>
          {user.role === "admin" && <Link href="/admin/caja" prefetch={false} className="pdh-button-secondary h-10 px-4">Ir al admin</Link>}
          <ThemeToggle />
          <AdminActionForm action={posLogoutAction}><button className="pdh-button-secondary h-10 px-4"><LogOut aria-hidden="true" className="size-4" /> Salir</button></AdminActionForm>
        </div>
      </header>
      <main id="contenido-principal" tabIndex={-1} className="p-4 sm:p-6">
        <h1 className="sr-only">Caja</h1>
        {failed ? <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950">No se pudo cargar la caja. Revisa la conexión y recarga la página.</p>
          : <PosTerminal catalog={catalog} todaySales={sales} actions={{ sell: sellAction }} />}
      </main>
    </div>
  );
}
