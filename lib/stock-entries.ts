import { z } from "zod";

export const stockEntryKinds = { entrada: "Entrada", conteo: "Conteo" } as const;
export type StockEntryKind = keyof typeof stockEntryKinds;
export const stockEntryMaxLines = 300;

const line = { type: z.enum(["product", "pokemon-single"]), id: z.string().uuid() };
const note = z.string().trim().max(300);
export const stockEntrySchema = z.discriminatedUnion("kind", [
  z.object({ id: z.string().uuid(), kind: z.literal("entrada"), note,
    items: z.array(z.object({ ...line, quantity: z.number().int().min(1).max(9999) })).min(1).max(stockEntryMaxLines) }),
  z.object({ id: z.string().uuid(), kind: z.literal("conteo"), note,
    items: z.array(z.object({ ...line, quantity: z.number().int().min(0).max(9999), seen: z.number().int().min(0).nullable() })).min(1).max(stockEntryMaxLines) }),
]);
export type StockEntryInput = z.infer<typeof stockEntrySchema>;
export type StockEntryResult = { ok: true; number: number } | { ok: false; error: string; changed?: string[] };

/** before/after son unidades físicas (disponibles + reservadas). before null = no tenía stock cargado. */
export interface StockEntry {
  id: string;
  number: number;
  created_at: string;
  user_name: string;
  kind: StockEntryKind;
  note: string;
  items: { type: "product" | "pokemon-single"; id: string; name: string; quantity: number; before: number | null; after: number }[];
}
