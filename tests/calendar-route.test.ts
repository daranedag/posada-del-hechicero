import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "../app/calendario/[id]/[date]/evento.ics/route.ts";
import { addDays, chileDate, chileInstant, type CalendarEvent, type EventException } from "../lib/events/calendar.ts";

const date = addDays(chileDate(), 7);
const event: CalendarEvent = {
  id: "ff2c0032-a2c7-4332-babc-541631cb0bc3", slug: "commander", title: "Commander", description: "Partida semanal",
  event_type: "magic", format_label: "Commander", starts_at: chileInstant(`${date}T18:00`)!, ends_at: chileInstant(`${date}T21:00`)!,
  location: "Posada del Hechicero", image_url: null, image_key: null, status: "published", recurrence_days: null,
  recurrence_until: null, updated_at: new Date().toISOString(),
};

// Use the actual public query adapter and route, with the underlying pool replaced by an in-memory fixture.
function withDatabase(row: CalendarEvent | null, exception: EventException | null, run: (queries: string[]) => Promise<void>) {
  const database = globalThis as typeof globalThis & { pdhPool?: unknown };
  const previous = database.pdhPool;
  const queries: string[] = [];
  database.pdhPool = {
    async connect() {
      let publicRead = false;
      return {
        async query(statement: string, values: unknown[] = []) {
          queries.push(statement);
          if (statement === "SET LOCAL ROLE pdh_reader") publicRead = true;
          if (statement.startsWith("SELECT")) {
            assert.ok(publicRead);
            assert.equal(values[0], event.id);
            if (statement.includes('"pdh_events"')) {
              assert.equal(values[1], "published");
              return { rows: row?.status === "published" ? [row] : [] };
            }
            if (statement.includes('"pdh_event_exceptions"')) {
              assert.equal(values[1], date);
              return { rows: exception ? [exception] : [] };
            }
            assert.fail(`Unexpected query: ${statement}`);
          }
          assert.ok(["BEGIN", "COMMIT", "ROLLBACK", "SET LOCAL ROLE pdh_reader"].includes(statement));
          return { rows: [] };
        },
        release() {},
      };
    },
  };
  return run(queries).finally(() => { database.pdhPool = previous; });
}

function request(download = false, id = event.id, occurrenceDate = date) {
  return GET(new Request(`https://example.com/calendario/${id}/${occurrenceDate}/evento.ics${download ? "?descargar=1" : ""}`),
    { params: Promise.resolve({ id, date: occurrenceDate }) });
}

test("public calendar route serves the selected event with calendar MIME type and both dispositions", async () => {
  await withDatabase(event, null, async queries => {
    const inline = await request();
    assert.equal(inline.status, 200);
    assert.equal(inline.headers.get("content-type"), "text/calendar; charset=utf-8");
    assert.match(inline.headers.get("content-disposition")!, /^inline; filename="posada-evento-.*\.ics"$/);
    assert.equal(inline.headers.get("cache-control"), "no-store");
    assert.match(await inline.text(), /SUMMARY:Commander\r\n/);
    const download = await request(true);
    assert.equal(download.status, 200);
    assert.match(download.headers.get("content-disposition")!, /^attachment;/);
    assert.equal(queries.filter(query => query === "SET LOCAL ROLE pdh_reader").length, 4);
  });
});

test("public calendar route uses an edited occurrence and rejects cancelled or deleted dates", async () => {
  const exception: EventException = { ...event, event_id: event.id, occurrence_date: date, title: "Commander especial",
    starts_at: event.starts_at, ends_at: event.ends_at!, cancelled: false };
  await withDatabase(event, exception, async () => {
    const response = await request();
    assert.equal(response.status, 200);
    assert.match(await response.text(), /SUMMARY:Commander especial\r\n/);
  });
  for (const change of [{ cancelled: true }, { deleted: true }]) {
    await withDatabase(event, { ...exception, ...change }, async () => assert.equal((await request()).status, 404));
  }
});

test("public calendar route rejects invalid identifiers before querying and non-public events", async () => {
  await withDatabase(event, null, async queries => {
    assert.equal((await request(false, "invalid")).status, 404);
    assert.equal((await request(false, event.id, "2026-02-30")).status, 404);
    assert.deepEqual(queries, []);
  });
  for (const row of [null, { ...event, status: "draft" as const }, { ...event, status: "completed" as const }, { ...event, status: "cancelled" as const }]) {
    await withDatabase(row, null, async () => assert.equal((await request()).status, 404));
  }
});
