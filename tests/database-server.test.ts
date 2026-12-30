import assert from "node:assert/strict";
import { test } from "node:test";
import { queryDatabase, withDatabaseTransaction } from "../lib/db/server";

async function mockDatabase<T>(work: () => Promise<T>, fail?: (sql: string) => Error | undefined) {
  const state = globalThis as typeof globalThis & { pdhPool?: unknown };
  const previous = state.pdhPool;
  const sql: string[] = [];
  const releases: (Error | undefined)[] = [];
  const query = async (statement: string) => {
    sql.push(statement);
    const error = fail?.(statement); if (error) throw error;
    return { rows: [{ value: 1 }] };
  };
  let connections = 0;
  state.pdhPool = { query, connect: async () => { connections++; return { query, release: (error?: Error) => releases.push(error) }; } };
  try { await work(); return { sql, releases, connections }; }
  finally { state.pdhPool = previous; }
}

test("a standalone admin statement uses one pool query, not BEGIN and COMMIT", async () => {
  const result = await mockDatabase(async () => queryDatabase("admin", "SELECT 1"));
  assert.deepEqual(result.sql, ["SELECT 1"]);
  assert.equal(result.connections, 0);
});

test("a public statement always uses a transaction-local reader role", async () => {
  const result = await mockDatabase(async () => queryDatabase("public", "SELECT 1"));
  assert.deepEqual(result.sql, ["BEGIN", "SET LOCAL ROLE pdh_reader", "SELECT 1", "COMMIT"]);
  assert.equal(result.connections, 1);
  assert.deepEqual(result.releases, [undefined]);
});

test("multi-statement admin operations still share one explicit transaction", async () => {
  const result = await mockDatabase(async () => withDatabaseTransaction("admin", async client => {
    await client.query("SELECT ... FOR UPDATE"); await client.query("UPDATE ...");
  }));
  assert.deepEqual(result.sql, ["BEGIN", "SELECT ... FOR UPDATE", "UPDATE ...", "COMMIT"]);
  assert.equal(result.connections, 1);
});

test("public errors roll back, and a subsequent admin read never inherits pdh_reader", async () => {
  const result = await mockDatabase(async () => {
    await assert.rejects(queryDatabase("public", "DENIED"), /permission denied/);
    await queryDatabase("admin", "SELECT 1");
  }, sql => sql === "DENIED" ? new Error("permission denied") : undefined);
  assert.deepEqual(result.sql, ["BEGIN", "SET LOCAL ROLE pdh_reader", "DENIED", "ROLLBACK", "SELECT 1"]);
  assert.deepEqual(result.releases, [undefined]);
});

test("a failed rollback discards the pooled client and preserves the original error", async () => {
  const result = await mockDatabase(async () => {
    await assert.rejects(queryDatabase("public", "FAIL"), /original failure/);
  }, sql => sql === "FAIL" ? new Error("original failure") : sql === "ROLLBACK" ? new Error("connection lost") : undefined);
  assert.equal(result.releases[0]?.message, "connection lost");
});
