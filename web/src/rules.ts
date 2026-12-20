import { avg, sd, type Market, type Plan, total } from "./model.ts";
// The grammar is deliberately finite. No dynamic JS, arbitrary property access or future offsets.
export type Condition = { symbol: string; op: string; n: number; join: string };
export const ops = ["crossesBelow", "crossesAbove", "below", "above"];
export function formula(cs: Condition[]) {
  return cs
    .map(
      (c, i) =>
        (i ? " " + c.join + " " : "") +
        c.op +
        "(close(" +
        c.symbol +
        "), sma(close(" +
        c.symbol +
        "), " +
        c.n +
        "))",
    )
    .join("");
}
export function parseRule(text: string, symbols: string[]): Condition[] {
  if (!text || text.length > 1600) throw Error("Enter a condition.");
  const tokens = text.replace(/\s+/g, "").split(/(&&|\|\|)/);
  if (tokens.length > 15) throw Error("Use at most eight conditions.");
  return tokens
    .filter((_, i) => i % 2 === 0)
    .map((t, i) => {
      const result =
        /^(crossesBelow|crossesAbove|below|above)\(close\(([A-Z0-9.^_/-]+)\),sma\(close\(\2\),(\d{1,3})\)\)$/.exec(
          t,
        );
      if (!result || !symbols.includes(result[2]) || +result[3] < 2)
        throw Error(
          "Use a listed symbol and a 2–999 session average. Combine conditions with && or ||.",
        );
      return {
        symbol: result[2],
        op: result[1],
        n: +result[3],
        join: tokens[2 * i - 1] || "&&",
      };
    });
}
export function testRule(cs: Condition[], m: Market, t: number) {
  const details: string[] = [];
  let missing = 0,
    group = true,
    matched = false;
  for (const c of cs) {
    const j = m.symbols.indexOf(c.symbol),
      cross = c.op.startsWith("crosses");
    const diff = (end: number) =>
      m.prices[end][j] -
      avg(m.prices.slice(end - c.n + 1, end + 1).map((row) => row[j]));
    const short = c.n + Number(cross) - t - 1;
    if (short > 0) {
      missing = Math.max(missing, short);
      continue;
    }
    const sign = c.op.toLowerCase().includes("above") ? 1 : -1,
      d = diff(t);
    const hit = d * sign > 0 && (!cross || diff(t - 1) * sign <= 0);
    details.push(
      c.symbol +
        " " +
        m.prices[t][j].toFixed(2) +
        " / SMA " +
        (m.prices[t][j] - d).toFixed(2),
    );
    if (c.join === "||") {
      matched = matched || group;
      group = true;
    }
    group = group && hit;
  }
  return {
    hit: !missing && (matched || group),
    detail: missing
      ? "Waiting for " + missing + " more closes"
      : details.join(" · "),
  };
}
export function signal(p: Plan, m: Market, t: number) {
  const symbols = m.symbols,
    n = p.lookback,
    zero = symbols.map(() => 0);
  if (p.strategy === "Traditional 60/40")
    return symbols.map((s) => (s === "SPY" ? 0.6 : s === "AGG" ? 0.4 : 0));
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
