import { ScanBarcode } from "lucide-react";
import { redirect } from "next/navigation";
import { AdminActionForm } from "@/components/admin-action-form";
import { BrandMark } from "@/components/brand-mark";
import { getPosUser } from "@/lib/auth/pos";
import { posLoginAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ingresar a la caja" };

const errors: Record<string, string> = {
  configuracion: "Aún falta configurar la conexión de acceso del sitio.",
  oauth: "Google no pudo completar el acceso. Inténtalo nuevamente.",
  no_autorizado: "Esta cuenta no tiene acceso a la caja. Pide al administrador que la agregue o la active.",
};

export default async function PosLogin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  // Si no se puede comprobar la sesión, se muestra igual el ingreso.
  const user = await getPosUser().catch(() => null);
  if (user) redirect("/caja");
  const { error } = await searchParams;
  return (
    <main id="contenido-principal" tabIndex={-1} className="grid min-h-screen place-items-center p-5">
      <div className="pdh-panel w-full max-w-md p-7 text-center sm:p-9">
        <BrandMark className="mx-auto h-24" />
        <h1 className="mt-5 flex items-center justify-center gap-3 text-4xl"><ScanBarcode aria-hidden="true" className="size-8 text-link" /> Caja</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">Ingresa con la cuenta de Google que el administrador autorizó para vender.</p>
        {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{errors[error] ?? "Ocurrió un problema al ingresar."}</p>}
        <AdminActionForm action={posLoginAction} className="mt-6">
          <button className="pdh-button-primary h-12 w-full">Continuar con Google</button>
        </AdminActionForm>
      </div>
    </main>
  );
}
