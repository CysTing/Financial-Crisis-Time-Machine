import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inspectDates, sharedWindow } from "../src/marketMath.ts";
const read = (file: string) =>
  JSON.parse(
    readFileSync(
      new URL("../public/" + file + ".json", import.meta.url),
      "utf8",
    ),
  );
const audit = read("audit");
const cutoff = "2025-12-31";
test("Every domestic bundle stops at 2025 and contains no unscheduled price extension", () => {
  const calendar = read("calendar").filter((d: string) => d.startsWith("2025"));
  assert.equal(calendar.length, 250);
  assert.equal(audit.cutoff, cutoff);
  assert.equal(Object.keys(audit.status).length, 190);
  assert.equal(audit.us.complete, 118);
  assert.deepEqual(
    [audit.sp500.complete, audit.nasdaq.complete, audit.combined.complete],
    [42, 19, 48],
  );
  const catalog = JSON.parse(
    readFileSync(new URL("../src/us.json", import.meta.url), "utf8"),
  );
  for (const sym of Object.keys(audit.status)) {
    const doc = read("stocks/" + sym);
    assert.equal(doc.symbol, sym);
    assert.ok(catalog[sym] <= cutoff);
    assert.ok(doc.remote.every((y: number) => y <= 2025));
    assert.ok(doc.splits.every((s: { date: string }) => s.date <= cutoff));
    const seen = new Set<string>();
    for (const [day, price] of doc.quotes) {
      assert.ok(day <= cutoff && day >= "1970" && price > 0 && !seen.has(day));
      seen.add(day);
    }
    if (!doc.remote.includes(2025)) {
      assert.equal(
        calendar.every((d: string) => seen.has(d)),
        audit.status[sym] === "complete",
        sym,
      );
    }
  }
});
test("Campaign quotes agree with independent personal archives", () => {
  for (const key of ["gfc", "covid", "inflation"]) {
    const market = read("history-" + key);
    for (const [j, sym] of market.symbols.entries()) {
      const price = new Map(read("stocks/" + sym).quotes);
      for (const [i, day] of market.dates.entries())
        assert.equal(price.get(day), market.prices[i][j]);
    }
  }
});
test("Overlapping private dates respect weekends, report gaps and never bridge them", () => {
  const dates = [
    "2025-01-02",
    "2025-01-03",
    "2025-01-06",
    "2025-01-07",
    "2025-01-08",
    "2025-01-10",
  ];
  const rows = dates.map((date) => ({ date }));
  assert.deepEqual(inspectDates(rows, true, dates).gaps, [
    "2025-01-04",
    "2025-01-05",
    "2025-01-09",
  ]);
  const stock = inspectDates(rows, false, dates);
  assert.equal(stock.gaps.length, 0);
  const gaps = inspectDates(
    rows.filter((_, i) => i !== 2),
    false,
    dates,
  );
  assert.deepEqual(gaps.gaps, ["2025-01-06"]);
  assert.deepEqual(sharedWindow([stock.spans, gaps.spans]), [
    "2025-01-07",
    "2025-01-10",
  ]);
  assert.deepEqual(sharedWindow([[], stock.spans]), ["", ""]);
});
