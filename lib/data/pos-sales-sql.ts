import "server-only";
import type { PosFilter } from "@/lib/pos";

const likeText = (value: string) => value.replace(/[%_\\]/g, "\\$&");
const inRange = (column: string) => `${column} >= ($1::date::timestamp AT TIME ZONE 'America/Santiago')
  AND ${column} < (($2::date + 1)::timestamp AT TIME ZONE 'America/Santiago')
  AND ($3 = '' OR to_char(${column} AT TIME ZONE 'America/Santiago', 'HH24:MI') >= $3)
  AND ($4 = '' OR to_char(${column} AT TIME ZONE 'America/Santiago', 'HH24:MI') <= $4)`;

export const salesScopeValues = (f: PosFilter) => [f.from, f.to, f.hourFrom, f.hourTo, f.payment, f.seller, f.query, f.voided, likeText(f.query),
  f.channel !== "online" && f.payment !== "mercadopago", f.channel !== "tienda" && !f.seller && (!f.payment || f.payment === "mercadopago")];

/** Single source for report filters, including mixed payment, local dates and refunds. */
export const salesScopeSql = `sales AS (
 SELECT id, NULL::uuid AS order_id, number, created_at, seller_name, items, subtotal_clp, discount_clp, total_clp,
   payment_method::text, payments, receipt_number, note, status::text, voided_at, void_reason, 'tienda'::text AS channel
 FROM public.pdh_pos_sales WHERE $10::boolean AND ${inRange("created_at")}
   AND ($5 = '' OR payment_method = $5 OR payments @> jsonb_build_array(jsonb_build_object('method', $5::text)))
   AND ($6 = '' OR seller_name = $6)
   AND ($7 = '' OR receipt_number = $7 OR EXISTS (SELECT 1 FROM jsonb_array_elements(items) i WHERE i->>'name' ILIKE '%' || $9 || '%'))
   AND ($8::boolean OR status='completed')
 UNION ALL
 SELECT id,id,0,paid_at,'',items,total_clp,0,total_clp,'mercadopago',NULL::jsonb,'','',
   CASE WHEN status='refunded' THEN 'voided' ELSE 'completed' END,
   CASE WHEN status='refunded' THEN COALESCE(refund_confirmed_at,updated_at) END,
   CASE WHEN status='refunded' THEN 'Reembolsado' ELSE '' END,'online'
 FROM public.pdh_orders WHERE $11::boolean AND paid_at IS NOT NULL AND (status='paid' OR ($8::boolean AND status='refunded'))
   AND ${inRange("paid_at")}
   AND ($9 = '' OR id::text ILIKE $9 || '%' OR EXISTS (SELECT 1 FROM jsonb_array_elements(items) i WHERE i->>'name' ILIKE '%' || $9 || '%'))
), completed AS (SELECT * FROM sales WHERE status='completed'),
lines AS (
 SELECT s.id AS sale_id,s.created_at,s.channel,s.total_clp,s.subtotal_clp,i->>'id' AS product_id,i->>'type' AS type,i->>'name' AS name,
   CASE WHEN NULLIF(i->>'id','') IS NOT NULL THEN (i->>'type') || ':' || (i->>'id') ELSE 'free:' || lower(i->>'name') END AS key,
   (i->>'quantity')::bigint AS quantity, COALESCE(i->>'unit_price_clp', i->>'unitPrice')::bigint AS price, ord
 FROM completed s CROSS JOIN LATERAL jsonb_array_elements(s.items) WITH ORDINALITY AS j(i,ord)
)`;
