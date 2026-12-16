import { test } from "node:test";
import assert from "node:assert/strict";
import { startApp } from "./test-helpers.ts";

const date = "2099-01-05"; // Monday
const path = "/api/public/appointments";
const times = "/api/public/times?date=" + date + "&service=2";
const request = { name: "Test Guest", phone: "555-0123", service: 2, date, time: "09:00" };

test("public booking confirms once for the last chair and appears in the private calendar", async t => {
  const { db, guest, owner } = await startApp(t);
  db.exec("UPDATE staff SET active=0 WHERE id!=1");
  const menu = await guest("GET", "/api/public/services");
  assert.equal(menu.body.services.length, 5);
  assert.deepEqual(Object.keys(menu.body.services[0]).sort(), ["duration","id","name","price"]);
  const slots = (await guest("GET", times)).body.slots;
  assert.equal(slots[0], "09:00");
  assert.equal(slots.at(-1), "20:30");
  const results = await Promise.all([guest("POST", path, request), guest("POST", path, request)]);
  assert.deepEqual(results.map(r => r.status).sort(), [201,409]);
  const receipt = results.find(r => r.status === 201)!.body;
  assert.equal(receipt.end, "09:30");
  assert.equal(receipt.price, 25);
  assert.equal((await guest("GET", times)).body.slots[0], "09:30");
  const calendar = "/api/calendar?start=" + date + "&end=" + date;
  assert.equal((await guest("GET", calendar)).status, 401);
  const rows = (await owner("GET", calendar)).body.appointments;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].identifier, receipt.ref);
  assert.equal(rows[0].client_name, request.name);
  assert.equal(rows[0].client_phone, request.phone);
  assert.equal(rows[0].status, "confirmed");
  assert.equal(rows[0].appointment_services[0].service_name, "Classic Manicure");
});

test("public booking respects blocks, hours and active services and rejects forged fields", async t => {
  const { guest, db } = await startApp(t);
  db.exec(`INSERT INTO blocked_slots(staff_id,blocked_date,start_time,end_time,reason)
    SELECT id,'${date}','09:15','11:00','Private block' FROM staff`);
  assert.equal((await guest("GET", times)).body.slots[0], "11:00");
  for (const patch of [{}, {time:"20:45"}, {time:"08:45"}, {date:"2099-01-04"}, {date:"2001-01-01"}, {service:1}]) {
    const result = await guest("POST", path, {...request, ...patch});
    assert.equal(result.status, 409);
    assert.deepEqual(Object.keys(result.body), ["error"]);
  }
  assert.equal((await guest("POST", path, {...request, time:"11:00", price:0})).status, 400);
  assert.equal((await guest("GET", times.replace(date, "2099-02-30"))).status, 400);
});

test("after closing Pacific time, tomorrow is bookable and today has no remaining times", async t => {
  const { guest } = await startApp(t);
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2099-01-06T07:30:00Z") });
  assert.equal((await guest("GET", "/api/public/services")).body.today, date);
  assert.deepEqual((await guest("GET", times)).body.slots, []);
  assert.equal((await guest("POST", path, request)).status, 409);
  assert.equal((await guest("POST", path, { ...request, date: "2099-01-06" })).status, 201);
});

test("a preview without a database explains where to try booking", async t => {
  const { guest } = await startApp(t, { DB: undefined });
  assert.equal((await guest("GET", "/api/public/services")).status, 503);
});

test("demo contact details are required, stay private and do not overwrite earlier guests", async t => {
  const { guest, owner } = await startApp(t);
  for (const patch of [{ name: " " }, { phone: "" }, { phone: "invalid" }, { name: undefined }, { phone: undefined }]) {
    assert.equal((await guest("POST", path, { ...request, ...patch })).status, 400);
  }
  for (const details of [request, { ...request, time: "11:00", phone: "5550145" }]) {
    const result = await guest("POST", path, details);
    assert.equal(result.status, 201);
    assert.doesNotMatch(JSON.stringify(result.body), /Test Guest|555-01|5550145/);
  }
  const rows = (await owner("GET", "/api/calendar?start=" + date + "&end=" + date)).body.appointments;
  assert.equal(rows[0].client_phone, "555-0123");
  assert.equal(rows[1].client_phone, "555-0145");
  assert.notEqual(rows[0].client_id, rows[1].client_id);
});

test("preferred nail color appears on confirmation and the owner's calendar appointment", async t => {
  const { guest, owner } = await startApp(t);
  const shade = "Baby pink with glitter";
  const result = await guest("POST", path, { ...request, nail_color: " " + shade + " " });
  assert.equal(result.status, 201);
  assert.equal(result.body.nail_color, shade);
  const calendar = await owner("GET", "/api/calendar?start=" + date + "&end=" + date);
  const [visit] = calendar.body.appointments;
  assert.equal(visit.identifier, result.body.ref);
  assert.equal(visit.nail_color, shade);
  const detail = await owner("GET", "/api/appointments/" + visit.id);
  assert.equal(detail.body.appointment.nail_color, shade);
});

test("booking works with a blank or omitted color and rejects oversized input", async t => {
  const { guest } = await startApp(t);
  assert.equal((await guest("POST", path, { ...request, nail_color: "x".repeat(81) })).status, 400);
  for (const details of [request, { ...request, time: "11:00", nail_color: "  " }]) {
    const result = await guest("POST", path, details);
    assert.equal(result.status, 201);
    assert.equal(result.body.nail_color, "");
  }
});
