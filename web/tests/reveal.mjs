import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
const server = process.env.SITE_URL
  ? null
  : await preview({
      base: "/Financial-Crisis-Time-Machine/",
      preview: { host: "127.0.0.1", port: 0 },
    });
const url = process.env.SITE_URL ?? server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: process.env.CHANNEL });
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [640, 450],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width === 390,
      deviceScaleFactor: width === 640 ? 2 : 1,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (["error", "warning"].includes(m.type()))
        console.log(m.type(), m.text().slice(0, 150));
    });
    await page.goto(url);
    await page.waitForSelector(".epoch-0");
    const key = async (name) => {
      const button = page
        .getByRole("button", { name, exact: typeof name === "string" })
        .first();
      await button.focus();
      await button.press("Enter");
    };
    await key(/2008 financial crisis/i);
    await key("Sandbox");
    await key(/rewind to 2008/i);
    await key("Skip rewind");
    await page.waitForSelector(".entering");
    if (width === 640) await key(/skip entrance/i);
    else {
      const stats = await page.evaluate(
        () =>
          new Promise((resolve) => {
            const frames = [],
              panels = new Set(),
              start = performance.now();
            function track(t) {
              if (document.querySelector(".entering")) {
                const visible = ["chartPanel", "inspector", "playback"].filter(
                  (k) =>
                    Number(
                      getComputedStyle(document.querySelector("." + k)).opacity,
                    ) > 0.9,
                );
                if (visible.length === 1) panels.add(visible[0]);
                frames.push(t);
                requestAnimationFrame(track);
              } else
                resolve({
                  order: Array.from(panels),
                  fps: Math.round((frames.length * 1000) / (t - start)),
                  elapsed: Math.round(t - start),
                });
            }
            requestAnimationFrame(track);
          }),
      );
      assert.deepEqual(stats.order, ["chartPanel", "inspector", "playback"]);
      console.log(width, stats);
    }
    assert.match(await page.locator(".bottom").innerText(), /15 Sept 2008/i);
    await key("Read comparison values");
    await page.getByLabel("Chart observation").press("ArrowLeft");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.locator(".arc").press("ArrowRight");
    await key(/fork here/i);
    await key("All cash");
    await key("Create timeline");
    await page.waitForSelector(".branches button:nth-child(2)");
    await key(/next day/i);
    await page.getByText(/Sold to cash/i).waitFor();
    const metrics = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      view: innerWidth,
      overlap:
        document.querySelector(".inspector").getBoundingClientRect().bottom -
        document.querySelector(".playback").getBoundingClientRect().top,
    }));
    console.log("Keyboard fork", metrics);
    assert.ok(metrics.width <= metrics.view + 1 && metrics.overlap <= 1);
    assert.deepEqual(errors, []);
    if (process.env.CAPTURE)
      await page.screenshot({
        path: "../../verified-" + width + ".png",
        fullPage: true,
      });
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
