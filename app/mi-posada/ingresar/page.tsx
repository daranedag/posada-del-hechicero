import Link from "next/link";
import { Heart, ClipboardList, Sparkles } from "lucide-react";
import { loginCustomerAction } from "./actions";
import { safeCustomerReturn } from "@/lib/mi-posada";

export const dynamic = "force-dynamic";

export const metadata = { title: "Ingresar a Mi Posada", robots: { index: false, follow: false } };

const errors: Record<string, string> = {
  configuracion: "El acceso todavía no está configurado.",
  oauth_inicio: "No pudimos abrir Google. Inténtalo nuevamente.",
  oauth_callback: "No pudimos completar el acceso. Inténtalo nuevamente.",
  verificar: "Necesitas una cuenta de Google con correo verificado.",
};

export default async function CustomerLoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next: returnTo, error } = await searchParams;
  const next = safeCustomerReturn(returnTo);
  return <section className="pdh-container grid min-h-[65vh] place-items-center py-12 sm:py-16">
    <div className="pdh-panel w-full max-w-lg overflow-hidden">
      <div className="pdh-art pdh-starfield bg-brand-night p-7 text-brand-parchment sm:p-9">
        <Sparkles className="size-8 text-brand-lavender" aria-hidden="true" />
        <p className="mt-5 text-xs font-bold uppercase tracking-widest text-brand-lavender">Tu rincón en el gremio</p>
        <h1 className="mt-2 text-4xl">Entra a Mi Posada</h1>
        <p className="mt-4 text-sm leading-6 text-brand-parchment/90">Guarda los tesoros que te interesan, personaliza tu perfil y lleva tu lista de consultas contigo.</p>
      </div>
      <div className="grid gap-5 p-7 sm:p-9">
        <ul className="grid gap-3 text-sm text-muted-foreground">
          <li className="flex items-center gap-3"><Heart className="size-5 text-ornament" aria-hidden="true" /> Tus favoritos en un solo lugar.</li>
          <li className="flex items-center gap-3"><ClipboardList className="size-5 text-ornament" aria-hidden="true" /> Tu lista de consultas en cualquier dispositivo.</li>
        </ul>
        {error && <p role="alert" className="rounded-lg border border-border bg-secondary p-3 text-sm">{errors[error] ?? "Ocurrió un problema al ingresar."}</p>}
        <form action={loginCustomerAction}>
          <input type="hidden" name="next" value={next} />
          <button className="pdh-button-primary w-full">
            <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-white font-bold text-[#4285f4]">G</span>
            Continuar con Google
          </button>
        </form>
        <p className="text-center text-xs leading-5 text-muted-foreground">Usaremos tu correo verificado para identificarte. Tu perfil, favoritos y consultas son privados. Al continuar aceptas los <Link href="/terminos-y-condiciones" className="font-bold text-link hover:underline">Términos y condiciones</Link> y la <Link href="/politica-de-privacidad" className="font-bold text-link hover:underline">Política de privacidad</Link>.</p>
        <Link href={next === "/mi-posada" ? "/" : next} className="text-center text-sm font-bold text-link hover:underline">Seguir explorando sin cuenta</Link>
      </div>
    </div>
  </section>;
}
