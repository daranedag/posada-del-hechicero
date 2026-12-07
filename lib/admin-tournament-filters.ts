import type { Tournament } from "./types";

export const tournamentFilters = [
  { value: "all", label: "Todos" },
  { value: "open", label: "Abierto" },
  { value: "locked", label: "Bloqueado" },
  { value: "completed", label: "Finalizado" },
  { value: "cancelled", label: "Cancelado" },
] as const;

export type TournamentFilter = typeof tournamentFilters[number]["value"];
export const tournamentStatusLabels: Record<Tournament["status"], string> = {
  draft: "Borrador", open: "Abierto", locked: "Bloqueado", completed: "Finalizado", cancelled: "Cancelado",
};
export const tournamentPageSize = 50;

export function parseTournamentFilter(value: unknown): TournamentFilter {
  return tournamentFilters.find(filter => filter.value === value)?.value ?? "open";
}

export function parseTournamentPage(value: unknown): number {
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return 1;
  return Math.max(1, Number(value));
}

export function adminTournamentsHref(filter: TournamentFilter, page = 1): string {
  const query = new URLSearchParams({ torneos: filter });
  if (page > 1) query.set("pagina", String(page));
  return `/admin?${query}#torneos`;
}
