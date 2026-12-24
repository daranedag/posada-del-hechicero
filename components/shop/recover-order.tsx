"use client";

import { useSyncExternalStore, useState } from "react";
import { useRouter } from "next/navigation";
import { recoverOrder } from "@/app/compras/actions";

const subscribe = (callback: () => void) => { window.addEventListener("hashchange", callback); return () => window.removeEventListener("hashchange", callback); };
export function RecoverOrder({ id }: {id: string}) {
  const token = useSyncExternalStore(subscribe, () => new URLSearchParams(window.location.hash.slice(1)).get("acceso") ?? "", () => "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const router = useRouter();
  if (!token) return null;
  return <div className="grid gap-3 rounded-lg border border-input p-4">
    <p className="text-sm">Abre este pedido de invitado con el enlace personal que recibiste por correo.</p>
    <button type="button" disabled={busy} className="pdh-button-primary disabled:opacity-50" onClick={async () => { setBusy(true); setError(false); try { if (!await recoverOrder(id, token)) { setError(true); return; } window.history.replaceState(null,"",window.location.pathname + window.location.search); router.refresh(); } catch { setError(true); } finally { setBusy(false); } }}>{busy ? "Verificando acceso." : "Abrir mi pedido"}</button>
    {error && <p role="alert" className="text-sm text-destructive">El enlace no es válido o venció. Usa un enlace vigente o contacta a la tienda.</p>}
  </div>;
}
