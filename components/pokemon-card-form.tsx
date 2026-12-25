"use client";

import { AdminActionForm } from "@/components/admin-action-form";
import Image from "@/components/site-image";
import { Trash2 } from "lucide-react";
import { useActionState, useId, useRef, useState } from "react";
import { deletePokemonCardAction, savePokemonCardAction } from "@/app/admin/singles/pokemon/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import { ImageKitPicker } from "@/components/imagekit-picker";
import { cardConditions, cardLanguages, cardStatuses, type AdminPokemonSingle } from "@/lib/pokemon-singles";

export function PokemonCardForm({ card }: { card?: AdminPokemonSingle }) {
  const [state, action, pending] = useActionState(savePokemonCardAction, { message: "" });
  const [values, setValues] = useState({
    name: card?.name ?? "", set_name: card?.set_name ?? "", collector_number: card?.collector_number ?? "",
    rarity: card?.rarity ?? "", language: card?.language ?? "es", condition: card?.condition ?? "NM",
    variant: card?.variant ?? "Normal", price_clp: card?.price_clp?.toString() ?? "", stock: String(card ? card.stock + card.reserved_stock : 1),
    description: card?.description ?? "", status: card?.status ?? "published",
  });
  const [image, setImage] = useState(card?.image_url ? { url: card.image_url, reference: "existing" } : null);
  const setField = (name: keyof typeof values, value: string) => setValues(previous => ({ ...previous, [name]: value }));
  const fieldError = (name: keyof typeof values | "image") => state.errors?.[name]?.[0] && <span className="text-sm text-destructive">{state.errors[name]?.[0]}</span>;
  const inputFields = [
    { name: "name", label: "Nombre de la carta", maxLength: 160, placeholder: "Ej. Pikachu", required: true },
    { name: "set_name", label: "Expansión / edición", maxLength: 160, placeholder: "Ej. Scarlet & Violet — 151", required: true },
    { name: "collector_number", label: "Número de colección", maxLength: 40, placeholder: "Ej. 025/165", required: true },
    { name: "rarity", label: "Rareza (opcional)", maxLength: 80, placeholder: "Ej. Illustration Rare", required: false },
    { name: "variant", label: "Variante", maxLength: 80, placeholder: "Ej. Normal, Holo, Reverse Holo", required: true },
  ] as const;
  const saveLabel = card ? "Guardar carta" : "Agregar carta";
  const reserved = card?.reserved_stock ?? 0;
  return (
    <AdminActionForm action={action} className="mt-5">
      <input type="hidden" name="id" value={card?.id ?? ""} />
      <input type="hidden" name="version" value={card?.version ?? ""} />
      <input type="hidden" name="image" value={image?.reference ?? ""} />
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {inputFields.map(({ name, label, ...props }) => <label key={name} className={`grid min-w-0 gap-2 ${name === "name" ? "sm:col-span-2" : ""}`}>
            <span className="pdh-label">{label}</span>
            <input {...props} name={name} className="pdh-input" value={values[name]} onChange={event => setField(name, event.target.value)} />
            {fieldError(name)}
          </label>)}
          {([
            { name: "language", label: "Idioma", options: cardLanguages },
            { name: "condition", label: "Condición física", options: cardConditions },
            { name: "status", label: "Visibilidad", options: cardStatuses },
          ] as const).map(({ name, label, options }) => <label key={name} className="grid min-w-0 gap-2">
            <span className="pdh-label">{label}</span>
            <select name={name} className="pdh-input" value={values[name]} onChange={event => setField(name, event.target.value)}>{Object.entries(options).map(([option, label]) => <option key={option} value={option}>{label}</option>)}</select>
            {fieldError(name)}
          </label>)}
          <label className="grid min-w-0 gap-2"><span className="pdh-label">Precio CLP (opcional)</span>
            <input name="price_clp" type="number" min={0} max={2147483647} step={1} className="pdh-input" value={values.price_clp} onChange={event => setField("price_clp", event.target.value)} />{fieldError("price_clp")}
          </label>
          <label className="grid min-w-0 gap-2"><span className="pdh-label">Stock físico total</span>
            <input name="stock" type="number" min={reserved} max={2147483647} step={1} required className="pdh-input" value={values.stock} onChange={event => setField("stock", event.target.value)} />{fieldError("stock")}
            <span className="text-sm font-semibold">{reserved} reservadas · {Math.max(0, Number(values.stock) - reserved)} libres para venta</span>
            <span className="text-xs text-muted-foreground">Incluye las cartas apartadas. No vendas las reservadas ni las cuentes una vez entregadas.</span>
          </label>
        </div>
        <label className="grid gap-2"><span className="pdh-label">Descripción / observaciones (opcional)</span>
          <textarea name="description" maxLength={600} className="pdh-input min-h-24" value={values.description} onChange={event => setField("description", event.target.value)} />{fieldError("description")}
        </label>
        <div className="grid gap-3">
          <p className="pdh-label">Imagen de la carta (opcional)</p>
          {image && <div className="flex items-center gap-3 rounded-lg border border-input p-3">
            <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded bg-secondary"><Image src={image.url} alt="Imagen seleccionada" fill sizes="80px" className="object-contain" /></div>
            <button type="button" onClick={() => setImage(null)} className="text-sm font-semibold text-destructive underline">Quitar imagen</button>
          </div>}
          {fieldError("image")}
          <ImageKitPicker onSelect={asset => setImage({ url: asset.url, reference: `imagekit:${asset.fileId}` })} saveLabel={saveLabel}>
            <div className="flex justify-end"><FormSubmitButton label={saveLabel} /></div>
          </ImageKitPicker>
        </div>
        {state.message && <p role="alert" className="text-sm font-semibold text-destructive">{state.message}</p>}
      </fieldset>
    </AdminActionForm>
  );
}

export function PokemonCardDelete({ card }: { card: AdminPokemonSingle }) {
  const [state, action, pending] = useActionState(deletePokemonCardAction, { message: "" });
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const description = useId();
  if (card.reserved_stock > 0) return <p className="text-xs font-semibold text-muted-foreground">No se puede eliminar: {card.reserved_stock} unidades reservadas.</p>;
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()} className="pdh-button-secondary h-9 border-destructive/40 bg-destructive/10 px-4 text-destructive hover:border-destructive hover:bg-destructive/20"><Trash2 aria-hidden="true" className="size-4" /> Eliminar carta</button>
      <dialog ref={dialog} aria-labelledby={title} aria-describedby={description} onCancel={event => { if (pending) event.preventDefault(); }} className="max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-input bg-card p-6 text-card-foreground shadow-xl backdrop:bg-black/60">
        <h3 id={title} className="text-3xl">¿Eliminar carta?</h3>
        <p id={description} className="mt-3 break-words text-sm leading-6"><strong>{card.name} · {card.collector_number}</strong> se eliminará del catálogo de Singles Pokémon. Esta acción es permanente.</p>
        <AdminActionForm action={action} className="mt-5">
          <input type="hidden" name="id" value={card.id} /><input type="hidden" name="version" value={card.version} />
          {state.message && <p role="alert" className="mb-4 text-sm font-semibold text-destructive">{state.message}</p>}
          <div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={pending} onClick={() => dialog.current?.close()} className="pdh-button-secondary h-9 px-4">Cancelar</button><button type="submit" name="confirmation" value="delete" disabled={pending} className="pdh-button-primary h-9 bg-destructive px-4 text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50">{pending ? "Eliminando..." : "Confirmar eliminación"}</button></div>
        </AdminActionForm>
      </dialog>
    </>
  );
}
