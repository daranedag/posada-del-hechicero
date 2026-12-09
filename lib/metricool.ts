export function shouldTrackMetricoolPath(pathname: string | null): boolean {
  if (!pathname) return false;

  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    return false;
  }

  // Private account/admin pages and guest deck-edit links are not analytics URLs.
  return !/^\/(?:admin|mi-posada|api|carro|compras)(?:\/|$)/i.test(pathname)
    && !/^\/torneos\/[^/]+\/(?:editar|mi-lista)(?:\/|$)/i.test(pathname);
}
