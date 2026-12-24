import { BoardGameCatalog } from "@/components/board-game-catalog";
import { productCatalogs, type ProductCatalogKey } from "@/lib/board-games";
import { getBoardGames } from "@/lib/data/board-games";
import { productHref } from "@/lib/store-showcase";
import Link from "next/link";

// Texto de presentación de cada catálogo: ayuda a que Google entienda qué se vende y dónde.
const catalogIntros: Partial<Record<ProductCatalogKey, string>> = {
  "juegos-de-mesa":
    "En Posada del Hechicero encuentras juegos de mesa en Valdivia para todas las edades y gustos: juegos familiares para jugar en casa, party games para juntarse con amigos y juegos de estrategia para quienes buscan un desafío más profundo. Si no sabes cuál elegir, te recomendamos uno según cuántos van a jugar y qué les gusta. Además de vender juegos, tenemos mesas en la tienda para jugarlos, así que puedes venir a probar y conocer a otros jugadores. Puedes retirar tu compra en Aníbal Pinto 1843, Local 3, o pedirla con envío a todo Chile por Starken o Chilexpress. Atendemos de lunes a viernes de 14:30 a 22:00 y los sábados de 12:00 a 20:00.",
  magic:
    "Posada del Hechicero es una tienda WPN de Magic: The Gathering en Valdivia. Tenemos sobres de juego y de coleccionista, cajas, mazos de Commander, preventas de cada nueva colección y productos especiales como las colecciones de Marvel, Spider-Man y Tortugas Ninja. Todas las semanas jugamos torneos en la tienda: Standard Showdown los martes, Pauper los miércoles y Friday Night Magic los viernes, además de presentaciones, torneos especiales y Regional Qualifiers. Si estás empezando, te ayudamos a armar tu primer mazo. Retira tu compra en Aníbal Pinto 1843, Local 3, Valdivia, o pídela con envío a todo Chile. Atendemos de lunes a viernes de 14:30 a 22:00 y los sábados de 12:00 a 20:00.",
  pokemon:
    "En Posada del Hechicero encuentras productos de Pokémon TCG en Valdivia: sobres, cajas, colecciones especiales y mazos para empezar a jugar. Es un buen lugar para comprar tus primeras cartas o completar tu colección, y también para jugar: la tienda tiene mesas donde puedes encontrar a otros entrenadores de la región. Si tienes dudas sobre qué producto conviene para un regalo o para empezar, te orientamos en la tienda. Retira tu compra en Aníbal Pinto 1843, Local 3, Valdivia, o pídela con envío a todo Chile por Starken o Chilexpress. Atendemos de lunes a viernes de 14:30 a 22:00 y los sábados de 12:00 a 20:00.",
  accesorios:
    "Protege y transporta tus cartas con los accesorios para TCG de Posada del Hechicero en Valdivia. Tenemos protectores (sleeves) de distintos tamaños para Magic, Pokémon y otros juegos de cartas, carpetas para guardar tu colección, deck boxes para llevar tus mazos a los torneos y dados para marcar vidas y contadores. Todos sirven tanto para jugar en casa como para competir en los torneos semanales de la tienda. Si no sabes qué tamaño de protector necesita tu juego, pregúntanos y te ayudamos. Retira en Aníbal Pinto 1843, Local 3, Valdivia, o pide envío a todo Chile. Atendemos de lunes a viernes de 14:30 a 22:00 y los sábados de 12:00 a 20:00.",
};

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
        {catalogIntros[catalog] && <p className="mt-10 max-w-3xl text-base leading-7 text-muted-foreground">{catalogIntros[catalog]}</p>}
      {!error && games.length > 0 && <CatalogIndex games={games} items={items} />}
    </section>
  );
}

/**
 * A–Z index rendered on the server. The visible grid loads in batches in the browser, so
 * without this list search engines only reach the first products of each catalog.
 */
function CatalogIndex({ games, items }: { games: { id: string; name: string }[]; items: string }) {
  const sorted = [...games].sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
  return (
    <details className="pdh-panel mt-10 p-5 sm:p-6">
      <summary className="cursor-pointer font-semibold">Índice de {items} de la A a la Z ({sorted.length})</summary>
      <ul className="mt-4 columns-1 gap-6 text-sm sm:columns-2 lg:columns-3">
        {sorted.map(game => (
          <li key={game.id} className="break-inside-avoid py-1">
            <Link href={productHref(game)} prefetch={false} className="text-muted-foreground hover:text-link hover:underline">{game.name}</Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
