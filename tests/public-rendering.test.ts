import assert from "node:assert/strict";
import test from "node:test";
import nextConfig from "../next.config";

test("only calendar month and singles filter requests bypass their default ISR page", async () => {
  const rewrites = await nextConfig.rewrites!();
  assert.ok(!Array.isArray(rewrites));
  const routes = rewrites.beforeFiles ?? [];
  assert.deepEqual(routes.filter(route => route.source === "/"), [
    { source: "/", destination: "/inicio-calendario", has: [{ type: "query", key: "mes" }] },
  ]);
  const singles = routes.filter(route => route.source === "/singles/pokemon");
  assert.equal(singles.length, 6);
  assert.deepEqual(singles.map(route => route.has?.[0].key), ["q", "idioma", "estado", "orden", "stock", "pagina"]);
  assert.ok(singles.every(route => route.destination === "/singles/pokemon/filtrados" && route.has?.[0].type === "query"));
  assert.equal(routes.length, 7);
});
