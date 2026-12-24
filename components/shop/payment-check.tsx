"use client";

import { startTransition, useEffect, useState } from "react";
import { refreshOrder } from "@/app/compras/actions";

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Verify an unresolved payment without waiting for the webhook: once when opening the
 * order, and a few more times when the customer has just come back from Mercado Pago.
 * The page stops rendering this component as soon as the order is resolved. */
export function PaymentCheck({ id, returned }: { id: string; returned: boolean }) {
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    let active = true;
    const form = new FormData();
    form.set("id", id);
    // One transition per attempt: a single long one would hold back the refreshed page.
    const verify = () => new Promise<void>(done => startTransition(async () => {
      try { await refreshOrder(form); } catch { /* the manual button remains available */ }
      done();
    }));
    void (async () => {
      for (const wait of returned ? [0, 3000, 5000, 10000] : [0]) {
        await pause(wait);
        if (!active) return;
        await verify();
      }
      if (active) setChecking(false);
    })();
    return () => { active = false; };
  }, [id, returned]);
  return <p role="status" className="text-sm text-muted-foreground empty:hidden">{checking ? "Verificando el pago con Mercado Pago…" : ""}</p>;
}
