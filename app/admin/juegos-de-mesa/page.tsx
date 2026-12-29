import Link from "next/link";
import { Search, Plus, ArrowLeft } from "lucide-react";
import { adminCatalogPageSize, catalogAdminHref, parseAdminCatalogFilters } from "@/lib/admin-catalog-filters";
import { z } from "zod";
import { AdminCatalogNav } from "@/components/admin-catalog-nav";
import { BoardGameDelete } from "@/components/board-game-delete";
import { BoardGameForm } from "@/components/board-game-form";
import { CatalogImport } from "@/components/catalog-import";
import { requireAdmin } from "@/lib/auth/admin";
import { boardGameAvailabilityLabels, productCatalogKeys, productCatalogs, stockAvailability } from "@/lib/board-games";
import { getProductCost } from "@/lib/data/product-costs";
import { getAdminBoardGame, getAdminBoardGames } from "@/lib/data/board-games";

export const metadata = { title: "Administrar catálogos" };
export const dynamic = "force-dynamic";

export default async function AdminBoardGamesPage({ searchParams }: {
  searchParams: Promise<{ catalogo?: string; editar?: string; estado?: string; cantidad?: string; q?: string; pagina?: string; nuevo?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const { catalogo, editar, estado, cantidad, nuevo } = params;
  const { query, page } = parseAdminCatalogFilters(params);
  const catalogKey = z.enum(productCatalogKeys).catch("juegos-de-mesa").parse(catalogo);
  const { title, item, items, href } = productCatalogs[catalogKey];
  const editing = !!editar || nuevo === "1";
  const id = z.string().uuid().safeParse(editar);
  const [catalog, selected, cost] = await Promise.all([
    editing ? null : getAdminBoardGames(catalogKey, query, page),
    id.success ? getAdminBoardGame(catalogKey, id.data) : null,
    id.success ? getProductCost(id.data) : null,
  ]);
  const game = selected?.game ?? undefined;
  const listHref = catalogAdminHref(catalogKey, query, catalog?.page ?? page);
  const lastPage = Math.max(1, Math.ceil((catalog?.total ?? 0) / adminCatalogPageSize));

  return (
    <section className="pdh-container py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-5xl">{title}</h1>
        <div className="flex flex-wrap gap-2"><Link href={href} className="pdh-button-secondary">Ver catálogo público</Link>{!editing && <Link href={catalogAdminHref(catalogKey, query, catalog?.page, "new")} className="pdh-button-primary"><Plus aria-hidden="true" className="size-4" /> Agregar {item}</Link>}</div>
      </div>
      <AdminCatalogNav current={catalogKey} />
      {estado === "guardado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Se guardó el {item}.</p>}
      {estado === "oculto" && <p role="status" className="mt-5 text-sm font-semibold text-link">Se guardó el {item}. No se muestra en la web, pero sí en la caja y el inventario.</p>}
      {estado === "trasladado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Producto trasladado al catálogo {title}.</p>}
      {estado === "importado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Se importaron {/^\d{1,3}$/.test(cantidad ?? "") ? cantidad : "los"} productos correctamente.</p>}
      {estado === "eliminado" && <p role="status" className="mt-5 text-sm font-semibold text-link">Se eliminó el {item} del catálogo.</p>}
      {!editing && catalog && <>
        <CatalogImport key={catalogKey} catalog={catalogKey} />
        <section className="pdh-panel mt-6 p-4 sm:p-6" aria-labelledby="catalog-list-title">
          <h2 id="catalog-list-title" className="text-2xl">Inventario</h2>
          <form method="get" action="/admin/juegos-de-mesa" className="mt-4 flex flex-wrap items-end gap-2">
            <input type="hidden" name="catalogo" value={catalogKey} />
            <label className="grid min-w-0 flex-1 basis-48 gap-1 text-sm font-semibold">Buscar por nombre
              <input type="search" name="q" defaultValue={query} maxLength={160} className="pdh-input" placeholder="Nombre del producto" />
            </label>
            <button type="submit" className="pdh-button-primary"><Search aria-hidden="true" className="size-4" /> Buscar</button>
            {query && <Link href={catalogAdminHref(catalogKey)} className="pdh-button-secondary">Limpiar</Link>}
          </form>
          {catalog.error ? <p role="alert" className="mt-4 text-sm text-destructive">No pudimos cargar los {items}.</p> : <>
            <p className="mt-4 text-sm text-muted-foreground">{catalog.total} {catalog.total === 1 ? item : items}{query ? ` para «${query}»` : ""}</p>
            {catalog.games.length ? <ul className="mt-3 divide-y divide-border border-y border-border">
              {catalog.games.map(product => <li key={product.id}>
                <Link href={catalogAdminHref(catalogKey, query, catalog.page, product.id)} prefetch={false}
                  className="grid min-h-14 gap-1 px-2 py-3 text-sm hover:bg-secondary sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                  <span className="break-words font-semibold text-foreground">{product.name}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {!product.published && <span className="rounded-md border border-border px-2 py-1 font-semibold">Oculto en la web</span>}
                    <span className="rounded-md bg-secondary px-2 py-1 font-semibold">{boardGameAvailabilityLabels[stockAvailability(product.availability, product.stock)]}</span>
                    <span className="tabular-nums">{product.stock === null ? "Stock sin informar" : `${product.stock} libres · ${product.reserved_stock} reservadas`}</span>
                  </span>
                </Link>
              </li>)}
            </ul> : <p className="mt-4 rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">{query ? "No encontramos coincidencias. Prueba otro nombre." : `Todavía no hay ${items} en el catálogo.`}</p>}
            {lastPage > 1 && <nav aria-label="Páginas del inventario" className="mt-4 flex flex-wrap items-center justify-between gap-2">
              {catalog.page > 1 ? <Link href={catalogAdminHref(catalogKey, query, catalog.page - 1)} className="pdh-button-secondary" prefetch={false}>Anterior</Link> : <span />}
              <span className="text-sm tabular-nums">Página {catalog.page} de {lastPage}</span>
              {catalog.page < lastPage ? <Link href={catalogAdminHref(catalogKey, query, catalog.page + 1)} className="pdh-button-secondary" prefetch={false}>Siguiente</Link> : <span />}
            </nav>}
          </>}
        </section>
      </>}
      {editing && <>
        <Link href={listHref} className="pdh-button-secondary mt-6"><ArrowLeft aria-hidden="true" className="size-4" /> Volver al inventario</Link>
        <section id="editor-juego" className="pdh-panel mt-4 scroll-mt-28 p-5 sm:p-7" aria-labelledby="board-game-editor-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="board-game-editor-title" className="text-3xl">{editar ? "Editar" : "Agregar"} {item}</h2>
            {editar && (
              <div className="flex flex-wrap items-center gap-2">
                <Link href={catalogAdminHref(catalogKey, query, page, "new")} className="pdh-button-secondary h-9">Agregar {item}</Link>
                {game && <BoardGameDelete key={`${catalogKey}:${game.id}`} game={game} catalog={catalogKey} />}
              </div>
            )}
          </div>
          {editar && !game ? <p role="alert" className="mt-4 text-sm text-destructive">
            {selected?.error ? `No pudimos cargar este ${item}.` : `Este ${item} ya no está en el catálogo.`}
          </p> : <BoardGameForm key={`${catalogKey}:${game?.id ?? "new"}`} game={game} cost={cost} catalog={catalogKey} />}
        </section>
      </>}
    </section>
  );
}
