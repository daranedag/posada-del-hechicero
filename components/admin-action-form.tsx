"use client";

import { LoaderCircle } from "lucide-react";
import { useCallback, useId, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";
import { useFormStatus } from "react-dom";

function ActionProgress({ label, onPending }: { label: string; onPending: (pending: boolean) => void }) {
  const { pending } = useFormStatus();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    onPending(pending);
    if (!pending) {
      if (element?.open) element.close();
      return;
    }
    if (element && !element.open) element.showModal();
    return () => { if (element?.open) element.close(); };
  }, [pending, onPending]);

  return <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={event => event.preventDefault()}
    className="fixed inset-0 m-auto w-[min(90vw,420px)] rounded-xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/60">
    <div className="grid justify-items-center gap-4 px-6 py-8 text-center">
      <div className="grid size-14 place-items-center rounded-full bg-secondary text-link">
        <LoaderCircle aria-hidden="true" className="size-7 animate-spin motion-reduce:animate-none" />
      </div>
      <h2 id={titleId} className="text-xl font-bold">{label}</h2>
      <p id={descriptionId} role="status" className="max-w-xs text-sm leading-6 text-muted-foreground">Estamos procesando la acción. Espera la confirmación antes de continuar.</p>
    </div>
  </dialog>;
}

/** Keeps the original Server Action, native validation and submitter/FormData intact. */
export function AdminActionForm({ children, onSubmit, ...props }: ComponentPropsWithoutRef<"form">) {
  const locked = useRef(false);
  const onPending = useCallback((pending: boolean) => { locked.current = pending; }, []);
  const [label, setLabel] = useState("Procesando acción");
  return <form {...props} onSubmit={event => {
    if (locked.current) { event.preventDefault(); return; }
    onSubmit?.(event);
    if (event.defaultPrevented) return;
    locked.current = true;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const name = submitter?.getAttribute("aria-label") || submitter?.textContent?.trim();
    setLabel(name ? `En curso: ${name}` : "Procesando acción");
  }}>
    {children}
    <ActionProgress label={label} onPending={onPending} />
  </form>;
}
