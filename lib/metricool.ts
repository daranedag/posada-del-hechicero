// Track only production deployments, even when preview changes are merged into main.
export function isMetricoolEnabled(environment: string | undefined): boolean {
  return environment === "production";
}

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
