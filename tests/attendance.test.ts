import assert from "node:assert/strict";
import { test } from "node:test";
import { attendanceShifts, attendanceToday, formatMinutes, parseMonth, type AttendanceMark } from "../lib/attendance";

const mark = (kind: "llegada" | "salida", markedAt: string, sellerId = "a"): AttendanceMark => ({ sellerId, sellerName: sellerId, kind, markedAt });

test("la marca que corresponde alterna entre llegada y salida", () => {
  assert.deepEqual(attendanceToday([]), { next: "llegada", arrivedAt: null, leftAt: null });
  assert.equal(attendanceToday([mark("llegada", "1")]).next, "salida");
  assert.deepEqual(attendanceToday([mark("llegada", "1"), mark("salida", "2")]), { next: "llegada", arrivedAt: "1", leftAt: "2" });
});

test("turnos: une por persona y día de Chile, y no inventa horas sin salida", () => {
  const shifts = attendanceShifts([
    mark("llegada", "2026-12-28T14:00:00Z"), mark("llegada", "2026-12-28T14:05:00Z", "b"), mark("salida", "2026-12-28T17:00:00Z"), mark("llegada", "2026-12-28T18:00:00Z"),
    mark("salida", "2026-12-29T01:30:00Z"), mark("llegada", "2026-12-29T14:00:00Z", "b"), mark("salida", "2026-12-29T15:01:00Z", "b"),
  ]);
  assert.deepEqual(shifts.map(s => [s.day, s.name, s.minutes]), [["2026-12-29", "b", 61], ["2026-12-28", "a", 450], ["2026-12-28", "b", null], ["2026-12-28", "a", 180]]);
  assert.equal(formatMinutes(61), "1 h 01 min");
});

test("mes: valida y cierra bien en diciembre", () => {
  assert.deepEqual(parseMonth("2026-12"), { month: "2026-12", from: "2026-12-01", until: "2027-01-01" });
  assert.equal(parseMonth("2026-13", "2027-01-05").month, "2027-01");
});
