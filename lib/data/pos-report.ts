import "server-only";
import { queryDatabase } from "@/lib/db/server";
import { salesScopeSql, salesScopeValues } from "@/lib/data/pos-sales-sql";
import { summarizePosSales, type PosSale, type PosFilter, type PosSummary } from "@/lib/pos";
import type { Margin, MarginSummary } from "@/lib/margin";

export const reportPageSize = 100;
const emptyMargin = (): MarginSummary => ({ revenue: 0, cost: 0, profit: 0, unknown: 0, products: new Map() });
export const emptySalesReport = (filter: PosFilter) => ({ summary: summarizePosSales([], filter.from, filter.to), margin: emptyMargin(), sales: [] as PosSale[], saleCount: 0, hasCosts: false });

const marginSql = `priced AS MATERIALIZED (
 SELECT l.*, quantity*price AS gross,
   quantity*price * CASE WHEN subtotal_clp>0 THEN total_clp::numeric/subtotal_clp ELSE 1 END AS paid,
   CASE WHEN latest.id IS NOT NULL THEN latest.cost_clp ELSE first_cost.cost_clp END AS unit_cost
 FROM lines l LEFT JOIN LATERAL (
   SELECT id,cost_clp FROM public.pdh_product_costs WHERE product_id=CASE WHEN l.type='product' THEN l.product_id::uuid END
     AND created_at<=l.created_at ORDER BY created_at DESC,id DESC LIMIT 1
 ) latest ON true
 LEFT JOIN LATERAL (
   SELECT cost_clp FROM public.pdh_product_costs WHERE product_id=CASE WHEN l.type='product' THEN l.product_id::uuid END
     AND latest.id IS NULL ORDER BY created_at,id LIMIT 1
 ) first_cost ON true
), by_product AS (
 SELECT key, (array_agg(name ORDER BY created_at DESC,sale_id,ord))[1] AS name,
   (array_agg(type ORDER BY created_at DESC,sale_id,ord))[1] AS type,
   sum(quantity) AS units,sum(gross) AS total,
   count(*) FILTER (WHERE unit_cost IS NOT NULL)>0 AS known,
   floor(COALESCE(sum(paid) FILTER (WHERE unit_cost IS NOT NULL),0)+0.5) AS revenue,
   COALESCE(sum(quantity*unit_cost),0) AS cost,
   floor(COALESCE(sum(paid-quantity*unit_cost),0)+0.5) AS profit FROM priced GROUP BY key
), margin_total AS (
 SELECT floor(COALESCE(sum(paid) FILTER (WHERE unit_cost IS NOT NULL),0)+0.5) AS revenue,
   COALESCE(sum(quantity*unit_cost),0) AS cost,
   floor(COALESCE(sum(paid-quantity*unit_cost),0)+0.5) AS profit,
   floor(COALESCE(sum(paid) FILTER (WHERE unit_cost IS NULL),0)+0.5) AS unknown FROM priced
)`;
export const salesReportSql = `WITH ${salesScopeSql}, ${marginSql},
 totals AS (
  SELECT COALESCE(sum(total_clp) FILTER (WHERE status='completed'),0) AS total,
    count(*) FILTER (WHERE status='completed') AS count,
    COALESCE(sum(discount_clp) FILTER (WHERE status='completed'),0) AS discounts,
    count(*) FILTER (WHERE status='voided') AS "voidedCount",
    COALESCE(sum(total_clp) FILTER (WHERE status='voided'),0) AS "voidedTotal",count(*) AS sale_count FROM sales
 ), by_channel AS (SELECT channel,count(*) AS count,sum(total_clp) AS total FROM completed GROUP BY channel),
 by_time AS (SELECT to_char(created_at AT TIME ZONE 'America/Santiago', $12::text) AS key,count(*) AS count,sum(total_clp) AS total FROM completed GROUP BY 1),
 by_payment AS (SELECT p->>'method' AS method,count(*) AS count,sum((p->>'amount')::bigint) AS total FROM completed
   CROSS JOIN LATERAL jsonb_array_elements(COALESCE(payments,jsonb_build_array(jsonb_build_object('method',payment_method,'amount',total_clp)))) p GROUP BY 1)
 SELECT to_jsonb(totals) AS totals,to_jsonb(margin_total) AS margin,
  EXISTS(SELECT 1 FROM public.pdh_product_costs) AS has_costs,
  COALESCE((SELECT sum(quantity) FROM lines),0) AS units,
  COALESCE((SELECT jsonb_agg(p ORDER BY total DESC,units DESC,key) FROM by_product p),'[]') AS products,
  COALESCE((SELECT jsonb_agg(p ORDER BY total DESC,method) FROM by_payment p),'[]') AS payments,
  COALESCE((SELECT jsonb_agg(c) FROM by_channel c),'[]') AS channels,
  COALESCE((SELECT jsonb_agg(t ORDER BY key) FROM by_time t),'[]') AS series,
  CASE WHEN $13::boolean THEN COALESCE((SELECT jsonb_agg(s ORDER BY created_at DESC,id) FROM (
    SELECT * FROM sales ORDER BY created_at DESC,id LIMIT $14::int OFFSET $15::int
  ) s),'[]') ELSE '[]'::jsonb END AS details
 FROM totals CROSS JOIN margin_total`;

