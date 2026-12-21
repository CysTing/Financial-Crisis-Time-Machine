import { basePlan, avg, sd, type Market, type Plan, total } from "./model.ts";
// The grammar is deliberately finite. No dynamic JS, arbitrary property access or future offsets.
export type Condition = {
  symbol: string;
  op: string;
  n: number;
  join: string;
  kind?: string;
  level?: number;
  open?: number;
  close?: number;
};
export const ops = ["crossesBelow", "crossesAbove", "below", "above"];
export function formula(cs: Condition[]) {
  return cs
    .map((c, i) => {
      const v = "close(" + c.symbol + ")";
      const body =
        c.kind === "price"
          ? v + ", " + c.level
          : c.kind === "rsi"
            ? "rsi(" + v + ", " + c.n + "), " + c.level
            : v + ", sma(" + v + ", " + c.n + ")";
      return (
        (i ? " " + c.join + " " : "") +
        "(".repeat(c.open || 0) +
        c.op +
        "(" +
        body +
        ")" +
        ")".repeat(c.close || 0)
      );
    })
    .join("");
}
export function parseRule(text: string, symbols: string[]) {
  if (!text || text.length > 1600)
    throw Error("Enter a condition (up to 1,600 characters).");
  const tokens = text.replace(/\s+/g, "").split(/(&&|\|\|)/);
  if (tokens.length > 15) throw Error("Use at most eight conditions.");
  let depth = 0;
  const result = tokens
    .filter((_, i) => i % 2 === 0)
    .map((s, i): Condition => {
      const start = s.match(/^\(*/)?.[0].length ?? 0;
      const v = s.slice(start);
      const avgMatch =
        /^(crossesBelow|crossesAbove|below|above)\(close\(([A-Z0-9.^_/-]+)\),sma\(close\(\2\),(\d{1,3})\)\)(\)*)$/.exec(
          v,
        );
      const rsi =
        /^(crossesBelow|crossesAbove|below|above)\(rsi\(close\(([A-Z0-9.^_/-]+)\),(\d{1,3})\),(\d+(?:\.\d+)?)\)(\)*)$/.exec(
          v,
        );
      const price =
        /^(crossesBelow|crossesAbove|below|above)\(close\(([A-Z0-9.^_/-]+)\),(\d+(?:\.\d+)?)\)(\)*)$/.exec(
          v,
        );
      const m = avgMatch || rsi || price;
      if (!m || !symbols.includes(m[2]))
        throw Error(
          "Condition " +
            (i + 1) +
            " needs a listed asset and a valid SMA, RSI or price comparison.",
        );
      const n = price ? 14 : +m[3],
        level = rsi ? +rsi[4] : price ? +price[3] : undefined;
      if (
        n < 2 ||
        n > 999 ||
        (level != null &&
          (!Number.isFinite(level) || level > (rsi ? 100 : 1e12)))
      )
        throw Error("Use 2–999 closes, RSI 0–100 or a finite price.");
      const end = m.at(-1)!.length;
      depth += start;
      if (depth > 8 || end > depth)
        throw Error("Check the parentheses in condition " + (i + 1));
      depth -= end;
      return {
        symbol: m[2],
        op: m[1],
        n,
        level,
        kind: rsi ? "rsi" : price ? "price" : "sma",
        open: start,
        close: end,
        join: tokens[2 * i - 1] || "&&",
      };
    });
  if (depth) throw Error("Close each group with a right parenthesis.");
  return result;
}
// Only session calendars are consulted beyond t. A month-end on a weekend
// still evaluates a mixed portfolio at its last common trading close.
export function scheduled(m: Market, t: number, frequency: string) {
  if (m.closed?.[t]?.some(Boolean)) return false;
  if (frequency === "Daily") return true;
  if (frequency === "None") return false;
  let next = t + 1;
  while (next < m.dates.length && m.closed?.[next]?.some(Boolean)) next++;
  const day = m.dates[t],
    after = m.dates[next];
  if (frequency === "Yearly") return day.slice(0, 4) !== after?.slice(0, 4);
  if (frequency === "Quarterly" && Number(day.slice(5, 7)) % 3 !== 0)
    return false;
  return day.slice(0, 7) !== after?.slice(0, 7);
}

