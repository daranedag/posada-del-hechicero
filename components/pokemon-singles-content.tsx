import { ShelfCard } from "@/components/product-shelf";
import { singleShelfItem } from "@/lib/store-showcase";
import { PokemonSinglesFilters, PokemonSinglesPagination } from "@/components/pokemon-singles-filters";
import { getPokemonSingles } from "@/lib/data/pokemon-singles";
import { cardCatalogHref, pokemonSinglesPath, type CardFilters } from "@/lib/pokemon-singles";

const singlesDescription = "Cartas individuales (singles) de Pokémon TCG en Posada del Hechicero, Valdivia: busca por nombre, idioma y estado, y retira en tienda o pide envío a todo Chile.";

// Search and filter results are not separate pages for Google: they point to the catalog.
export function pokemonSinglesMetadata(filters: CardFilters) {
  const filtered = Boolean(filters.query || filters.language || filters.condition || filters.inStock || filters.onlineOnly || filters.min !== null || filters.max !== null || filters.sort !== "name");
  return {
    title: filters.page > 1 && !filtered ? `Singles Pokémon · página ${filters.page}` : "Singles Pokémon",
    description: singlesDescription,
    alternates: { canonical: filtered ? pokemonSinglesPath : cardCatalogHref(pokemonSinglesPath, filters) },
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}
export async function PokemonSinglesContent({ filters }: { filters: CardFilters }) {
  const catalog = await getPokemonSingles(filters);
  const filtered = !!(filters.query || filters.language || filters.condition || filters.inStock || filters.onlineOnly || filters.min !== null || filters.max !== null || filters.page > 1);
  return (
    <section className="pdh-container py-12 sm:py-16">
      <div className="pdh-heading-rule"><p className="pdh-kicker">Singles · Tienda WPN</p>
      <h1 className="pdh-display-xl mt-3">Pokémon</h1></div>
      <p className="mt-3 max-w-2xl text-muted-foreground">Explora las cartas individuales de Pokémon de la Posada del Hechicero y consulta directamente por las que te interesen.</p>
      <PokemonSinglesFilters path={pokemonSinglesPath} filters={filters} />
      {catalog.error ? <p role="alert" className="pdh-panel mt-7 p-6">No pudimos cargar las cartas. Inténtalo nuevamente en un momento.</p> : catalog.cards.length ? (
        <div className="pdh-catalog-grid mt-7">
          {catalog.cards.map(card => <ShelfCard key={card.id} item={singleShelfItem(card)} sizes="(min-width: 1024px) 23vw, (min-width: 640px) 31vw, 46vw" />)}
        </div>
      ) : <p className="pdh-panel mt-7 p-6 text-muted-foreground">{filtered ? "No encontramos cartas con esos filtros." : "Todavía no hay cartas publicadas en el catálogo. ¡Pronto habrá novedades!"}</p>}
      {!catalog.error && <PokemonSinglesPagination path={pokemonSinglesPath} filters={filters} hasMore={catalog.hasMore} />}
    </section>
  );
}
