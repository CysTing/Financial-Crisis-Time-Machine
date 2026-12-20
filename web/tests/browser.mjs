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
  await mobile.click("Time machine home");
  await mobile.click(/enter 2008/i);
  await mobile.page.waitForSelector(".ticket");
  assert.doesNotMatch(
    await mobile.page.locator(".ticket").innerText(),
    /fork here/i,
  );
  await mobile.click("Time machine home");
  await mobile.click(/personal simulator/i);
  await mobile.click("Private CSV");
  await mobile.page
    .locator("input[type=file]")
    .setInputFiles({
      name: "prices.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Date,Symbol,USD\n2024-01-02,ABC,20\n2024-01-03,ABC,21",
      ),
    });
  await mobile.page.locator("summary").click();
  await mobile.page.locator("details select").nth(2).selectOption("Close");
  await mobile.click("Use shared history");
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
  assert.deepEqual(errors, []);
  console.log(
    "Verified first fork, six views, cross-profile restore and Hardcore at",
    url,
  );
} finally {
  await browser.close();
  await server?.close();
}
