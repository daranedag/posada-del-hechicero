"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { addConsultItem, createConsultCartStorage, sameConsultItem, type ConsultItem } from "@/lib/consult-cart";
import { itemKey, itemReferenceSchema, type CustomerAccount, type CustomerMutation, type ItemReference } from "@/lib/mi-posada";
import { shouldRefreshAccount, type AccountRefreshTrigger } from "@/lib/mi-posada-refresh";

const storageKey = "pdh-consulta";
const sessionSignalKey = "pdh-session-changed";
function notifySessionChange() {
  // Only a signal, never persist identity, session tokens or account data.
  try { window.localStorage.setItem(sessionSignalKey, crypto.randomUUID()); } catch { /* storage may be disabled */ }
}
const listeners = new Set<() => void>();
const emptyItems: ConsultItem[] = [];
const guestStorage = createConsultCartStorage(
  () => window.localStorage.getItem(storageKey),
  raw => window.localStorage.setItem(storageKey, raw),
);

function updateGuest(change: (current: ConsultItem[]) => ConsultItem[]) {
  guestStorage.update(change);
  listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

type Status = "loading" | "guest" | "authenticated" | "error";
type Mutation = CustomerMutation extends infer M ? M extends CustomerMutation ? Omit<M, "userId"> : never : never;
type Reply = { account: CustomerAccount | null; merged?: ItemReference[]; error?: string };

async function requestAccount(mutation?: CustomerMutation): Promise<Reply> {
  const response = await fetch("/api/mi-posada", {
    method: mutation ? "POST" : "GET",
    ...(mutation ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(mutation) } : {}),
    cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(20000),
  });
  const reply: Reply = await response.json();
  if (!response.ok) throw new AccountRequestError(reply.error ?? "No pudimos sincronizar Mi Posada.", response.status);
  return reply;
}

class AccountRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const messageFor = (error: unknown) => error instanceof AccountRequestError ? error.message : "No pudimos conectar con Mi Posada. Inténtalo nuevamente.";
const refFor = (item: ConsultItem): ItemReference => ({ type: item.type ?? "product", id: item.id });

interface AccountContext {
  account: CustomerAccount | null;
  status: Status;
  busy: boolean;
  notice: string;
  guestPending: number;
  consultItems: ConsultItem[];
  refresh: () => Promise<void>;
  mutate: (mutation: Mutation) => Promise<boolean>;
  toggleConsult: (item: ConsultItem) => void;
  removeConsult: (item: ConsultItem) => void;
  clearConsult: () => void;
  mergeGuest: () => Promise<boolean>;
}

const Context = createContext<AccountContext | null>(null);
export function useMiPosada() {
  const context = useContext(Context);
  if (!context) throw new Error("Falta el proveedor de Mi Posada.");
  return context;
}

