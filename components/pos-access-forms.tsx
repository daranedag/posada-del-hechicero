"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { createDeviceCodeAction, type DeviceCodeState } from "@/app/admin/vendedores/actions";
import { authorizeDeviceAction, pinLoginAction, type PosAccessState } from "@/app/caja/actions";

const field = "h-12 w-full rounded-lg border border-input bg-background px-3 text-center text-2xl font-semibold tracking-[0.3em]";
const alert = "rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100";
const Spinner = () => <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />;

export function PosDeviceForm() {
  const [state, action, pending] = useActionState<PosAccessState, FormData>(authorizeDeviceAction, {});
  return <form action={action} className="mt-5 grid gap-4">
    <p className="text-sm leading-6 text-muted-foreground">Este computador no está autorizado. Escribe el código que el administrador crea en Admin → Vendedores.</p>
    <label className="grid gap-2 text-sm font-semibold">Código<input name="code" required autoFocus autoComplete="off" maxLength={12} className={`${field} uppercase`} /></label>
    {state.error && <p role="alert" className={alert}>{state.error}</p>}
    <button disabled={pending} className="pdh-button-primary h-12 w-full disabled:opacity-60">{pending && <Spinner />} Autorizar este computador</button>
  </form>;
}

export function PosPinForm({ sellers }: { sellers: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<PosAccessState, FormData>(pinLoginAction, {});
  const [seller, setSeller] = useState(sellers.length === 1 ? sellers[0].id : "");
  const pin = useRef<HTMLInputElement>(null);
  useEffect(() => { if (seller) pin.current?.focus(); }, [seller, state]);
  return <form action={action} className="mt-5 grid gap-5">
    <fieldset>
      <legend className="mb-3 w-full text-sm font-semibold">¿Quién atiende?</legend>
      <div className="grid grid-cols-2 gap-2">
        {sellers.map(({ id, name }) => <label key={id} className={`cursor-pointer break-words rounded-lg border-2 px-3 py-4 font-semibold has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-ring/40 ${seller === id ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-secondary"}`}>
          <input type="radio" name="seller" value={id} required checked={seller === id} onChange={() => setSeller(id)} className="sr-only" />{name}</label>)}
      </div>
    </fieldset>
    <label className="grid gap-2 text-sm font-semibold">PIN<input ref={pin} name="pin" type="password" inputMode="numeric" pattern="[0-9]{4,6}" title="4 a 6 números" minLength={4} maxLength={6} required autoComplete="off" className={field} /></label>
    {state.error && <p role="alert" className={alert}>{state.error}</p>}
    <button disabled={pending || !seller} className="pdh-button-primary h-12 w-full disabled:opacity-60">{pending && <Spinner />} Entrar</button>
  </form>;
}

/** El código se muestra una sola vez y no queda en la URL ni en la base de datos. */
export function DeviceCodeForm() {
  const [state, action, pending] = useActionState<DeviceCodeState, FormData>(createDeviceCodeAction, {});
  return <div className="grid gap-4">
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <label className="grid gap-1 text-sm font-semibold">Nombre del computador<input name="name" required minLength={2} maxLength={60} placeholder="Ej.: Caja del local" className="h-11 w-full rounded-lg border border-input bg-background px-3" /></label>
      <button disabled={pending} className="pdh-button-primary h-11 px-5 disabled:opacity-60">{pending && <Spinner />} Crear código</button>
    </form>
    {state.error && <p role="alert" className={alert}>{state.error}</p>}
    {state.code && <div role="status" className="rounded-lg border-2 border-primary bg-secondary p-4">
      <p className="text-sm">En el computador de la caja, abre <b>{state.url}</b> y escribe este código. Sirve una vez y vence en 10 minutos.</p>
      <p className="mt-2 text-3xl font-bold tracking-[0.2em]">{state.code.slice(0, 4)}-{state.code.slice(4)}</p>
    </div>}
  </div>;
}
