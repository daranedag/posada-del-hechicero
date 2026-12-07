import assert from "node:assert/strict";
import { test } from "node:test";
import { adminTournamentsHref, parseTournamentFilter, parseTournamentPage, tournamentFilters, tournamentStatusLabels } from "../lib/admin-tournament-filters";

test("los filtros del administrador contienen los cinco estados solicitados", () => {
  assert.deepEqual(tournamentFilters.map(filter => filter.label), ["Todos", "Abierto", "Bloqueado", "Finalizado", "Cancelado"]);
  assert.equal(parseTournamentFilter(undefined), "open");
  assert.equal(parseTournamentFilter("completed"), "completed");
  assert.equal(parseTournamentFilter(["cancelled"]), "open");
  assert.equal(parseTournamentFilter("invalid"), "open");
  assert.equal(tournamentStatusLabels.completed, "Finalizado");
  assert.equal(tournamentStatusLabels.draft, "Borrador");
});

test("la navegación mantiene el filtro y valida la paginación", () => {
  assert.equal(adminTournamentsHref("completed", 2), "/admin?torneos=completed&pagina=2#torneos");
  assert.equal(adminTournamentsHref("all"), "/admin?torneos=all#torneos");
  assert.equal(parseTournamentPage("2"), 2);
  for (const value of [undefined, "0", "-1", "1.5", "1e6", ["1"], "1000000"]) assert.equal(parseTournamentPage(value), 1);
});
