import { total, type Run, type Fill, type Point } from "./model.ts";

export function comparisonIndex(r: Run) {
  const preferred = r.against ?? r.branches[r.active].parent;
  if (
    Number.isInteger(preferred) &&
    preferred >= 0 &&
    preferred < r.branches.length &&
    preferred !== r.active
  )
    return preferred;
  return r.active === 0 ? 1 : 0;
}

export function replayCopy(r: Run, at: number): Run {
  if (
    r.mode === "Hardcore" ||
    r.finished ||
    !Number.isInteger(at) ||
    at < 0 ||
    at > r.clock
  )
    throw Error("This replay is locked.");
  const source = r.branches[r.active];
  return {
    ...r,
    id: crypto.randomUUID(),
    active: 0,
    against: undefined,
    clock: at,
    branches: [
      {
        ...source,
        parent: -1,
        split: 0,
        changes: source.changes.filter((c) => c.at <= at),
      },
    ],
  };
}

export function firstDifferentFill(
  left: Fill[],
  right: Fill[],
  through: string,
) {
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const a = left[i],
      b = right[i];
    if (
      a &&
      b &&
      a.date === b.date &&
      a.asset === b.asset &&
      Math.abs(a.amount - b.amount) < 1e-7 &&
      Math.abs(a.fee - b.fee) < 1e-7
    )
      continue;
    const date = !b || (a && a.date < b.date) ? a.date : b.date;
    if (date > through) return;
    return {
      date,
      left: a?.date === date ? a : undefined,
      right: b?.date === date ? b : undefined,
    };
  }
}

// Match the currency formatter's decimal rounding without changing simulation balances.
const displayDecimal = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  maximumFractionDigits: 2,
});
function displayCents(n: number) {
  return Math.round(Number(displayDecimal.format(n)) * 100);
}
export function roundingDifference(net: number, items: number[]) {
  return (displayCents(net) - total(items.map(displayCents))) / 100;
}

export function reconcile(a: Point, b: Point) {
  const assets = a.pnl.map((v, i) => v - b.pnl[i]);
  const deposits = a.net - b.net,
    fees = b.fees - a.fees,
    interest = a.interest - b.interest;
  return {
    assets,
    deposits,
    fees,
    interest,
    net: total(assets) + deposits + fees + interest,
  };
}

export function advanceBy(
  dates: string[],
  clock: number,
  unit: "week" | "month" | "year",
) {
  const date = new Date(dates[clock]);
  if (unit === "week") date.setUTCDate(date.getUTCDate() + 7);
  else {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + (unit === "year" ? 12 : 1));
    date.setUTCDate(
      Math.min(
        day,
        new Date(
          Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
        ).getUTCDate(),
      ),
    );
  }
  const target = date.toISOString().slice(0, 10);
  const next = dates.findIndex((d, i) => i > clock && d >= target);
  return next === -1 ? dates.length - 1 : next;
}