export function MiPosadaProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<CustomerAccount | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const guestItems = useSyncExternalStore(subscribe, guestStorage.read, () => emptyItems);
  const currentAccount = useRef<CustomerAccount | null>(null);
  const locked = useRef(false);
  const lastAttempt = useRef<number | null>(null);
  const mergedUser = useRef<string | null>(null);
  const pathname = usePathname();

  const apply = useCallback((next: CustomerAccount | null) => {
    currentAccount.current = next;
    setAccount(next);
    setStatus(next ? "authenticated" : "guest");
    if (!next) mergedUser.current = null;
  }, []);

  const importGuest = useCallback(async (userId: string) => {
    const candidates = guestStorage.read().map(refFor).filter(item => itemReferenceSchema.safeParse(item).success);
    if (!candidates.length) return;
    const reply = await requestAccount({ action: "merge-consult", userId, items: candidates });
    if (!reply.account || reply.account.userId !== userId) throw new Error("La sesión cambió.");
    apply(reply.account);
    const merged = new Set((reply.merged ?? []).map(itemKey));
    // Only discard successfully merged entries. Overflow or unavailable products
    // stay on this device and can be retried or managed as a guest.
    updateGuest(items => items.filter(item => !merged.has(itemKey(refFor(item)))));
    if (guestStorage.read().length) setNotice("Algunas consultas de este dispositivo no pudieron importarse. Se conservaron en el navegador.");
  }, [apply]);

  const refresh = useCallback(async (broadcast = true) => {
    if (locked.current) return;
    locked.current = true;
    lastAttempt.current = Date.now();
    if (currentAccount.current) setBusy(true);
    try {
      const reply = await requestAccount();
      const changed = currentAccount.current?.userId !== reply.account?.userId;
      if (changed && broadcast) notifySessionChange();
      if (reply.account) {
        const newUser = mergedUser.current !== reply.account.userId;
        apply(reply.account);
        if (newUser) {
          mergedUser.current = reply.account.userId;
          if (guestStorage.read().length) {
            setBusy(true);
            try { await importGuest(reply.account.userId); }
            catch { setNotice("No pudimos importar tu lista local. Puedes intentarlo nuevamente en Mi Posada."); }
            finally { setBusy(false); }
          }
        }
      } else {
        apply(null);
        setNotice("");
      }
    } catch (error) {
      // Never display old private data after the session cannot be verified.
      currentAccount.current = null;
      setAccount(null);
      setStatus("error");
      setNotice(messageFor(error));
    } finally { locked.current = false; setBusy(false); }
  }, [apply, importGuest]);

  const refreshAutomatically = useCallback((trigger: AccountRefreshTrigger) => {
    if (shouldRefreshAccount(trigger, lastAttempt.current, !!currentAccount.current, Date.now())) void refresh();
  }, [refresh]);

  useEffect(() => {
    const initial = window.setTimeout(() => refreshAutomatically("mount"), 0);
    const onFocus = () => { if (document.visibilityState === "visible") refreshAutomatically("focus"); };
    let sessionRetry: number | undefined;
    const verifyChangedSession = () => {
      if (locked.current) sessionRetry = window.setTimeout(verifyChangedSession, 500);
      else void refresh(false);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== sessionSignalKey) return;
      window.clearTimeout(sessionRetry);
      verifyChangedSession();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onFocus);
    // Refresh active accounts across devices without polling for anonymous visitors.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshAutomatically("poll");
    }, 60_000);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onStorage);
      window.clearTimeout(sessionRetry);
      document.removeEventListener("visibilitychange", onFocus);
      window.clearInterval(timer);
    };
  }, [refresh, refreshAutomatically]);

  useEffect(() => {
    if (pathname !== "/admin/login" && pathname !== "/mi-posada/ingresar" && pathname !== "/mi-posada") return;
    const timer = window.setTimeout(() => refreshAutomatically("navigation"), 0);
    return () => window.clearTimeout(timer);
  }, [pathname, refreshAutomatically]);

  const mutate = useCallback(async (mutation: Mutation) => {
    const userId = currentAccount.current?.userId;
    if (!userId || locked.current) return false;
    locked.current = true;
    lastAttempt.current = Date.now();
    setBusy(true);
    setNotice("");
    try {
      const reply = await requestAccount({ ...mutation, userId } as CustomerMutation);
      apply(reply.account);
      if (mutation.action === "logout") notifySessionChange();
      return true;
    } catch (error) {
      if (error instanceof AccountRequestError && (error.status === 401 || error.status === 403)) apply(null);
      setNotice(messageFor(error));
      return false;
    } finally { locked.current = false; setBusy(false); }
  }, [apply]);

  const mergeGuest = useCallback(async () => {
    const userId = currentAccount.current?.userId;
    if (!userId || locked.current) return false;
    locked.current = true;
    setBusy(true); setNotice("");
    try { await importGuest(userId); return true; }
    catch (error) { setNotice(messageFor(error)); return false; }
    finally { locked.current = false; setBusy(false); }
  }, [importGuest]);

  const consultItems = account ? account.consult : guestItems;
  function toggleConsult(item: ConsultItem) {
    if (currentAccount.current) {
      const saved = !currentAccount.current.consult.some(existing => sameConsultItem(existing, item));
      void mutate({ action: "item", list: "consult", item: refFor(item), saved });
    } else {
      updateGuest(items => items.some(existing => sameConsultItem(existing, item)) ? items.filter(existing => !sameConsultItem(existing, item)) : addConsultItem(items, item));
    }
  }
  function removeConsult(item: ConsultItem) {
    if (currentAccount.current) void mutate({ action: "item", list: "consult", item: refFor(item), saved: false });
    else updateGuest(items => items.filter(existing => !sameConsultItem(existing, item)));
  }
  function clearConsult() {
    if (currentAccount.current) void mutate({ action: "clear-consult" });
    else updateGuest(() => []);
  }

  return <Context.Provider value={{
    account, status, busy, notice, consultItems, guestPending: guestItems.length,
    refresh, mutate, toggleConsult, removeConsult, clearConsult, mergeGuest,
  }}>
    {children}
    {notice && pathname !== "/mi-posada" && <div role="status" className="fixed bottom-5 left-4 z-50 flex max-w-[min(25rem,calc(100vw-2rem))] items-start gap-3 rounded-lg border border-input bg-popover p-4 text-sm text-popover-foreground shadow-lg">
      <span>{notice}</span><button type="button" aria-label="Cerrar aviso" onClick={() => setNotice("")} className="ml-auto shrink-0 font-bold text-link">×</button>
    </div>}
  </Context.Provider>;
}
