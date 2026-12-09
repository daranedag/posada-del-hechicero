"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { setOrderStatus, ShopError } from "@/lib/data/shop";

const schema = z.object({
  id: z.string().uuid(),
  status: z.enum(["preparing", "ready", "shipped", "delivered", "cancelled"]),
  note: z.string().trim().max(500).optional(),
  filter: z.string().max(20).optional(),
});

export async function updateOrderStatusAction(formData: FormData) {
  await requireAdmin();
  const parsed = schema.safeParse({
    id: formData.get("id"), status: formData.get("status"),
    note: formData.get("note") ?? undefined, filter: formData.get("filter") ?? undefined,
  });
  const back = (estado: string) => `/admin/pedidos?${new URLSearchParams({ estado, ...(parsed.success && parsed.data.filter ? { ver: parsed.data.filter } : {}) })}`;
  if (!parsed.success) redirect(back("error"));
  try {
    await setOrderStatus(parsed.data.id, parsed.data.status, parsed.data.note ?? null);
  } catch (error) {
    redirect(back(error instanceof ShopError ? "no-corresponde" : "error"));
  }
  revalidatePath("/admin/pedidos");
  // Cancelar devuelve stock: refresca los catálogos públicos.
  if (parsed.data.status === "cancelled") revalidatePath("/", "layout");
  redirect(back("guardado"));
}
