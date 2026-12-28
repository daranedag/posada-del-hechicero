import { Clock, UserPlus } from "lucide-react";
import Link from "next/link";
import { AdminActionForm } from "@/components/admin-action-form";
import { DeviceCodeForm } from "@/components/pos-access-forms";
import { requireAdmin } from "@/lib/auth/admin";
import { listBarcodeAssignments, type BarcodeAssignment } from "@/lib/data/pos";
import { listPosDevices, listSellerAccounts, type PosDevice, type Seller } from "@/lib/data/sellers";
import { formatChileDate } from "@/lib/dates";
import { changePinAction, createSellerAction, removeBarcodeAction, revokeDeviceAction, toggleSellerAction } from "./actions";

export const metadata = { title: "Vendedores", robots: { index: false } };
export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  creado: "Vendedor creado. Ya puede entrar a la caja con su nombre y su PIN.",
  repetido: "Ya existe un vendedor con ese nombre. Agrega el apellido para distinguirlos.",
  pin: "PIN cambiado. Si tenía la caja abierta, tendrá que entrar de nuevo.",
  activado: "Acceso activado.",
  desactivado: "Acceso quitado: ya no puede vender.",
  "equipo-quitado": "Computador desautorizado: ya no abre la caja.",
  "codigo-quitado": "Código quitado. La próxima vez que se escanee, se volverá a preguntar qué producto es.",
  invalido: "Revisa los datos.",
  "pin-invalido": "El PIN debe tener de 4 a 6 números, y no puede ser repetido ni seguido (como 1111 o 1234).",
  error: "No se pudo guardar. Inténtalo nuevamente.",
};
const field = "h-11 w-full rounded-lg border border-input bg-background px-3";
const pinField = { name: "pin", required: true, type: "text", inputMode: "numeric", pattern: "[0-9]{4,6}", title: "4 a 6 números", maxLength: 6, autoComplete: "off" } as const;

export default async function SellersPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  await requireAdmin();
  const { estado } = await searchParams;
  let sellers: Seller[] = [], devices: PosDevice[] = [], codes: BarcodeAssignment[] = [], failed = false;
  try { [sellers, devices, codes] = await Promise.all([listSellerAccounts(), listPosDevices(), listBarcodeAssignments()]); } catch { failed = true; }
  return (
    <div className="pdh-container grid gap-6 py-8">
      <header>
        <h1 className="text-4xl">Vendedores</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Un vendedor abre <b>/caja</b> en un computador autorizado, elige su nombre y escribe su PIN. Puede marcar su llegada y salida, vender, abrir y cerrar la caja, deshacer su última venta durante 5 minutos y guardar el código de un producto que no tiene. No puede entrar a este panel, cambiar stock ni precios de la web, hacer descuentos ni ver reportes.
        </p>
      </header>
      {estado && messages[estado] && <p role="status" className="rounded-lg border border-border bg-secondary p-3 text-sm font-semibold">{messages[estado]}</p>}
      {failed && <p role="alert" className="text-sm text-destructive">No se pudo cargar esta página. Puede faltar aplicar la migración.</p>}

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">Personal</h2>
          <Link href="/admin/vendedores/asistencia" prefetch={false} className="pdh-button-secondary h-10 px-4"><Clock aria-hidden="true" className="size-4" /> Asistencia</Link></div>
        <AdminActionForm action={createSellerAction} className="pdh-panel grid gap-4 p-5 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
          <label className="grid gap-1 text-sm font-semibold">Nombre<input name="name" required minLength={2} maxLength={80} autoComplete="off" className={field} /></label>
          <label className="grid gap-1 text-sm font-semibold">PIN (4 a 6 números)<input {...pinField} className={field} /></label>
          <button className="pdh-button-primary h-11 px-5"><UserPlus aria-hidden="true" className="size-4" /> Agregar vendedor</button>
        </AdminActionForm>
        <ul className="grid gap-2">
          {sellers.map(seller => <li key={seller.id} className="pdh-panel flex flex-wrap items-center justify-between gap-3 p-4">
            <span><b>{seller.name}</b>
              {!seller.active ? <span className="ml-2 text-xs font-semibold text-destructive">Sin acceso</span>
                : !seller.hasPin ? <span className="ml-2 text-xs font-semibold text-destructive">Falta crear su PIN</span>
                : seller.locked && <span className="ml-2 text-xs font-semibold text-destructive">Bloqueado por intentos fallidos: cambia el PIN para desbloquear</span>}</span>
            <div className="flex flex-wrap items-center gap-2">
              <AdminActionForm action={changePinAction} className="flex gap-2">
                <input type="hidden" name="id" value={seller.id} />
                <input {...pinField} aria-label={`PIN nuevo de ${seller.name}`} placeholder="PIN nuevo" className="h-10 w-28 rounded-lg border border-input bg-background px-3 text-sm" />
                <button className="pdh-button-secondary h-10 px-4">Cambiar PIN</button>
              </AdminActionForm>
              <AdminActionForm action={toggleSellerAction}>
                <input type="hidden" name="id" value={seller.id} />
                <input type="hidden" name="active" value={String(!seller.active)} />
                <button className="pdh-button-secondary h-10 px-4">{seller.active ? "Quitar acceso" : "Dar acceso"}</button>
              </AdminActionForm>
            </div>
          </li>)}
          {!sellers.length && !failed && <li className="text-sm text-muted-foreground">Todavía no hay vendedores.</li>}
        </ul>
      </section>

      <section className="grid gap-3">
        <h2 className="text-2xl">Computadores autorizados</h2>
        <div className="pdh-panel grid gap-4 p-5">
          <p className="text-sm text-muted-foreground">El PIN solo funciona en estos computadores. Crea el código aquí o en tu teléfono, y escríbelo en el computador de la caja: no necesitas entrar ahí con tu cuenta.</p>
          <DeviceCodeForm />
        </div>
        <ul className="grid gap-2">
          {devices.map(device => <li key={device.id} className="pdh-panel flex flex-wrap items-center justify-between gap-3 p-4">
            <span><b>{device.name}</b> <span className="text-sm text-muted-foreground">{device.pending ? "Esperando que se escriba el código" : device.lastUsed ? `Último ingreso: ${formatChileDate(device.lastUsed)}` : ""}</span></span>
            <AdminActionForm action={revokeDeviceAction}>
              <input type="hidden" name="id" value={device.id} />
              <button className="pdh-button-secondary h-10 px-4">{device.pending ? "Cancelar código" : "Quitar autorización"}</button>
            </AdminActionForm>
          </li>)}
          {!devices.length && !failed && <li className="text-sm text-muted-foreground">Todavía no hay computadores autorizados.</li>}
        </ul>
      </section>

      {codes.length > 0 && <section className="grid gap-3">
        <h2 className="text-2xl">Códigos guardados por vendedores</h2>
        <p className="text-sm text-muted-foreground">Revisa que cada código sea del producto correcto. Si no lo es, quítalo.</p>
        <ul className="grid gap-2">{codes.map(code => <li key={code.id} className="pdh-panel flex flex-wrap items-center justify-between gap-3 p-4">
          <span><b>{code.productName}</b> <span className="text-sm text-muted-foreground">{code.barcode} · {code.sellerName} · {formatChileDate(code.createdAt)}</span></span>
          {code.active ? <AdminActionForm action={removeBarcodeAction}><input type="hidden" name="id" value={code.id} /><button className="pdh-button-secondary h-10 px-4">Quitar código</button></AdminActionForm>
            : <span className="text-xs font-semibold text-muted-foreground">Ya no se usa</span>}
        </li>)}</ul>
      </section>}
    </div>
  );
}
