"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { approveOrder, declineOrder, ShopError, type ShopOrder } from "@/lib/data/shop";
import { reconcilePayment, sendDecision, sendReceipt, shopEnabled, startPayment, verifyForFulfillment } from "@/lib/mercado-pago";
import { queryDatabase } from "@/lib/db/server";

export async function manageOrder(form: FormData) {
  const admin = await requireAdmin();
  const parsed = z.object({ id: z.string().uuid(), action: z.enum(["approve","decline","refresh","fulfill"]), note: z.string().trim().max(400) })
    .safeParse({ id: form.get("id"), action: form.get("action"), note: form.get("note") ?? "" });
  if (!parsed.success) redirect("/admin/pedidos?estado=invalido");
  const { id, action, note } = parsed.data;
  let result = "actualizado";
  try {
    if (action === "approve") {
      if (!shopEnabled()) throw new ShopError("El pago online no está habilitado.");
      if (form.get("inventory") !== "on") throw new ShopError("Confirma que revisaste físicamente el stock.");
      const order = await approveOrder(id, admin.id);
      await startPayment(order); // create and mail link only after approval + reservation
    } else if (action === "decline") {
      if (!note) throw new ShopError("Indica un motivo para el cliente.");
      await sendDecision(await declineOrder(id, admin.id, note));
    } else if (action === "refresh") {
      const order = (await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1", [id])).rows[0] as ShopOrder | undefined;
      if (!order) throw new ShopError("Pedido no encontrado.");
      if (order.mp_order_id) {
        const updated = await reconcilePayment(order.mp_order_id);
        if (updated?.status === "awaiting_payment" && !updated.mp_checkout_url && shopEnabled()) await startPayment(updated);
        else if (updated) await sendDecision(updated);
      } else if (order.status === "declined") await sendDecision(order);
      else if (order.status === "creating" && order.approved_at && Date.now() - Date.parse(order.approved_at) < 24*60*60*1000 && shopEnabled()) await startPayment(order);
      else if (order.status === "paid") await sendReceipt(order);
    } else {
      // Deliver only after a fresh, verified remote payment lookup.
      const order = (await queryDatabase("admin", "SELECT * FROM public.pdh_orders WHERE id=$1 AND status='paid' AND fulfilled_at IS NULL", [id])).rows[0] as ShopOrder | undefined;
      if (!order?.mp_order_id) throw new ShopError("El pago aún no está confirmado.");
      if (!await verifyForFulfillment(order)) throw new ShopError("El pago requiere revisión.");
      await queryDatabase("admin", "UPDATE public.pdh_orders SET fulfilled_at=now(),updated_at=now() WHERE id=$1 AND status='paid' AND fulfilled_at IS NULL", [id]);
    }
  } catch (error) { result = error instanceof ShopError ? error.message : "No pudimos completar la operación. Revisa el estado y reintenta."; }
  revalidatePath("/admin/pedidos"); revalidatePath(`/compras/${id}`);
  redirect(`/admin/pedidos?estado=${encodeURIComponent(result)}#pedido-${id}`);
}
