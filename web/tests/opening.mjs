import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { preview } from "vite";

const server = process.env.SITE_URL
  ? null
  : await preview({
      base: "/Financial-Crisis-Time-Machine/",
      preview: { host: "127.0.0.1", port: 0 },
    });
const url = process.env.SITE_URL ?? server.resolvedUrls.local[0];
const browser = await { chromium, firefox, webkit }[
  process.env.BROWSER || "chromium"
].launch({ channel: process.env.CHANNEL });
try {
  const errors = [];
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    hasTouch: true,
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.goto(url);
  const button = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  const scene = () => page.locator("main").getAttribute("data-scene");
  const progress = () =>
    page
      .locator(".filmProgress")
      .evaluate((el) => el.getBoundingClientRect().width);
  const slider = page.getByRole("slider", { name: "Scrub trading day" });
  await button(/2008 financial crisis/i).waitFor();
  assert.equal(await page.locator(".epoch").count(), 3);
  assert.equal(await slider.count(), 0);
  await button("Sound on").click();
  await button(/2008 financial crisis/i).press("ArrowRight");
  assert.equal(
    await button(/2020 pandemic/i).evaluate(
      (el) => el === document.activeElement,
    ),
    true,
  );
  await page.keyboard.press("Enter");
  await slider.waitFor();
  assert.equal(await scene(), "pandemic");
  assert.equal(await slider.getAttribute("aria-valuetext"), "2020-02-19");
  await slider.press("ArrowRight");
  assert.equal(await slider.getAttribute("aria-valuetext"), "2020-02-20");
  const n = Number(await slider.getAttribute("aria-valuenow"));
  assert.equal(
    await page.locator(".orb polyline").evaluate((el) => el.points.length),
    n + 1,
  );
  await button("Rewind to 2020").click();
  await button("Pause rewind").click();
  const frozen = await progress();
  await page.waitForTimeout(270);
  assert.equal(await progress(), frozen);
  await button("Resume rewind").click();
  await page.waitForTimeout(470);
  assert.ok((await progress()) > frozen);
  await button("Back").click();
  await slider.waitFor();
  assert.equal(await slider.getAttribute("aria-valuetext"), "2020-02-20");
  assert.equal(await page.locator(".terminal").count(), 0);
  await button("All crises").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await button(/2022 rate shock/i).tap();
  await slider.waitFor();
  assert.equal(await scene(), "rates");
  assert.equal(await slider.getAttribute("aria-valuetext"), "2022-01-03");
  await button("Rewind to 2022").tap();
  await page.locator(".timeFilm").waitFor();
  await page.keyboard.press("Escape");
  await slider.waitFor();
  assert.equal(await scene(), "rates");
  await button("All crises").tap();
  await button(/2008 financial crisis/i).tap();
  await slider.waitFor();
  assert.equal(await scene(), "wall");
  await slider.press("Home");
  assert.equal(
    await page.locator(".orb polyline").evaluate((el) => el.points.length),
    1,
  );
  await slider.press("End");
  assert.equal(
    await slider.getAttribute("aria-valuenow"),
    await slider.getAttribute("aria-valuemax"),
  );
  await button("All crises").tap();
  await button(/2020 pandemic/i).tap();
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll(".scenery img")).every(
      (im) => im.naturalWidth && im.currentSrc.endsWith("-tall.webp"),
    ),
  );
  await slider.press("ArrowRight");
  await button("Rewind to 2020").tap();
  assert.equal(
    await page.locator("time").getAttribute("datetime"),
    "2020-02-20",
  );
  assert.deepEqual(await page.locator(".memory.cancelled").allTextContents(), [
    "Travel",
  ]);
  await page.waitForFunction(
    () =>
      Number(
        document.querySelector(".cancelled")?.style.getPropertyValue("--ink"),
      ) === 1,
  );
  assert.ok(
    await page
      .locator(".cancelled")
      .evaluate((el) => Number(el.style.opacity) > 0.85),
  );
  await page.getByText("20 Feb 2020", { exact: true }).first().waitFor();
  await page.waitForSelector(".entering");
  await button(/skip entrance/i).tap();
  assert.match(await page.locator(".bottom").innerText(), /20 Feb 2020/i);
  await button("Sound off").click();
  await button("Time machine home").click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button(/2022 rate shock/i).tap();
  await button("Rewind to 2022").tap();
  await page.waitForSelector(".terminal", { timeout: 5000 });
  assert.equal(await page.locator(".timeFilm,.entering").count(), 0);
  await page.close();

  // Look only at the transparent layer over the exchange. The animated
  // clock cannot make this pass if the shoreline or the columns freeze.
  const coast = await browser.newPage({
    viewport: { width: 1586, height: 992 },
  });
  coast.on("pageerror", (e) => errors.push(e.message));
  const start = new Date("2025-12-31T15:30:00Z");
  await coast.clock.install({ time: start });
  await coast.clock.pauseAt(new Date(+start + 10000));
  await coast.goto(url);
  const ready = () => coast.locator(".lit img").evaluate((im) => im.decode());
  const density = (x, y, w, h) =>
    coast.locator(".world canvas").evaluate(
      (el, box) => {
        const rgba = el.getContext("2d").getImageData(...box).data;
        let sum = 0;
        for (let i = 3; i < rgba.length; i += 4) sum += rgba[i];
        return sum / (rgba.length / 4);
      },
      [x, y, w, h],
    );
  await ready();
  await coast.clock.fastForward(960);
  const spray = await density(165, 420, 100, 90);
  await coast.clock.fastForward(1600);
  assert.ok(
    spray > (await density(165, 420, 100, 90)) + 15,
    "Wave breaks and recedes",
  );
  // A horizontal hand passes through both sampled patches, well outside
  // the text, shoreline and year markers. Test steering in both directions.
  const skyRight = () => density(904, 349, 27, 5);
  const seaRight = () => density(1010, 563, 32, 5);
  await coast.mouse.move(1090, 351);
  await coast.clock.fastForward(640);
  const hoverSky = await skyRight(),
    hoverSea = await seaRight();
  await coast.mouse.move(970, 250);
  await coast.mouse.down();
  await coast.mouse.move(1090, 351);
  await coast.clock.fastForward(640);
  const skyOn = await skyRight(),
    seaOn = await seaRight();
  assert.ok(skyOn > hoverSky + 85, "Hover cannot steer the sky hand");
  assert.ok(seaOn > hoverSea + 85, "Hover cannot steer the reflection");
  await coast.mouse.up();
  await coast.mouse.move(329, 565);
  await coast.clock.fastForward(380);
  assert.ok((await skyRight()) > hoverSky + 85, "Release ends steering");
  await coast.mouse.down({ button: "right" });
  await coast.mouse.move(420, 565);
  await coast.mouse.up({ button: "right" });
  await coast.clock.fastForward(380);
  assert.ok((await seaRight()) > hoverSea + 85, "Right drag is ignored");
  await coast.mouse.down();
  await coast.mouse.move(329, 565);
  await coast.clock.fastForward(740);
  await coast.mouse.up();
  assert.ok(
    skyOn > (await skyRight()) + 85,
    "Sea movement steers the upper hand",
  );
  assert.ok(
    seaOn > (await seaRight()) + 85,
    "The sea hand follows the upper hand",
  );
  for (const x of [315, 793, 1270]) {
    await coast.mouse.move(x, x === 793 ? 665 : 640);
    await coast.mouse.down();
    await coast.mouse.move(800, 455, { steps: 6 });
    await coast.mouse.move(793, 720, { steps: 5 });
    await coast.mouse.up();
    await coast.clock.fastForward(100);
    assert.equal(
      await coast.locator(".epoch").count(),
      3,
      "Dragging across a year never starts a campaign",
    );
    assert.equal(await coast.locator(".turning,.orb,.timeFilm").count(), 0);
  }
  await coast.locator(".epoch-0").click();
  await coast.locator(".orb").waitFor();
  await ready();
  await coast.clock.fastForward(570);
  const column = () => density(281, 352, 17, 12);
  assert.ok((await column()) < 80, "The column starts intact");
  await coast.clock.fastForward(2700);
  assert.ok((await column()) > 230, "The broken column reveals the interior");
  await coast.clock.fastForward(9800);
  assert.ok(
    (await column()) > 230,
    "The next storm does not rebuild the column",
  );
  await coast.setViewportSize({ width: 390, height: 844 });
  await coast.waitForFunction(() =>
    document.querySelector(".lit img").currentSrc.endsWith("-tall.webp"),
  );
  await ready();
  await coast.clock.fastForward(500);
  assert.ok(
    (await density(40, 369, 6, 12)) > 190,
    "The fracture follows the portrait artwork",
  );
  await coast.emulateMedia({ reducedMotion: "reduce" });
  await coast.clock.fastForward(2000);
  assert.ok(
    (await density(40, 369, 6, 12)) < 20,
    "Reduced motion restores the still picture",
  );
  await coast.close();
  assert.deepEqual(errors, []);
  console.log(
    "Verified reflected hands, drag without selection, moving surf, persistent fractures, portrait alignment, three worlds, touch and keyboard, clock pause, cancel, crossed travel, exact landing and reduced motion.",
  );
} finally {
  await browser.close();
  await server?.close();
}
