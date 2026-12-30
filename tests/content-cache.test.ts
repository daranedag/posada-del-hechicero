import assert from "node:assert/strict";
import { test } from "node:test";
import { publicContentTtl } from "../lib/data/public-cache";
import { readHomeContent } from "../lib/data/site-content";

test("stable public content has the agreed cache durations independent of stock", () => {
  assert.deepEqual(publicContentTtl, { appearance: 3600, home: 3600, calendar: 1800, sitemap: 21600 });
});

test("home content is one coherent query under the reader role", async () => {
  const state = globalThis as typeof globalThis & { pdhPool?: unknown };
  const before = state.pdhPool;
  const queries: string[] = [];
  state.pdhPool = { connect: async () => ({ query: async (sql: string) => { queries.push(sql); return { rows: [{ sections: [], items: [], media: [] }] }; }, release() {} }) };
  try {
    assert.deepEqual(await readHomeContent(), { sections: [], items: [], media: [] });
    assert.equal(queries.length, 4);
    assert.deepEqual(queries.slice(0, 2), ["BEGIN", "SET LOCAL ROLE pdh_reader"]);
    assert.match(queries[2], /pdh_site_sections/);
    assert.match(queries[2], /pdh_site_items/);
    assert.match(queries[2], /pdh_site_media/);
    assert.equal(queries[3], "COMMIT");
  } finally { state.pdhPool = before; }
});
