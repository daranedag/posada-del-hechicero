"use client";

import { useActionState, useState } from "react";
import { saveBoardGameAction } from "@/app/admin/juegos-de-mesa/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import { ImageKitPicker } from "@/components/imagekit-picker";
import { boardGameAvailability, type BoardGame } from "@/lib/board-games";

const fields = [
  { name: "name", label: "Nombre", maxLength: 160 },
  { name: "players", label: "Número de jugadores", maxLength: 40, placeholder: "Ej. 2–4" },
  { name: "duration", label: "Duración", maxLength: 40, placeholder: "Ej. 30–45 min" },
] as const;

export function BoardGameForm({ game }: { game?: BoardGame }) {
  const [state, action, pending] = useActionState(saveBoardGameAction, { message: "" });
  const [values, setValues] = useState({
    name: game?.name ?? "",
    players: game?.players ?? "",
    duration: game?.duration ?? "",
    recommended_age: game?.recommended_age?.toString() ?? "",
    description: game?.description ?? "",
    price_clp: game?.price_clp?.toString() ?? "",
    availability: game && Object.hasOwn(boardGameAvailability, game.availability) ? game.availability : "disponible",
  });
  const saveLabel = game ? "Guardar juego" : "Publicar juego";
  function setField(name: keyof typeof values, value: string) {
    setValues(previous => ({ ...previous, [name]: value }));
  }
  function fieldError(name: keyof typeof values) {
    const message = state.errors?.[name]?.[0];
    return message && <span className="text-sm text-destructive">{message}</span>;
  }

  return (
    <form action={action} className="mt-5">
      <input type="hidden" name="id" value={game?.id ?? ""} />
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map(({ name, label, maxLength, ...props }) => (
            <label key={name} className={`grid gap-2 ${name === "name" ? "sm:col-span-2" : ""}`}>
              <span className="pdh-label">{label}</span>
              <input {...props} className="pdh-input" name={name} maxLength={maxLength} required
                value={values[name]} onChange={event => setField(name, event.target.value)} />
              {fieldError(name)}
            </label>
          ))}
          <label className="grid gap-2">
            <span className="pdh-label">Edad recomendada (años)</span>
            <input className="pdh-input" name="recommended_age" type="number" min={0} max={99} step={1} required
              value={values.recommended_age} onChange={event => setField("recommended_age", event.target.value)} />
            {fieldError("recommended_age")}
          </label>
          <label className="grid gap-2">
            <span className="pdh-label">Precio en CLP (opcional)</span>
            <input className="pdh-input" name="price_clp" type="number" min={0} max={2147483647} step={1}
              value={values.price_clp} onChange={event => setField("price_clp", event.target.value)} />
            {fieldError("price_clp")}
          </label>
        </div>
        <label className="grid gap-2">
          <span className="pdh-label">Descripción corta</span>
          <textarea className="pdh-input min-h-28" name="description" maxLength={600} required
            value={values.description} onChange={event => setField("description", event.target.value)} />
          {fieldError("description")}
        </label>
        <label className="grid gap-2">
          <span className="pdh-label">Estado</span>
          <select className="pdh-input" name="availability" value={values.availability}
            onChange={event => setField("availability", event.target.value)}>
            {Object.entries(boardGameAvailability).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {fieldError("availability")}
        </label>
        <div className="grid gap-2" role="group" aria-labelledby="board-game-photo">
          <p className="pdh-label" id="board-game-photo">Foto</p>
          <ImageKitPicker currentUrl={game?.image_url ?? ""} saveLabel={saveLabel}>
            <div className="flex justify-end"><FormSubmitButton label={saveLabel} /></div>
          </ImageKitPicker>
        </div>
        {state.message && <p role="alert" className="text-sm font-semibold text-destructive">{state.message}</p>}
      </fieldset>
    </form>
  );
}
