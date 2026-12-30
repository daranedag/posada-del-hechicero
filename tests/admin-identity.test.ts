import assert from "node:assert/strict";
import { test } from "node:test";
import { authorizeIdentity } from "../lib/auth/identity";

const identity = { id: "neon-account", email: " Admin@Example.invalid ", emailVerified: true, name: " Administrador " };
const expected = { user_id: "historical-uuid", display_name: "Administrador" };
const allowed = "admin@example.invalid";

// Exercise the real authorization logic without connecting to Neon.
async function withQueries(rows: Record<string, unknown>[][], work: () => Promise<void>) {
  const global = globalThis as typeof globalThis & { pdhPool?: unknown };
  const original = global.pdhPool;
  const calls: { sql: string; params: unknown[] }[] = [];
  global.pdhPool = { connect: async () => ({
    query: async (sql: string, params: unknown[] = []) => {
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [] };
      calls.push({ sql, params });
      assert.ok(rows.length, "Unexpected extra database operation");
      return { rows: rows.shift() };
    }, release() {},
  }) };
  try { await work(); assert.equal(rows.length, 0); return calls; }
  finally { global.pdhPool = original; }
}

test("an unchanged administrator uses exactly one read and preserves the historical UUID", async () => {
  const [call] = await withQueries([[expected]], async () => {
    const admin = await authorizeIdentity(identity, allowed);
    assert.equal(admin?.id, expected.user_id);
    assert.deepEqual(admin?.profile, { name: "Administrador" });
  });
  assert.match(call.sql.trim(), /^SELECT/);
  assert.match(call.sql, /u\.email_verified IS TRUE/);
  assert.match(call.sql, /u\.neon_auth_user_id=\$3/);
  assert.match(call.sql, /a\.display_name=\$4/);
  assert.deepEqual(call.params, [allowed, JSON.stringify({ name: "Administrador" }), identity.id, "Administrador"]);
});

test("a missing or changed identity takes the guarded synchronization path", async () => {
  const calls = await withQueries([[], [expected]], async () => {
    assert.equal((await authorizeIdentity(identity, allowed))?.id, expected.user_id);
  });
  assert.equal(calls.length, 2);
  assert.match(calls[1].sql, /ON CONFLICT \(lower\(email\)\) DO UPDATE/);
  assert.match(calls[1].sql, /neon_auth_user_id IS NULL OR public\.pdh_users\.neon_auth_user_id=EXCLUDED\.neon_auth_user_id/);
});

test("a conflicting Neon account cannot acquire the historical administrator identity", async () => {
  await withQueries([[], []], async () => {
    assert.equal(await authorizeIdentity({ ...identity, id: "different-account" }, allowed), null);
  });
});

test("an unverified or no-longer-allowed email never uses the administrator fast path", async () => {
  for (const [user, emails] of [[{ ...identity, emailVerified: false }, allowed], [identity, undefined]] as const) {
    const [call] = await withQueries([[]], async () => {
      assert.equal(await authorizeIdentity(user, emails), null);
    });
    assert.match(call.sql.trim(), /^DELETE FROM public\.pdh_admins/);
    assert.deepEqual(call.params, [identity.id]);
  }
});
