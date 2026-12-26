import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const money = z.union([z.number(), z.string().regex(/^\d+(?:\.\d+)?$/).transform(Number)])
  .pipe(z.number().finite().nonnegative());
export const mpResponse = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  external_reference: z.string().uuid(),
  status: z.string(),
  status_detail: z.string().optional(),
  total_amount: money,
  total_paid_amount: money.nullable().transform(value => value ?? undefined).optional(),
  currency_id: z.string().optional(),
  currency: z.string().optional(),
  checkout_url: z.string().optional(),
  created_date: z.string().optional(),
  version: z.coerce.number().int().nonnegative().optional(),
}).transform(({ currency, ...order }) => ({ ...order,
  currency_id: order.currency_id && currency && order.currency_id !== currency ? "invalid" : order.currency_id ?? currency,
}));

export function paymentItems(items: { name: string; quantity: number; unitPrice: number }[]) {
  // external_code is optional and limited to 30 characters; catalogue UUIDs have 36.
  return items.map(line => ({ title: line.name.slice(0, 120), quantity: line.quantity, unit_price: String(line.unitPrice) }));
}
export type RemoteOrder = z.infer<typeof mpResponse>;

// The first create attempt is persisted before POST; subsequent attempts are
// limited to the 24-hour approval window. Include a margin for clock skew.
export function orderSearchPath(reference: string, attemptedAt: string, now = Date.now()) {
  const attempted = Date.parse(attemptedAt);
  if (!Number.isFinite(attempted) || attempted > now) return null;
  const day = 24 * 60 * 60 * 1000;
  const params = new URLSearchParams({ external_reference: reference,
    begin_date: new Date(attempted - day).toISOString(),
    end_date: new Date(Math.min(now, attempted + 2 * day)).toISOString(), limit: "20", offset: "0" });
  return `/v1/orders?${params}`;
}

// The official Orders SDK represents paging.total/total_pages/offset/limit
// as strings. Accept digit strings as well as numbers, not null/blank/booleans.
const pagingInteger = z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)])
  .pipe(z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER));
const searchResponse = z.object({
  data: z.array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/), external_reference: z.string() })).nullish(),
  paging: z.object({ total: pagingInteger.optional(), total_count: pagingInteger.optional(),
    total_pages: pagingInteger.optional(), offset: pagingInteger.optional(), limit: pagingInteger.optional(),
    has_more: z.boolean().optional() }).optional(),
});

/** Never select a candidate when the result is ambiguous or the filter was ignored. */
export function selectOrderSearchResult(payload: unknown, reference: string):
  { kind: "found"; id: string } | { kind: "none" | "ambiguous" } | { kind: "invalid"; reason: string } {
  const parsed = searchResponse.safeParse(payload);
  if (!parsed.success) return { kind: "invalid", reason: `formato: ${parsed.error.issues.map(issue => issue.path.join(".") || "respuesta").slice(0, 5).join(", ")}` };
  const { data, paging } = parsed.data;
  const totals = [paging?.total, paging?.total_count].filter((total): total is number => total !== undefined);
  if (data?.some(row => row.external_reference !== reference)) return { kind: "invalid", reason: "referencia distinta" };
  if ((data?.length ?? 0) > 1 || totals.some(total => total > 1) || (paging?.total_pages ?? 0) > 1 || paging?.has_more) return { kind: "ambiguous" };
  // An empty or omitted list is only meaningful with an explicit zero count.
  if (!data?.length && (!totals.length || totals.some(total => total !== 0))) return { kind: "invalid", reason: "ausencia de órdenes no confirmada" };
  const rows = data ?? [];
  if ((paging?.offset ?? 0) !== 0 || totals.some(total => total !== rows.length) || (paging?.total_pages === 0 && rows.length > 0) || (paging?.limit !== undefined && paging.limit < rows.length))
    return { kind: "invalid", reason: "paginación inconsistente" };
  return rows.length === 1 ? { kind: "found", id: rows[0].id } : { kind: "none" };
}

type LocalOrder = {
  id: string; mp_order_id: string | null; mp_version: string; total_clp: number;
  status: string; stock_reserved: boolean; approved_at: string | null; paid_at?: string | null; mp_status?: string | null; no_payment_cancelled_at?: string | null;
};
const hour = 60 * 60 * 1000;
/** Links last 24 hours (expiration_time P1D). Without the provider's creation
 * date, assume the latest possible one: creation is retried for up to 24 hours
 * after approval. Both cases include one hour of margin. */
