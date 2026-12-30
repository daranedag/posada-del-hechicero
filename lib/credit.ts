import { z } from "zod";

/** Lo que ve la caja: solo clientes con saldo, y del teléfono apenas el final para distinguirlos. */
export interface CreditOption { id: string; name: string; phoneEnd: string; balance: number }
export interface CreditCustomer { id: string; name: string; phone: string; balance: number }
export const creditKinds = { carga: "Crédito cargado", ajuste: "Ajuste", uso: "Compra", devolucion: "Venta anulada" } as const;
export interface CreditMovement { id: string; createdAt: string; kind: keyof typeof creditKinds; amount: number; saleNumber: number | null; userName: string; note: string }

const amount = z.coerce.number().int().min(1).max(9_999_999);
const note = z.string().trim().max(300);
export const newCustomerSchema = z.object({ movementId: z.string().uuid(), name: z.string().trim().min(2).max(120), phone: z.string().trim().max(30), amount, note });
export const creditMovementSchema = z.object({ movementId: z.string().uuid(), customerId: z.string().uuid(), kind: z.enum(["carga", "ajuste"]), amount, note })
  .refine(value => value.kind === "carga" || value.note.length >= 3, { message: "Escribe el motivo del ajuste." });

const fold = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function searchCredit<T extends { name: string }>(customers: T[], query: string) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return customers.filter(customer => words.every(word => fold(customer.name).includes(word)));
}
