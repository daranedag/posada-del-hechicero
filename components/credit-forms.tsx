"use client";

import { useActionState, useState } from "react";
import { addCreditAction, createCustomerAction, type CreditState } from "@/app/admin/creditos/actions";

const field = "h-11 w-full rounded-lg border border-input bg-background px-3 text-base font-normal";
const label = "grid gap-1 text-sm font-semibold";
const Result = ({ state }: { state: CreditState }) => <>{state.error && <p role="alert" className="text-sm font-semibold text-destructive">{state.error}</p>}
  {state.ok && <p role="status" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{state.ok}</p>}</>;

/** El mismo id se reenvía hasta que se guarda: apretar dos veces no carga dos veces. */
function useMovementId() {
  const [id, setId] = useState(() => crypto.randomUUID());
  return [id, () => setId(crypto.randomUUID())] as const;
}

const Amount = ({ text }: { text: string }) => <label className={label}>{text}<input name="amount" required inputMode="numeric" pattern="[0-9]{1,7}" title="Solo números, sin puntos" placeholder="$" autoComplete="off" className={field} /></label>;

export function NewCustomerForm() {
  const [id] = useMovementId();
  const [state, action, pending] = useActionState(createCustomerAction, {});
  return <form action={action} className="grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="movementId" value={id} suppressHydrationWarning />
    <label className={label}>Nombre y apellido<input name="name" required minLength={2} maxLength={120} autoComplete="off" className={field} /></label>
    <label className={label}>Teléfono (opcional)<input name="phone" type="tel" maxLength={30} autoComplete="off" className={field} /></label>
    <Amount text="Crédito en pesos" />
    <label className={label}>Motivo<input name="note" maxLength={300} defaultValue="Compra de singles" className={field} /></label>
    <div className="grid justify-items-start gap-2 sm:col-span-2"><button disabled={pending} className="pdh-button-primary h-11 px-5">{pending ? "Guardando…" : "Guardar cliente y crédito"}</button><Result state={state} /></div>
  </form>;
}

export function MovementForm({ customerId, kind }: { customerId: string; kind: "carga" | "ajuste" }) {
  const [id, renew] = useMovementId();
  const [state, action, pending] = useActionState(async (previous: CreditState, form: FormData) => {
    const result = await addCreditAction(previous, form);
    if (result.ok) renew();
    return result;
  }, {});
  const load = kind === "carga";
  return <form action={action} className="grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="movementId" value={id} suppressHydrationWarning /><input type="hidden" name="customerId" value={customerId} /><input type="hidden" name="kind" value={kind} />
    <Amount text={load ? "Monto a cargar" : "Monto a descontar"} />
    <label className={label}>Motivo<input name="note" required={!load} minLength={load ? undefined : 3} maxLength={300} defaultValue={load ? "Compra de singles" : ""} className={field} /></label>
    <div className="grid justify-items-start gap-2 sm:col-span-2"><button disabled={pending} className={`${load ? "pdh-button-primary" : "pdh-button-secondary"} h-11 px-5`}>{pending ? "Guardando…" : load ? "Cargar crédito" : "Descontar"}</button><Result state={state} /></div>
  </form>;
}
