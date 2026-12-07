import { NextResponse } from "next/server";
import { getCustomerIdentity } from "@/lib/auth/customer";
import { customerFailureCode } from "@/lib/auth/customer-diagnostics";
import { auth } from "@/lib/auth/server";
import { CustomerListError, mutateCustomerAccount, readCustomerAccount } from "@/lib/data/mi-posada";
import { customerMutationSchema } from "@/lib/mi-posada";
import { PortalError } from "@/lib/data/portal-events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET() {
  try {
    const identity = await getCustomerIdentity();
    return respond({ account: identity ? await readCustomerAccount(identity) : null });
  } catch (error) {
    console.error("[Mi Posada] No se pudo cargar la cuenta:", customerFailureCode(error));
    return respond({ error: "No pudimos cargar Mi Posada. Inténtalo nuevamente." }, 503);
  }
}

export async function POST(request: Request) {
  // Public route for guests to check their session; all mutations require a verified
  // authenticated identity, same-origin JSON and an exact account match.
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json")) {
    return respond({ error: "Solicitud no permitida." }, 403);
  }
  const body = await request.text().catch(() => "");
  if (body.length > 16_000) return respond({ error: "Solicitud demasiado grande." }, 413);
  let payload: unknown;
  try { payload = JSON.parse(body); } catch { return respond({ error: "Solicitud inválida." }, 400); }
  const parsed = customerMutationSchema.safeParse(payload);
  if (!parsed.success) return respond({ error: "Revisa los datos antes de continuar." }, 400);
  try {
    const identity = await getCustomerIdentity();
    if (!identity) return respond({ error: "Inicia sesión para continuar." }, 401);
    if (identity.id !== parsed.data.userId) return respond({ error: "Tu sesión cambió. Vuelve a iniciar sesión." }, 403);
    if (parsed.data.action === "logout") {
      const { error } = await auth.signOut();
      if (error) return respond({ error: "No pudimos cerrar la sesión. Inténtalo nuevamente." }, 503);
      return respond({ account: null });
    }
    return respond(await mutateCustomerAccount(identity, parsed.data));
  } catch (error) {
    if (!(error instanceof CustomerListError) && !(error instanceof PortalError)) console.error("[Mi Posada] No se pudo actualizar la cuenta:", customerFailureCode(error));
    return error instanceof CustomerListError || error instanceof PortalError
      ? respond({ error: error.message }, error instanceof PortalError ? error.status : 409)
      : respond({ error: "No pudimos guardar los cambios. Inténtalo nuevamente." }, 503);
  }
}
