import { test } from "node:test";
import assert from "node:assert/strict";
import { edit, makeRun, type Market, type Flow } from "../src/model.ts";
import { calculate } from "../src/engine.ts";
import { scheduled } from "../src/rules.ts";
const m: Market = {
  dates: ["2025-01-02", "2025-01-03", "2025-01-06"],
  label: "Flat",
  symbols: ["X"],
  prices: [[10], [10], [10]],
};
const run = makeRun(m, "Personal", "personal", "test", 2, 1000, 0);
const flow = (amount: number, date = m.dates[0]): Flow => ({
  date,
  amount,
  repeat: "Once",
  until: date,
  policy: "Manual",
  order: [0],
});
test("separate simultaneous deposits, withdrawals and cash interest", () => {
  const r = edit(run, {
    at: 0,
    plan: {
      strategy: "Buy and Hold",
      weights: [0],
      frequency: "None",
      lookback: 20,
    },
    flows: [flow(500), flow(-200)],
    afterClose: true,
  });
  const p = calculate(m, { ...r, rate: 5 }).results[0].points.at(-1)!;
  assert.equal(p.deposits, 500);
  assert.equal(p.withdrawals, 200);
  assert.equal(p.net, 1300);
  assert.ok(Math.abs(p.interest - 1300 * (1.05 ** (4 / 365.25) - 1)) < 1e-7);
  assert.ok(Math.abs(p.profit - p.interest) < 1e-7);
});
test("manual shortfall at the end stays unpaid and cannot block the report", () => {
  const r = edit(run, {
    at: 2,
    flows: [flow(-500, m.dates[2])],
    afterClose: true,
  });
  const p = calculate(m, r).results[0].points.at(-1)!;
  assert.equal(p.manual, false);
  assert.equal(p.owed, 500);
  assert.equal(p.withdrawals, 0);
  assert.match(p.notice, /unfilled/);
});
test("month end on a weekend evaluates once at the last common close", () => {
  const market: Market = {
    ...m,
    dates: ["2025-05-30", "2025-05-31", "2025-06-01", "2025-06-02"],
    prices: [[10], [10], [10], [10]],
    closed: [[false], [true], [true], [false]],
  };
  assert.equal(scheduled(market, 0, "Monthly"), true);
  assert.equal(scheduled(market, 1, "Monthly"), false);
  assert.equal(scheduled(market, 2, "Daily"), false);
  const r = edit(
    { ...run, clock: 3 },
    {
      at: 0,
      plan: {
        strategy: "Custom rule",
        rule: "above(close(X), 9)",
        otherwise: "above(close(X), 8)",
        weights: [0.6],
        frequency: "Monthly",
        lookback: 2,
      },
    },
  );
  const path = calculate(market, r).results[0];
  assert.equal(path.fills.length, 1);
  assert.equal(path.fills[0].amount, 600);
  assert.equal(path.fills[0].signal, market.dates[0]);
  assert.equal(path.fills[0].date, market.dates[3]);
});
