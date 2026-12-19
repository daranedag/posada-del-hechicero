import { orderLabels } from "./shop";

export const orderGroups = [
  { id: "por-atender", label: "Requieren gestión", description: "Aprobaciones, incidencias, entregas y avisos pendientes" },
  { id: "seguimiento", label: "En seguimiento", description: "Esperando pago o verificación de Mercado Pago" },
  { id: "cerrados", label: "Cerrados", description: "Entregados, rechazados, cancelados o reembolsados" },
  { id: "todos", label: "Todos", description: "Historial completo" },
] as const;

export const orderPageSize = 15;
export function parseOrderFilter(value: unknown, afterAction = false): string {
  if (typeof value === "string" && (orderGroups.some(group => group.id === value) || Object.hasOwn(orderLabels, value) || value === "entregados")) return value;
  return afterAction ? "todos" : "por-atender";
}

export function orderAdminHref(filter: string, page = 1) {
  const params = new URLSearchParams({ filtro: filter });
  if (page > 1) params.set("pagina", String(page));
  return `/admin/pedidos?${params}`;
}

// Management takes precedence over the payment status: a closed order may still
// need stock reconciliation, a refund confirmation or an email retry.
export const orderManagementReasonSql = `CASE
  WHEN refund_started_at IS NOT NULL AND refund_confirmed_at IS NULL THEN 'Verificar reembolso'
  WHEN cancellation_requested_at IS NOT NULL AND stock_reserved AND fulfilled_at IS NULL AND status NOT IN ('cancelled','refunded') THEN 'Resolver cancelación'
  WHEN customer_cancel_requested_at IS NOT NULL AND customer_cancel_denied_at IS NULL AND status NOT IN ('cancelled','refunded') THEN 'Solicitud de cancelación'
  WHEN status='awaiting_approval' THEN 'Confirmar existencias y aprobar'
  WHEN status='review' THEN 'Revisar pago'
  WHEN status='creating' OR (payment_create_started_at IS NOT NULL AND mp_order_id IS NULL AND stock_reserved AND fulfilled_at IS NULL AND status IN ('awaiting_payment','pending')) THEN 'Verificar creación del pago'
  WHEN status='refunded' AND stock_reserved AND fulfilled_at IS NULL THEN 'Reponer stock'
  WHEN status='paid' AND fulfilled_at IS NULL THEN 'Entrega pendiente'
  WHEN (status IN ('awaiting_payment','declined') AND decision_sent_at IS NULL)
    OR (status='paid' AND receipt_sent_at IS NULL)
    OR (status='cancelled' AND (no_payment_cancelled_at IS NOT NULL OR cancelled_at IS NOT NULL) AND cancellation_sent_at IS NULL)
    OR (customer_cancel_denied_at IS NOT NULL AND customer_cancel_denial_sent_at IS NULL)
    OR (refund_confirmed_at IS NOT NULL AND refund_sent_at IS NULL) THEN 'Correo pendiente'
  ELSE NULL END`;

export const orderGroupSql = `CASE
  WHEN management_reason IS NOT NULL THEN 'por-atender'
  WHEN status IN ('awaiting_payment','pending') THEN 'seguimiento'
  WHEN status IN ('paid','declined','cancelled','refunded') THEN 'cerrados'
  ELSE 'por-atender' END`;
