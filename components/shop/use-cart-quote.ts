"use client";

import { useEffect, useState } from "react";
import type { CartItem, Quote } from "@/lib/shop";

type QuoteResponse = { quote: Quote; enabled: boolean; account: { name: string; email: string } | null };
type Result = { version: number; response?: QuoteResponse; error?: string };

/** Keep the last successful response for visual continuity, separately from the current verified quote. */
export function useCartQuote(items: CartItem[]) {
  const itemsKey = JSON.stringify(items);
  const [request, setRequest] = useState({ itemsKey, version: 0 });
  if (request.itemsKey !== itemsKey) setRequest({ itemsKey, version: request.version + 1 });
  const [result, setResult] = useState<Result | null>(null);
  const [lastSuccess, setLastSuccess] = useState<QuoteResponse | null>(null);
  const { version } = request;
  const matches = request.itemsKey === itemsKey && result?.version === version;
  const current = matches ? result?.response ?? null : null;
  const error = matches ? result?.error ?? "" : "";
  const loading = items.length > 0 && !matches;

  useEffect(() => {
    if (itemsKey === "[]") return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/compras/cotizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: itemsKey, signal: controller.signal, cache: "no-store" });
        const data = await res.json();
        if (!res.ok || !data?.quote || !Array.isArray(data.quote.lines)) throw new Error(data?.error ?? "No pudimos consultar el carro.");
        if (controller.signal.aborted) return;
        setLastSuccess(data); setResult({ version, response: data });
      } catch (reason) {
        if (!controller.signal.aborted) setResult({ version, error: reason instanceof Error ? reason.message : "No pudimos consultar el carro." });
      }
    }, 150);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [itemsKey, version]);

  return { current, display: current ?? lastSuccess, loading, error, itemsKey, version, refresh: () => setRequest(previous => ({ itemsKey, version: previous.version + 1 })) };
}
