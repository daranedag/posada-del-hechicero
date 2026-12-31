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
  /** Efectivo sacado o agregado con la caja ya cerrada. No cambia si el cierre cuadró. */
  afterClose: CashMovement[];
  voids: CashVoid[];
}

/** Efectivo que debe haber: inicial + ventas en efectivo + ingresos − retiros − devoluciones de ventas de otros turnos. */
export function expectedCash(opening: number, totals: CashTotals, movements: Pick<CashMovement, "kind" | "amount">[]) {
  return movements.reduce((sum, move) => sum + (move.kind === "ingreso" ? move.amount : -move.amount), opening + (totals.payments.efectivo ?? 0) - totals.refunds);
}

/** Un movimiento posterior al cierre no entra en "debe haber": al contar, ese efectivo todavía estaba en la caja. */
export function splitMovements(movements: CashMovement[], closedAt: string | null) {
  const late = (move: CashMovement) => closedAt !== null && Date.parse(move.createdAt) > Date.parse(closedAt);
  return { movements: movements.filter(move => !late(move)), afterClose: movements.filter(late) };
}

/** Efectivo que queda en la caja cerrada: lo contado al cerrar y lo que se movió después. */
export function cashLeft({ counted, afterClose }: Pick<CashSession, "counted"> & { afterClose: Pick<CashMovement, "kind" | "amount">[] }) {
  return afterClose.reduce((sum, move) => sum + (move.kind === "ingreso" ? move.amount : -move.amount), counted ?? 0);
}
