// Small display helpers shared by the pages (money, dates, initials).

/** Price per day as in the catalogue: "€45" or "€38.50". */
export function euro(x: string | number): string {
  const n = Number(x);
  return `€${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

/** "YYYY-MM-DD" -> local Date (no time zone shift). */
export function parseDay(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Local date -> "YYYY-MM-DD". */
export function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const d = parseDay(iso);
  d.setDate(d.getDate() + days);
  return isoDay(d);
}

export const todayIso = () => isoDay(new Date());

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const DAY_SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** "14 Dec 2026" */
export const longDate = (iso: string) => DAY.format(parseDay(iso));
/** "Sun 13 Dec" */
export const weekdayDate = (d: Date) => WEEKDAY.format(d);

/** "14 Dec - 17 Dec 2026" (year only once when both dates are in the same year). */
export function dateRange(start: string, end: string): string {
  const a = parseDay(start);
  const b = parseDay(end);
  return a.getFullYear() === b.getFullYear()
    ? `${DAY_SHORT.format(a)} – ${DAY.format(b)}`
    : `${DAY.format(a)} – ${DAY.format(b)}`;
}

/** Number of rental days (at least 1), as the backend computes the price. */
export function rentalDays(start: string, end: string): number {
  return Math.max(Math.round((parseDay(end).getTime() - parseDay(start).getTime()) / 86400000), 1);
}

export function initials(name?: string, lastName?: string): string {
  return `${(name ?? "").trim()[0] ?? ""}${(lastName ?? "").trim()[0] ?? ""}`.toUpperCase() || "?";
}
