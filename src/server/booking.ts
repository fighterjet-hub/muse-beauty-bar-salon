import { Hono } from "hono";
import { z } from "zod";
import salon from "../salon.json";
import type { AuthEnv } from "./auth.js";
import { query } from "./db.js";
import { toMinutes } from "./scheduling.js";

export const booking = new Hono<AuthEnv>();
const zone = "America/Los_Angeles";
function now() {
  const instant = new Date();
  return {
    date: instant.toLocaleDateString("sv-SE", { timeZone: zone }),
    time: instant.toLocaleTimeString("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }),
  };
}
function clock(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, "0")).join(":");
}
const selection = z.object({
  date: z.string().date(),
  service: z.coerce.number().int().positive(),
});
type Service = { id: number; name: string; price: number; duration: number };
const services = () => query<Service>(
  "SELECT id, name, price, duration FROM services WHERE active=1 AND duration>0 ORDER BY category, name"
);

booking.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (!c.env.DB) return c.json({ error: "Open the live demo to see services and available times." }, 503);
  await next();
});
booking.get("/services", async c => c.json({ services: await services(), today: now().date }));

async function availability({ date, service }: z.infer<typeof selection>) {
  const current = now();
  const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"] as const;
  const hours = salon.opening_hours[days[new Date(date).getUTCDay()]];
  const item = (await services()).find(s => s.id === service);
  const slots: string[] = [];
  if (!item || hours === "closed" || date < current.date) return { slots, item };
  const [open, close] = hours.split("-").map(toMinutes);
  if (open === null || close === null) return { slots, item };
  const staff = await query<{id: number}>("SELECT id FROM staff WHERE active=1");
  const busy = await query<{staff_id: number; start_time: string; end_time: string}>(
    `SELECT staff_id,start_time,end_time FROM appointments WHERE scheduled_date=? AND status!='cancelled'
     UNION ALL SELECT staff_id,start_time,end_time FROM blocked_slots WHERE blocked_date=?`, [date, date]);
  for (let t = open; t + item.duration <= close; t += 15) {
    if (date === current.date && clock(t) <= current.time) continue;
    if (staff.some(s => !busy.some(b => b.staff_id === s.id &&
      toMinutes(b.start_time)! < t + item.duration && toMinutes(b.end_time)! > t))) slots.push(clock(t));
  }
  return { slots, item };
}

booking.get("/times", async c => {
  const input = selection.safeParse(c.req.query());
  if (!input.success) return c.json({ error: "Choose a service and date." }, 400);
  return c.json({ slots: (await availability(input.data)).slots });
});

booking.post("/appointments", async c => {
  const input = selection.extend({
    time: z.string().regex(/^\d\d:\d\d$/),
    nail_color: z.string().trim().max(80).default(""),
    name: z.string().trim().min(1).max(60),
    phone: z.string().regex(/^555[- ]?01[0-9]{2}$/).transform(value => "555-" + value.slice(-4)),
  }).strict()
    .safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: "Check your service, date, time, test name and phone number." }, 400);
  const { date, time, name, phone, nail_color } = input.data;
  const { slots, item } = await availability(input.data);
  const conflict = { error: "That time is unavailable. Please choose another time." };
  if (!item || !slots.includes(time)) return c.json(conflict, 409);
  const end = clock(toMinutes(time)! + item.duration);
  const ref = "WEB-" + crypto.randomUUID().slice(0, 12).toUpperCase();
  const db = c.env.DB;
  // Recheck availability inside the same transaction that assigns the staff member.
  const [, saved] = await db.batch([
    db.prepare(`INSERT INTO clients(name,phone) SELECT ?,?
      WHERE NOT EXISTS (SELECT 1 FROM clients WHERE name=? AND phone=?)`).bind(name,phone,name,phone),
    db.prepare(`INSERT INTO appointments
      (identifier,client_id,staff_id,scheduled_date,start_time,end_time,total_price,status,nail_color)
      SELECT ?, (SELECT id FROM clients WHERE name=? AND phone=? ORDER BY id LIMIT 1),
        s.id, ?, ?, ?, ?, 'confirmed', ? FROM staff s
      WHERE s.active=1 AND EXISTS (SELECT 1 FROM services WHERE id=? AND active=1 AND price=? AND duration=?)
      AND NOT EXISTS (SELECT 1 FROM appointments WHERE staff_id=s.id AND scheduled_date=?
        AND status!='cancelled' AND substr('0'||start_time,-5) < ? AND substr('0'||end_time,-5) > ?)
      AND NOT EXISTS (SELECT 1 FROM blocked_slots WHERE staff_id=s.id AND blocked_date=?
        AND substr('0'||start_time,-5) < ? AND substr('0'||end_time,-5) > ?)
      ORDER BY s.id LIMIT 1`).bind(ref,name,phone,date,time,end,item.price,nail_color,item.id,item.price,item.duration,date,end,time,date,end,time),
    db.prepare(`INSERT INTO appointment_services(appointment_id,service_id,price,duration)
      SELECT id,?,?,? FROM appointments WHERE identifier=?`).bind(item.id,item.price,item.duration,ref),
  ]);
  if (!saved.meta.changes) return c.json(conflict, 409);
  return c.json({ ref, date, time, end, nail_color, service: item.name, price: item.price }, 201);
});
