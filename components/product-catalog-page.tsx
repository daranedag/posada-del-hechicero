import { BoardGameCatalog } from "@/components/board-game-catalog";
import { productCatalogs, type ProductCatalogKey } from "@/lib/board-games";
import { getBoardGames } from "@/lib/data/board-games";

export async function ProductCatalogPage({ catalog }: { catalog: ProductCatalogKey }) {
  const { title, items } = productCatalogs[catalog];
  const { games, error } = await getBoardGames(catalog);

  return (
    <section className="pdh-container py-12 sm:py-16">
      <div className="pdh-heading-rule">
        <p className="pdh-kicker">Catálogo · Tienda WPN</p>
        <h1 id="inicio-catalogo" tabIndex={-1} className="pdh-display-xl mt-3">{title}</h1>
      </div>
      {error ? (
        <p role="alert" className="pdh-panel mt-7 p-6">No pudimos cargar el catálogo. Inténtalo nuevamente en un momento.</p>
      ) : games.length ? (
        <BoardGameCatalog key={catalog} games={games} catalog={catalog} />
      ) : (
        <p className="pdh-panel mt-7 p-6 text-muted-foreground">Todavía no hay {items} publicados en el catálogo.</p>
      )}
    </section>
  );
}
