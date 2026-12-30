import type { Quote } from "@/lib/shop";

export type QuoteResponse = { quote: Quote; enabled: boolean; account: { name: string; email: string } | null };
export const quoteDebounceMs = 350;
export const quoteReuseMs = 15_000;

/** Browser-memory only: never persisted, never shared across tabs or server requests. */
export function makeQuoteLoader(fetchQuote: (key: string, signal: AbortSignal) => Promise<QuoteResponse>, now = Date.now) {
  let active: { key: string; promise: Promise<QuoteResponse>; controller: AbortController } | null = null;
  let last: { key: string; response: QuoteResponse; at: number } | null = null;
  return {
    // Only product data may be used as a visual estimate before rechecking identity.
    display: () => last ? { ...last.response, account: null } : null,
    load(key: string, reuse = false) {
      if (active?.key === key) return active.promise;
      // Once a different cart is requested, no view needs the old one. Abort its
      // transport so a late response cannot replace the browser's guest cookie.
      active?.controller.abort();
      active = null;
      if (reuse && last?.key === key && now() - last.at < quoteReuseMs) return Promise.resolve({ ...last.response, account: null });
      const controller = new AbortController();
      const promise = fetchQuote(key, controller.signal).then(response => {
        if (!controller.signal.aborted) last = { key, response, at: now() };
        return response;
      }).finally(() => { if (active?.promise === promise) active = null; });
      active = { key, promise, controller };
      return promise;
    },
  };
}
