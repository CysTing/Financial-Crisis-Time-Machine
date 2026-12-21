import { readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
const files = {};
for (const key of [
  "calendar",
  "history-gfc",
  "history-covid",
  "history-inflation",
  "gfc",
  "covid",
  "inflation",
  "SILVER",
  "SOL",
  "AVAX",
  "XLM",
  "XMR",
  "LINK",
  "BCH",
  "DOT",
  "BNB",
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
      kind: "Frozen US archive through 2025, last available date per symbol",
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
        : ["GOLD", "WTI", "SILVER"].includes(key)
          ? "monthly average USD"
          : ["SOL", "AVAX"].includes(key)
            ? "daily ReferenceRateUSD"
            : "daily PriceUSD"),
    from: dates[0],
    through: dates.at(-1),
    rows: dates.length,
    version: data.version,
    symbols: data.symbols,
  };
}
const audit = JSON.parse(await readFile("public/audit.json", "utf8"));
const instruments = JSON.parse(
  await readFile("public/instruments.json", "utf8"),
);
const stockFiles = {};
for (const symbol of Object.keys(audit.windows)) {
  const bytes = await readFile("public/stocks/" + symbol + ".json");
  const { quotes, remote, splits } = JSON.parse(bytes);
  if (
    !instruments[symbol] ||
    quotes.some(([date]) => date > audit.cutoff) ||
    remote.some((year) => year > audit.year) ||
    splits.some((s) => s.date > audit.cutoff)
  )
    throw Error("Invalid snapshot: " + symbol);
  stockFiles[symbol] = {
    id: instruments[symbol].id,
    bytes: bytes.length,
    gzipBytes: gzipSync(bytes).length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bundledRows: quotes.length,
    remote,
    splitCount: splits.length,
  };
}
for (const key of ["instruments", "sp500", "audit"]) {
  const bytes = await readFile("public/" + key + ".json");
  files[key] = {
    kind: "directory",
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
  };
}
files.BTC.gzipBytes = gzipSync(await readFile("public/BTC.json")).length;
await writeFile(
  process.argv.includes("--dev")
    ? "public/coverage.json"
    : "dist/coverage.json",
  JSON.stringify(
    {
      format: 2,
      demo: "demo-1",
      audit,
      stockFiles,
      commit: process.env.GITHUB_SHA ?? "local",
      files,
    },
    null,
    2,
  ),
);
