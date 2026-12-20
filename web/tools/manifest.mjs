import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const files = {};
for (const key of [
  "calendar",
  "gfc",
  "covid",
  "inflation",
  "GOLD",
  "WTI",
  "BTC",
  "ETH",
  "XRP",
  "DOGE",
  "ADA",
  "LTC",
  "us",
]) {
  const bytes = await readFile(
    (key === "us" ? "src/" : "public/") + key + ".json",
  );
  const data = JSON.parse(bytes);
  const common = {
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  if (key === "us") {
    files[key] = {
      ...common,
      kind: "on-demand US catalogue, last recorded date per symbol",
      lastDates: data,
    };
    continue;
  }
  const dates =
    data.dates ?? data.map((row) => (typeof row === "string" ? row : row[0]));
  if (dates.some((d, i) => i > 0 && d <= dates[i - 1]))
    throw Error("Dates out of order: " + key);
  files[key] = {
    ...common,
    kind:
      data.label ??
      (key === "calendar"
        ? "US sessions"
        : ["GOLD", "WTI"].includes(key)
          ? "monthly average USD"
          : "daily PriceUSD"),
    from: dates[0],
    through: dates.at(-1),
    rows: dates.length,
  };
}
await writeFile(
  "dist/coverage.json",
  JSON.stringify(
    {
      format: 2,
      demo: "demo-1",
      commit: process.env.GITHUB_SHA ?? "local",
      files,
    },
    null,
    2,
  ),
);
