import { test } from "node:test";
import assert from "node:assert/strict";
import {
  comparisonIndex,
  roundingDifference,
  firstDifferentFill,
  reconcile,
  replayCopy,
  advanceBy,
} from "../src/comparison.ts";
import { edit, makeRun, type Market } from "../src/model.ts";
import { calculate } from "../src/engine.ts";
const m: Market = {
  label: "Illustration",
  symbols: ["FUND"],
  dates: ["2008-09-11", "2008-09-12", "2008-09-15", "2008-09-16", "2008-09-30"],
  prices: [[100], [100], [100], [98.6], [91.84]],
};
const original = makeRun(m, "Sandbox", "gfc", "Example", 4, 100000, 0);
const sold = edit(original, { at: 2, order: [0] }, true, "Cash");
const half = edit(sold, { at: 2, order: [0.5] }, true, "Half");
test("controlled September case reconciles the $6,760 difference between two losses", () => {
  const [a, b] = calculate(m, sold).results;
  const cents = (v: number) => Math.round(v * 100);
  assert.equal(cents(a.points[4].value), 9184000);
  assert.equal(cents(b.points[4].value), 9860000);
  assert.equal(cents(reconcile(b.points[4], a.points[4]).net), 676000);
  assert.equal(firstDifferentFill(b.fills, a.fills, m.dates[2]), undefined);
  const first = firstDifferentFill(b.fills, a.fills, m.dates[4]);
  assert.equal(first?.date, m.dates[3]);
  assert.equal(first?.left?.signal, m.dates[2]);
  assert.equal(first?.right, undefined);
  assert.deepEqual(a, calculate(m, original).results[0]);
});
test("displayed lines reconcile down to the last cent in both directions", () => {
  const lines = [5683.284, -246.546, -54.689];
  const net = lines.reduce((a, b) => a + b, 0);
  assert.equal(roundingDifference(net, lines), 0.01);
  assert.equal(
    roundingDifference(
      -net,
      lines.map((v) => -v),
    ),
    -0.01,
  );
  assert.equal(roundingDifference(0, [2, -2]), 0);
});
test("third path compares against its own parent and supports selection", () => {
  assert.equal(comparisonIndex(half), 1);
  assert.equal(comparisonIndex({ ...half, against: 0 }), 0);
  const [a, b, c] = calculate(m, half).results;
  assert.ok(
    Math.abs(c.points[4].value - (a.points[4].value + b.points[4].value) / 2) <
      0.001,
  );
});
test("rewind is a new save and keeps only revealed decisions", () => {
  const copy = replayCopy(sold, 2);
  assert.notEqual(copy.id, sold.id);
  assert.equal(copy.branches.length, 1);
  assert.equal(copy.clock, 2);
  assert.equal(sold.clock, 4);
  assert.deepEqual(
    calculate(m, { ...copy, clock: 4 }).results[0],
    calculate(m, sold).results[1],
  );
  assert.deepEqual(replayCopy(sold, 1).branches[0].changes, []);
  assert.throws(() => replayCopy({ ...original, mode: "Hardcore" }, 1));
  assert.throws(() => replayCopy(sold, 5));
});
test("calendar steps clamp month ends and use the next eligible date", () => {
  const dates = ["2024-01-31", "2024-02-08", "2024-02-29", "2025-02-28"];
  assert.equal(advanceBy(dates, 0, "week"), 1);
  assert.equal(advanceBy(dates, 0, "month"), 2);
  assert.equal(advanceBy(dates, 2, "year"), 3);
});
test("comparison reconciles when fees, interest and a deposit differ", () => {
  const run = edit(
    { ...sold, rate: 4, bps: 10 },
    {
      at: 4,
      flows: [
        {
          amount: 2000,
          repeat: "Once",
          date: m.dates[4],
          until: m.dates[4],
          order: [0],
          policy: "Cash only",
        },
      ],
    },
  );
  const [a, b] = calculate(m, run).results.map((v) => v.points[4]);
  const parts = reconcile(b, a);
  assert.equal(parts.deposits, 2000);
  assert.ok(parts.interest > 0 && parts.fees < 0);
  assert.ok(Math.abs(b.value - a.value - parts.net) < 0.00001);
});
test("new withdrawals preserve fills already displayed at the selected close", () => {
  const baseline = makeRun(m, "Personal", "personal", "cash", 4, 10000, 5);
  const request = edit(baseline, {
    at: 1,
    afterClose: true,
    flows: [
      {
        amount: -1000,
        policy: "Priority",
        order: [0],
        date: m.dates[1],
        until: m.dates[1],
        repeat: "Once",
      },
    ],
  });
  const result = calculate(m, request).results[0];
  assert.deepEqual(result.fills[0], calculate(m, baseline).results[0].fills[0]);
  assert.equal(result.points[1].owed, 1000);
  assert.equal(result.points[2].owed, 0);
  assert.equal(result.points[2].net, 9000);
  assert.equal(result.fills.filter((f) => f.reason === "Withdrawal").length, 1);
});
test("an after-close deposit neither changes the preceding return nor repeats a due deposit", () => {
  const f = {
    date: m.dates[3],
    amount: 100,
    policy: "Cash only" as const,
    order: [0],
    until: m.dates[4],
    repeat: "Once" as const,
  };
  const planned = edit(original, { at: 0, afterClose: true, flows: [f] });
  const changed = edit(planned, {
    at: 3,
    afterClose: true,
    flows: [f, { ...f, date: m.dates[3], amount: 2000 }],
  });
  const a = calculate(m, planned).results[0].points[3],
    b = calculate(m, changed).results[0].points[3];
  assert.equal(b.net, 102100);
  assert.ok(Math.abs(a.returns - b.returns) < 1e-10);
});
