import { useEffect, useState } from "preact/hooks";
import { CheckCircle2, Leaf } from "lucide-preact";
import salon from "../../salon.json";

type Service = { id: number; name: string; duration: number; price: number };
type Receipt = { nail_color: string; ref: string; date: string; time: string; end: string; service: string; price: number };
const money = (price: number) => price.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 });
function display(time: string) {
  const [hour, minutes] = time.split(":");
  return `${+hour % 12 || 12}:${minutes} ${+hour < 12 ? "AM" : "PM"}`;
}
function day(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-US", {dateStyle: "full"});
}

async function api<T>(path: string, body?: object) {
  const response = await fetch("/api/public/" + path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : {});
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Please try again.");
  return data;
}

export function Booking() {
  const [menu, setMenu] = useState<Service[]>([]);
  const [service, setService] = useState<Service>();
  const [today, setToday] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<string[]>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [receipt, setReceipt] = useState<Receipt>();

  useEffect(() => {
    document.title = "Book an appointment · " + salon.name;
    api<{ services: Service[]; today: string }>("services").then(data => {
      setMenu(data.services);
      setToday(data.today);
      setDate(data.today);
      setService(data.services[0]);
      if (!data.services.length) setError("No services are available right now.");
    }).catch(e => setError(e.message));
  }, []);

  useEffect(() => {
    if (!service || !date || date < today) return;
    let current = true;
    api<{ slots: string[] }>(`times?service=${service.id}&date=${date}`).then(data => {
      if (current) setSlots(data.slots);
    }).catch(() => {
      if (current) setError("Couldn’t load times. Please refresh the page.");
    });
    return () => { current = false; };
  }, [service, date, refresh]);

  function resetTime() {
    setTime("");
    setSlots(undefined);
    setError("");
  }

  async function confirm(form: HTMLFormElement) {
    const fields = new FormData(form);
    const name = String(fields.get("name")).trim();
    const phone = String(fields.get("phone"));
    const nail_color = String(fields.get("nail_color") ?? "").trim();
    if (saving || !time || !service) return;
    setSaving(true);
    try {
      setReceipt(await api<Receipt>("appointments", { date, time, service: service.id, name, phone, nail_color }));
      window.scrollTo(0, 0);
    } catch (e) {
      resetTime();
      setError(e instanceof Error ? e.message : "Unable to confirm. Please check with the salon.");
      setRefresh(n => n + 1);
    } finally {
      setSaving(false);
    }
  }

  const card = "min-w-0 rounded-2xl border bg-card p-5 md:p-7";
  const choice = "min-h-11 rounded-lg border border-input bg-white text-sm hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white";
  return <main className="mx-auto w-full max-w-5xl px-4 pb-8">
    <header className="flex items-center justify-between gap-3 py-5">
      <a className="salon-name flex min-h-11 items-center gap-2 font-semibold" href="/"><Leaf className="text-primary" size={20}/>{salon.name}</a>
      <a className="shrink-0 py-3 text-sm underline" href="/">Owner sign-in</a>
    </header>
    {receipt ? <section role="status" className={card + " mx-auto max-w-md space-y-4 text-center"}>
      <CheckCircle2 className="mx-auto text-primary" size={44}/>
      <h1 className="text-3xl">Appointment confirmed</h1>
      <p>{receipt.service} · {money(receipt.price)}</p>
      {receipt.nail_color && <p className="break-words"><strong>Nail color</strong> {receipt.nail_color}</p>}
      <p>{day(receipt.date)}<br/>{display(receipt.time)} – {display(receipt.end)} Pacific time</p>
      <p>Demo booking reference<br/><strong>{receipt.ref}</strong></p>
      <a href="/book" className="inline-block py-3 underline">Book another appointment</a>
    </section> : <>
      <h1 className="mb-2 text-4xl md:text-5xl">Book an appointment</h1>
      <p className="mb-6 text-muted-foreground">Book anytime. We’ll match you with an available team member.</p>
      {error && <p role="alert" className="mb-4 rounded-lg bg-white p-4 text-red-800">{error}</p>}
      {!today && !error && <p role="status">Loading services…</p>}
      {service && <fieldset disabled={saving} className="grid min-w-0 gap-5 md:grid-cols-[2fr_3fr]">
        <section className={card}>
          <h2 className="mb-4 text-2xl">1. Choose a service</h2>
          <div className="grid gap-3">{menu.map(s =>
            <button key={s.id} className={choice + " flex items-center justify-between gap-2 p-4 text-left"}
              aria-pressed={service.id === s.id} onClick={() => {
                if (s.id !== service.id) { resetTime(); setService(s); }
              }}>
              <span><strong className="block text-base">{s.name}</strong>{s.duration} minutes</span>
              <strong className="text-base">{money(s.price)}</strong>
            </button>)}</div>
        </section>
        <section className={card}>
          <h2 className="mb-4 text-2xl"><label htmlFor="visit">2. Pick a date and time</label></h2>
          <input id="visit" type="date" min={today} value={date} className="min-h-12 w-full min-w-0 rounded-lg border bg-white px-3"
            onInput={e => { resetTime(); setDate(e.currentTarget.value); }}/>
          <p className="my-4 text-sm font-semibold">Available times · Pacific time</p>
          {date < today ? <p>Choose today or a future date.</p> : !slots ? !error && <p>Checking availability…</p> :
            !slots.length ? <p>No openings on this date. Try another day.</p> :
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map(t => <button key={t} className={choice} aria-pressed={time === t}
                onClick={() => { setTime(t); setError(""); }}>{display(t)}</button>)}
            </div>}
          <form className="mt-6 border-t pt-5" autoComplete="off"
            onSubmit={e => { e.preventDefault(); void confirm(e.currentTarget); }}>
            <h2 className="text-2xl">3. Your details</h2>
            <p id="demo-details" className="mt-1 text-sm text-muted-foreground">
              Use a made-up name and a test number from 555-0100 to 555-0199. Name and phone number are required.
            </p>
            <div className="my-4 grid gap-4 sm:grid-cols-2">
              <label className="min-w-0 font-semibold" htmlFor="guest-name">Name
                <input id="guest-name" name="name" required maxLength={60} placeholder="Test Guest"
                  pattern=".*\S.*" title="Enter a made-up name." aria-describedby="demo-details"
                  className="mt-1 min-h-12 w-full rounded-lg border bg-white px-3 font-normal" />
              </label>
              <label className="min-w-0 font-semibold" htmlFor="guest-phone">Phone number
                <input id="guest-phone" name="phone" type="tel" required placeholder="555-0123"
                  pattern="555(-| )?01[0-9]{2}" title="Use a test number like 555-0123." aria-describedby="demo-details"
                  className="mt-1 min-h-12 w-full rounded-lg border bg-white px-3 font-normal" />
              </label>
              <label className="min-w-0 font-semibold sm:col-span-2" htmlFor="nail-color">
                Nail color (optional)
                <input id="nail-color" name="nail_color" maxLength={80} placeholder="Baby pink with glitter"
                  aria-describedby="color-help" className="mt-1 min-h-12 w-full rounded-lg border bg-white px-3 font-normal" />
                <span id="color-help" className="mt-1 block text-sm font-normal text-muted-foreground">
                  Undecided? Leave this blank and choose at the salon.
                </span>
              </label>
            </div>
            <p className="font-semibold">{service.name} · {service.duration} min · {money(service.price)}</p>
            {time && <p>{day(date)} at {display(time)} PT</p>}
            <button type="submit" disabled={!time || saving}
              className="mt-4 min-h-12 w-full rounded-lg bg-primary font-semibold text-white disabled:opacity-60">
              {saving ? "Confirming…" : "Confirm appointment"}
            </button>
          </form>
        </section>
      </fieldset>}
    </>}
  </main>;
}
