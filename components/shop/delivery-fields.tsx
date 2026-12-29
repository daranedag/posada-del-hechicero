"use client";

import { Store, Truck } from "lucide-react";
import { brand } from "@/lib/brand";
import { pickupDetails } from "@/lib/shop";
import { chileRegions, couriers, shippingDestinations, shippingNotice, type Shipping } from "@/lib/shipping";

export type DeliveryMethod = "pickup" | "shipping";
export type ShippingDraft = Record<Exclude<keyof Shipping, "courier" | "destination">, string> & Pick<Shipping, "courier" | "destination">;
export type ShippingErrors = Partial<Record<keyof Shipping, string>>;
export const emptyShipping: ShippingDraft = { courier: "starken", destination: "sucursal", rut: "", region: "", comuna: "", address: "" };

const option = "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold";
const selected = (active: boolean) => active ? "border-primary bg-secondary" : "border-input";

export function DeliveryFields({ method, onMethod, value, onChange, errors }: {
  method: DeliveryMethod; onMethod: (method: DeliveryMethod) => void;
  value: ShippingDraft; onChange: (value: ShippingDraft) => void; errors: ShippingErrors;
}) {
  const set = (changes: Partial<ShippingDraft>) => onChange({ ...value, ...changes });
  const describe = (field: keyof Shipping) => ({ "aria-invalid": !!errors[field], "aria-describedby": errors[field] ? `checkout-error-${field}` : undefined });
  const error = (field: keyof Shipping) => errors[field] && <p id={`checkout-error-${field}`} className="text-sm text-destructive">{errors[field]}</p>;
  const branch = value.destination === "sucursal";
  return <>
    <fieldset className="grid gap-2">
      <legend className="mb-2 font-bold">¿Cómo quieres recibir tu pedido?</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {([["pickup", Store, "Retiro en tienda", "Gratis, en Valdivia"], ["shipping", Truck, "Envío a regiones", "Por pagar: lo pagas tú al recibir"]] as const).map(([id, Icon, title, help]) =>
          <label key={id} className={`flex cursor-pointer items-start gap-3 rounded-lg border-2 p-3 text-sm ${selected(method === id)}`}>
            <input type="radio" name="delivery" value={id} checked={method === id} onChange={() => onMethod(id)} className="mt-1 size-4 shrink-0 accent-primary" />
            <span className="min-w-0"><span className="flex items-center gap-2 font-bold"><Icon aria-hidden="true" className="size-4 shrink-0 text-ornament" />{title}</span><span className="text-muted-foreground">{help}</span></span>
          </label>)}
      </div>
    </fieldset>
    {method === "pickup" ? <div className="rounded-lg border border-input p-3 text-sm"><p className="font-bold">{brand.address}</p><p className="mt-1 text-muted-foreground">{pickupDetails} {brand.hours}</p></div>
      : <div className="grid gap-4 rounded-lg border border-input p-3 sm:p-4">
        <p className="rounded-lg bg-secondary p-3 text-sm font-semibold">{shippingNotice(value.courier)}</p>
        <fieldset className="grid gap-2"><legend className="pdh-label mb-2">Courier</legend><div className="grid grid-cols-2 gap-2">
          {Object.entries(couriers).map(([id, label]) => <label key={id} className={`${option} ${selected(value.courier === id)}`}><input type="radio" name="courier" checked={value.courier === id} onChange={() => set({ courier: id as Shipping["courier"] })} className="size-4 accent-primary" />{label}</label>)}
        </div></fieldset>
        <fieldset className="grid gap-2"><legend className="pdh-label mb-2">¿Dónde lo recibes?</legend><div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(shippingDestinations).map(([id, label]) => <label key={id} className={`${option} ${selected(value.destination === id)}`}><input type="radio" name="destination" checked={value.destination === id} onChange={() => set({ destination: id as Shipping["destination"], address: "" })} className="size-4 accent-primary" />{label}</label>)}
        </div></fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1"><label htmlFor="checkout-region" className="pdh-label">Región</label>
            <select id="checkout-region" name="region" required autoComplete="address-level1" className="pdh-input" value={value.region} onChange={e => set({ region: e.target.value })} {...describe("region")}><option value="" disabled>Elige una región</option>{chileRegions.map(region => <option key={region}>{region}</option>)}</select>{error("region")}</div>
          <div className="grid gap-1"><label htmlFor="checkout-comuna" className="pdh-label">Comuna</label>
            <input id="checkout-comuna" name="comuna" required maxLength={60} autoComplete="address-level2" className="pdh-input" value={value.comuna} onChange={e => set({ comuna: e.target.value })} {...describe("comuna")} />{error("comuna")}</div>
        </div>
        <div className="grid gap-1"><label htmlFor="checkout-address" className="pdh-label">{branch ? "Sucursal donde lo retiras" : "Dirección (calle, número, depto.)"}</label>
          <input id="checkout-address" name="address" required maxLength={200} autoComplete={branch ? "off" : "street-address"} placeholder={branch ? `Nombre o dirección de la sucursal ${couriers[value.courier]}` : undefined} className="pdh-input" value={value.address} onChange={e => set({ address: e.target.value })} {...describe("address")} />{error("address")}</div>
        <div className="grid gap-1"><label htmlFor="checkout-rut" className="pdh-label">RUT de quien recibe</label>
          <input id="checkout-rut" name="rut" required maxLength={14} autoComplete="off" spellCheck={false} placeholder="12.345.678-5" className="pdh-input" value={value.rut} onChange={e => set({ rut: e.target.value })} {...describe("rut")} />{error("rut")}
          <p className="text-xs text-muted-foreground">El courier lo pide para entregarte el paquete. Solo lo usamos para este envío.</p></div>
      </div>}
  </>;
}
