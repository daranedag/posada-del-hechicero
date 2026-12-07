import { NextResponse } from "next/server";
import { NEON_AUTH_SESSION_COOKIE_NAME } from "@neon/auth/server";
import { getCustomerIdentity } from "@/lib/auth/customer";
import { customerFailureCode } from "@/lib/auth/customer-diagnostics";
import { SubmissionError, submissionSchema, submitTournamentDeck } from "@/lib/data/tournament-submission";

export const runtime = "nodejs";
const respond = (body: unknown,status=200) => NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return respond({error:"Solicitud no permitida."},403);
  const raw = await request.text().catch(()=>"");
  if (raw.length > 220000) return respond({error:"Solicitud demasiado grande."},413);
  let body: unknown;
  try {body=JSON.parse(raw);} catch{return respond({error:"Revisa tus datos y la lista antes de continuar."},400);}
  const parsed = submissionSchema.safeParse(body);
  if (!parsed.success) return respond({error:"Revisa tus datos y la lista antes de continuar."},400);
  try {
    // Guests do not have to authenticate; a session cookie is only an indicator.
    // A linked registration is authorized exclusively by the verified session.
    const hasSession = (request.headers.get("cookie") ?? "").split(";").some(part => part.trim().startsWith(NEON_AUTH_SESSION_COOKIE_NAME+"="));
    if (hasSession && origin !== new URL(request.url).origin) return respond({error:"Solicitud no permitida."},403);
    const identity = hasSession ? await getCustomerIdentity() : null;
    const { code } = await context.params;
    const {editPath,...result} = await submitTournamentDeck(code,parsed.data,identity);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
    return respond({success:true,...result,editUrl:new URL(editPath,baseUrl).toString()});
  } catch(error) {
    if (error instanceof SubmissionError) return respond({error:error.message,validation:error.validation},error.status);
    console.error("[Torneos] No se pudo guardar la inscripción:",customerFailureCode(error));
    return respond({error:"No pudimos guardar la lista. Inténtalo nuevamente."},503);
  }
}
