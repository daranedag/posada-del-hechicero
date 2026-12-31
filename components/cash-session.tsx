"use client";

import { ArrowDownUp, LoaderCircle, Lock, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import type { CashResult } from "@/lib/cash";

export interface CashActionSet {
  open: (input: unknown) => Promise<CashResult>;
  move: (input: unknown) => Promise<CashResult>;
  close: (input: unknown) => Promise<CashResult>;
}
const input = "h-12 w-full rounded-lg border border-input bg-background px-3 text-lg";
const money = (form: FormData, name: string) => { const value = String(form.get(name) ?? "").replace(/[.$\s]/g, ""); return /^\d{1,8}$/.test(value) ? Number(value) : null; };
const amountProps = { required: true, inputMode: "numeric", pattern: "\\$?\\s*[0-9.]{1,10}", title: "Monto en pesos", placeholder: "$", autoComplete: "off" } as const;

function useCashForm(onDone?: () => void, refreshAfter = true) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function run(work: () => Promise<CashResult>) {
    setError(null);
    startTransition(async () => {
      const result = await work().catch((): CashResult => ({ ok: false, error: "Se cortó la conexión. Inténtalo otra vez." }));
      if (result.ok) {
        onDone?.();
        if (refreshAfter) router.refresh();
      } else setError(result.error);
    });
  }
  return { error, setError, pending, run };
}

function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return <button disabled={pending} className="pdh-button-primary h-12 w-full disabled:opacity-60">{pending && <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />}{children}</button>;
}
const Problem = ({ text }: { text: string | null }) => text ? <p role="alert" className="text-sm font-semibold text-destructive">{text}</p> : null;

export function OpenCashForm({ open }: { open: CashActionSet["open"] }) {
  const { error, setError, pending, run } = useCashForm();
  return <form className="pdh-panel mx-auto grid w-full max-w-md gap-4 p-6" onSubmit={event => {
    event.preventDefault();
    const opening = money(new FormData(event.currentTarget), "opening");
    if (opening === null) return setError("Escribe el monto en pesos.");
    run(() => open({ opening }));
  }}>
    <h2 className="flex items-center gap-2 text-2xl"><Wallet aria-hidden="true" className="size-6 text-link" /> Abrir caja</h2>
    <label className="grid gap-2 text-sm font-semibold">¿Con cuánto efectivo empieza?<input name="opening" autoFocus {...amountProps} className={input} /></label>
    <Problem text={error} />
    <Submit pending={pending}>Abrir caja</Submit>
  </form>;
}

const showDialog = (dialog: HTMLDialogElement | null) => { if (dialog && !dialog.open) dialog.showModal(); };

function CashDialog({ label, icon, title, children }: { label: string; icon: ReactNode; title: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <button type="button" className="pdh-button-secondary h-10 px-4" onClick={() => setOpen(true)}>{icon} {label}</button>
    {open && <dialog ref={showDialog} onClose={close} aria-label={title} className="fixed inset-0 m-auto w-[min(92vw,440px)] rounded-xl border border-border bg-card p-6 text-foreground shadow-2xl backdrop:bg-black/60">
      <h2 className="mb-4 text-2xl">{title}</h2>
      {children(close)}
      <button type="button" onClick={close} className="mt-3 h-10 w-full rounded-lg text-sm font-semibold text-muted-foreground hover:bg-secondary">Cancelar</button>
    </dialog>}
  </>;
}

function MovementForm({ move, onDone, canWithdraw }: { move: CashActionSet["move"]; onDone: () => void; canWithdraw: boolean }) {
  const { error, setError, pending, run } = useCashForm(onDone, canWithdraw);
  const [id] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<"retiro" | "ingreso">(canWithdraw ? "retiro" : "ingreso");
  return <form className="grid gap-4" onSubmit={event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget), amount = money(form, "amount");
    if (!amount) return setError("Escribe el monto en pesos.");
    run(() => move({ id, kind, amount, reason: String(form.get("reason")) }));
  }}>
    {canWithdraw && <fieldset className="grid grid-cols-2 gap-2"><legend className="sr-only">Tipo</legend>
      {([["retiro", "Sacar"], ["ingreso", "Agregar"]] as const).map(([value, label]) => <label key={value} className={`cursor-pointer rounded-lg border px-3 py-3 text-center font-semibold ${kind === value ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>
        <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />{label}</label>)}
    </fieldset>}
    <label className="grid gap-2 text-sm font-semibold">Monto<input name="amount" {...amountProps} className={input} /></label>
    <label className="grid gap-2 text-sm font-semibold">Motivo<input name="reason" required minLength={2} maxLength={200} placeholder="Ej.: compra de bolsas" className={input} /></label>
    <Problem text={error} /><Submit pending={pending}>Guardar</Submit>
  </form>;
}

function CloseForm({ close, onDone }: { close: CashActionSet["close"]; onDone: () => void }) {
  const { error, setError, pending, run } = useCashForm(onDone);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget), counted = money(form, "counted");
    if (counted === null) return setError("Escribe el monto en pesos.");
    run(() => close({ counted, note: String(form.get("note")) }));
  }
  return <form className="grid gap-4" onSubmit={submit}>
    <label className="grid gap-2 text-sm font-semibold">Cuenta todo el efectivo de la caja. ¿Cuánto hay?<input name="counted" {...amountProps} className={input} /></label>
    <label className="grid gap-2 text-sm font-semibold">Nota (opcional)<input name="note" maxLength={300} className={input} /></label>
    <Problem text={error} /><Submit pending={pending}>Cerrar caja</Submit>
  </form>;
}

/** Con la caja cerrada solo la usa el administrador. */
export function CashMoveButton({ move, canWithdraw = true }: { move: CashActionSet["move"]; canWithdraw?: boolean }) {
  return <CashDialog label={canWithdraw ? "Sacar o agregar efectivo" : "Agregar efectivo"} title={canWithdraw ? "Efectivo de la caja" : "Agregar efectivo a la caja"} icon={<ArrowDownUp aria-hidden="true" className="size-4" />}>{done => <MovementForm move={move} onDone={done} canWithdraw={canWithdraw} />}</CashDialog>;
}

/** `canWithdraw` en falso (vendedores) deja solo "Agregar efectivo". */
export function CashButtons({ actions, canWithdraw = true }: { actions: CashActionSet; canWithdraw?: boolean }) {
  return <div className="flex flex-wrap gap-2">
    <CashMoveButton move={actions.move} canWithdraw={canWithdraw} />
    <CashDialog label="Cerrar caja" title="Cerrar caja" icon={<Lock aria-hidden="true" className="size-4" />}>{done => <CloseForm close={actions.close} onDone={done} />}</CashDialog>
  </div>;
}
