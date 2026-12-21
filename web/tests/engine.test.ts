import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  basePlan,
  makeRun,
  edit,
  strategies,
  type Market,
  type Plan,
} from "../src/model.ts";
import { calculate } from "../src/engine.ts";
import { formula, parseRule } from "../src/rules.ts";
const load = (s: string) =>
  JSON.parse(readFileSync(new URL(s, import.meta.url), "utf8"));
const m: Market = load("../public/gfc.json"),
  expected = load("reference.json"),
  ledger = load("ledger.json");
const run = makeRun(m, "Sandbox", "gfc", "2008", m.dates.length - 1, 1e5, 5);
for (const strategy of strategies)
  test("matches Python · " + strategy, () => {
    const plan: Plan = {
      ...basePlan(m),
      strategy,
      frequency: strategy === "Moving Average Trend" ? "Daily" : "Monthly",
      lookback: 20,
      weights: [1, 0, 0, 0, 0, 0, 0],
    };
    const data = calculate(m, edit(run, { at: 0, plan })).results[0];
    const actual = data.fills
      .map((f) => [f.signal, f.date, f.asset, f.amount, f.fee])
      .sort();
    assert.equal(actual.length, ledger[strategy].length);
    actual.forEach((fill, i) => {
      const reference = ledger[strategy][i];
      assert.deepEqual(fill.slice(0, 3), reference.slice(0, 3));
      for (const j of [3, 4])
        assert.ok(
          Math.abs(+fill[j] - reference[j]) < 0.00001,
          strategy + " fill " + i,
        );
    });
    assert.equal(data.points.at(-1)?.pending, "");
    assert.match(data.points.at(-1)!.notice, /cancelled/);
    data.points.forEach((p, i) =>
      assert.ok(
        Math.abs(p.value - expected[strategy][i]) < 0.0001,
        "mismatch " + i + " " + p.value + " vs " + expected[strategy][i],
      ),
    );
  });
test("fork sells once only at next close", () => {
  const r = edit(
    run,
    {
      at: 428,
      plan: {
        ...basePlan(m),
        strategy: "Buy and Hold",
        frequency: "None",
        weights: m.symbols.map(() => 0),
      },
    },
    true,
  );
  const [a, b] = calculate(m, r).results;
  assert.deepEqual(a.points[427], b.points[427]);
  assert.equal(b.points[429].cash, b.points[429].value);
  assert.equal(b.fills.at(-1)?.date, "2008-09-16");
  assert.throws(() => edit({ ...run, mode: "Hardcore" }, { at: 428 }, true));
});
test("rule round trip & reject injected expressions", () => {
  const expr =
    "crossesBelow(close(SPY), sma(close(SPY), 50)) && above(close(AGG), sma(close(AGG), 20))";
  assert.equal(formula(parseRule(expr, m.symbols)), expr);
  assert.throws(() => parseRule("eval(window)", m.symbols));
});
test("flat cash flows do not change returns", () => {
  const stock = {
    dates: m.dates.slice(0, 280),
    prices: m.prices.slice(0, 280).map(() => [10]),
    symbols: ["A"],
    label: "Flat",
  };
  const r = makeRun(stock, "Personal", "personal", "test", 279, 1000, 0);
  const f = {
    date: "2007-01-04",
    amount: 100,
    repeat: "Monthly" as const,
    until: "2007-12-31",
    policy: "Proportional" as const,
    order: [0],
  };
  const a = calculate(
    stock,
    edit(r, {
      at: 0,
      flows: [
        f,
        {
          ...f,
          date: "2008-01-04",
          until: "2008-01-04",
          repeat: "Once",
          amount: -400,
        },
      ],
    }),
  ).results[0].points.at(-1)!;
  assert.deepEqual([a.value, a.profit, a.performance, a.draw], [1800, 0, 1, 0]);
});