export function linkExpired(approvedAt: string | null, createdDate?: string, now = Date.now()) {
  const approved = Date.parse(approvedAt ?? "");
  if (!Number.isFinite(approved)) return false;
  const created = Date.parse(createdDate ?? "");
  return now >= (Number.isFinite(created) ? Math.max(created, approved) + 25 * hour : approved + 49 * hour);
}
export function checkoutUrl(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && /^(?:[a-z0-9-]+\.)*mercadopago\.(?:cl|com|com\.ar|com\.br|com\.mx)$/i.test(url.hostname) ? url.toString() : null;
  } catch { return null; }
}
export function verifySignature(signature: string | null, requestId: string | null, dataId: string | null, secret: string, allowLiteralId = false) {
  if (!signature || !requestId || !dataId || !secret || !/^[A-Za-z0-9_-]{1,100}$/.test(dataId)) return false;
  const parts = new Map(signature.split(",").map(part => part.trim().split("=", 2) as [string,string]));
  const ts = parts.get("ts"), v1 = parts.get("v1");
  if (!ts || !/^\d{1,16}$/.test(ts) || !v1 || !/^[a-f0-9]{64}$/i.test(v1)) return false;
  const received = Buffer.from(v1, "hex");
  const matches = (id: string) => timingSafeEqual(received, createHmac("sha256", secret)
    .update(`id:${id};request-id:${requestId};ts:${ts};`).digest());
  const normalized = dataId.toLowerCase();
  if (matches(normalized)) return true;
  // Preview-only compatibility probe: the simulator may sign the original ID.
  // Both forms still require the same shared secret and the exact request ID/timestamp.
  return allowLiteralId && dataId !== normalized && matches(dataId);
}
export function classifyRemote(order: LocalOrder, remote: RemoteOrder, now = Date.now()) {
  if (!order.approved_at || ["awaiting_approval","declined"].includes(order.status)) return null;
  if (remote.external_reference !== order.id || (order.mp_order_id && remote.id !== order.mp_order_id)
    || (remote.version !== undefined && remote.version < Number(order.mp_version))) return null;
  if (remote.total_amount !== order.total_clp || (remote.currency_id && remote.currency_id !== "CLP")) return "review";
  // A late provider order after exceptional cancellation must never recreate a
  // reservation, issue a link or mark the order as deliverable.
  if (order.no_payment_cancelled_at) return remote.status === "canceled" && remote.total_paid_amount === 0 ? "cancelled" : "review";
  const reversalReview = order.status === "review" && (order.paid_at || order.mp_status?.startsWith("charged_back") || order.mp_status === "processed:partially_refunded");
  if (order.status === "review" && order.mp_status?.split(":")[0] === "canceled" && remote.status !== "canceled") return null;
  if (remote.status === "processed" && remote.status_detail === "accredited") {
    if (remote.currency_id !== "CLP" || remote.total_paid_amount !== order.total_clp || !order.stock_reserved) return "review";
    if (order.status === "refunded" || reversalReview) return null;
    return "paid";
  }
  if (remote.status === "refunded") return remote.status_detail === "refunded" && remote.currency_id === "CLP" ? "refunded" : "review";
  if (remote.status === "charged_back" || (remote.status === "processed" && remote.status_detail === "partially_refunded")) return "review";
  if (["paid", "refunded", "cancelled"].includes(order.status) || order.paid_at || reversalReview) return null;
  if (remote.status === "canceled") return remote.total_paid_amount === 0 ? "cancelled" : "review";
  if (order.status === "review") {
    // A recovered, verified, unpaid remote order can resume reconciliation;
    // an already paid/fulfilled incident must remain under manual review.
    if (!order.stock_reserved) return null;
  }
  if (remote.status === "failed") {
    if (remote.total_paid_amount !== 0) return "review";
    // Mercado Pago does not cancel failed orders. Once the link can no longer be
    // paid, the verified failure without a charge is final.
    return linkExpired(order.approved_at, remote.created_date, now) ? "cancelled" : "awaiting_payment";
  }
  // A declined card that may be retried is still an unpaid link, not a payment under review.
  if (remote.status === "created" || (remote.status === "action_required" && remote.status_detail === "waiting_retry")) return "awaiting_payment";
  return "pending";
}
