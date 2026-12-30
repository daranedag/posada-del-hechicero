import { LogOut } from "lucide-react";
import { AdminActionForm } from "@/components/admin-action-form";
import { BrandMark } from "@/components/brand-mark";
import { CashButtons, OpenCashForm } from "@/components/cash-session";
import { PosTerminal } from "@/components/pos-terminal";
import { ThemeToggle } from "@/components/theme-toggle";
import { requirePosUser } from "@/lib/auth/pos";
import { getPosTerminalSnapshot } from "@/lib/data/pos-terminal";
import type { PosTerminalSnapshot } from "@/lib/pos-terminal";
import { lookupBarcodeAction, posLogoutAction, sellerCashMovementAction, sellerCloseCashAction, sellerOpenCashAction } from "./actions";

export const dynamic = "force-dynamic";

/** Caja del vendedor: vender, abrir y cerrar la caja, y ver sus propias ventas del día. */
export default async function PosApp() {
  const user = await requirePosUser();
  let snapshot: PosTerminalSnapshot | null = null;
  try {
    snapshot = await getPosTerminalSnapshot(user.id);
  } catch { /* Keep the connection error visible rather than presenting an empty terminal. */ }
  const cash = snapshot?.cash;
  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2 sm:px-6">
        <span className="flex items-center gap-3"><BrandMark className="h-12" /><b>Caja</b></span>
        <div className="flex items-center flex-wrap gap-3 text-sm">
          {cash && <CashButtons actions={{ open: sellerOpenCashAction, move: sellerCashMovementAction, close: sellerCloseCashAction }} canWithdraw={false} />}
          <span>{user.name}</span>
          <ThemeToggle />
          <AdminActionForm action={posLogoutAction}><button className="pdh-button-secondary h-10 px-4"><LogOut aria-hidden="true" className="size-4" /> Cambiar de vendedor</button></AdminActionForm>
        </div>
      </header>
      <main id="contenido-principal" tabIndex={-1} className="p-4 sm:p-6">
        <h1 className="sr-only">Caja</h1>
        {!snapshot ? <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950">No se pudo cargar la caja. Revisa la conexión y recarga la página.</p>
          : !cash ? <OpenCashForm open={sellerOpenCashAction} />
          : <PosTerminal snapshot={snapshot} mode="seller" lookup={lookupBarcodeAction} />}
      </main>
    </div>
  );
}
