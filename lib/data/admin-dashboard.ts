import "server-only";
import { requireAdmin } from "@/lib/auth/admin";
import { orderManagementReasonSql } from "@/lib/admin-order-filters";
import { queryDatabase } from "@/lib/db/server";

export type DailyOrderActivity = { day: string; requests: number; payments: number };
export type OrderDashboard = { attention: number; requests: number; paid: number; paidTotal: number; daily: DailyOrderActivity[] };

// Local calendar days, including today; paid metrics only include orders that
// currently have a verified paid status (including delivered orders).
export const orderDashboardSql = `WITH bounds AS (
  SELECT (now() AT TIME ZONE 'America/Santiago')::date AS today
), totals AS (
  SELECT count(*) FILTER (WHERE (${orderManagementReasonSql}) IS NOT NULL)::int AS attention,
    count(*) FILTER (WHERE created_at >= ((today-29)::timestamp AT TIME ZONE 'America/Santiago'))::int AS requests,
    count(*) FILTER (WHERE status='paid' AND paid_at >= ((today-29)::timestamp AT TIME ZONE 'America/Santiago'))::int AS paid,
    coalesce(sum(total_clp) FILTER (WHERE status='paid' AND paid_at >= ((today-29)::timestamp AT TIME ZONE 'America/Santiago')),0) AS paid_total
  FROM public.pdh_orders CROSS JOIN bounds
), days AS (
  SELECT (today-n)::date AS day FROM bounds CROSS JOIN generate_series(0,6) n
), activity AS (
  SELECT day, count(*) FILTER (WHERE (created_at AT TIME ZONE 'America/Santiago')::date=day)::int AS requests,
    count(*) FILTER (WHERE status='paid' AND (paid_at AT TIME ZONE 'America/Santiago')::date=day)::int AS payments
  FROM days LEFT JOIN public.pdh_orders ON
    (created_at >= (day::timestamp AT TIME ZONE 'America/Santiago') AND created_at < ((day+1)::timestamp AT TIME ZONE 'America/Santiago')) OR
    (status='paid' AND paid_at >= (day::timestamp AT TIME ZONE 'America/Santiago') AND paid_at < ((day+1)::timestamp AT TIME ZONE 'America/Santiago'))
  GROUP BY day
)
SELECT totals.*, (SELECT jsonb_agg(jsonb_build_object('day', day::text, 'requests', requests, 'payments', payments) ORDER BY day) FROM activity) AS daily FROM totals`;

export async function getAdminDashboard(): Promise<{ orders: OrderDashboard | null; newMessages: number | null }> {
  await requireAdmin();
  const [orders, contacts] = await Promise.allSettled([
    queryDatabase("admin", orderDashboardSql),
    queryDatabase("admin", "SELECT count(*)::int AS count FROM public.pdh_contact_submissions WHERE status='new'"),
  ]);
  const row = orders.status === "fulfilled" ? orders.value.rows[0] : undefined;
  return {
    orders: row ? { attention: Number(row.attention), requests: Number(row.requests), paid: Number(row.paid), paidTotal: Number(row.paid_total), daily: row.daily as DailyOrderActivity[] } : null,
    newMessages: contacts.status === "fulfilled" ? Number(contacts.value.rows[0].count) : null,
  };
}
