import { z } from "zod";

export const couriers = { starken: "Starken", chilexpress: "Chilexpress" } as const;
export const shippingDestinations = { sucursal: "Sucursal del courier", domicilio: "Domicilio" } as const;
export const chileRegions = [
  "Arica y Parinacota", "Tarapacá", "Antofagasta", "Atacama", "Coquimbo", "Valparaíso", "Metropolitana de Santiago", "O'Higgins",
  "Maule", "Ñuble", "Biobío", "La Araucanía", "Los Ríos", "Los Lagos", "Aysén", "Magallanes",
] as const;
type Courier = keyof typeof couriers;

const cleanRut = (value: string) => value.replace(/[.\s-]/g, "").toUpperCase();
export function isValidRut(value: string) {
  const rut = cleanRut(value);
  if (!/^\d{7,8}[\dK]$/.test(rut)) return false;
  const sum = [...rut.slice(0, -1)].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 6 + 2), 0);
  const check = 11 - sum % 11;
  return rut.at(-1) === (check === 11 ? "0" : check === 10 ? "K" : String(check));
}
export function formatRut(value: string) {
  const rut = cleanRut(value);
  return rut.slice(0, -1).replace(/\B(?=(\d{3})+$)/g, ".") + "-" + rut.at(-1);
}

export const shippingSchema = z.object({
  courier: z.enum(Object.keys(couriers) as [Courier, ...Courier[]], { message: "Elige el courier." }),
  destination: z.enum(["sucursal", "domicilio"], { message: "Elige dónde quieres recibirlo." }),
  // Los couriers lo piden para entregar un envío por pagar.
  rut: z.string().trim().max(14, "Ingresa un RUT válido.").refine(isValidRut, "Ingresa un RUT válido, por ejemplo 12.345.678-5.").transform(formatRut),
  region: z.enum(chileRegions, { message: "Elige la región." }),
  comuna: z.string().trim().min(2, "Ingresa la comuna.").max(60),
  address: z.string().trim().min(3, "Ingresa la dirección o la sucursal.").max(200),
});
export type Shipping = z.infer<typeof shippingSchema>;
/** Los pedidos anteriores a los envíos no traen estos campos: son retiro en tienda. */
export type OrderDelivery = { delivery_method?: string; shipping?: Shipping | null };

export const isShipping = (order: OrderDelivery) => order.delivery_method === "shipping";
export const shippingTotalLabel = "Por pagar";
export const shippingNotice = (courier: Courier) =>
  `Envío por pagar: el costo no está incluido en el total. Lo pagas tú directamente a ${couriers[courier]} al recibir o retirar el paquete.`;

/** Texto que se guarda con el pedido y se muestra al cliente. El RUT solo lo ve la tienda. */
export function shippingLines(shipping: Shipping) {
  return [
    `Envío por pagar vía ${couriers[shipping.courier]} a ${shipping.destination === "sucursal" ? "sucursal" : "domicilio"}: ${shipping.address}, ${shipping.comuna}, ${shipping.region}.`,
    shippingNotice(shipping.courier),
    "Despachamos una vez confirmado el pago de tu pedido.",
  ];
}

export const sameShipping = (a: Shipping | null | undefined, b: Shipping | null | undefined) =>
  !a || !b ? !a && !b : (Object.keys(shippingSchema.shape) as (keyof Shipping)[]).every(key => a[key] === b[key]);
