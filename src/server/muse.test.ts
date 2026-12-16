import assert from "node:assert/strict";
import { test } from "node:test";
import { startApp } from "./test-helpers.ts";

test("Muse offers five services and respects weekend hours", async (t) => {
  const { db, owner } = await startApp(t);
  const menu = db.prepare("SELECT name, duration, price FROM services WHERE active = 1 ORDER BY name").all();
  assert.deepEqual(menu.map(({ name, duration, price }) => [name, duration, price]), [
    ["Classic Manicure", 30, 25],
    ["Classic Pedicure", 35, 35],
    ["French Manicure", 45, 35],
    ["Luxury Spa Pedicure", 75, 80],
    ["Russian Manicure", 75, 80],
  ]);
  const book = (scheduled_date: string, start_time: string) => owner("POST", "/api/appointments", {
    client_id: 1, staff_id: 1, service_ids: [2], scheduled_date, start_time,
  });
  assert.equal((await book("2026-09-19", "20:45")).status, 400);
  const last = await book("2026-09-19", "20:30");
  assert.equal(last.status, 201);
  assert.equal((await owner("PUT", `/api/appointments/${last.body.appointment.id}`, { start_time: "20:45" })).status, 400);
  assert.equal((await book("2026-09-20", "09:59")).status, 400);
  assert.equal((await book("2026-09-20", "10:00")).status, 201);
  assert.equal((await book("2026-09-20", "15:31")).status, 400);
  assert.equal((await book("2026-09-20", "15:30")).status, 201);
});
