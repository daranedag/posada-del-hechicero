import { ScanBarcode } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { PosDeviceForm, PosPinForm } from "@/components/pos-access-forms";
import { getPosDevice, getPosUser } from "@/lib/auth/pos";
import { listLoginSellers } from "@/lib/data/sellers";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ingresar a la caja" };

export default async function PosLogin() {
  let user = null, device = null, sellers: { id: string; name: string }[] = [], failed = false;
  try {
    [user, device] = await Promise.all([getPosUser(), getPosDevice()]);
    // Los nombres del personal solo se muestran en un computador autorizado.
    if (device && !user) sellers = await listLoginSellers();
  } catch { failed = true; }
  if (user) redirect("/caja");
  return (
    <main id="contenido-principal" tabIndex={-1} className="grid min-h-screen place-items-center p-5">
      <div className="pdh-panel w-full max-w-md p-7 text-center sm:p-9">
        <BrandMark className="mx-auto h-24" />
        <h1 className="mt-5 flex items-center justify-center gap-3 text-4xl"><ScanBarcode aria-hidden="true" className="size-8 text-link" /> Caja</h1>
        {failed ? <p role="alert" className="mt-5 text-sm text-destructive">No se pudo cargar el ingreso. Revisa la conexión y recarga la página.</p>
          : !device ? <PosDeviceForm />
          : sellers.length ? <PosPinForm sellers={sellers} />
          : <p className="mt-5 text-sm text-muted-foreground">Todavía no hay vendedores con acceso. El administrador los crea en Admin → Vendedores.</p>}
        <p className="mt-6 border-t border-border pt-5 text-sm text-muted-foreground">¿Eres administrador? No necesitas PIN: <Link href="/admin/caja" prefetch={false} className="font-semibold text-link underline underline-offset-4">vende con tu cuenta</Link>.</p>
      </div>
    </main>
  );
}
