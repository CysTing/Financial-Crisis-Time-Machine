import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculate } from "../src/engine.ts";
import { basePlan, makeRun, edit, total, type Market } from "../src/model.ts";
import { parseRule, formula, testRule } from "../src/rules.ts";
import { chainSplits, publicationSession } from "../src/marketMath.ts";
const json = (key: string) =>
  JSON.parse(
    readFileSync(
      new URL("../public/" + key + ".json", import.meta.url),
      "utf8",
    ),
  );
const dates = json("calendar");
for (const [key, n, focus, p] of [
  ["gfc", 1008, "2008-09-15", 29.24],
  ["covid", 757, "2020-02-19", 83.76],
  ["inflation", 753, "2022-01-03", 118.22],
] as const)
  test(
    key +
      " real prices · no calendar gaps, valid distributions, holdings reconcile",
    () => {
      const m: Market = json("history-" + key);
      assert.equal(m.dates.length, n);
      assert.deepEqual(
        m.dates,
        dates.filter((d: string) => d >= m.dates[0] && d <= m.dates.at(-1)!),
      );
      assert.equal(m.prices[m.dates.indexOf(focus)][0], p);
      assert.ok(
        m.prices.every(
          (row) =>
            row.length === 6 && row.every((x) => Number.isFinite(x) && x > 0),
        ),
      );
      assert.deepEqual(basePlan(m).weights, [0.6, 0.4, 0, 0, 0, 0]);
      const r = makeRun(m, "Hardcore", key, key, n - 1, 100000, 5);
      const result = calculate(m, r);
      for (const v of [...result.results, result.benchmark])
        for (const x of v.points) {
          assert.ok(Math.abs(x.value - total(x.held) - x.cash) < 1e-5);
          assert.ok(
            Math.abs(x.profit - x.realized - x.open - x.interest) < 1e-5,
          );
          assert.ok(
            Math.abs(x.profit - total(x.pnl) - x.interest + x.fees) < 1e-5,
          );
        }
      assert.ok(result.results[0].points.at(-1)!.distributions > 0);
    },
  );
test("historical September example, independent from the original synthetic fixture", () => {
  const m: Market = json("history-gfc");
  const r = makeRun(
    m,
    "Sandbox",
    "gfc",
    "US",
    m.dates.indexOf("2008-09-30"),
    100000,
    5,
  );
  const fork = edit(
    r,
    {
      at: m.dates.indexOf("2008-09-15"),
      plan: {
        ...basePlan(m),
        strategy: "Buy and Hold",
        weights: m.symbols.map(() => 0),
        frequency: "None",
      },
    },
    true,
  );
  const [a, b] = calculate(m, fork).results;
  assert.equal(a.points.at(-1)!.value.toFixed(2), "94136.41");
  assert.equal(b.points.at(-1)!.value.toFixed(2), "97125.77");
  assert.equal(b.fills.at(-1)?.date, "2008-09-16");
  assert.equal(json("gfc").label, "Synthetic demo");
});
const m: Market = {
  label: "test",
  dates: ["2024-01-02", "2024-01-03", "2024-01-04", "2024-01-05", "2024-01-08"],
  symbols: ["A"],
  prices: [[10], [10], [8], [12], [12]],
  income: { "2024-01-03": [1], "2024-01-04": [2] },
};
test("a distribution is paid only to pre-close holders and does not count as a deposit", () => {
  const a = calculate(m, makeRun(m, "Sandbox", "x", "x", 4, 1000, 0)).results[0]
    .points;
  assert.equal(a[1].distributions, 0);
  assert.equal(a[2].distributions, 200);
  assert.equal(a[2].net, 1000);
  assert.equal(a[2].value, 1000);
});
test("nested AND and OR, price and RSI survive editing and respect the time boundary", () => {
  const raw =
    "(above(close(A), 7) || below(close(A), 1)) && above(rsi(close(A), 2), 60)";
  const cs = parseRule(raw, m.symbols);
  assert.equal(formula(cs), raw);
  assert.equal(testRule(cs, m, 2).hit, false);
  assert.equal(testRule(cs, m, 3).hit, true);
  assert.equal(testRule(cs, m, 1).hit, false);
  assert.throws(() => parseRule(raw.slice(1), m.symbols));
  assert.throws(() => parseRule("above(rsi(close(A), 14), 101)", m.symbols));
});
test("exit then return at the next eligible close", () => {
  const r = makeRun(m, "Sandbox", "x", "x", 4, 1000, 0);
  const a = edit(r, {
    at: 1,
    plan: {
      strategy: "Custom rule",
      rule: "crossesBelow(close(A), 9)",
      otherwise: "crossesAbove(close(A), 11)",
      frequency: "Daily",
      weights: [0],
      lookback: 2,
    },
  });
  const b = calculate(m, a).results[0];
  assert.equal(b.points[3].held[0], 0);
  assert.ok(b.points[4].held[0] > 0);
  assert.match(b.fills.at(-1)!.reason, /Return/);
});
test("split chain keeps the pre-split share basis and never changes earlier values", () => {
  const q = [
    { date: "2020-08-28", price: 500 },
    { date: "2020-08-31", price: 125 },
  ];
  chainSplits(
    q,
    [{ date: "2020-08-31", num: 4, den: 1 }],
    "2020-08-28",
    "2020-08-31",
  );
  assert.deepEqual(
    q.map((v) => v.price),
    [500, 500],
  );
});
test("after-close and weekend announcements align with first revealed session", () => {
  assert.equal(
    publicationSession(m.dates, {
      publication_date: "2024-01-03",
      published_at: "2024-01-03T21:00:00-05:00",
    }),
    2,
  );
  assert.equal(
    publicationSession(m.dates, { publication_date: "2024-01-07" }),
    4,
  );
});
