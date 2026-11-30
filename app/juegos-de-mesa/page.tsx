import { BoardGameCatalog } from "@/components/board-game-catalog";
import { getBoardGames } from "@/lib/data/board-games";

export const metadata = {
  title: "Juegos de mesa",
  description: "Explora los juegos de mesa de La Posada del Hechicero en Valdivia y consulta por Instagram.",
};
export const dynamic = "force-dynamic";

export default async function BoardGamesPage() {
  const { games, error } = await getBoardGames();

  return (
    <section className="pdh-container py-12 sm:py-16">
      <h1 id="inicio-catalogo" tabIndex={-1} className="text-5xl sm:text-6xl">Juegos de mesa</h1>
      {error ? (
        <p role="alert" className="pdh-panel mt-7 p-6">No pudimos cargar el catálogo. Inténtalo nuevamente en un momento.</p>
      ) : games.length ? (
        <BoardGameCatalog games={games} />
      ) : (
        <p className="pdh-panel mt-7 p-6 text-muted-foreground">Todavía no hay juegos publicados en el catálogo.</p>
      )}
    </section>
  );
}
