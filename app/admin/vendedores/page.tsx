import { UserPlus } from "lucide-react";
import { AdminActionForm } from "@/components/admin-action-form";
import { requireAdmin } from "@/lib/auth/admin";
import { listSellerAccounts, type Seller } from "@/lib/data/sellers";
import { saveSellerAction, toggleSellerAction } from "./actions";

export const metadata = { title: "Vendedores", robots: { index: false } };
export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  guardado: "Vendedor guardado. Ya puede ingresar a la caja con su cuenta de Google.",
  activado: "Acceso activado.",
  desactivado: "Acceso desactivado: ya no puede vender.",
  invalido: "Revisa el nombre y el correo.",
  "es-admin": "Ese correo es de un administrador: ya puede usar la caja y tiene acceso total.",
  error: "No se pudo guardar. Inténtalo nuevamente.",
};
const field = "h-11 w-full rounded-lg border border-input bg-background px-3";

export default async function SellersPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  await requireAdmin();
  const { estado } = await searchParams;
  let sellers: Seller[] = [], failed = false;
  try { sellers = await listSellerAccounts(); } catch { failed = true; }
  return (
    <div className="pdh-container grid gap-6 py-8">
      <header>
        <h1 className="text-4xl">Vendedores</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Un vendedor ingresa en <b>/caja</b> con su cuenta de Google. Puede vender y ver sus ventas del día. No puede entrar a este panel, cambiar stock ni precios de la web, hacer descuentos, anular ventas ni ver reportes.
        </p>
      </header>
      {estado && messages[estado] && <p role="status" className="rounded-lg border border-border bg-secondary p-3 text-sm font-semibold">{messages[estado]}</p>}
      {failed && <p role="alert" className="text-sm text-destructive">No se pudieron cargar los vendedores. Puede faltar aplicar la migración.</p>}
      <AdminActionForm action={saveSellerAction} className="pdh-panel grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="grid gap-1 text-sm font-semibold">Nombre<input name="name" required minLength={2} maxLength={80} className={field} /></label>
        <label className="grid gap-1 text-sm font-semibold">Correo de Google<input name="email" type="email" required maxLength={150} className={field} /></label>
        <button className="pdh-button-primary h-11 px-5"><UserPlus aria-hidden="true" className="size-4" /> Agregar vendedor</button>
      </AdminActionForm>
      <ul className="grid gap-2">
        {sellers.map(seller => <li key={seller.id} className="pdh-panel flex flex-wrap items-center justify-between gap-3 p-4">
          <span><b>{seller.name}</b> <span className="text-sm text-muted-foreground">{seller.email}</span>{!seller.active && <span className="ml-2 text-xs font-semibold text-destructive">Sin acceso</span>}</span>
          <AdminActionForm action={toggleSellerAction}>
            <input type="hidden" name="id" value={seller.id} />
            <input type="hidden" name="active" value={String(!seller.active)} />
            <button className="pdh-button-secondary h-10 px-4">{seller.active ? "Quitar acceso" : "Dar acceso"}</button>
          </AdminActionForm>
        </li>)}
        {!sellers.length && !failed && <li className="text-sm text-muted-foreground">Todavía no hay vendedores.</li>}
      </ul>
    </div>
  );
}
