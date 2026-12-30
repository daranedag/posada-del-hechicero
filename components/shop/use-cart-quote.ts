"use client";

import { useEffect, useState } from "react";
import type { CartItem } from "@/lib/shop";
import { makeQuoteLoader, quoteDebounceMs, type QuoteResponse } from "@/lib/cart-quote-loader";

type Result = { version: number; response?: QuoteResponse; error?: string };
const loader = makeQuoteLoader(async (key, signal) => {
  const res = await fetch("/api/compras/cotizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: key, signal, cache: "no-store" });
  const data = await res.json();
  if (!res.ok || !data?.quote || !Array.isArray(data.quote.lines)) throw new Error(data?.error ?? "No pudimos consultar el carro.");
  return data;
});

/** Drawer can share a fresh anonymous estimate. Checkout always verifies the current session. */
export function useCartQuote(items: CartItem[], preview = false) {
  const itemsKey = JSON.stringify(items);
  const [request, setRequest] = useState({ itemsKey, version: 0, force: false });
  if (request.itemsKey !== itemsKey) setRequest({ itemsKey, version: request.version + 1, force: false });
  const [result, setResult] = useState<Result | null>(null);
  const [lastSuccess, setLastSuccess] = useState<QuoteResponse | null>(() => typeof window === "undefined" ? null : loader.display());
  const { version, force } = request;
  const matches = request.itemsKey === itemsKey && result?.version === version;
  const current = matches ? result?.response ?? null : null;
  const error = matches ? result?.error ?? "" : "";
  const loading = items.length > 0 && !matches;

  useEffect(() => {
    if (itemsKey === "[]") return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await loader.load(itemsKey, preview && !force);
        if (!cancelled) { setLastSuccess(data); setResult({ version, response: data }); }
      } catch (reason) {
        if (!cancelled) setResult({ version, error: reason instanceof Error ? reason.message : "No pudimos consultar el carro." });
      }
    }, quoteDebounceMs);
    // A shared in-flight request may still be used by the other cart view.
    return () => { cancelled = true; clearTimeout(timer); };
  }, [itemsKey, version, preview, force]);

  return { current, display: current ?? lastSuccess, loading, error, itemsKey, version, refresh: () => setRequest(previous => ({ itemsKey, version: previous.version + 1, force: true })) };
}
