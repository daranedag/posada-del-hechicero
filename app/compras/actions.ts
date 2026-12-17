"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { findOrder, requestCustomerCancellation, shopVisitor } from "@/lib/data/shop";
import { reconcilePayment, sendLifecycleNotices } from "@/lib/mercado-pago";
import { redirect } from "next/navigation";
import { publicCacheTags } from "@/lib/data/public-cache";

export async function refreshOrder(form: FormData) {
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const order = await findOrder(id.data, await shopVisitor());
  if (!order) return;
  try {
    if (order.mp_order_id) await reconcilePayment(order.mp_order_id);
  } catch { /* keep last verified status */ }
  revalidateTag(publicCacheTags.products, { expire: 0 });
  revalidateTag(publicCacheTags.singles, { expire: 0 });
  revalidatePath(`/compras/${id.data}`);
}

export async function cancelPendingRequest(form: FormData) {
  const input = z.object({id:z.string().uuid(),reason:z.string().trim().min(1).max(400)}).safeParse({id:form.get("id"),reason:form.get("reason")});
  if (!input.success || form.get("confirm") !== "on") return;
  const {id,reason} = input.data;
  const visitor = await shopVisitor();
  let outcome = "solicitud-recibida";
  try {
    const order = await requestCustomerCancellation(id,visitor,reason);
    if (order.status === "cancelled") outcome = "cancelado";
    await sendLifecycleNotices(id).catch(() => undefined);
  } catch { outcome = "solicitud-no-registrada"; }
  revalidatePath("/compras");
  revalidatePath(`/compras/${id}`);
  redirect(`/compras/${id}?resultado=${outcome}`);
}
