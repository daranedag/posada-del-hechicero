import "server-only";

const api = "https://api.mercadopago.com";

export class MercadoPagoError extends Error {}

function token() {
  const value = process.env.MP_ACCESS_TOKEN?.trim();
  if (!value) throw new MercadoPagoError("Falta MP_ACCESS_TOKEN.");
  return value;
}

export function appUrl() {
  const value = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (!value || !value.startsWith("https://")) throw new MercadoPagoError("NEXT_PUBLIC_APP_URL debe ser la URL https del sitio.");
  return value;
}

export function mercadoPagoConfigured() {
  return !!process.env.MP_ACCESS_TOKEN?.trim() && !!process.env.MP_WEBHOOK_SECRET?.trim();
}

async function call<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
      ...(init.idempotencyKey ? { "X-Idempotency-Key": init.idempotencyKey } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    // No registrar el cuerpo: puede traer datos del pagador.
    throw new MercadoPagoError(`Mercado Pago respondió ${response.status} en ${path.split("?")[0].replace(/\d+/g, ":id")}.`);
  }
  return response.json() as Promise<T>;
}

export interface PreferenceInput {
  orderId: string;
  orderNumber: number;
  expiresAt: string;
  payer: { name: string; email: string };
  items: { id: string; title: string; quantity: number; unitPrice: number }[];
}

/** Crea la preferencia de Checkout Pro. El cobro queda atado al pedido con external_reference. */
export async function createPreference(input: PreferenceInput) {
  const base = appUrl();
  const back = `${base}/tienda/pedido/${input.orderId}`;
  const body = {
    items: input.items.map(item => ({
      id: item.id, title: item.title.slice(0, 250), quantity: item.quantity, unit_price: item.unitPrice, currency_id: "CLP",
    })),
    payer: { name: input.payer.name, email: input.payer.email },
    external_reference: input.orderId,
    back_urls: { success: back, pending: back, failure: back },
    auto_return: "approved",
    notification_url: `${base}/api/mercadopago/webhook`,
    statement_descriptor: "POSADA HECHICERO",
    expires: true,
    // Formato aceptado por la API: fecha ISO con desfase explícito.
    expiration_date_to: new Date(input.expiresAt).toISOString().replace("Z", "+00:00"),
    metadata: { order_number: input.orderNumber },
  };
  const result = await call<{ id: string; init_point: string }>("/checkout/preferences", {
    method: "POST", body: JSON.stringify(body), idempotencyKey: `pref-${input.orderId}`,
  });
  if (!result.id || !result.init_point?.startsWith("https://")) throw new MercadoPagoError("Preferencia inválida.");
  return result;
}

export interface MercadoPagoPayment {
  id: number;
  status: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
}

/** Lee un pago directamente desde la API: es la única fuente confiable de su estado. */
export async function getPayment(paymentId: string) {
  if (!/^\d{1,20}$/.test(paymentId)) throw new MercadoPagoError("Identificador de pago inválido.");
  return call<MercadoPagoPayment>(`/v1/payments/${paymentId}`);
}

export const checkoutUrl = (preferenceId: string) =>
  `https://www.mercadopago.cl/checkout/v1/redirect?pref_id=${encodeURIComponent(preferenceId)}`;
