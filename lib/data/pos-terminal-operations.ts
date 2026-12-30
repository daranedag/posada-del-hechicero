import "server-only";
import { z } from "zod";
import { assignBarcode, assignBarcodeAsSeller, createPosSale, PosError, undoSellerSale, voidPosSale } from "@/lib/data/pos";
import { getPosSaleUpdate, getPosSelectionUpdate, getPosTerminalSnapshot } from "@/lib/data/pos-terminal";
import { withStockCacheInvalidation } from "@/lib/data/stock-cache";
import { barcodePattern, normalizeBarcode, posSaleSchema, posVersionSchema, type PosItemRef } from "@/lib/pos";

type Actor = { kind: "admin" | "seller"; id: string; name: string };
const operationSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("sync"), versions: posVersionSchema }),
  z.object({ op: z.literal("sell"), input: posSaleSchema }),
  z.object({ op: z.literal("void"), id: z.string().uuid(), reason: z.string().trim().min(3).max(300) }),
  z.object({ op: z.literal("assign"), id: z.string().uuid(), barcode: z.string().transform(normalizeBarcode).pipe(z.string().regex(barcodePattern)) }),
]);
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const optionalUpdate = async <T>(read: () => Promise<T>) => {
  try { return await read(); }
  catch { console.warn("[caja] Actualización incremental pendiente"); return undefined; }
};

/** Route Handler, not a Server Action: the response carries the delta without
 * triggering an RSC re-render of the entire terminal when public stock tags expire. */
export async function handlePosTerminalRequest(request: Request, authenticate: () => Promise<Actor | null>) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json"))
    return json({ ok: false, error: "Solicitud no permitida." }, 403);
  const actor = await authenticate();
  if (!actor) return json({ ok: false, error: "Tu acceso a la caja terminó. Vuelve a ingresar." }, 401);
  const sellerId = actor.kind === "seller" ? actor.id : null;
  let operation: z.infer<typeof operationSchema>;
  try {
    const body = await request.text();
    if (body.length > 1_500_000) return json({ ok: false, error: "Solicitud demasiado grande." }, 413);
    const parsed = operationSchema.safeParse(JSON.parse(body));
    if (!parsed.success) return json({ ok: false, error: "Revisa los datos de la caja." }, 400);
    operation = parsed.data;
  } catch { return json({ ok: false, error: "Solicitud inválida." }, 400); }

  if (operation.op === "sync") {
    try { return json({ ok: true, snapshot: await getPosTerminalSnapshot(sellerId, operation.versions) }); }
    catch { return json({ ok: false, error: "No se pudo sincronizar la caja." }, 503); }
  }
  if (operation.op === "sell") {
    const input = operation.input;
    if (sellerId && input.discount > 0) return json({ ok: false, error: "Solo un administrador puede hacer descuentos." });
    try {
      const result = await withStockCacheInvalidation(() => createPosSale(input, sellerId
        ? { id: null, sellerId, name: actor.name, requireCash: true }
        : { id: actor.id, name: actor.name }));
      const update = await optionalUpdate(() => getPosSaleUpdate(result.id, sellerId));
      return json({ ok: true, number: result.number, total: result.total, short: result.short, creditLeft: result.creditLeft, update });
    } catch (error) {
      if (error instanceof PosError) {
        const refs: PosItemRef[] = input.lines.flatMap(line => line.type === "free" ? [] : [{ type: line.type, id: line.id }]);
        const update = await optionalUpdate(() => getPosSelectionUpdate(refs, input.creditCustomer));
        return json({ ok: false, error: error.message, short: error.short, update });
      }
      console.error("[caja] No se pudo registrar la venta:", error instanceof Error ? error.name : "error");
      return json({ ok: false, error: "No se pudo confirmar la venta. Aprieta Cobrar otra vez: no se registrará dos veces." }, 503);
    }
  }
  if (operation.op === "void") {
    const { id, reason } = operation;
    try {
      await withStockCacheInvalidation(() => sellerId ? undoSellerSale(id, actor, reason) : voidPosSale(id, actor, reason));
      return json({ ok: true, update: await optionalUpdate(() => getPosSaleUpdate(id, sellerId)) });
    } catch (error) { return json({ ok: false, error: error instanceof PosError ? error.message : "No se pudo anular la venta. Inténtalo nuevamente." }); }
  }
  const { id, barcode } = operation;
  try {
    let message: string;
    if (sellerId) {
      const name = await assignBarcodeAsSeller(id, barcode, actor);
      if (!name) return json({ ok: false, message: "No se guardó el código: ya tiene otro o el código está en uso.", update: await optionalUpdate(() => getPosSelectionUpdate([{ type: "product", id }])) });
      message = `Código guardado en «${name}».`;
    } else {
      const result = await assignBarcode(id, barcode);
      message = result.previous ? `Código asignado a «${result.name}». Ojo: «${result.previous}» también tiene este código.` : `Código asignado a «${result.name}».`;
    }
    return json({ ok: true, message, update: await optionalUpdate(() => getPosSelectionUpdate([{ type: "product", id }])) });
  } catch (error) { return json({ ok: false, message: error instanceof PosError ? error.message : "No se pudo guardar el código." }); }
}
