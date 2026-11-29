import Link from "next/link";
import { z } from "zod";
import { AdminNav } from "@/components/admin-nav";
import { BoardGameForm } from "@/components/board-game-form";
import { requireAdmin } from "@/lib/auth/admin";
import { boardGameAvailabilityLabels } from "@/lib/board-games";
import { getAdminBoardGame, getAdminBoardGames } from "@/lib/data/board-games";

export const metadata = { title: "Administrar juegos de mesa" };
export const dynamic = "force-dynamic";

export default async function AdminBoardGamesPage({ searchParams }: { searchParams: Promise<{ editar?: string; estado?: string }> }) {
  await requireAdmin();
  const { editar, estado } = await searchParams;
  const id = z.string().uuid().safeParse(editar);
  const [catalog, selected] = await Promise.all([
    getAdminBoardGames(),
    id.success ? getAdminBoardGame(id.data) : null,
  ]);
  const game = selected?.game ?? undefined;

  return (
    <section className="pdh-container py-10 sm:py-14">
      <AdminNav />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-5xl">Juegos de mesa</h1>
        <Link href="/juegos-de-mesa" className="pdh-button-secondary">Ver catálogo</Link>
      </div>
      {estado === "guardado" && <p role="status" className="mt-5 text-sm font-semibold text-teal">Juego guardado.</p>}
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="pdh-panel p-5 sm:p-7" aria-labelledby="catalog-list-title">
          <h2 id="catalog-list-title" className="text-3xl">Catálogo</h2>
          {catalog.error ? <p role="alert" className="mt-4 text-sm text-destructive">No pudimos cargar los juegos.</p>
            : catalog.games.length ? (
              <ul className="mt-4 divide-y divide-input">
                {catalog.games.map(item => (
                  <li key={item.id}>
                    <Link href={`/admin/juegos-de-mesa?editar=${item.id}#editor-juego`}
                      aria-current={game?.id === item.id ? "true" : undefined}
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 text-sm font-bold hover:text-primary">
                      {item.name}
                      <span className="font-medium text-muted-foreground">{boardGameAvailabilityLabels[item.availability]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 text-sm text-muted-foreground">Todavía no hay juegos en el catálogo.</p>}
        </section>
        <section id="editor-juego" className="pdh-panel scroll-mt-28 p-5 sm:p-7" aria-labelledby="board-game-editor-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="board-game-editor-title" className="text-3xl">{editar ? "Editar juego" : "Agregar juego"}</h2>
            {editar && <Link href="/admin/juegos-de-mesa#editor-juego" className="pdh-button-secondary h-9">Agregar juego</Link>}
          </div>
          {editar && !game ? <p role="alert" className="mt-4 text-sm text-destructive">
            {selected?.error ? "No pudimos cargar este juego." : "Este juego ya no está en el catálogo."}
          </p> : <BoardGameForm key={game?.id ?? "new"} game={game} />}
        </section>
      </div>
    </section>
  );
}
