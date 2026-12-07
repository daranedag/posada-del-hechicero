import test from "node:test";
import assert from "node:assert/strict";
import {
  cronAuthorized, decryptInstagramToken, encryptInstagramToken, fetchInstagramPosts,
  hasInstagramEncryptionKey, instagramErrorMessage, instagramRenewalDue, instagramSyncDue,
  renewInstagramToken, verifyInstagramAccount, type InstagramTransport,
} from "../lib/instagram-integration.ts";

const key = "a".repeat(64);
const token = "test-token-not-a-secret";
const username = "posada.delhechicero";
const day = 86_400_000;
const now = Date.parse("2026-12-07T12:00:00Z");
const ago = (days: number) => new Date(now - days * day).toISOString();

test("token encryption uses random authenticated IVs and rejects wrong keys or altered ciphertext", () => {
  const a = encryptInstagramToken(token, key);
  const b = encryptInstagramToken(token, key);
  assert.notEqual(a, b);
  assert.ok(!a.includes(token));
  assert.equal(decryptInstagramToken(a, key), token);
  assert.throws(() => decryptInstagramToken(a, "b".repeat(64)), { code: "encryption" });
  assert.throws(() => decryptInstagramToken(a.slice(0, -2) + (a.endsWith("00") ? "01" : "00"), key), { code: "encryption" });
  assert.equal(hasInstagramEncryptionKey("short"), false);
  assert.throws(() => encryptInstagramToken(token, "short"), { code: "encryption" });
});

test("cron authentication fails closed if the secret is absent, empty, or invalid", () => {
  assert.equal(cronAuthorized("Bearer test", undefined), false);
  assert.equal(cronAuthorized("Bearer undefined", undefined), false);
  assert.equal(cronAuthorized("Bearer test", ""), false);
  assert.equal(cronAuthorized("Bearer fail", "test"), false);
  assert.equal(cronAuthorized(null, "test"), false);
  assert.equal(cronAuthorized("Bearer test", "test"), true);
});

test("public synchronization throttles to 15 minutes, including failed attempts", () => {
  assert.equal(instagramSyncDue(null, now), true);
  assert.equal(instagramSyncDue(new Date(now - 899_999).toISOString(), now), false);
  assert.equal(instagramSyncDue(new Date(now - 900_000).toISOString(), now), true);
});

test("daily job renews after 30 days, retries after one day, never refreshes a known expired token", () => {
  const fresh = { savedAt: ago(0.5), renewedAt: null, attemptedAt: null, expiresAt: null };
  assert.equal(instagramRenewalDue(fresh, now), false);
  assert.equal(instagramRenewalDue({ ...fresh, savedAt: ago(1) }, now), true);
  assert.equal(instagramRenewalDue({ ...fresh, savedAt: ago(40), renewedAt: ago(29) }, now), false);
  assert.equal(instagramRenewalDue({ ...fresh, savedAt: ago(40), renewedAt: ago(30) }, now), true);
  assert.equal(instagramRenewalDue({ ...fresh, savedAt: ago(40), renewedAt: ago(30), attemptedAt: ago(0.5) }, now), false);
  assert.equal(instagramRenewalDue({ ...fresh, savedAt: ago(40), expiresAt: ago(1) }, now), false);
  assert.equal(instagramRenewalDue({ ...fresh, savedAt: ago(40), renewedAt: ago(10), expiresAt: ago(-10) }, now), true);
});

const post = (id: string, date: string, account = username) => ({
  id, timestamp: date, username: account, media_type: "IMAGE", caption: id,
  media_url: "https://sample.cdninstagram.com/sample.jpg", permalink: `https://www.instagram.com/p/${id}/`,
});
const api = (body: unknown, status = 200): InstagramTransport => async () => ({ status, body });

test("media request asks exactly for three posts and orders only trusted account posts", async () => {
  const posts = await fetchInstagramPosts(token, async (url, auth) => {
    assert.equal(url.origin, "https://graph.instagram.com");
    assert.equal(url.pathname, "/v25.0/me/media");
    assert.equal(url.searchParams.get("limit"), "3");
    assert.equal(url.searchParams.has("access_token"), false);
    assert.equal(auth, token);
    return { status: 200, body: { data: [post("a", "2026-12-01"), post("b", "2026-12-07"), post("c", "2026-12-03")] } };
  });
  assert.deepEqual(posts.map(p => p.id), ["b", "c", "a"]);
});

test("failed, empty, wrong-account or partially invalid responses are not a replacement snapshot", async () => {
  await assert.rejects(fetchInstagramPosts(token, api({ data: [] })), { code: "empty" });
  await assert.rejects(fetchInstagramPosts(token, api({ data: [post("a", "2026-12-01"), post("b", "2026-12-02", "other")] })), { code: "account" });
  await assert.rejects(fetchInstagramPosts(token, api({ data: [post("a", "2026-12-01"), post("b", "invalid")] })), { code: "response" });
  await assert.rejects(fetchInstagramPosts(token, api({ error: { code: 190, message: token } }, 400)), (error: unknown) => {
    assert.equal((error as { code: string }).code, "authentication");
    assert.ok(!String(error).includes(token));
    return true;
  });
  await assert.rejects(fetchInstagramPosts(token, api({}, 429)), { code: "rate_limit" });
  assert.equal(instagramErrorMessage("constructor"), null);
});

test("account verification prevents credentials from connecting another account", async () => {
  await verifyInstagramAccount(token, api({ username }));
  await assert.rejects(verifyInstagramAccount(token, api({ username: "other" })), { code: "account" });
});

test("renewal reads the actual returned expiry and rejects malformed credentials", async () => {
  const result = await renewInstagramToken(token, async (url) => {
    assert.equal(url.pathname, "/refresh_access_token");
    assert.equal(url.searchParams.get("grant_type"), "ig_refresh_token");
    assert.equal(url.searchParams.get("access_token"), token);
    return { status: 200, body: { access_token: "renewed-token", expires_in: 5183944 } };
  });
  assert.deepEqual(result, { token: "renewed-token", expiresIn: 5183944 });
  await assert.rejects(renewInstagramToken(token, api({ access_token: "new", expires_in: 0 })), { code: "response" });
});
