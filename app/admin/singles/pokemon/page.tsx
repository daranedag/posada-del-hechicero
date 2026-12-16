import Link from "next/link";
import { z } from "zod";
import { AdminCatalogNav } from "@/components/admin-catalog-nav";
import { AdminNav } from "@/components/admin-nav";
import { PokemonCardDelete, PokemonCardForm } from "@/components/pokemon-card-form";
import { PokemonSinglesFilters, PokemonSinglesPagination } from "@/components/pokemon-singles-filters";
import { requireAdmin } from "@/lib/auth/admin";
import { getAdminPokemonSingle, getAdminPokemonSingles } from "@/lib/data/pokemon-singles";
import { adminPokemonSinglesPath, cardCatalogHref, cardLanguages, cardStatuses, parseCardFilters, pokemonSinglesPath, type CardSearchParams } from "@/lib/pokemon-singles";

export const metadata = { title: "Administrar Singles Pokémon" };
export const dynamic = "force-dynamic";

export default async function AdminPokemonSinglesPage({ searchParams }: { searchParams: Promise<CardSearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const filters = parseCardFilters(params);
  const id = z.string().uuid().safeParse(params.editar);
  const [catalog, selected] = await Promise.all([getAdminPokemonSingles(filters), id.success ? getAdminPokemonSingle(id.data) : null]);
  const card = selected?.card ?? undefined;
  const newHref = cardCatalogHref(adminPokemonSinglesPath, filters);
  return (
    <section className="pdh-container py-10 sm:py-14">
      <AdminNav />
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="pdh-kicker">Catálogo de cartas</p><h1 className="mt-3 text-5xl">Singles Pokémon</h1></div><Link href={pokemonSinglesPath} className="pdh-button-secondary">Ver catálogo</Link></div>
      <AdminCatalogNav current="pokemon-singles" />
      {params.resultado === "guardado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Se guardó la carta.</p>}
      {params.resultado === "eliminado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Se eliminó la carta del catálogo.</p>}
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="pdh-panel p-5 sm:p-7" aria-labelledby="pokemon-card-list-title">
          <h2 id="pokemon-card-list-title" className="text-3xl">Inventario</h2>
          <div className="mt-4"><PokemonSinglesFilters path={adminPokemonSinglesPath} filters={filters} compact /></div>
          {catalog.error ? <p role="alert" className="mt-4 text-sm text-destructive">No pudimos cargar el inventario.</p> : catalog.cards.length ? <ul className="mt-4 divide-y divide-input">
            {catalog.cards.map(item => <li key={item.id}><Link href={`${cardCatalogHref(adminPokemonSinglesPath, filters, filters.page, item.id)}#editor-carta`} prefetch={false} aria-current={card?.id === item.id ? "true" : undefined} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 text-sm hover:text-link"><span className="min-w-0 break-words"><strong className="block">{item.name}</strong><span className="text-xs text-muted-foreground">{item.set_name} · {item.collector_number} · {cardLanguages[item.language]} · {item.condition} · {item.variant}</span></span><span className="text-xs font-semibold text-muted-foreground">{item.stock} libres · {item.reserved_stock} reservadas · {cardStatuses[item.status]}</span></Link></li>)}
          </ul> : <p className="mt-4 text-sm text-muted-foreground">No hay cartas para mostrar.</p>}
          {!catalog.error && <PokemonSinglesPagination path={adminPokemonSinglesPath} filters={filters} hasMore={catalog.hasMore} />}
        </section>
        <section id="editor-carta" className="pdh-panel scroll-mt-28 p-5 sm:p-7" aria-labelledby="pokemon-card-editor-title">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="pokemon-card-editor-title" className="text-3xl">{params.editar ? "Editar carta" : "Agregar carta"}</h2>
            {params.editar && <div className="flex flex-wrap items-center gap-2"><Link href={`${newHref}#editor-carta`} className="pdh-button-secondary h-9">Agregar carta</Link>{card && <PokemonCardDelete key={card.id} card={card} />}</div>}
          </div>
          {params.editar && !card ? <p role="alert" className="mt-4 text-sm text-destructive">{selected?.error ? "No pudimos cargar esta carta." : "Esta carta no está en el catálogo."}</p> : <PokemonCardForm key={card ? `${card.id}:${card.version}` : "new"} card={card} />}
        </section>
      </div>
    </section>
  );
}
