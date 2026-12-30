import "server-only";
import { after } from "next/server";
import { randomUUID } from "node:crypto";
import { cache } from "react";
import { unstable_cache, revalidateTag } from "next/cache";
import { publicCacheKey, publicCacheTags } from "@/lib/data/public-cache";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import type { PoolClient } from "pg";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import type { InstagramPost } from "@/lib/instagram-posts";
import {
  decryptInstagramToken, encryptInstagramToken, fetchInstagramPosts,
  hasInstagramEncryptionKey, InstagramError, instagramRenewalDue,
  instagramSyncDue, instagramSyncInterval, renewInstagramToken, verifyInstagramAccount,
  type InstagramErrorCode,
} from "@/lib/instagram-integration";

type Feed = {
  posts: InstagramPost[];
  last_attempt_at: string | null;
  last_success_at: string | null;
};
type Integration = {
  token_ciphertext: string | null;
  token_saved_at: string | null;
  last_renewal_at: string | null;
  last_renewal_attempt_at: string | null;
  expires_at: string | null;
  sync_error: string | null;
  renewal_error: string | null;
};
type SyncResult = { outcome: "updated" | "skipped" | "failed"; error: InstagramErrorCode | null; posts: InstagramPost[] };
const feedSql = "SELECT posts,last_attempt_at,last_success_at FROM public.pdh_instagram_feed WHERE singleton";
const emptyFeed: Feed = { posts: [], last_attempt_at: null, last_success_at: null };

function report(stage: "sync" | "renew" | "replace" | "read", error: unknown): InstagramErrorCode {
  const code = error instanceof InstagramError ? error.code : "database";
  // Never log an upstream message, URL, token, response body, DB query or exception.
  console.warn("[instagram]", { stage, code });
  return code;
}

function getToken(state: Integration) {
  // A managed credential takes precedence even if decryption fails. Never
  // silently fall back to an obsolete environment token in that case.
  if (state.token_ciphertext) return decryptInstagramToken(state.token_ciphertext);
  const token = process.env.IG_TOKEN?.trim();
  if (!token) throw new InstagramError("missing_token");
  return token;
}

// Atomically acquire a short, cross-instance lease; the query commits before
// any network request. The UUID fences a worker that finishes after expiry.
export const claimInstagramSql = `UPDATE public.pdh_instagram_integration i
  SET sync_lease_id=$1, sync_lease_until=now()+interval '90 seconds'
  FROM public.pdh_instagram_feed f WHERE i.singleton AND f.singleton
    AND (i.sync_lease_until IS NULL OR i.sync_lease_until <= now())
    AND ($2::boolean OR f.last_attempt_at IS NULL OR f.last_attempt_at <= now()-interval '15 minutes')
  RETURNING i.token_ciphertext,i.token_saved_at,i.last_renewal_at,i.last_renewal_attempt_at,i.expires_at,i.sync_error,i.renewal_error,
    f.posts,f.last_attempt_at,f.last_success_at`;
async function claim(force: boolean) {
  const id = randomUUID();
  const { rows } = await queryDatabase("admin", claimInstagramSql, [id, force]);
  return rows[0] ? { id, state: rows[0] as Integration & Feed } : null;
}

async function saveFeed(client: PoolClient, posts: InstagramPost[]) {
  await client.query("UPDATE public.pdh_instagram_feed SET posts=$1::jsonb,last_success_at=now(),last_attempt_at=now() WHERE singleton", [JSON.stringify(posts)]);
}

async function readFeed(): Promise<Feed> {
  const result = await queryDatabase("public", feedSql);
  return (result.rows[0] as Feed | undefined) ?? emptyFeed;
}
const cachedFeed = cache(unstable_cache(readFeed, publicCacheKey("instagram-feed-v1"), {
  tags: [publicCacheTags.instagram], revalidate: instagramSyncInterval / 1000,
}));

async function finishLease(id: string, work: (client: PoolClient) => Promise<void>) {
  return withDatabaseTransaction("admin", async client => {
    const { rows } = await client.query("SELECT singleton FROM public.pdh_instagram_integration WHERE singleton AND sync_lease_id=$1 AND sync_lease_until>now() FOR UPDATE", [id]);
    if (!rows.length) return false;
    await work(client);
    await client.query("UPDATE public.pdh_instagram_integration SET sync_lease_id=NULL,sync_lease_until=NULL WHERE singleton AND sync_lease_id=$1", [id]);
    return true;
  });
}

function invalidateFeed() {
  try { revalidateTag(publicCacheTags.instagram, { expire: 0 }); }
  catch { /* Rendering/build contexts can prohibit invalidation; TTL still bounds the snapshot. */ }
}

