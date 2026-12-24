"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { findOrder, recoverGuestOrder, requestCustomerCancellation, shopVisitor } from "@/lib/data/shop";
import { reconcilePayment, sendLifecycleNotices } from "@/lib/mercado-pago";
import { redirect } from "next/navigation";
import { publicCacheTags } from "@/lib/data/public-cache";

export async function recoverOrder(id: string, token: string) {
  if (!z.string().uuid().safeParse(id).success || typeof token !== "string" || token.length > 120) return false;
  try { return await recoverGuestOrder(id, token); } catch { return false; }
}

/** Background check from the order page: keeps the URL and the last verified status. */
export async function verifyPayment(id: string) {
  if (!z.string().uuid().safeParse(id).success) return;
  const order = await findOrder(id, await shopVisitor());
  if (!order?.mp_order_id) return;
  try { await reconcilePayment(order.mp_order_id); } catch { return; }
  revalidateTag(publicCacheTags.products, { expire: 0 });
  revalidateTag(publicCacheTags.singles, { expire: 0 });
  revalidatePath(`/compras/${id}`);
}

export async function refreshOrder(form: FormData) {
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const order = await findOrder(id.data, await shopVisitor());
  if (!order) return;
  let outcome = "estado-actualizado";
  try {
    if (order.mp_order_id) await reconcilePayment(order.mp_order_id);
  } catch { outcome = "estado-no-verificado"; }
  revalidateTag(publicCacheTags.products, { expire: 0 });
  revalidateTag(publicCacheTags.singles, { expire: 0 });
  revalidatePath(`/compras/${id.data}`);
  redirect(`/compras/${id.data}?resultado=${outcome}`);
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