export function reportSale(row: Record<string, unknown>): PosSale {
  const { order_id, items, ...rest } = row;
  return { ...rest, number: Number(row.number), subtotal_clp: Number(row.subtotal_clp), discount_clp: Number(row.discount_clp), total_clp: Number(row.total_clp), ...(order_id ? { order_id } : {}), items: (items as Record<string, unknown>[]).map(item => row.channel === "online" ? {
    type: item.type, id: item.id, name: item.name, quantity: item.quantity, unit_price_clp: item.unitPrice, stock_taken: item.quantity,
  } : item), created_at: new Date(String(row.created_at)).toISOString(), voided_at: row.voided_at ? new Date(String(row.voided_at)).toISOString() : null } as unknown as PosSale;
}

type AggregateRow = { totals: Omit<PosSummary, "bucket" | "average" | "units" | "channels" | "payments" | "series" | "products"> & { sale_count: number }; margin: Omit<MarginSummary, "products">;
  has_costs: boolean; units: number; products: (PosSummary["products"][number] & Margin & { known: boolean })[]; payments: PosSummary["payments"];
  channels: ({ channel: keyof PosSummary["channels"] } & PosSummary["channels"]["tienda"])[]; series: Omit<PosSummary["series"][number], "label">[]; details: Record<string, unknown>[] };
export function decodeSalesReport(row: AggregateRow, filter: PosFilter) {
  const { summary } = emptySalesReport(filter);
  const { sale_count: saleCount, ...totals } = row.totals;
  Object.assign(summary, totals, { units: Number(row.units), average: totals.count ? Math.round(totals.total/totals.count) : 0 });
  for (const { channel, count, total } of row.channels) summary.channels[channel] = { count, total };
  const series = new Map(summary.series.map(p => [p.key, p]));
  for (const p of row.series) series.set(p.key, { ...p, label: series.get(p.key)?.label ?? `${p.key}:00` });
  summary.series = [...series.values()].sort((a,b) => a.key.localeCompare(b.key));
  summary.payments = row.payments;
  summary.products = row.products.map(({ key, name, type, units, total }) => ({ key, name, type, units, total }));
  const margin = { ...row.margin, products: new Map(row.products.filter(p => p.known).map(p => [p.key, { revenue: p.revenue, cost: p.cost, profit: p.profit }])) };
  return { summary, margin, saleCount, hasCosts: row.has_costs, sales: row.details.map(reportSale) };
}
export async function getSalesReport(filter: PosFilter, page?: number) {
  const bucket = emptySalesReport(filter).summary.bucket;
  const { rows } = await queryDatabase("admin", salesReportSql, [...salesScopeValues(filter), bucket === "hora" ? "HH24" : bucket === "dia" ? "YYYY-MM-DD" : "YYYY-MM", page !== undefined, reportPageSize, Math.max(0,(page ?? 1)-1)*reportPageSize]);
  return decodeSalesReport(rows[0] as unknown as AggregateRow, filter);
}

/** Totals only for comparing periods and close reports (no item or cost history). */
export async function getSalesTotals(filter: PosFilter) {
  const { rows } = await queryDatabase("admin", `WITH ${salesScopeSql} SELECT count(*) FILTER (WHERE status='completed')::int AS count,
    COALESCE(sum(total_clp) FILTER (WHERE status='completed'),0) AS total FROM sales`, salesScopeValues(filter));
  return { count: Number(rows[0].count), total: Number(rows[0].total) };
}
