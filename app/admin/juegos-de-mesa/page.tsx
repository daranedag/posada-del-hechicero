import Link from "next/link";
import { z } from "zod";
import { AdminNav } from "@/components/admin-nav";
import { AdminCatalogNav } from "@/components/admin-catalog-nav";
import { BoardGameDelete } from "@/components/board-game-delete";
import { BoardGameForm } from "@/components/board-game-form";
import { CatalogImport } from "@/components/catalog-import";
import { requireAdmin } from "@/lib/auth/admin";
import { adminCatalogHref, boardGameAvailabilityLabels, productCatalogKeys, productCatalogs, stockAvailability } from "@/lib/board-games";
import { getAdminBoardGame, getAdminBoardGames } from "@/lib/data/board-games";

export const metadata = { title: "Administrar catálogos" };
export const dynamic = "force-dynamic";

export default async function AdminBoardGamesPage({ searchParams }: {
  searchParams: Promise<{ catalogo?: string; editar?: string; estado?: string; cantidad?: string }>;
}) {
  await requireAdmin();
  const { catalogo, editar, estado, cantidad } = await searchParams;
  const catalogKey = z.enum(productCatalogKeys).catch("juegos-de-mesa").parse(catalogo);
  const { title, item, items, href } = productCatalogs[catalogKey];
  const catalogHref = adminCatalogHref(catalogKey);
  const id = z.string().uuid().safeParse(editar);
  const [catalog, selected] = await Promise.all([
    getAdminBoardGames(catalogKey),
    id.success ? getAdminBoardGame(catalogKey, id.data) : null,
  ]);
  const game = selected?.game ?? undefined;

  return (
    <section className="pdh-container py-10 sm:py-14">
      <AdminNav />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-5xl">{title}</h1>
        <Link href={href} className="pdh-button-secondary">Ver catálogo</Link>
      </div>
      <AdminCatalogNav current={catalogKey} />
      {estado === "guardado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Se guardó el {item}.</p>}
      {estado === "trasladado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Producto trasladado al catálogo {title}.</p>}
      {estado === "importado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Se importaron {/^\d{1,3}$/.test(cantidad ?? "") ? cantidad : "los"} productos correctamente.</p>}
      {estado === "eliminado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Se eliminó el {item} del catálogo.</p>}
      <CatalogImport key={catalogKey} catalog={catalogKey} />
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="pdh-panel p-5 sm:p-7" aria-labelledby="catalog-list-title">
          <h2 id="catalog-list-title" className="text-3xl">Catálogo</h2>
          {catalog.error ? <p role="alert" className="mt-4 text-sm text-destructive">No pudimos cargar los {items}.</p>
            : catalog.games.length ? (
              <ul className="mt-4 divide-y divide-input">
                {catalog.games.map(item => (
                  <li key={item.id}>
                    <Link href={`${catalogHref}&editar=${item.id}#editor-juego`}
                      aria-current={game?.id === item.id ? "true" : undefined}
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 text-sm font-bold hover:text-link">
                      {item.name}
                      <span className="font-medium text-muted-foreground">{boardGameAvailabilityLabels[stockAvailability(item.availability, item.stock)]} · {item.stock === null ? "Stock sin informar" : `${item.stock} libres · ${item.reserved_stock} reservadas`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 text-sm text-muted-foreground">Todavía no hay {items} en el catálogo.</p>}
        </section>
        <section id="editor-juego" className="pdh-panel scroll-mt-28 p-5 sm:p-7" aria-labelledby="board-game-editor-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="board-game-editor-title" className="text-3xl">{editar ? "Editar" : "Agregar"} {item}</h2>
            {editar && (
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`${catalogHref}#editor-juego`} className="pdh-button-secondary h-9">Agregar {item}</Link>
                {game && <BoardGameDelete key={`${catalogKey}:${game.id}`} game={game} catalog={catalogKey} />}
              </div>
            )}
          </div>
          {editar && !game ? <p role="alert" className="mt-4 text-sm text-destructive">
            {selected?.error ? `No pudimos cargar este ${item}.` : `Este ${item} ya no está en el catálogo.`}
          </p> : <BoardGameForm key={`${catalogKey}:${game?.id ?? "new"}`} game={game} catalog={catalogKey} />}
        </section>
      </div>
    </section>
  );
}
