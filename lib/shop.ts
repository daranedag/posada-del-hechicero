import { z } from "zod";

/** Producto en el carrito de compra. El precio es solo referencial: el servidor recalcula con la base de datos. */
export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  /** Stock visible al agregarlo; el servidor vuelve a validar al pagar. */
  max: number;
  href: string;
}

export const cartLimit = 30;
export const maxQuantity = 99;
/** Minutos que un pedido retiene el stock mientras se paga. */
export const reservationMinutes = 30;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un producto se puede comprar online si tiene precio y stock cargado y disponible. */
export function canBuyOnline(product: { price_clp: number | null; stock: number | null; availability: string }) {
  return product.price_clp !== null && product.price_clp > 0 && product.stock !== null && product.stock > 0
    && (product.availability === "disponible" || product.availability === "agotado");
}

export function parseCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is CartItem => typeof item === "object" && item !== null
      && typeof item.id === "string" && uuid.test(item.id) && typeof item.name === "string" && typeof item.href === "string"
      && Number.isInteger(item.price) && Number.isInteger(item.quantity) && Number.isInteger(item.max)
      && item.quantity >= 1 && item.max >= 1)
      .map(item => ({ ...item, quantity: Math.min(item.quantity, item.max, maxQuantity) }))
      .slice(0, cartLimit);
  } catch {
    return [];
  }
}

export function addToCart(items: CartItem[], item: Omit<CartItem, "quantity">, quantity = 1): CartItem[] {
  const existing = items.find(entry => entry.id === item.id);
  if (existing) {
    return items.map(entry => entry.id === item.id
      ? { ...entry, ...item, quantity: Math.min(entry.quantity + quantity, item.max, maxQuantity) } : entry);
  }
  return [...items, { ...item, quantity: Math.min(quantity, item.max, maxQuantity) }].slice(-cartLimit);
}

export function setCartQuantity(items: CartItem[], id: string, quantity: number): CartItem[] {
  if (quantity < 1) return items.filter(item => item.id !== id);
  return items.map(item => item.id === id ? { ...item, quantity: Math.min(Math.floor(quantity), item.max, maxQuantity) } : item);
}

export const cartTotal = (items: CartItem[]) => items.reduce((sum, item) => sum + item.price * item.quantity, 0);
export const cartCount = (items: CartItem[]) => items.reduce((sum, item) => sum + item.quantity, 0);

const text = (max: number) => z.string().trim().max(max);
export const checkoutSchema = z.object({
  items: z.array(z.object({
    productId: z.string().regex(uuid),
    quantity: z.number().int().min(1).max(maxQuantity),
  })).min(1).max(cartLimit),
  customer: z.object({
    name: text(120).min(2, "Escribe tu nombre."),
    email: z.string().trim().max(200).email("Revisa tu correo."),
    phone: text(40).min(8, "Escribe un teléfono de contacto."),
    rut: text(20).optional().default(""),
    delivery: z.enum(["retiro", "envio"]),
    address: text(300).optional().default(""),
    commune: text(80).optional().default(""),
    region: text(80).optional().default(""),
    notes: text(500).optional().default(""),
    acceptTerms: z.literal(true, { message: "Debes aceptar los términos y condiciones." }),
  }).refine(c => c.delivery === "retiro" || (c.address.length > 0 && c.commune.length > 0),
    { message: "Para envío necesitamos dirección y comuna.", path: ["address"] }),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const orderStatusLabels = {
  pending: "Esperando pago",
  paid: "Pagado",
  paid_no_stock: "Pagado sin stock (revisar)",
  preparing: "En preparación",
  ready: "Listo para retiro",
  shipped: "Enviado",
  delivered: "Entregado",
  expired: "Vencido sin pago",
  cancelled: "Cancelado",
} as const;
export type OrderStatus = keyof typeof orderStatusLabels;

export const deliveryLabels = { retiro: "Retiro en tienda", envio: "Envío por pagar (Starken o Chilexpress)" } as const;
