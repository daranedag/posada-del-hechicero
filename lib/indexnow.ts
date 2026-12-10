import { siteUrl } from "./structured-data";

/**
 * IndexNow key (public by design: search engines read it from the site root to verify
 * ownership). Generated in Ahrefs Site Audit, which uses it for manual submissions.
 */
export const indexNowKey = "hepb6wxzd1ugpf1w9g61nw6ma2vfmbny";
const endpoint = "https://api.indexnow.org/indexnow";

/** Builds the IndexNow request body for site paths, dropping duplicates and other hosts. */
export function indexNowPayload(paths: string[], base = siteUrl) {
  const { host } = new URL(base);
  const urlList = [...new Set(paths.map(path => new URL(path, `${base}/`).href))]
    .filter(url => new URL(url).host === host)
    .slice(0, 10000);
  return { host, key: indexNowKey, keyLocation: `${base}/${indexNowKey}.txt`, urlList };
}

/**
 * Tells Bing, Yandex, Seznam, Naver and Yep that these pages changed. Only production
 * submits (preview URLs must not be announced), and a failure never affects the admin.
 */
export async function submitToIndexNow(paths: string[]) {
  if (process.env.VERCEL_ENV !== "production" || !paths.length) return;
  const payload = indexNowPayload(paths);
  if (!payload.urlList.length) return;
  try {
    await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Search engines also discover changes through the sitemap.
  }
}
