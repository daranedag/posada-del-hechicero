"use client";

import { AdminActionForm } from "@/components/admin-action-form";
import Image from "@/components/site-image";
import { useActionState, useState } from "react";
import { saveBoardGameAction } from "@/app/admin/juegos-de-mesa/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import { ImageKitPicker } from "@/components/imagekit-picker";
import { boardGameAvailabilityLabels, productCatalogs, stockAvailability, type AdminBoardGame, type ProductCatalogKey } from "@/lib/board-games";
import type { ImageKitAsset } from "@/lib/imagekit";
import { physicalStock } from "@/lib/inventory";
import { maxCost } from "@/lib/margin";
import { maxMinStock } from "@/lib/stock-view";

const fields = [
  { name: "name", label: "Nombre", maxLength: 160 },
  { name: "players", label: "Número de jugadores", maxLength: 40, placeholder: "Ej. 2–4" },
  { name: "duration", label: "Duración", maxLength: 40, placeholder: "Ej. 30–45 min" },
] as const;

export function BoardGameForm({ game, cost, catalog }: { game?: AdminBoardGame; cost: number | null; catalog: ProductCatalogKey }) {
  const [destination, setDestination] = useState(catalog);
  const { item, category } = productCatalogs[destination];
  const isBoardGame = category === "board-game";
  const [state, action, pending] = useActionState(saveBoardGameAction, { message: "" });
  const [images, setImages] = useState(() => game?.images.map((image, index) => ({
    ...image,
    reference: `existing:${index}`,
  })) ?? []);
  const [published, setPublished] = useState(game?.published ?? true);
  const [galleryMessage, setGalleryMessage] = useState("");
  const [values, setValues] = useState({
    name: game?.name ?? "",
    players: game?.players ?? "",
    duration: game?.duration ?? "",
    recommended_age: game?.recommended_age?.toString() ?? "",
    description: game?.description ?? "",
    price_clp: game?.price_clp?.toString() ?? "",
    stock: game ? physicalStock(game.stock, game.reserved_stock)?.toString() ?? "" : "",
    cost_clp: cost?.toString() ?? "",
    min_stock: game?.min_stock?.toString() ?? "",
    availability: game?.availability ?? "disponible",
  });
  const saveLabel = `${game || !published ? "Guardar" : "Publicar"} ${item}`;
  const reserved = game?.reserved_stock ?? 0;
  const available = values.stock === "" ? null : Math.max(0, Number(values.stock) - reserved);
  function setField(name: keyof typeof values, value: string) {
    setValues(previous => ({ ...previous, [name]: value }));
  }
  function fieldError(name: keyof typeof values | "images") {
    const message = state.errors?.[name]?.[0];
    return message && <span className="text-sm text-destructive">{message}</span>;
  }
  function addImage(file: ImageKitAsset) {
    const key = `imagekit:${file.fileId}`;
    if (images.some(image => image.image_url === file.url || image.image_key === key)) {
      setGalleryMessage("Esta imagen ya está en la galería."); return;
    }
    setImages(previous => {
      if (previous.some(image => image.image_url === file.url || image.image_key === key) || previous.length >= 50) return previous;
      return [...previous, { reference: key, image_url: file.url, image_key: key }];
    });
    setGalleryMessage("");
  }

  return (
    <AdminActionForm action={action} className="mt-5">
      <input type="hidden" name="id" value={game?.id ?? ""} />
      <input type="hidden" name="version" value={game?.version ?? ""} />
      <input type="hidden" name="catalog" value={catalog} />
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        <label className="grid gap-2">
          <span className="pdh-label">Catálogo de destino</span>
          <select className="pdh-input" name="destination_catalog" value={destination} onChange={event => setDestination(event.target.value as ProductCatalogKey)}>
            {Object.entries(productCatalogs).map(([key, value]) => <option key={key} value={key}>{value.title}</option>)}
          </select>
          {game && destination !== catalog && <span className="text-sm text-muted-foreground">Al guardar se trasladará el producto, conservando sus datos y fotos.</span>}
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-input p-4">
          <input type="checkbox" name="published" className="mt-0.5 size-5 shrink-0 accent-primary" checked={published}
            onChange={event => setPublished(event.target.checked)} />
          <span className="grid gap-1">
            <span className="font-semibold">Mostrar en la web</span>
            <span className="text-sm text-muted-foreground">{published
              ? "Aparece en el catálogo público."
              : "Los clientes no lo ven ni pueden comprarlo online. Sigue con su stock en la caja y el inventario. Solo el nombre es obligatorio."}</span>
            {!published && reserved > 0 && <span className="text-sm">Los pedidos online que ya lo reservaron siguen su curso.</span>}
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-input p-4">
          <input type="checkbox" name="quick_sale" className="mt-0.5 size-5 shrink-0 accent-primary" defaultChecked={game?.quick_sale ?? false} />
          <span className="grid gap-1">
            <span className="font-semibold">Botón rápido en la caja</span>
            <span className="text-sm text-muted-foreground">Se agrega a la venta con un toque, sin escanear ni buscar. Úsalo en pocos productos, los que no traen código.</span>
          </span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {(isBoardGame ? fields : fields.slice(0, 1)).map(({ name, label, maxLength, ...props }) => (
            <label key={name} className={`grid gap-2 ${name === "name" ? "sm:col-span-2" : ""}`}>
              <span className="pdh-label">{label}</span>
              <input {...props} className="pdh-input" name={name} maxLength={maxLength} required={published || name === "name"}
                value={values[name]} onChange={event => setField(name, event.target.value)} />
              {fieldError(name)}
            </label>
          ))}
          {isBoardGame && <label className="grid gap-2">
            <span className="pdh-label">Edad recomendada (años)</span>
            <input className="pdh-input" name="recommended_age" type="number" min={0} max={99} step={1} required={published}
              value={values.recommended_age} onChange={event => setField("recommended_age", event.target.value)} />
            {fieldError("recommended_age")}
          </label>}
          <label className="grid gap-2">
            <span className="pdh-label">Precio en CLP (opcional)</span>
            <input className="pdh-input" name="price_clp" type="number" min={0} max={2147483647} step={1}
              value={values.price_clp} onChange={event => setField("price_clp", event.target.value)} />
            {fieldError("price_clp")}
          </label>
          <label className="grid content-start gap-2">
            <span className="pdh-label">Costo de compra con IVA (opcional)</span>
            <input className="pdh-input" name="cost_clp" type="number" min={0} max={maxCost} step={1}
              value={values.cost_clp} onChange={event => setField("cost_clp", event.target.value)} />
            <span className="text-xs text-muted-foreground">Lo que pagas por unidad. Solo lo ves tú y sirve para calcular la ganancia.</span>
            {fieldError("cost_clp")}
          </label>
          <label className="grid gap-2">
            <span className="pdh-label">Stock físico total (unidades)</span>
            <input className="pdh-input" name="stock" type="number" min={reserved} max={2147483647} step={1} required={reserved > 0}
              value={values.stock} onChange={event => setField("stock", event.target.value)} placeholder="Sin informar" />
            <span className="text-xs text-muted-foreground">Incluye las unidades apartadas para pedidos. No cuentes productos ya entregados. Vacío = sin informar (o 0 si el estado es Agotado y no hay reservas).</span>
            <span className="text-sm font-semibold">{reserved} reservadas · {available === null ? "Disponibilidad sin informar" : `${available} libres para venta`}</span>
            {reserved > 0 && <span className="text-xs text-muted-foreground">No vendas las unidades reservadas presencialmente. Resuelve los pedidos antes de eliminar o cambiar la identidad del producto.</span>}
            {fieldError("stock")}
          </label>
          <label className="grid content-start gap-2">
            <span className="pdh-label">Stock mínimo (opcional)</span>
            <input className="pdh-input" name="min_stock" type="number" min={0} max={maxMinStock} step={1}
              value={values.min_stock} onChange={event => setField("min_stock", event.target.value)} placeholder="Avisar solo al agotarse" />
            <span className="text-xs text-muted-foreground">Aparece en «Por reponer» cuando queden estas unidades o menos para vender.</span>
            {fieldError("min_stock")}
          </label>
        </div>
        <label className="grid gap-2">
          <span className="pdh-label">Descripción corta</span>
          <textarea className="pdh-input min-h-28" name="description" maxLength={600} required={published}
            value={values.description} onChange={event => setField("description", event.target.value)} />
          {fieldError("description")}
        </label>
        <label className="grid gap-2">
          <span className="pdh-label">Estado</span>
          <select className="pdh-input" name="availability" value={values.availability}
            onChange={event => setField("availability", event.target.value)}>
            {Object.entries(boardGameAvailabilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {fieldError("availability")}
          {available !== null && stockAvailability(values.availability, available) !== values.availability && <span className="text-sm text-muted-foreground">Al guardar, el estado pasará a {boardGameAvailabilityLabels[stockAvailability(values.availability, available)]} según el stock libre.</span>}
        </label>
        <div className="grid gap-3" role="group" aria-labelledby="board-game-photos">
          <p className="pdh-label" id="board-game-photos">Imágenes del {item}</p>
          <p className="text-xs text-muted-foreground">{images.length}/50 fotos. Puedes seleccionar varios archivos a la vez o añadir fotos después.</p>
          {isBoardGame && <p className="text-sm text-muted-foreground">El catálogo muestra las dos primeras fotos. Usa imágenes distintas, en proporción 1:1 y sin fondo blanco. Las demás fotos guardadas se conservan.</p>}
          {images.length > 0 && (
            <ol className="grid gap-2">
              {images.map((image, index) => (
                <li key={image.reference} className="flex flex-wrap items-center gap-3 rounded-lg border border-input p-2">
                  <input type="hidden" name="images" value={image.reference} />
                  <div className="relative size-16 shrink-0 overflow-hidden rounded bg-secondary">
                    <Image src={image.image_url} alt="" fill sizes="64px" className="object-contain" />
                  </div>
                  <span className="text-sm font-semibold">{index === 0 ? "Portada" : `Imagen ${index + 1}`}</span>
                  <div className="ml-auto flex flex-wrap gap-3">
                    {index > 0 && (
                      <button type="button" className="text-sm font-semibold underline underline-offset-4"
                        aria-label={`Usar imagen ${index + 1} como portada`}
                        onClick={() => setImages([image, ...images.filter(item => item.reference !== image.reference)])}>
                        Usar como portada
                      </button>
                    )}
                    <button type="button" className="text-sm font-semibold text-destructive underline underline-offset-4"
                      aria-label={index === 0 ? "Quitar portada" : `Quitar imagen ${index + 1}`}
                      onClick={() => {
                        setImages(images.filter(item => item.reference !== image.reference));
                        setGalleryMessage("");
                      }}>
                      Quitar
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {galleryMessage && <p role="status" className="text-sm text-muted-foreground">{galleryMessage}</p>}
          {fieldError("images")}
          <ImageKitPicker onSelect={addImage} multiple maxFiles={Math.max(0, 50 - images.length)} saveLabel={saveLabel}>
            <fieldset disabled={published && images.length === 0 && (!game?.published || game.images.length > 0)} className="flex min-w-0 justify-end">
              <FormSubmitButton label={saveLabel} />
            </fieldset>
          </ImageKitPicker>
        </div>
        {state.message && <p role="alert" className="text-sm font-semibold text-destructive">{state.message}</p>}
      </fieldset>
    </AdminActionForm>
  );
}