export async function syncInstagram(options: { force?: boolean; renew?: boolean } = {}): Promise<SyncResult> {
  const lease = await claim(!!(options.force || options.renew));
  if (!lease) return { outcome: "skipped", error: null, posts: [] };
  const { id, state } = lease;
  let renewalError: InstagramErrorCode | null = null;
  let posts: InstagramPost[] | null = null;
  let syncError: InstagramErrorCode | null = null;
  try {
    let token = getToken(state);
    if (options.renew && (state.token_ciphertext || process.env.VERCEL_ENV === "production") && instagramRenewalDue({
      savedAt: state.token_saved_at, renewedAt: state.last_renewal_at,
      attemptedAt: state.last_renewal_attempt_at, expiresAt: state.expires_at,
    })) {
      const attempt = await queryDatabase("admin", "UPDATE public.pdh_instagram_integration SET last_renewal_attempt_at=now() WHERE singleton AND sync_lease_id=$1 AND sync_lease_until>now() RETURNING singleton", [id]);
      if (!attempt.rows.length) return { outcome: "skipped", error: null, posts: state.posts };
      try {
        if (!hasInstagramEncryptionKey()) throw new InstagramError("encryption");
        await verifyInstagramAccount(token);
        const renewed = await renewInstagramToken(token);
        // Persist a renewed credential immediately, even if loading media later fails.
        const saved = await queryDatabase("admin", `UPDATE public.pdh_instagram_integration
          SET token_ciphertext=$2,token_saved_at=COALESCE(token_saved_at,now()),last_renewal_at=now(),
            expires_at=now()+($3::integer * interval '1 second'),renewal_error=NULL
          WHERE singleton AND sync_lease_id=$1 AND sync_lease_until>now() RETURNING singleton`, [id, encryptInstagramToken(renewed.token), renewed.expiresIn]);
        if (!saved.rows.length) return { outcome: "skipped", error: null, posts: state.posts };
        token = renewed.token;
      } catch (error) { renewalError = report("renew", error); }
    }
    posts = await fetchInstagramPosts(token);
  } catch (error) { syncError = report("sync", error); }
  const committed = await finishLease(id, async client => {
    if (posts) await saveFeed(client, posts);
    else await client.query("UPDATE public.pdh_instagram_feed SET last_attempt_at=now() WHERE singleton");
    await client.query("UPDATE public.pdh_instagram_integration SET sync_error=$1,renewal_error=COALESCE($2,renewal_error) WHERE singleton", [syncError, renewalError]);
  });
  if (!committed) return { outcome: "skipped", error: null, posts: state.posts };
  invalidateFeed();
  return { outcome: posts ? "updated" : "failed", error: syncError ?? renewalError, posts: posts ?? state.posts };
}

// Validate the new credential outside the transaction. Same lease as cron and
// visitor refreshes prevents a concurrent or expired worker replacing it.
export async function replaceInstagramToken(token: string): Promise<InstagramErrorCode | null> {
  try {
    if (!hasInstagramEncryptionKey()) throw new InstagramError("encryption");
    const lease = await claim(true);
    if (!lease) return "busy";
    let posts: InstagramPost[], encrypted: string;
    try {
      await verifyInstagramAccount(token);
      posts = await fetchInstagramPosts(token);
      encrypted = encryptInstagramToken(token);
    } catch (error) {
      await finishLease(lease.id, async () => {});
      return report("replace", error);
    }
    const committed = await finishLease(lease.id, async client => {
      await client.query(`UPDATE public.pdh_instagram_integration
        SET token_ciphertext=$1,token_saved_at=now(),last_renewal_at=NULL,expires_at=NULL,
          last_renewal_attempt_at=NULL,sync_error=NULL,renewal_error=NULL WHERE singleton`, [encrypted]);
      await saveFeed(client, posts);
    });
    if (!committed) return "busy";
    invalidateFeed();
    return null;
  } catch (error) { return report("replace", error); }
}

export async function getInstagramPosts(): Promise<InstagramPost[]> {
  try {
    const feed = await cachedFeed();
    if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD || !instagramSyncDue(feed.last_attempt_at)) return feed.posts;
    // Even an empty snapshot can refresh in the background. No external API
    // request or cache invalidation occurs during the page render itself.
    after(async () => {
      try { await syncInstagram(); } catch (error) { report("sync", error); }
    });
    return feed.posts;
  } catch (error) { report("read", error); return []; }
}
export type InstagramIntegrationStatus = Omit<Integration, "token_ciphertext"> & {
  configured: boolean; managed: boolean; encryptionReady: boolean; cronReady: boolean; cronScheduled: boolean; expired: boolean;
  last_attempt_at: string | null; last_success_at: string | null; posts: InstagramPost[];
};

export async function readInstagramIntegrationStatus(): Promise<InstagramIntegrationStatus | null> {
  try {
    // Exclude ciphertext from the status query and any serialized UI data.
    const result = await queryDatabase("admin", `SELECT
      (i.token_ciphertext IS NOT NULL) AS managed,i.token_saved_at,i.last_renewal_at,i.expires_at,
      COALESCE(i.expires_at <= now(),false) AS expired,
      i.last_renewal_attempt_at,i.sync_error,i.renewal_error,f.posts,f.last_attempt_at,f.last_success_at
      FROM public.pdh_instagram_integration i CROSS JOIN public.pdh_instagram_feed f WHERE i.singleton AND f.singleton`);
    const row = result.rows[0] as Omit<InstagramIntegrationStatus, "configured" | "encryptionReady" | "cronReady" | "cronScheduled"> | undefined;
    if (!row) return null;
    return { ...row, configured: row.managed || !!process.env.IG_TOKEN?.trim(), encryptionReady: hasInstagramEncryptionKey(), cronReady: !!process.env.CRON_SECRET?.trim(), cronScheduled: process.env.VERCEL_ENV === "production" };
  } catch (error) { report("read", error); return null; }
}
