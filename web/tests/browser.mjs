import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { preview } from "vite";
import fs from "node:fs/promises";

const base = "/Financial-Crisis-Time-Machine/";
const server = process.env.SITE_URL
  ? null
  : await preview({ base, preview: { port: 0, host: "127.0.0.1" } });
const url = process.env.SITE_URL ?? server.resolvedUrls.local[0];
const browser = await { chromium, firefox, webkit }[
  process.env.BROWSER || "chromium"
].launch({ channel: process.env.CHANNEL });
const errors = [];
const create = async (width, height) => {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.goto(url);
  await page.waitForSelector(".orb");
  return {
    page,
    click: (name) =>
      page
        .getByRole("button", { name, exact: typeof name === "string" })
        .first()
        .click(),
  };
};
try {
  const { page, click } = await create(1440, 900);
  assert.match(await page.locator(".sourceSwitch").innerText(), /historical/i);
  await click("Campaign data");
  await click("Synthetic demo");
  await click("Set date");
  await page.waitForSelector(".orb");
  assert.match(await page.locator(".sourceSwitch").innerText(), /synthetic/i);
  await click("Campaign data");
  await click("Historical");
  await click("Set date");
  await page.waitForSelector(".orb");
  await click("Sandbox");
  await click(/enter 2008/i);
  await click(/fork here/i);
  await click("All cash");
  await click("Create timeline");
  await page.waitForSelector(".branches button:nth-child(2)");
  await click(/^report/i);
  const save = page.waitForEvent("download");
  await click(/download save/i);
  const data = await fs.readFile(await (await save).path());
  assert.equal(JSON.parse(data).branches.length, 2);
  assert.match(JSON.parse(data).version, /^history-gfc-/);
  await click("Close");
  const advance = async (p, tap) => {
    await tap(/next day/i);
    await p
      .locator(".inspector")
      .getByText(/Sold to cash/i)
      .waitFor();
    return p.locator(".inspector").innerText();
  };
  const state = await advance(page, click);
  for (const name of [
    "Market Analysis",
    "Risk Laboratory",
    "Portfolio Anatomy",
    "Investment Performance",
    "Historical Events",
    "Parallel Timelines",
  ]) {
    await click(/^lab/i);
    await click(new RegExp(name, "i"));
    await page.waitForSelector(
      name === "Historical Events"
        ? ".eventList"
        : name === "Parallel Timelines"
          ? ".plots"
          : ".ec canvas",
    );
    if (name === "Risk Laboratory") {
      await click("Distribution");
      await click("Recovery");
    }
    if (name === "Investment Performance") {
      await click("Return");
      await click("Costs");
    }
  }
  assert.equal(await page.locator(".inspector").innerText(), state);
  await page.locator(".gap").click();
  await page.locator(".ledger").waitFor();
  assert.match(await page.locator(".difference").innerText(), /16 Sept 2008/i);
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../../comparison.png" });
  await click(/first different fill/i);
  await click(/Fork here/i);
  await click("All cash");
  await click("Create timeline");
  await page.waitForSelector(".branches button:nth-child(3)");
  assert.equal(await page.getByLabel("Compare with").inputValue(), "1");
  await page.getByLabel("Compare with").selectOption("0");
  await page.waitForFunction(
    () => document.querySelector(".against select").value === "0",
  );
  await click(/^Inspect ·/i);
  await click(/1 week/i);
  await page
    .locator(".bottom")
    .getByText(/23 Sept 2008/i)
    .first()
    .waitFor();
  await click(/^Inspect ·/i);
  await page.locator("input[type=date]").fill("2008-09-15");
  await click("Rewind into a new run");
  await page.waitForFunction(
    () => document.querySelectorAll(".branches button").length === 1,
  );
  await page
    .locator(".bottom")
    .getByText(/15 Sept 2008/i)
    .first()
    .waitFor();
  const mobile = await create(390, 844);
  await mobile.click("Saved runs");
  await mobile.page.locator("input[type=file]").first().setInputFiles({
    name: "run.json",
    mimeType: "application/json",
    buffer: data,
  });
  await mobile.click(/Restore as new run/i);
  await mobile.page.waitForSelector(".branches button:nth-child(2)");
  const normalize = (s) => s.replace(/\s+/g, "");
  assert.equal(
    normalize(await advance(mobile.page, mobile.click)),
    normalize(state),
  );
  await mobile.page.locator(".gap").click();
  await mobile.page.locator(".ledger").waitFor();
  if (process.env.CAPTURE)
    await mobile.page.screenshot({ path: "../../comparison-phone.png" });
  await mobile.click("Close");
  await mobile.click("Time machine home");
  await mobile.click(/enter 2008/i);
  await mobile.page.waitForSelector(".ticket");
  assert.doesNotMatch(
    await mobile.page.locator(".ticket").innerText(),
    /fork here/i,
  );
  await mobile.click("Time machine home");
  await mobile.click(/personal simulator/i);
  await mobile.click("S&P 500");
  await mobile.page.getByLabel("Search tickers").fill("MSFT");
  await mobile.page.locator(".symbols").getByText("MSFT").first().waitFor();
  await mobile.page.getByText(/Time dial ·/i).click();
  await mobile.page.locator(".years svg").press("ArrowLeft");
  assert.equal(
    await mobile.page.locator(".years svg").getAttribute("aria-valuenow"),
    "2023",
  );
  await mobile.click("MSFT + IBM");
  assert.equal(
    await mobile.page.locator("input[type=date]").last().getAttribute("max"),
    "2025-12-31",
  );
  await mobile.click("Verify selected dates");
  await mobile.page
    .getByText(/2 assets · 250 closes · 2025-01-02 – 2025-12-31/)
    .waitFor();
  await mobile.click(/Use verified overlap/);
  await mobile.click("Verify selected dates");
  await mobile.page
    .getByText(/2 assets .*1986-03-13 – 2025-12-31.*Split adjustments applied/)
    .waitFor();
  if (process.env.ARCHIVE_CHECK) {
    await mobile.click("AAPL + MSFT");
    await mobile.click("Verify selected dates");
    await mobile.page
      .getByText(/2 assets · 250 closes · 2025-01-02 – 2025-12-31/)
      .waitFor();
    await mobile.click("Nasdaq");
    await mobile.page.getByLabel("Search tickers").fill("NVDA");
    await mobile.page.locator(".symbols").getByText("NVDA").first().waitFor();
  }
  await mobile.click("Private CSV");
  await mobile.page.locator("input[type=file]").setInputFiles({
    name: "mixed.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "Date,Symbol,Close",
        "2025-01-03,STOCK,100",
        "2025-01-06,STOCK,102",
        ...[3, 4, 5, 6].map((n) => "2025-01-0" + n + ",COIN,25"),
      ].join("\n"),
    ),
  });
  await mobile.page
    .getByRole("combobox", { name: "Calendar", exact: true })
    .selectOption("Mixed");
  await mobile.page.getByLabel("Daily · COIN").check();
  await mobile.click("Use shared history");
  await mobile.click("Verify selected dates");
  await mobile.page.getByText(/2 assets · 4 closes .*Calendar days/).waitFor();
  await mobile.page.getByRole("combobox", { name: "Calendar", exact: true }).selectOption("US");
  await mobile.page.locator("input[type=file]").setInputFiles({
    name: "prices.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "Date,Symbol,USD",
        ...["ABC", "XYZ", "DEF"].flatMap((symbol) =>
          [2, 3, 4, 5].map((d) => "2024-01-0" + d + "," + symbol + ",20"),
        ),
      ].join("\n"),
    ),
  });
  await mobile.page.getByText(/Map CSV columns/).click();
  await mobile.page.locator("details select").nth(2).selectOption("Close");
  await mobile.click("Use shared history");
  await mobile.click("Verify selected dates");
  await mobile.page.getByText(/3 assets · 4 closes/).waitFor();
  await mobile.click(/start personal replay/i);
  await mobile.page
    .locator(".plots svg")
    .first()
    .click({ position: { x: 270, y: 50 } });
  await mobile.click(/Next day/i);
  await mobile.page
    .locator(".bottom")
    .getByText(/3 Jan 2024/i)
    .first()
    .waitFor();
  await mobile.click(/Cash flows/i);
  await mobile.page.getByLabel("Direction").selectOption("-1");
  await mobile.page.getByLabel("Shortfall rule").selectOption("Priority");
  await mobile.page.getByLabel("Sale rank 3").selectOption("0");
  assert.equal(await mobile.page.getByLabel("Sale rank 1").inputValue(), "2");
  assert.match(
    await mobile.page.locator(".difference").innerText(),
    /Sell ABC/i,
  );
  await mobile.page.locator(".difference").scrollIntoViewIfNeeded();
  if (process.env.CAPTURE)
    await mobile.page.screenshot({ path: "../../withdrawal.png" });
  await mobile.click(/add to schedule/i);
  await mobile.click(/Apply schedule/i);
  await mobile.page.getByText(/Unpaid/i).waitFor();
  await mobile.click(/Next day/i);
  await mobile.page.getByText(/Withdrawal paid/i).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Verified first fork, six views, cross-profile restore and Hardcore at",
    url,
  );
} finally {
  await browser.close();
  await server?.close();
}
