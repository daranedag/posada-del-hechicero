import { revalidatePath } from "next/cache";
import { syncInstagram } from "@/lib/data/instagram";
import { cronAuthorized } from "@/lib/instagram-integration";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ ok: false }, { status: 503 });
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) return Response.json({ ok: false }, { status: 401 });
  try {
    const result = await syncInstagram({ force: true, renew: true });
    if (result.outcome === "updated") revalidatePath("/");
    const ok = result.outcome !== "failed" && !result.error;
    return Response.json({ ok, outcome: result.outcome, error: result.error }, { status: ok ? 200 : 502 });
  } catch {
    console.warn("[instagram]", { stage: "cron", code: "database" });
    return Response.json({ ok: false, error: "database" }, { status: 503 });
  }
}
