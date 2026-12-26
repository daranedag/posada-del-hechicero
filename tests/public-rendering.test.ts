import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";
import nextConfig from "../next.config";
import { accountPollInterval, shouldRefreshAccount } from "../lib/mi-posada-refresh";
import { cacheableCardFilters, parseCardFilters } from "../lib/pokemon-singles";

test("only calendar month and singles filter requests bypass their default ISR page", async () => {
  const rewrites = await nextConfig.rewrites!();
  assert.ok(!Array.isArray(rewrites));
  const routes = rewrites.beforeFiles ?? [];
  assert.deepEqual(routes.filter(route => route.source === "/"), [
    { source: "/", destination: "/inicio-calendario", has: [{ type: "query", key: "mes" }] },
  ]);
  const singles = routes.filter(route => route.source === "/singles/pokemon");
  assert.equal(singles.length, 9);
  assert.deepEqual(singles.map(route => route.has?.[0].key), ["q", "idioma", "estado", "orden", "stock", "pagina", "online", "min", "max"]);
  assert.ok(singles.every(route => route.destination === "/singles/pokemon/filtrados" && route.has?.[0].type === "query"));
  assert.equal(routes.length, 10);
});

test("public API routes bypass middleware while auth callbacks and other APIs remain matched", () => {
  Object.assign(globalThis, { AsyncLocalStorage });
  const require = createRequire(process.cwd() + "/package.json");
  const { unstable_doesMiddlewareMatch } = require("next/experimental/testing/server") as typeof import("next/experimental/testing/server");
  // Read the actual static Next matcher without initializing the auth SDK or needing secrets.
  const source = readFileSync("proxy.ts", "utf8");
  const matcher = JSON.parse(source.match(/matcher: (\[.*\])/)![1]) as string[];
  for (const url of ["/api/mi-posada", "/api/mi-posada/jugador", "/api/tournaments/a-code/submit", "/api/cron/instagram", "/api/compras/cotizar", "/api/compras/confirmar", "/api/compras/webhook", "/api/cron/compras", "/magic"]) {
    assert.equal(unstable_doesMiddlewareMatch({ config: { matcher }, nextConfig, url }), false, url);
  }
  for (const url of ["/caja", "/caja/ingresar", "/api/auth/caja", "/api/auth/cliente", "/api/auth/callback", "/api/auth/get-session", "/api/admin/tournaments/id/export", "/admin/login", "/admin", "/api/mi-posada/future", "/api/tournaments/code/private", "/api/cron/instagram/future", "/api/compras/future", "/api/compras/webhook/future", "/api/cron/compras/future", "/api/new"]) {
    assert.equal(unstable_doesMiddlewareMatch({ config: { matcher }, nextConfig, url }), true, url);
  }
});

test("cache entries for public singles are bounded to common filter variants", () => {
  assert.equal(cacheableCardFilters(parseCardFilters({ pagina: "5", stock: "1", orden: "price-desc" })), true);
  for (const params of [{ q: "Pikachu" }, { idioma: "es" }, { estado: "NM" }, { pagina: "6" }]) {
    assert.equal(cacheableCardFilters(parseCardFilters(params)), false);
  }
});

test("automatic Mi Posada refresh deduplicates navigation and focus and never polls guests", () => {
  assert.equal(shouldRefreshAccount("mount", null, false, 0), true);
  assert.equal(shouldRefreshAccount("navigation", 0, false, 1), false);
  assert.equal(shouldRefreshAccount("navigation", 0, false, 10_000), true);
  assert.equal(shouldRefreshAccount("focus", 0, true, 59_999), false);
  assert.equal(shouldRefreshAccount("focus", 0, true, 60_000), true);
  assert.equal(shouldRefreshAccount("focus", 0, false, 60_000), false);
  assert.equal(shouldRefreshAccount("focus", 0, false, 120_000), true);
  assert.equal(shouldRefreshAccount("poll", 0, false, accountPollInterval * 2), false);
  assert.equal(shouldRefreshAccount("poll", 0, true, accountPollInterval - 1), false);
  assert.equal(shouldRefreshAccount("poll", 0, true, accountPollInterval), true);
});
