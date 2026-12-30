import { z } from "zod";
import { legalUpdatedAt } from "@/lib/legal";
import { isShipping, sameShipping, shippingSchema, type OrderDelivery } from "@/lib/shipping";

export const maxCartItems = 30;
export const maxQuantity = 99;
export const contractVersion = "compras-" + legalUpdatedAt;
export const pickupDetails = "Retiro sin costo en tienda, dentro del horario de atención, desde el siguiente día hábil de apertura tras la aprobación del pago.";
export const cartItemSchema = z.object({
  type: z.enum(["product", "pokemon-single"]),
  id: z.string().uuid().transform(id => id.toLowerCase()),
  quantity: z.number().int().min(1).max(maxQuantity),
});
export type CartItem = z.infer<typeof cartItemSchema>;
export type CartLine = CartItem & { name: string; unitPrice: number; stock: number };
export type QuoteProduct = Pick<CartItem, "type" | "id"> & { name: string; image: string | null; href: string | null; stock: number | null; issue: string | null };
export type Quote = { lines: CartLine[]; total: number; issues: string[]; products?: QuoteProduct[] };
export const cartSchema = z.array(cartItemSchema).min(1).max(maxCartItems)
  .refine(items => new Set(items.map(cartKey)).size === items.length);
export const checkoutContactSchema = z.object({
  name: z.string().trim().min(2, "Ingresa tu nombre completo.").max(120),
  email: z.email({ message: "Ingresa un correo válido." }).max(150),
  phone: z.string().trim().regex(/^\+?[\d\s()-]{7,22}$/, "Ingresa un teléfono válido.").refine(v => v.replace(/\D/g, "").length >= 7, "Ingresa al menos 7 dígitos."),
});
export const checkoutSchema = checkoutContactSchema.extend({
  id: z.string().uuid(),
  items: cartSchema,
  expectedPrices: z.array(z.number().int().positive()).max(maxCartItems),
  expectedNames: z.array(z.string().min(1).max(1000)).max(maxCartItems),
  expectedTotal: z.number().int().positive().max(2147483647),
  registered: z.boolean(),
  /** null = retiro en tienda. */
  shipping: shippingSchema.nullish().transform(value => value ?? null),
  accepted: z.literal(true),
  version: z.literal(contractVersion),
});
export type Checkout = z.infer<typeof checkoutSchema>;
export const cartKey = (item: Pick<CartItem, "type" | "id">) => item.type + ":" + item.id;
export const clp = (amount: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(amount);
export function canBuy(price: number | null, stock: number | null, availability = "disponible") {
  return Number.isSafeInteger(price) && price! > 0 && Number.isSafeInteger(stock) && stock! > 0 && availability === "disponible";
}
export function parseCart(raw: string | null): CartItem[] {
  try {
    const parsed = cartSchema.safeParse(JSON.parse(raw ?? "[]"));
    return parsed.success ? parsed.data : [];
  } catch { return []; }
}
export function quoteMatches(quote: Quote, input: Checkout) {
  return !quote.issues.length && quote.total === input.expectedTotal
    && quote.lines.length === input.items.length && quote.lines.length === input.expectedPrices.length && quote.lines.length === input.expectedNames.length
    && quote.lines.every((line, i) => cartKey(line) === cartKey(input.items[i]) && line.quantity === input.items[i].quantity && line.unitPrice === input.expectedPrices[i] && line.name === input.expectedNames[i]);
}
export function sameOrderRequest(order: { user_id: string | null; customer_name: string; customer_email: string; customer_phone: string; items: CartLine[]; total_clp: number; terms_version: string } & OrderDelivery, input: Checkout, userId: string | null, email: string) {
  return order.user_id === userId && input.registered === !!userId
    && order.customer_name === input.name && order.customer_email.toLowerCase() === email.toLowerCase()
    && order.customer_phone === input.phone && order.terms_version === input.version
    && sameShipping(isShipping(order) ? order.shipping : null, input.shipping)
    && quoteMatches({ lines: order.items, total: order.total_clp, issues: [] }, input);
}
export const orderLabels: Record<string, string> = {
  awaiting_approval: "Pendiente de aprobación de la tienda", declined: "Pedido no aprobado",
  creating: "Preparando pago", awaiting_payment: "Esperando pago", pending: "Pago en verificación",
  paid: "Pago aprobado", cancelled: "Pedido cancelado / pago no completado", refunded: "Reembolsado", review: "Requiere revisión de la tienda",
};

type OrderProgress = { status: string; mp_status?: string | null };
/** Mercado Pago declined the card; the same link may still accept another attempt. */
export const paymentRejected = ({ status, mp_status }: OrderProgress) =>
  status === "awaiting_payment" && /^(?:failed(?::|$)|action_required:waiting_retry$)/.test(mp_status ?? "");
export const orderTitle = (order: OrderProgress) => paymentRejected(order) ? "Pago rechazado" : orderLabels[order.status];
export const cancellationInProgress = (order: { status: string; cancellation_requested_at: string | null; stock_reserved: boolean; fulfilled_at: string | null }) =>
  !!order.cancellation_requested_at && order.stock_reserved && !order.fulfilled_at && order.status !== "refunded";
export const orderNumber = (id: string) => id.slice(0, 8).toUpperCase();
