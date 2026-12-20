import test from "node:test";
import assert from "node:assert/strict";
import {
  type Market,
  type Policy,
  edit,
  makeRun,
  basePlan,
} from "../src/model.ts";
import { calculate } from "../src/engine.ts";
const m: Market = {
  label: "constant",
  dates: ["2024-01-02", "2024-01-03", "2024-01-04", "2024-01-05", "2024-01-08"],
  symbols: ["A", "B"],
  prices: Array.from({ length: 5 }, () => [10, 20]),
};
test("monthly benchmarks aggregate every weekly cash flow", () => {
  const market = { ...m, monthly: true, dates: ["2024-01-31", "2024-02-29"] };
  const run = edit(
    makeRun(market, "Personal", "personal", "test", 1, 1000, 0),
    {
      at: 0,
      flows: [
        {
          amount: 100,
          policy: "Cash only",
          repeat: "Weekly",
          date: "2024-02-01",
          until: "2024-02-29",
          order: [0, 1],
        },
      ],
    },
  );
  assert.equal(calculate(market, run).results[0].points[1].net, 1500);
});
const r = makeRun(m, "Personal", "personal", "test", 4, 20000, 0);
const run = edit(r, { at: 0, plan: { ...basePlan(m), weights: [0.54, 0.36] } });
const withdraw = (policy: Policy) =>
  edit(run, {
    at: 2,
    flows: [
      {
        amount: -10000,
        policy,
        repeat: "Once",
        date: m.dates[2],
        until: m.dates[2],
        order: [1, 0],
      },
    ],
  });
for (const policy of [
  "Proportional",
  "Priority",
  "Cash only",
  "Manual",
] as const)
  test("Withdrawal · " + policy, () => {
    const result = calculate(m, withdraw(policy)),
      p = result.results[0].points.at(-1)!;
    assert.equal(p.profit, 0);
    assert.equal(p.cash >= 0, true);
    if (policy === "Proportional") assert.deepEqual(p.held, [6000, 4000]);
    if (policy === "Priority") assert.deepEqual(p.held, [10000, 0]);
    if (policy === "Cash only") {
      assert.equal(p.owed, 10000);
      assert.equal(p.cash, 2000);
    }
    if (policy === "Manual") {
      assert.equal(result.end, 2);
      const after = calculate(
        m,
        edit(withdraw(policy), { at: 2, cover: [0, 1] }),
      );
      assert.equal(after.results[0].points.at(-1)?.owed, 0);
    }
  });
test("missing future bars cannot affect earlier snapshot", () => {
  const a = calculate(m, { ...run, clock: 2 });
  const b = calculate(
    { ...m, prices: [...m.prices.slice(0, 3), [12, 85], [44, 40]] },
    { ...run, clock: 2 },
  );
  assert.deepEqual(a, b);
});
test("one final payment, no re-entry after delisting", () => {
  const market = { ...m, exits: [{ date: m.dates[2], amount: 25 }, null] };
  const data = calculate(market, { ...r, capital: 1000 }).results[0];
  assert.equal(data.points[4].value, 2500);
  assert.equal(data.fills.length, 2);
  assert.deepEqual(data.points[4].held, [0, 0]);
});
test("decision and fee accounting survive portable JSON", () => {
  const data = calculate(m, JSON.parse(JSON.stringify({ ...run, bps: 5 })))
    .results[0];
  assert.equal(data.points[0].value, 20000);
  assert.ok(
    Math.abs(data.points[1].value + data.points[1].fees - 20000) < 1e-5,
  );
});
test("a market holiday defers orders, existing holdings keep returns", () => {
  const market = {
    ...m,
    closed: [
      [false, false],
      [true, false],
      [false, false],
      [false, false],
      [false, false],
    ],
  };
  const data = calculate(market, run).results[0];
  assert.equal(data.fills[0].date, m.dates[2]);
});
