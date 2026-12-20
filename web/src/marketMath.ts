import type { Bar } from "./model.ts";
export type Split = { date: string; num: number; den: number };
type Quote = { date: string; price: number; bar?: Bar };
// Normalize later closes to one unit bought on the starting date. No earlier
// observation depends on a subsequent split or a future closing price.
export function chainSplits<T extends Quote>(
  quotes: T[],
  events: Split[],
  from: string,
  to: string,
) {
  const splits = events
    .filter((e) => e.date > from && e.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!splits.length) return 0;
  let factor = 1,
    index = 0;
  for (const quote of quotes) {
    if (quote.date < from || quote.date > to) continue;
    while (index < splits.length && splits[index].date <= quote.date) {
      const { num, den } = splits[index++];
      if (
        !Number.isFinite(num) ||
        !Number.isFinite(den) ||
        num <= 0 ||
        den <= 0
      )
        throw Error("Unverified split ratio. Import adjusted prices.");
      factor *= num / den;
    }
    quote.price *= factor;
    if (quote.bar)
      for (const k of ["open", "high", "low"] as const) {
        const value = quote.bar[k];
        if (value != null && Number.isFinite(value))
          quote.bar[k] = value * factor;
      }
  }
  return splits.length;
}
export type Span = [string, string];
export function inspectDates(
  rows: { date: string }[],
  daily: boolean,
  sessions: string[],
) {
  const dates = new Set(rows.map((r) => r.date));
  const first = rows[0].date,
    last = rows.at(-1)!.date;
  const gaps: string[] = [],
    spans: Span[] = [];
  let start = "",
    end = "";
  const observe = (date: string) => {
    if (dates.has(date)) {
      start ||= date;
      end = date;
      return;
    }
    if (start && start < end) spans.push([start, end]);
    start = "";
    gaps.push(date);
  };
  if (daily) {
    for (let t = Date.parse(first); t <= Date.parse(last); t += 86400000)
      observe(new Date(t).toISOString().slice(0, 10));
  } else {
    for (const date of sessions)
      if (date >= first && date <= last) observe(date);
  }
  if (start && start < end) spans.push([start, end]);
  return { spans, gaps };
}
export function intersect(windows: Span[][]): Span[] {
  let spans = windows[0] ?? [];
  for (const ranges of windows.slice(1)) {
    const next: Span[] = [];
    for (const [a, b] of spans)
      for (const [x, y] of ranges) {
        const from = a > x ? a : x,
          to = b < y ? b : y;
        if (from < to) next.push([from, to]);
      }
    spans = next;
  }
  return spans;
}
export function sharedWindow(windows: Span[][]): Span {
  const spans = intersect(windows);
  let best: Span = ["", ""],
    max = 0;
  for (const span of spans) {
    const days = Date.parse(span[1]) - Date.parse(span[0]);
    if (days >= max) {
      best = span;
      max = days;
    }
  }
  return best;
}
export function publicationSession(
  dates: string[],
  e: { publication_date: string; published_at?: string },
) {
  const late = e.published_at && e.published_at.slice(11, 19) > "16:00:00";
  return dates.findIndex(
    (d) => d > e.publication_date || (!late && d === e.publication_date),
  );
}
