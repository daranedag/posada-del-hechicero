import { LoaderCircle } from "lucide-react";

export default function AdminLoading() {
  return <section className="pdh-container py-8 sm:py-12" aria-busy="true">
    <p role="status" className="flex items-center gap-3 text-sm font-semibold text-muted-foreground">
      <LoaderCircle className="size-5 animate-spin text-link motion-reduce:animate-none" aria-hidden="true" /> Cargando el panel…
    </p>
    <div aria-hidden="true" className="mt-6 grid gap-4 motion-safe:animate-pulse sm:grid-cols-2">
      <div className="h-28 rounded-xl border border-border bg-secondary" />
      <div className="h-28 rounded-xl border border-border bg-secondary" />
      <div className="h-64 rounded-xl border border-border bg-secondary sm:col-span-2" />
    </div>
  </section>;
}
