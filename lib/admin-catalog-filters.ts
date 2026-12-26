import { adminCatalogHref, type ProductCatalogKey } from "./board-games";

export const adminCatalogPageSize = 12;

export function parseAdminCatalogFilters(params: { q?: unknown; pagina?: unknown }) {
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const page = typeof params.pagina === "string" && /^\d{1,6}$/.test(params.pagina) ? Math.max(1, Number(params.pagina)) : 1;
  return { query, page };
}

export function catalogAdminHref(catalog: ProductCatalogKey, query = "", page = 1, editor?: string) {
  const params = new URLSearchParams(adminCatalogHref(catalog).split("?")[1]);
  if (query) params.set("q", query);
  if (page > 1) params.set("pagina", String(page));
  if (editor === "new") params.set("nuevo", "1");
  else if (editor) params.set("editar", editor);
  return `/admin/juegos-de-mesa?${params}`;
}
