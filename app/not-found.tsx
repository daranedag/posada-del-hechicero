import Link from "next/link";
import { ArrowLeft, Compass, ShieldQuestion, Sparkles } from "lucide-react";

export default function NotFound() {
  return (
    <section className="pdh-container flex min-h-[70vh] items-center py-10 sm:py-16">
      <div className="relative w-full overflow-hidden pdh-art rounded-xl bg-[linear-gradient(135deg,#140B2E_0%,#4C2C57_70%,#793F62_100%)] px-6 py-14 text-brand-parchment shadow-ember sm:px-12 sm:py-20 lg:px-16">
        <div className="absolute -right-24 -top-24 size-72 rounded-full border border-white/10" />
        <div className="absolute -bottom-32 right-16 size-80 rounded-full bg-brand-purple/20 blur-3xl" />
        <div className="absolute left-[45%] top-10 size-36 rounded-full border border-white/[0.06]" />

        <div className="relative grid gap-12 lg:grid-cols-[1fr_0.55fr] lg:items-center">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-brand-gold">
              <Sparkles className="size-4" /> Error 404 · Ruta desconocida
            </p>
            <h1 className="pdh-display-xl mt-5 max-w-3xl">
              Este portal no lleva a ninguna sala.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-brand-parchment sm:text-lg">
              Puede que el enlace esté incompleto, haya cambiado de lugar o que algún hechizo lo haya hecho desaparecer.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/" className="pdh-button-offer">
                <ArrowLeft className="size-4" /> Volver a la Posada
              </Link>
              <Link href="/torneos" className="pdh-button-secondary">
                Ver torneos <Compass className="size-4" />
              </Link>
            </div>
          </div>

          <div className="mx-auto grid w-full max-w-sm place-items-center rounded-[1.5rem] border border-white/10 bg-black/15 px-6 py-10 text-center backdrop-blur-sm lg:py-14">
            <span className="grid size-20 place-items-center rounded-full border border-brand-gold/25 bg-brand-purple/15 text-brand-gold">
              <ShieldQuestion className="size-9" />
            </span>
            <p className="mt-6 font-display text-7xl font-semibold leading-none text-white/95">404</p>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.18em] text-brand-parchment">Página no encontrada</p>
          </div>
        </div>
      </div>
    </section>
  );
}
