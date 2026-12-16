import "server-only";
import { after } from "next/server";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import type { PoolClient } from "pg";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import type { InstagramPost } from "@/lib/instagram-posts";
import {
  decryptInstagramToken, encryptInstagramToken, fetchInstagramPosts,
  hasInstagramEncryptionKey, InstagramError, instagramRenewalDue,
  instagramSyncDue, renewInstagramToken, verifyInstagramAccount,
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

async function tryLock(client: PoolClient) {
  // Shared by cron, administrator and request-triggered refreshes.
  const result = await client.query<{ locked: boolean }>("SELECT pg_try_advisory_xact_lock(732196018, 1) AS locked");
  return result.rows[0].locked;
}

async function saveFeed(client: PoolClient, posts: InstagramPost[]) {
  await client.query("UPDATE public.pdh_instagram_feed SET posts=$1::jsonb,last_success_at=now(),last_attempt_at=now() WHERE singleton", [JSON.stringify(posts)]);
}

async function readFeed(): Promise<Feed> {
  const result = await queryDatabase("public", feedSql);
  return (result.rows[0] as Feed | undefined) ?? emptyFeed;
}

// Internal fixed-account worker. Homepage calls it only on expiry with no
// visitor-supplied token, parameters or URLs; cron/manual callers authenticate
// independently before requesting a forced sync/renewal.
export async function syncInstagram(options: { force?: boolean; renew?: boolean } = {}): Promise<SyncResult> {
  return withDatabaseTransaction("admin", async client => {
    if (!await tryLock(client)) return { outcome: "skipped", error: null, posts: [] };
    const feed = (await client.query<Feed>(feedSql)).rows[0] ?? emptyFeed;
    if (!options.force && !options.renew && !instagramSyncDue(feed.last_attempt_at)) return { outcome: "skipped", error: null, posts: feed.posts };
    const state = (await client.query<Integration>("SELECT * FROM public.pdh_instagram_integration WHERE singleton")).rows[0];
    if (!state) throw new InstagramError("database");

    let token: string;
    let renewalError: InstagramErrorCode | null = null;
    try {
      token = getToken(state);
      // Only production may rotate a legacy environment credential. Preview
      // and local tests need a separately connected/managed token.
      if (options.renew && (state.token_ciphertext || process.env.VERCEL_ENV === "production") && instagramRenewalDue({
        savedAt: state.token_saved_at, renewedAt: state.last_renewal_at,
        attemptedAt: state.last_renewal_attempt_at, expiresAt: state.expires_at,
      })) {
        await client.query("UPDATE public.pdh_instagram_integration SET last_renewal_attempt_at=now() WHERE singleton");
        try {
          if (!hasInstagramEncryptionKey()) throw new InstagramError("encryption");
          await verifyInstagramAccount(token);
          const renewed = await renewInstagramToken(token);
          const encrypted = encryptInstagramToken(renewed.token);
          await client.query(`UPDATE public.pdh_instagram_integration
            SET token_ciphertext=$1,token_saved_at=COALESCE(token_saved_at,now()),last_renewal_at=now(),
              expires_at=now()+($2::integer * interval '1 second'),renewal_error=NULL WHERE singleton`,
          [encrypted, renewed.expiresIn]);
          token = renewed.token;
        } catch (error) {
          renewalError = report("renew", error);
          await client.query("UPDATE public.pdh_instagram_integration SET renewal_error=$1 WHERE singleton", [renewalError]);
        }
      }
      // The snapshot is only replaced after a valid Graph API response.
      const posts = await fetchInstagramPosts(token);
      await saveFeed(client, posts);
      await client.query("UPDATE public.pdh_instagram_integration SET sync_error=NULL WHERE singleton");
      return { outcome: "updated", error: renewalError, posts };
    } catch (error) {
      const code = report("sync", error);
      await client.query("UPDATE public.pdh_instagram_feed SET last_attempt_at=now() WHERE singleton");
      await client.query("UPDATE public.pdh_instagram_integration SET sync_error=$1 WHERE singleton", [code]);
      return { outcome: "failed", error: code, posts: feed.posts };
    }
  });
}

// Only called after requireAdmin. Validate the replacement before replacing
// an existing working credential. The token is never returned to the client.
export async function replaceInstagramToken(token: string): Promise<InstagramErrorCode | null> {
  try {
    if (!hasInstagramEncryptionKey()) throw new InstagramError("encryption");
    return await withDatabaseTransaction("admin", async client => {
      if (!await tryLock(client)) return "busy";
      await verifyInstagramAccount(token);
      const posts = await fetchInstagramPosts(token);
      await client.query(`UPDATE public.pdh_instagram_integration
        SET token_ciphertext=$1,token_saved_at=now(),last_renewal_at=NULL,expires_at=NULL,
          last_renewal_attempt_at=NULL,sync_error=NULL,renewal_error=NULL WHERE singleton`, [encryptInstagramToken(token)]);
      await saveFeed(client, posts);
      return null;
    });
  } catch (error) { return report("replace", error); }
}

export async function getInstagramPosts(): Promise<InstagramPost[]> {
  try {
    const feed = await readFeed();
    if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD || !instagramSyncDue(feed.last_attempt_at)) return feed.posts;
    if (feed.posts.length) {
      // Serve the last successful snapshot immediately. A single background
      // worker refreshes it at most once every 15 minutes across instances.
      after(async () => {
        try { await syncInstagram(); } catch (error) { report("sync", error); }
      });
      return feed.posts;
    }
    const result = await syncInstagram();
    return result.posts;
  } catch (error) {
    report("read", error);
    return [];
  }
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
