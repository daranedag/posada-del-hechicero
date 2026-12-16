import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const mpResponse = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  external_reference: z.string().uuid(),
  status: z.string(),
  status_detail: z.string().optional(),
  total_amount: z.coerce.number(),
  total_paid_amount: z.coerce.number().optional(),
  currency_id: z.string().optional(),
  currency: z.string().optional(),
  checkout_url: z.string().optional(),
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
    end_date: new Date(Math.min(now, attempted + 2 * day)).toISOString(), page_size: "20" });
  return `/v1/orders?${params}`;
}

const searchResponse = z.object({
  data: z.array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/), external_reference: z.string() })),
  paging: z.object({ total: z.number().int().nonnegative().optional(), total_count: z.number().int().nonnegative().optional(),
    has_more: z.boolean().optional() }).optional(),
});

/** Never select a candidate when the result is ambiguous or the filter was ignored. */
export function selectOrderSearchResult(payload: unknown, reference: string):
  { kind: "found"; id: string } | { kind: "none" | "ambiguous" | "invalid" } {
  const parsed = searchResponse.safeParse(payload);
  if (!parsed.success) return { kind: "invalid" };
  const { data, paging } = parsed.data;
  if (data.some(row => row.external_reference !== reference)) return { kind: "invalid" };
  if (data.length > 1 || (paging?.total ?? 0) > 1 || (paging?.total_count ?? 0) > 1 || paging?.has_more) return { kind: "ambiguous" };
  if ([paging?.total, paging?.total_count].some(total => total !== undefined && total !== data.length)) return { kind: "invalid" };
  return data.length === 1 ? { kind: "found", id: data[0].id } : { kind: "none" };
}

type LocalOrder = {
  id: string; mp_order_id: string | null; mp_version: string; total_clp: number;
  status: string; stock_reserved: boolean; approved_at: string | null; paid_at?: string | null; mp_status?: string | null;
};
export function checkoutUrl(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && /^(?:[a-z0-9-]+\.)*mercadopago\.(?:cl|com|com\.ar|com\.br|com\.mx)$/i.test(url.hostname) ? url.toString() : null;
  } catch { return null; }
}
export function verifySignature(signature: string | null, requestId: string | null, dataId: string | null, secret: string) {
  if (!signature || !requestId || !dataId || !secret || !/^[A-Za-z0-9_-]{1,100}$/.test(dataId)) return false;
  const parts = new Map(signature.split(",").map(part => part.trim().split("=", 2) as [string,string]));
  const ts = parts.get("ts"), v1 = parts.get("v1");
  if (!ts || !/^\d{1,16}$/.test(ts) || !v1 || !/^[a-f0-9]{64}$/i.test(v1)) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  return timingSafeEqual(Buffer.from(v1, "hex"), createHmac("sha256", secret).update(manifest).digest());
}
export function classifyRemote(order: LocalOrder, remote: RemoteOrder) {
  if (!order.approved_at || ["awaiting_approval","declined"].includes(order.status)) return null;
  if (remote.external_reference !== order.id || (order.mp_order_id && remote.id !== order.mp_order_id)
    || (remote.version !== undefined && remote.version < Number(order.mp_version))) return null;
  if (remote.total_amount !== order.total_clp || (remote.currency_id && remote.currency_id !== "CLP")) return "review";
  const reversalReview = order.status === "review" && (order.paid_at || order.mp_status?.startsWith("charged_back") || order.mp_status === "processed:partially_refunded");
  if (order.status === "review" && order.mp_status?.split(":")[0] === "canceled" && remote.status !== "canceled") return null;
  if (remote.status === "processed" && remote.status_detail === "accredited") {
    if (remote.currency_id !== "CLP" || remote.total_paid_amount !== order.total_clp || !order.stock_reserved) return "review";
    if (order.status === "refunded" || reversalReview) return null;
    return "paid";
  }
  if (remote.status === "refunded") return "refunded";
  if (remote.status === "charged_back" || (remote.status === "processed" && remote.status_detail === "partially_refunded")) return "review";
  if (["paid", "refunded", "cancelled"].includes(order.status) || order.paid_at || reversalReview) return null;
  if (remote.status === "canceled") return (remote.total_paid_amount ?? 0) === 0 ? "cancelled" : "review";
  if (order.status === "review") {
    // A recovered, verified, unpaid remote order can resume reconciliation;
    // an already paid/fulfilled incident must remain under manual review.
    if (!order.stock_reserved) return null;
  }
  if (remote.status === "created" || remote.status === "failed") return "awaiting_payment";
  return "pending";
}
