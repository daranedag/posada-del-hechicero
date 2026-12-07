import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerIdentity } from "@/lib/auth/customer";
import { customerFailureCode } from "@/lib/auth/customer-diagnostics";
import { PortalError } from "@/lib/data/portal-events";
import { mutatePlayerPortal, readDeckSummaries, readPersonalDeck, readPlayerPortal } from "@/lib/data/player-portal";
import { portalMutationSchema } from "@/lib/player-portal";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
function respond(data: unknown,status=200) { return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}}); }
function failure(error: unknown) {
  if (error instanceof PortalError) return respond({error:error.message},error.status);
  console.error("[Mi Posada] Portal del jugador:",customerFailureCode(error));
  return respond({error:"No pudimos cargar o guardar el portal del jugador. Inténtalo nuevamente."},503);
}
export async function GET(request: Request) {
  try {
    const identity = await getCustomerIdentity();
    if (!identity) return respond({error:"Inicia sesión para continuar."},401);
    const query = new URL(request.url).searchParams;
    if (query.has("deckId")) {
      const id = z.string().uuid().safeParse(query.get("deckId"));
      if (!id.success) return respond({error:"Mazo no válido."},400);
      const deck = await readPersonalDeck(identity.id,id.data);
      return deck ? respond({deck,userId:identity.id}) : respond({error:"Mazo no encontrado."},404);
    }
    if (query.has("format")) {
      const format = z.string().min(1).max(30).safeParse(query.get("format"));
      if (!format.success) return respond({error:"Formato inválido."},400);
      return respond({decks:await readDeckSummaries(identity.id,format.data),userId:identity.id});
    }
    return respond({portal:await readPlayerPortal(identity.id),userId:identity.id});
  } catch(error) { return failure(error); }
}
export async function POST(request: Request) {
  if(request.headers.get("origin") !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json")) return respond({error:"Solicitud no permitida."},403);
  const raw = await request.text().catch(()=>"");
  if(raw.length > 220000) return respond({error:"Solicitud demasiado grande."},413);
  let payload:unknown;
  try {payload=JSON.parse(raw);} catch{return respond({error:"Solicitud inválida."},400);}
  const parsed=portalMutationSchema.safeParse(payload);
  if(!parsed.success) return respond({error:"Revisa los datos antes de continuar."},400);
  try {
    const identity=await getCustomerIdentity();
    if(!identity) return respond({error:"Inicia sesión para continuar."},401);
    return respond({...await mutatePlayerPortal(identity,parsed.data),userId:identity.id});
  } catch(error) {return failure(error);}
}
