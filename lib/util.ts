export const ymd = (d: Date | string | number, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(d));
export const hm = (s: number) => { const m = Math.round(s / 60); return `${Math.floor(m / 60)}h ${m % 60}m`; };
export const shift = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export function streak(by: Record<string, number>, today: string) {
  let d = by[today] > 0 ? today : shift(today, -1), n = 0;
  while (by[d] > 0) { n++; d = shift(d, -1); }
  return n;
}
