import { z } from "zod";
import type { PosPaymentMethod } from "@/lib/pos";

const amount = z.number().int().min(0).max(99_999_999);
export const openCashSchema = z.object({ opening: amount });
export const closeCashSchema = z.object({ counted: amount, note: z.string().trim().max(300) });
export const cashMovementSchema = z.object({ id: z.string().uuid(), kind: z.enum(["retiro", "ingreso"]), amount: amount.min(1), reason: z.string().trim().min(2).max(200) });
export type CashMovementInput = z.infer<typeof cashMovementSchema>;
/** Los vendedores solo pueden agregar efectivo; sacar queda para el administrador. */
export const sellerCashMovementSchema = cashMovementSchema.extend({ kind: z.literal("ingreso") });
export type CashResult = { ok: true } | { ok: false; error: string };

/** Lo que ve cualquiera en la caja. No incluye cuánto efectivo debería haber. */
export interface OpenCash { number: number; openedAt: string; openedBy: string }
export interface CashMovement { id: string; createdAt: string; userName: string; kind: "retiro" | "ingreso"; amount: number; reason: string }
export interface CashTotals { sales: number; refunds: number; payments: Partial<Record<PosPaymentMethod, number>> }
/** Venta anulada de ese turno. bySeller: la deshizo quien atiende, no un administrador. */
export interface CashVoid { id: string; number: number; voidedAt: string; name: string; bySeller: boolean; reason: string; total: number; cash: number }
export interface CashSession extends OpenCash {
  id: string;
  opening: number;
  closedAt: string | null;
  closedBy: string;
  counted: number | null;
  expected: number;
  totals: CashTotals;
  note: string;
  movements: CashMovement[];
  voids: CashVoid[];
}

/** Efectivo que debe haber: inicial + ventas en efectivo + ingresos − retiros − devoluciones de ventas de otros turnos. */
export function expectedCash(opening: number, totals: CashTotals, movements: Pick<CashMovement, "kind" | "amount">[]) {
  return movements.reduce((sum, move) => sum + (move.kind === "ingreso" ? move.amount : -move.amount), opening + (totals.payments.efectivo ?? 0) - totals.refunds);
}
