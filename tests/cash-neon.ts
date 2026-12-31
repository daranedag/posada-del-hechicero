import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { addCashMovement, closeCash, listCashSessions, openCash } from "../lib/data/cash";

// Explicit isolation is required: closed sessions and movements cannot be deleted. Do not use the site's normal database.
if (!process.env.PDH_SHOP_TEST_HOST || !process.env.DATABASE_URL || new URL(process.env.DATABASE_URL).hostname !== process.env.PDH_SHOP_TEST_HOST)
  throw new Error("Configura PDH_SHOP_TEST_HOST y DATABASE_URL de la rama aislada.");

const move = (kind: "retiro" | "ingreso", amount: number, id: string = randomUUID()) => ({ id, kind, amount, reason: "Prueba" });
const ok = async (work: Promise<{ ok: boolean }>) => assert.equal((await work).ok, true);

async function main() {
  assert.equal((await listCashSessions()).length, 0, "Usa una base sin turnos.");
  assert.match(JSON.stringify(await addCashMovement(move("retiro", 1000), "Admin", true)), /Todavía no hay ningún cierre/);

  await ok(openCash(50000, "Vendedor"));
  await ok(addCashMovement(move("retiro", 10000), "Admin", true));
  await ok(closeCash(40000, "", "Vendedor"));

  // Un vendedor no puede mover efectivo con la caja cerrada; el administrador sí.
  assert.match(JSON.stringify(await addCashMovement(move("ingreso", 1000), "Vendedor")), /cerrada/);
  const id = randomUUID();
  await ok(addCashMovement(move("retiro", 25000, id), "Admin", true));
  await ok(addCashMovement(move("retiro", 25000, id), "Admin", true)); // reintento: no se repite
  assert.match(JSON.stringify(await addCashMovement(move("retiro", 15001), "Admin", true)), /quedan \$15\.000/);
  const both = await Promise.all([addCashMovement(move("retiro", 10000), "Admin", true), addCashMovement(move("retiro", 10000), "Admin", true)]);
  assert.equal(both.filter(result => result.ok).length, 1);
  await ok(addCashMovement(move("ingreso", 3000), "Admin", true));

  let [last] = await listCashSessions();
  assert.deepEqual([last.expected, last.counted, last.movements.length, last.afterClose.map(item => item.amount)], [40000, 40000, 1, [25000, 10000, 3000]]);

  // Al abrir de nuevo, los movimientos vuelven al turno abierto y el cierre anterior queda igual.
  await ok(openCash(8000, "Vendedor"));
  await ok(addCashMovement(move("retiro", 2000), "Admin", true));
  const [current, previous] = await listCashSessions();
  assert.deepEqual([current.expected, current.movements.length, current.afterClose.length, previous.afterClose.length], [6000, 1, 0, 3]);
  await ok(closeCash(6000, "", "Vendedor"));
  [last] = await listCashSessions();
  assert.deepEqual([last.expected, last.movements.length, last.afterClose.length], [6000, 1, 0]);
  console.log("Caja: movimientos con la caja cerrada, reintentos, concurrencia y límites verificados.");
}
main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
