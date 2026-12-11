/** The catalogue stores available units; the administrator counts all physical units. */
export function availableFromPhysical(physical: number | null, reserved: number): number | null {
  if (!Number.isSafeInteger(reserved) || reserved < 0) throw new Error("Reserva de stock inválida.");
  if (physical === null && reserved === 0) return null;
  if (physical === null || !Number.isSafeInteger(physical) || physical < reserved || physical > 2147483647) {
    throw new Error(`El stock físico debe incluir al menos las ${reserved} unidades reservadas.`);
  }
  return physical - reserved;
}

export const physicalStock = (available: number | null, reserved: number) => available === null ? null : available + reserved;
