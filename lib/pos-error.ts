/** Error con un mensaje que se puede mostrar tal cual en la caja. */
export class PosError extends Error {
  constructor(message: string, public short: string[] = []) { super(message); }
}
