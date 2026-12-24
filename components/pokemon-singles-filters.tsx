import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { cardCatalogHref, cardConditions, cardLanguages, cardSorts, type CardFilters } from "@/lib/pokemon-singles";

export function PokemonSinglesFilters({ path, filters, compact = false }: { path: string; filters: CardFilters; compact?: boolean }) {
  return (
    <form method="get" action={path} className={`grid gap-3 ${compact ? "sm:grid-cols-2" : "pdh-panel mt-7 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4"}`}>
      <label className="grid min-w-0 gap-2 sm:col-span-2">
        <span className="pdh-label">Buscar carta</span>
        <input name="q" defaultValue={filters.query} maxLength={160} type="search" placeholder="Nombre, expansión o número" className="pdh-input min-w-0" />
      </label>
      <label className="grid min-w-0 gap-2"><span className="pdh-label">Idioma</span>
        <select name="idioma" defaultValue={filters.language} className="pdh-input min-w-0"><option value="">Todos</option>{Object.entries(cardLanguages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-2"><span className="pdh-label">Condición</span>
        <select name="estado" defaultValue={filters.condition} className="pdh-input min-w-0"><option value="">Todas</option>{Object.entries(cardConditions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-2"><span className="pdh-label">Ordenar</span>
        <select name="orden" defaultValue={filters.sort} className="pdh-input min-w-0">{Object.entries(cardSorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label>
      <label className="flex items-center gap-2 self-end py-3 text-sm font-semibold"><input type="checkbox" name="stock" value="1" defaultChecked={filters.inStock} className="size-4 accent-primary" />Solo disponibles</label>
      {!compact && <><label className="grid gap-2"><span className="pdh-label">Precio mínimo (CLP)</span><input type="number" min={0} max={2147483647} name="min" defaultValue={filters.min ?? ""} className="pdh-input" /></label><label className="grid gap-2"><span className="pdh-label">Precio máximo (CLP)</span><input type="number" min={0} max={2147483647} name="max" defaultValue={filters.max ?? ""} className="pdh-input" /></label><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="online" value="1" defaultChecked={filters.onlineOnly} className="size-4 accent-primary" /> Solo compra online</label></>}
      <div className={`flex flex-wrap items-end gap-2 ${compact ? "sm:col-span-2" : "lg:col-span-2"}`}>
        <button type="submit" className="pdh-button-primary"><Search className="size-4" aria-hidden="true" /> Buscar</button>
        <Link href={path} className="pdh-button-secondary">Limpiar</Link>
      </div>
    </form>
  );
}

export function PokemonSinglesPagination({ path, filters, hasMore }: { path: string; filters: CardFilters; hasMore: boolean }) {
  if (filters.page === 1 && !hasMore) return null;
  return (
    <nav aria-label="Páginas del catálogo" className="mt-6 flex flex-wrap items-center justify-center gap-3">
      {filters.page > 1 && <Link href={cardCatalogHref(path, filters, filters.page - 1)} prefetch={false} className="pdh-button-secondary"><ChevronLeft className="size-4" aria-hidden="true" /> Anterior</Link>}
      <span className="text-sm font-semibold">Página {filters.page}</span>
      {hasMore && <Link href={cardCatalogHref(path, filters, filters.page + 1)} prefetch={false} className="pdh-button-secondary">Siguiente <ChevronRight className="size-4" aria-hidden="true" /></Link>}
    </nav>
  );
}
