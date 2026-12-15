/**
 * Opening hours from src/salon.json as one short line for a phone screen.
 * Days next to each other with the same hours are joined: "Tue–Sat 10:00-20:00 · Sun 10:00-16:00 · Mon closed".
 */
export function openingHoursText(hours: Record<string, string>): string {
  const groups: { first: string; last: string; hours: string }[] = [];
  for (const [day, value] of Object.entries(hours)) {
    const short = day.slice(0, 3);
    const prev = groups[groups.length - 1];
    if (prev && prev.hours === value) prev.last = short;
    else groups.push({ first: short, last: short, hours: value });
  }
  return groups.map((g) => `${g.first === g.last ? g.first : `${g.first}–${g.last}`} ${g.hours}`).join(" · ");
}

/** Show grouped hours on the salon pages in the owner's preferred 12-hour format. */
export function displaySalonHours(text: string): string {
  return text.replace(/(\d\d):(\d\d)-(\d\d):(\d\d)/g, (_, h1, m1, h2, m2) => {
    const time = (hour: string, minutes: string) =>
      `${Number(hour) % 12 || 12}:${minutes} ${Number(hour) < 12 ? "AM" : "PM"}`;
    return `${time(h1, m1)} to ${time(h2, m2)}`;
  });
}