export function testRule(cs: Condition[], m: Market, t: number) {
  const details: string[] = [],
    values: boolean[] = [],
    operators: string[] = [];
  let missing = 0;
  function reduce() {
    const op = operators.pop(),
      right = values.pop()!,
      left = values.pop()!;
    values.push(op === "&&" ? left && right : left || right);
  }
  for (const [i, c] of cs.entries()) {
    if (i) {
      while (
        operators.length &&
        operators.at(-1) !== "(" &&
        (c.join === "||" || operators.at(-1) === "&&")
      )
        reduce();
      operators.push(c.join);
    }
    for (let n = 0; n < (c.open || 0); n++) operators.push("(");
    const j = m.symbols.indexOf(c.symbol),
      cross = c.op.startsWith("crosses");
    const length = c.kind === "price" ? 1 : c.n + Number(c.kind === "rsi");
    const short = length + Number(cross) - t - 1;
    let hit = false;
    if (short > 0) missing = Math.max(missing, short);
    else {
      const pair = (end: number) => {
        const price = m.prices[end][j];
        if (c.kind === "price") return [price, c.level!];
        if (c.kind === "rsi") {
          let moves = 0,
            up = 0;
          for (let k = end - c.n + 1; k <= end; k++) {
            const move = m.prices[k][j] - m.prices[k - 1][j];
            moves += Math.abs(move);
            up += Math.max(0, move);
          }
          return [moves ? (100 * up) / moves : 50, c.level!];
        }
        return [
          price,
          avg(m.prices.slice(end - c.n + 1, end + 1).map((row) => row[j])),
        ];
      };
      const dir = c.op.toLowerCase().includes("above") ? 1 : -1;
      const [a, b] = pair(t);
      hit = (a - b) * dir > 0;
      if (hit && cross) {
        const [old, ref] = pair(t - 1);
        hit = (old - ref) * dir <= 0;
      }
      details.push(
        c.symbol +
          (c.kind === "rsi" ? " RSI " + c.n : "") +
          " " +
          a.toFixed(2) +
          " / " +
          (c.kind === "sma" || !c.kind ? "SMA " + c.n + " " : "") +
          b.toFixed(2),
      );
    }
    values.push(hit);
    for (let n = 0; n < (c.close || 0); n++) {
      while (operators.length && operators.at(-1) !== "(") reduce();
      operators.pop();
    }
  }
  while (operators.length) reduce();
  return {
    hit: !missing && !!values[0],
    detail: missing
      ? "Waiting for " + missing + " more closes"
      : details.join(" · "),
  };
}
export function signal(p: Plan, m: Market, t: number) {
  const symbols = m.symbols,
    n = p.lookback,
    zero = symbols.map(() => 0);
  if (p.strategy === "Traditional 60/40") return basePlan(m).weights;
  if (p.strategy === "Moving Average Trend") {
    const j = Math.max(0, symbols.indexOf("SPY"));
    if (
      t >= n - 1 &&
      m.prices[t][j] > avg(m.prices.slice(t - n + 1, t + 1).map((r) => r[j]))
    )
      zero[j] = 1;
    return zero;
  }
  if (["Momentum Rotation", "Inverse Volatility"].includes(p.strategy)) {
    if (t < n) return zero;
    if (p.strategy === "Momentum Rotation") {
      const scores = symbols
        .map((s, j) => ({ s, j, r: m.prices[t][j] / m.prices[t - n][j] - 1 }))
        .sort((a, b) => b.r - a.r || a.s.localeCompare(b.s));
      if (scores[0].r > 0) zero[scores[0].j] = 1;
      return zero;
    }
    const inv = symbols.map((_, j) => {
      const vol = sd(
        m.prices
          .slice(t - n + 1, t + 1)
          .map((r, k) => r[j] / m.prices[t - n + k][j] - 1),
      );
      return vol > 1e-12 ? 1 / vol : 0;
    });
    return inv.map((v) => v / (total(inv) || 1));
  }
  return p.weights;
}
