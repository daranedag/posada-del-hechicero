"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { safeCustomerReturn } from "@/lib/mi-posada";

export async function loginCustomerAction(form: FormData) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl || !process.env.NEON_AUTH_BASE_URL) redirect("/mi-posada/ingresar?error=configuracion");
  const next = safeCustomerReturn(form.get("next"));
  const callback = new URL("/api/auth/cliente", appUrl);
  callback.searchParams.set("next", next);
  const failure = new URL("/mi-posada/ingresar", appUrl);
  failure.searchParams.set("error", "oauth_callback");
  failure.searchParams.set("next", next);
  const result = await auth.signIn.social({
    provider: "google", callbackURL: callback.toString(), errorCallbackURL: failure.toString(), disableRedirect: true,
  }).catch(() => null);
  if (!result || result.error || !result.data?.url) redirect(`/mi-posada/ingresar?error=oauth_inicio&next=${encodeURIComponent(next)}`);
  redirect(result.data.url);
}
