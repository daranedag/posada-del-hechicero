"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { saveXpRules } from "@/lib/data/player-portal";
import { xpRuleSchema, type XpRules } from "@/lib/player-portal";

export async function saveXpRulesAction(form:FormData) {
  await requireAdmin();
  const keys: (keyof XpRules)[]=["tournament","win","draw","champion","event"];
  const values=Object.fromEntries(keys.map(key=>{const raw=String(form.get(key)??"").trim();return [key,/^\d+$/.test(raw)?Number(raw):NaN];}));
  const parsed=xpRuleSchema.safeParse(values);
  if(!parsed.success)redirect("/admin/progresion?estado=error");
  try {await saveXpRules(parsed.data);}
  catch{redirect("/admin/progresion?estado=error");}
  revalidatePath("/admin/progresion");
  redirect("/admin/progresion?estado=guardado");
}
