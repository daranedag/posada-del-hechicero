"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { approveOrder, declineOrder, denyCustomerCancellation, fulfillOrder, ShopError, type ShopOrder } from "@/lib/data/shop";
import { cancelApprovedOrder, cancelMissingOrder, cancelWithoutPaymentOrder, recoverPayment, refreshOrderPayment, refundPaidOrder, restockVerifiedRefund, searchExistingPayment, sendDecision, sendLifecycleNotices, shopEnabled, startPayment, verifyForFulfillment } from "@/lib/mercado-pago";
import { queryDatabase } from "@/lib/db/server";
import { publicCacheTags } from "@/lib/data/public-cache";

export async function manageOrder(form: FormData) {
  const admin = await requireAdmin();
  const parsed = z.object({ id: z.string().uuid(), action: z.enum(["approve","decline","refresh","fulfill","cancel","cancel-no-payment","close-expired","recover","search-payment","restock-refund","deny-cancel","refund"]), note: z.string().trim().max(400), evidence: z.string().trim().max(400), remoteId: z.string().trim().regex(/^(?:[A-Za-z0-9_-]{1,100}|)$/) })
    .safeParse({ id: form.get("id"), action: form.get("action"), note: form.get("note") ?? "", evidence: form.get("evidence") ?? "", remoteId: form.get("remoteId") ?? "" });
  if (!parsed.success) redirect("/admin/pedidos?estado=invalido");
  const { id, action, note, evidence, remoteId } = parsed.data;
  let result = "actualizado";
  try {
    if (action === "approve") {
      if (!await shopEnabled()) throw new ShopError("El pago online no está habilitado.");
      if (form.get("inventory") !== "on") throw new ShopError("Confirma que revisaste físicamente el stock.");
      const order = await approveOrder(id, admin.id);
      await startPayment(order); // create and mail link only after approval + reservation
    } else if (action === "decline") {
      if (!note) throw new ShopError("Indica un motivo para el cliente.");
      await sendDecision(await declineOrder(id, admin.id, note));
    } else if (action === "cancel") {
      if (!note || form.get("confirm") !== "on") throw new ShopError("Confirma la cancelación e indica el motivo.");
      await cancelApprovedOrder(id,note,admin.id);
    } else if (action === "deny-cancel") {
      if (!note || form.get("confirm") !== "on") throw new ShopError("Confirma el rechazo e indica el motivo.");
      await denyCustomerCancellation(id,admin.id,note);
      await sendLifecycleNotices(id);
      result = "Solicitud rechazada. Se conserva el estado del pedido.";
    } else if (action === "refund") {
      if (!note || form.get("confirm") !== "on" || form.get("inventory") !== "on") throw new ShopError("Confirma el reembolso total y que el pedido no fue entregado; indica el motivo.");
      await refundPaidOrder(id,admin.id,note);
      result = "Reembolso confirmado por Mercado Pago. Verifica los productos físicamente antes de liberar la reserva.";
    } else if (action === "refresh" || action === "recover" || action === "search-payment" || action === "restock-refund" || action === "cancel-no-payment" || action === "close-expired") {
      const order = (await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1", [id])).rows[0] as ShopOrder | undefined;
      if (!order) throw new ShopError("Pedido no encontrado.");
      if (action === "cancel-no-payment") {
        if (form.get("confirm") !== "on" || !note || evidence.length < 10) throw new ShopError("Confirma la verificación externa e indica el motivo y evidencia.");
        await cancelWithoutPaymentOrder(order,admin.id,note,evidence);
        result = "Pedido cancelado sin orden de pago. Stock liberado y cliente notificado.";
      } else if (action === "close-expired") {
        if (form.get("confirm") !== "on" || !note || evidence.length < 10) throw new ShopError("Confirma la verificación externa e indica el motivo y evidencia.");
        await cancelMissingOrder(order,admin.id,note,evidence);
        result = "Pedido vencido cerrado. Stock liberado y cliente notificado.";
      } else if (action === "recover") {
        if (!remoteId) throw new ShopError("Indica el ID de la orden de Mercado Pago.");
        await recoverPayment(order,remoteId);
      } else if (action === "search-payment") {
        const recovered = await searchExistingPayment(order);
        result = recovered.status === "cancelled" && !recovered.stock_reserved
          ? "Orden encontrada: Mercado Pago confirma la cancelación sin cobro. Se liberó la reserva."
          : recovered.cancellation_requested_at && recovered.stock_reserved && !recovered.paid_at
            ? "Orden encontrada y asociada. Si aún deseas cancelar, pulsa Reintentar cancelación segura."
            : "Orden encontrada y asociada. Revisa su estado actualizado en el pedido.";
      } else if (action === "restock-refund") {
        if (form.get("inventory") !== "on") throw new ShopError("Confirma que tienes físicamente todos los productos.");
        await restockVerifiedRefund(order);
      } else await refreshOrderPayment(order);
    } else {
      // Deliver only after a fresh, verified remote payment lookup.
      const order = (await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1 AND status='paid' AND fulfilled_at IS NULL", [id])).rows[0] as ShopOrder | undefined;
      if (!order?.mp_order_id) throw new ShopError("El pago aún no está confirmado.");
      if (order.cancellation_requested_at || (order.customer_cancel_requested_at && !order.customer_cancel_denied_at)) throw new ShopError("Se solicitó cancelar este pedido. Resuelve la incidencia del pago antes de entregar.");
      if (!await verifyForFulfillment(order)) throw new ShopError("El pago requiere revisión.");
      if (!await fulfillOrder(id)) throw new ShopError("El pedido cambió antes de registrar la entrega. Revisa su estado.");
    }
  } catch (error) {
    console.error("[Pedidos] operación no completada", { id, action, type: error instanceof Error ? error.name : "unknown", ...(error instanceof ShopError ? { status: error.status } : {}) });
    result = error instanceof ShopError ? error.message : "No pudimos completar la operación. Revisa el estado y reintenta.";
  }
  revalidatePath("/admin/pedidos"); revalidatePath(`/compras/${id}`);
  revalidateTag(publicCacheTags.products, { expire: 0 });
  revalidateTag(publicCacheTags.singles, { expire: 0 });
  revalidatePath("/admin/juegos-de-mesa"); revalidatePath("/admin/singles/pokemon");
  redirect(`/admin/pedidos?filtro=todos&pedido=${id}&estado=${encodeURIComponent(result)}#pedido-${id}`);
}
