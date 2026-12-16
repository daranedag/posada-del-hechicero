import Image from "@/components/site-image";
import { Layers } from "lucide-react";
import { InstagramMessageButton } from "@/components/instagram-message-button";
import { AddToConsultButton } from "@/components/consult-cart";
import { AddToCartButton } from "@/components/shop/cart";
import { canBuy } from "@/lib/shop";
import { FavoriteButton } from "@/components/mi-posada/favorite-button";
import { formatClp } from "@/lib/store-showcase";
import { PokemonSinglesFilters, PokemonSinglesPagination } from "@/components/pokemon-singles-filters";
import { getPokemonSingles } from "@/lib/data/pokemon-singles";
import { cardCatalogHref, cardConditions, cardLanguages, pokemonSinglesPath, type CardFilters, type PokemonSingle } from "@/lib/pokemon-singles";

const singlesDescription = "Cartas individuales (singles) de Pokémon TCG en Posada del Hechicero, Valdivia: busca por nombre, idioma y estado, y retira en tienda o pide envío a todo Chile.";

// Search and filter results are not separate pages for Google: they point to the catalog.
export function pokemonSinglesMetadata(filters: CardFilters) {
  const filtered = Boolean(filters.query || filters.language || filters.condition || filters.inStock || filters.sort !== "name");
  return {
    title: filters.page > 1 && !filtered ? `Singles Pokémon · página ${filters.page}` : "Singles Pokémon",
    description: singlesDescription,
    alternates: { canonical: filtered ? pokemonSinglesPath : cardCatalogHref(pokemonSinglesPath, filters) },
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}
const price = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" });

function PokemonCard({ card }: { card: PokemonSingle }) {
  const details = `${card.name} · ${card.set_name} · ${card.collector_number} · ${card.variant} · ${cardLanguages[card.language]} · ${card.condition}`;
  return (
    <article className="pdh-panel pdh-catalog-card">
      <div className="relative mx-auto w-full max-w-60 rounded-xl bg-secondary" style={{ aspectRatio: "5 / 7" }}>
        {card.image_url ? <Image src={card.image_url} alt={details} fill sizes="(max-width: 640px) 50vw, 240px" className="object-contain p-3" /> : (
          <div className="absolute inset-3 grid place-items-center rounded-xl border border-dashed border-border bg-secondary/50 text-muted-foreground"><div className="grid justify-items-center gap-2"><Layers className="size-9" aria-hidden="true" /><span className="text-xs">Sin imagen</span></div></div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 border-t border-border p-4 lg:p-6">
        <div>
          <p className="break-words text-xs font-bold text-muted-foreground">{card.set_name} · {card.collector_number}</p>
          <h3 className="mt-1 break-words text-lg">{card.name}</h3>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
          {[cardLanguages[card.language], card.condition, card.variant, card.rarity].filter(Boolean).map((label, index) => <span key={index} className="max-w-full break-words rounded-sm bg-secondary px-2 py-1" title={label === card.condition ? cardConditions[card.condition] : undefined}>{label}</span>)}
        </div>
        {card.description && <p className="break-words text-sm leading-6 text-muted-foreground">{card.description}</p>}
        <div className="mt-auto grid gap-3 pt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="pdh-product-price">{card.price_clp === null ? "Consultar precio" : price.format(card.price_clp)}</p>
            <span className={`text-xs font-bold ${card.stock > 0 ? "text-success" : "text-destructive"}`}>{card.stock > 0 ? `${card.stock} disponible${card.stock === 1 ? "" : "s"}` : "Agotada"}</span>
          </div>
          <InstagramMessageButton label="Consultar por Instagram" accessibleLabel={`Consultar por ${details} en Instagram`} message={`Hola, quisiera consultar por la carta Pokémon ${details}. ¿Me pueden contar sobre su disponibilidad?`} />
          {canBuy(card.price_clp, card.stock) && <AddToCartButton item={{ type: "pokemon-single", id: card.id }} stock={card.stock} className="w-full px-2 text-xs sm:text-sm" />}
          <AddToConsultButton className="w-full px-2 text-xs sm:text-sm" item={{ type: "pokemon-single", id: card.id, name: details, kind: "Singles Pokémon", price: formatClp(card.price_clp) }} />
          <FavoriteButton item={{ type: "pokemon-single", id: card.id }} name={details} className="w-full px-2 text-xs sm:text-sm" />
        </div>
      </div>
    </article>
  );
}

export async function PokemonSinglesContent({ filters }: { filters: CardFilters }) {
  const catalog = await getPokemonSingles(filters);
  const filtered = !!(filters.query || filters.language || filters.condition || filters.inStock || filters.page > 1);
  return (
    <section className="pdh-container py-12 sm:py-16">
      <div className="pdh-heading-rule"><p className="pdh-kicker">Singles · Tienda WPN</p>
      <h1 className="pdh-display-xl mt-3">Pokémon</h1></div>
      <p className="mt-3 max-w-2xl text-muted-foreground">Explora las cartas individuales de Pokémon de la Posada del Hechicero y consulta directamente por las que te interesen.</p>
      <PokemonSinglesFilters path={pokemonSinglesPath} filters={filters} />
      {catalog.error ? <p role="alert" className="pdh-panel mt-7 p-6">No pudimos cargar las cartas. Inténtalo nuevamente en un momento.</p> : catalog.cards.length ? (
        <div className="pdh-catalog-grid mt-7">
          {catalog.cards.map(card => <PokemonCard key={card.id} card={card} />)}
        </div>
      ) : <p className="pdh-panel mt-7 p-6 text-muted-foreground">{filtered ? "No encontramos cartas con esos filtros." : "Todavía no hay cartas publicadas en el catálogo. ¡Pronto habrá novedades!"}</p>}
      {!catalog.error && <PokemonSinglesPagination path={pokemonSinglesPath} filters={filters} hasMore={catalog.hasMore} />}
    </section>
  );
}
