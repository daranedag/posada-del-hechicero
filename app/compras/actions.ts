"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { findOrder, shopVisitor } from "@/lib/data/shop";
import { reconcilePayment } from "@/lib/mercado-pago";
import { queryDatabase } from "@/lib/db/server";

export async function refreshOrder(form: FormData) {
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const order = await findOrder(id.data, await shopVisitor());
  if (!order) return;
  try {
    if (order.mp_order_id) await reconcilePayment(order.mp_order_id);
  } catch { /* keep last verified status */ }
  revalidatePath(`/compras/${id.data}`);
}

export async function cancelPendingRequest(form: FormData) {
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const visitor = await shopVisitor();
  // An approved order must be cancelled/verified in the payment provider instead.
  await queryDatabase("admin", `UPDATE public.pdh_orders SET status='cancelled', decision_note='Solicitud cancelada por el cliente antes de la aprobación.', updated_at=now()
    WHERE id=$1 AND status='awaiting_approval' AND (user_id=$2 OR (user_id IS NULL AND guest_hash=$3))`,
    [id.data, visitor.identity?.id ?? null, visitor.guestHash]);
  revalidatePath("/compras");
  revalidatePath(`/compras/${id.data}`);
}
