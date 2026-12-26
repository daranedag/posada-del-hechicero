import { Sparkles } from "lucide-react";
import { MagicLoadingMessage } from "@/components/magic-loading-message";

export function CartItemSkeleton({ compact = false }: { compact?: boolean }) {
  return <li aria-hidden="true" className={`grid gap-3 motion-safe:animate-pulse ${compact ? "rounded-lg border border-border bg-card p-3" : "py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"}`}>
    <div className="flex min-w-0 items-start gap-3"><div className={`${compact ? "size-14" : "size-16"} shrink-0 rounded-lg bg-secondary`} /><div className="grid flex-1 gap-2 py-1"><div className="h-4 w-4/5 rounded bg-secondary" /><div className="h-3 w-3/5 rounded bg-secondary" /><div className="h-4 w-20 rounded bg-secondary" /></div></div>
    <div className="flex items-center gap-2"><div className="size-11 rounded-md bg-secondary" /><div className="h-4 w-5 rounded bg-secondary" /><div className="size-11 rounded-md bg-secondary" /><div className="size-11 rounded-md bg-secondary" /></div>
  </li>;
}

export function CartLoadingStatus({ initial, loading }: { initial: boolean; loading: boolean }) {
  return initial && loading ? <MagicLoadingMessage label="Cargando los productos de tu carro" variant="cart" /> : <p role="status" className="flex min-h-6 items-center gap-2 text-xs text-muted-foreground"><Sparkles aria-hidden="true" className={`size-4 shrink-0 text-ornament ${loading ? "motion-safe:animate-pulse" : ""}`} />{loading ? "Actualizando stock y precios." : "Stock y precios consultados."}</p>;
}
