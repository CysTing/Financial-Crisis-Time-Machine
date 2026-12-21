import Papa from "papaparse";
import { chainSplits, type Split } from "./marketMath.ts";
import { get, setMany, set, del } from "idb-keyval";
import type { Run, Market, Source, Bar, Identity } from "./model.ts";
import { strategies, total } from "./model.ts";
import { parseRule } from "./rules.ts";
import catalog from "./us.json?raw";
export const archives = JSON.parse(catalog) as Record<string, string>;
export const stockCutoff = "2025-12-31";
export const commodities = ["GOLD", "SILVER", "WTI"];
export const cryptoSymbols = [
  "BTC",
  "ETH",
  "XRP",
  "DOGE",
  "ADA",
  "LTC",
  "BNB",
  "LINK",
  "DOT",
  "XLM",
  "XMR",
  "BCH",
  "SOL",
  "AVAX",
];
export const crises = [
  {
    key: "gfc",
    name: "Global Financial Crisis",
    date: "2008-09-15",
    level: "Extreme",
    news: "Lehman Brothers files for bankruptcy.",
  },
  {
    key: "covid",
    name: "COVID Market Crash",
    date: "2020-02-19",
    level: "High",
    news: "A new global health emergency unfolds.",
  },
  {
    key: "inflation",
    name: "Inflation & Rate Shock",
    date: "2022-01-03",
    level: "Elevated",
    news: "The era of cheap money is ending.",
  },
];
const asset = (file: string) => new URL("./" + file, document.baseURI).href;
export async function json<T>(url: string): Promise<T> {
  const r = await fetch(url.startsWith("https:") ? url : asset(url), {
    signal: AbortSignal.timeout(18000),
  });
  if (!r.ok)
    throw Error(
      "Missing history for " +
        url.split("/").slice(-3).join("/") +
        ". Choose a different date range or import a CSV.",
    );
  return r.json();
}
export const demo = (key: string, history = false) =>
  json<Market>((history ? "history-" : "") + key + ".json");
type RecordRow = {
  date: string;
  price: number;
  bar?: Bar;
  identity?: Identity;
  settlement?: number;
};
type Series = Record<string, RecordRow[]>;
const iso = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
export function csvHeaders(input: string) {
  return (
    Papa.parse<string[]>(input, { preview: 1, skipEmptyLines: "greedy" })
      .data[0] || []
  );
}
export const fields = [
  "Date",
  "Symbol",
  "Open",
  "High",
  "Low",
  "Close",
  "Adj Close",
  "Volume",
  "Settlement",
  "SecurityID",
  "Sector",
  "Membership",
  "Exchange",
];
export function parseCsv(
  input: string,
  adjusted: boolean,
  columns: string[] = [],
) {
  const mapped = columns.filter((c) => c && c !== "Ignore");
  if (
    mapped.some((c) => !fields.includes(c)) ||
    new Set(mapped).size !== mapped.length
  )
    throw Error("Map each price field only once.");
  const parsed = Papa.parse<Record<string, string>>(input, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (s, i) =>
      columns[i] === "Ignore"
        ? "skip" + i
        : (columns[i] || s).toLowerCase().replace(/[ _-]/g, ""),
  });
  if (parsed.errors.length)
    throw Error("CSV error: " + parsed.errors[0].message);
  if (
    parsed.meta.renamedHeaders &&
    Object.keys(parsed.meta.renamedHeaders).length
  )
    throw Error("Duplicate columns. Map one to Ignore.");
  const out: Series = Object.create(null);
  for (const [i, row] of parsed.data.entries()) {
    const ticker = (row.symbol || row.ticker || row.securityid || "ASSET")
      .trim()
      .toUpperCase();
    const sym = (row.securityid || ticker).trim().toUpperCase();
    const date = row.date?.trim(),
      price = Number(adjusted ? row.adjclose || row.adjustedclose : row.close);
    const bad = (why: string) => Error("Row " + (i + 2) + " · " + why);
    if (
      !/^[A-Z0-9.^_/-]{1,25}$/.test(sym) ||
      !iso(date) ||
      !isFinite(price) ||
      price <= 0
    )
      throw bad(
        "Check symbol, YYYY-MM-DD and positive " +
          (adjusted ? "Adj Close" : "Close") +
          ".",
      );
    if (date < "1970-01-01") continue;
    const rows = (out[sym] ??= []);
    if (rows.length && rows.at(-1)!.date >= date)
      throw bad("Dates must be unique and increasing for " + sym);
    const record: RecordRow = { date, price };
    if (row.securityid || row.sector || row.membership || row.exchange) {
      if (
        !/^[A-Z0-9.^_/-]{1,25}$/.test(ticker) ||
        [row.sector, row.membership, row.exchange].some((v) => v?.length > 120)
      )
        throw bad("Invalid ticker or instrument fields.");
      record.identity = {
        symbol: ticker,
        sector: row.sector?.trim() || undefined,
        membership: row.membership?.trim() || undefined,
        exchange: row.exchange?.trim() || undefined,
      };
    }
    if (rows.at(-1)?.settlement != null)
      throw bad(
        "A ticker cannot continue after cash settlement. Use a separate security ID.",
      );
    if (row.settlement?.trim()) {
      if (!isFinite(+row.settlement) || +row.settlement < 0)
        throw bad("Settlement must be a verified cash amount per unit.");
      record.settlement = +row.settlement;
    }
    if (!adjusted && (row.open || row.high || row.low)) {
      const open = Number(row.open),
        high = Number(row.high),
        low = Number(row.low),
        volume = row.volume ? Number(row.volume) : undefined;
      if (
        ![open, high, low].every((v) => isFinite(v) && v > 0) ||
        high < Math.max(open, price) ||
        low > Math.min(open, price) ||
        (volume !== undefined && (!isFinite(volume) || volume < 0))
      )
        throw bad("Invalid candle or volume.");
      record.bar = { open, high, low, volume };
    }
    rows.push(record);
  }
  if (!Object.keys(out).length || Object.keys(out).length > 30)
    throw Error(
      "Use 1–30 symbols per file with observations from 1970 or later.",
    );
  return out;
}
export async function fingerprint(value: unknown) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return Array.from(new Uint8Array(hash), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function loadMarket(s: Source, input?: Series): Promise<Market> {
  if (s.kind === "demo") return demo(s.scenario!);
  const { symbols, from, to } = s;
  if (
    !iso(from) ||
    !iso(to) ||
    from < "1970-01-01" ||
    to > new Date().toISOString().slice(0, 10) ||
    to <= from ||
    !symbols.length ||
    new Set(symbols).size !== symbols.length ||
    symbols.length > 30
  )
    throw Error(
      "Select distinct assets and a valid range from 1970 through today.",
    );
  const monthly =
    symbols.some((k) => commodities.includes(k)) && s.kind === "archive";
  if (monthly && !symbols.every((k) => commodities.includes(k)))
    throw Error(
      "Monthly benchmarks require a separate run from daily securities.",
    );
  if (
    s.kind === "archive" &&
    !monthly &&
    symbols.some((k) => !cryptoSymbols.includes(k)) &&
    to > stockCutoff
  )
    throw Error(
      "US stock prices end on 31 December 2025. Choose an earlier range or import a private CSV.",
    );
  const daily = (k: string) =>
    s.kind === "csv"
      ? s.calendar === "Daily" ||
        (s.calendar === "Mixed" && !!s.dailySymbols?.includes(k))
      : cryptoSymbols.includes(k);
  const calendar = new Set(await json<string[]>("calendar.json"));
  if (!monthly && !symbols.every(daily) && to > [...calendar].at(-1)!)
    throw Error(
      "Trading calendar ends " +
        [...calendar].at(-1) +
        ". Choose a covered end date.",
    );
  const data: Series = Object.assign(Object.create(null), input);
  const normalized: string[] = [];
  if (input && s.kind === "csv" && s.currency && s.currency !== "USD") {
    const fx = s.usdPerUnit;
    if (!fx || !Number.isFinite(fx) || fx <= 0 || fx > 1e6)
      throw Error("Provide a positive USD conversion rate.");
    for (const k of symbols) {
      if (!input[k]) throw Error("Missing CSV instrument: " + k);
      data[k] = input[k].map((row) => ({
        ...row,
        price: row.price * fx,
        settlement: row.settlement == null ? undefined : row.settlement * fx,
        bar: row.bar
          ? {
              ...row.bar,
              open: row.bar.open == null ? undefined : row.bar.open * fx,
              low: row.bar.low == null ? undefined : row.bar.low * fx,
              high: row.bar.high == null ? undefined : row.bar.high * fx,
            }
          : undefined,
      }));
    }
  }
  if (s.kind === "archive") {
    for (const sym of symbols) {
      if (daily(sym) || monthly) {
        data[sym] = (await json<[string, number][]>(sym + ".json")).map(
          ([date, price]) => ({ price, date }),
        );
        continue;
      }
      if (!Object.hasOwn(archives, sym))
        throw Error(sym + " needs a private CSV.");
      const stock = await json<{
        symbol: string;
        quotes: [
          string,
          number,
          number | null,
          number | null,
          number | null,
          number | null,
        ][];
        remote: number[];
        splits: Split[];
      }>("stocks/" + encodeURIComponent(sym) + ".json");
      if (stock.symbol !== sym)
        throw Error("Stock archive mismatch for " + sym);
      const quotes: RecordRow[] = stock.quotes
        .filter(([date]) => date >= from && date <= to)
        .map(([date, price, high, low, volume, open]) => ({
          date,
          price,
          bar: {
            open: open ?? undefined,
            high: high ?? undefined,
            low: low ?? undefined,
            volume: volume ?? undefined,
          },
        }));
      // These files remain at an immutable revision of the source archive.
      const years = stock.remote.filter(
        (y) => y >= +from.slice(0, 4) && y <= +to.slice(0, 4),
      );
      for (let j = 0; j < years.length; j += 5) {
        const batch = await Promise.all(
          years.slice(j, j + 5).map(async (y) => {
            const file = await json<{
              symbol: string;
              prices: {
                date: string;
                open: number;
                hi: number;
                lo: number;
                close: number;
                volume: number;
              }[];
            }>(
              "https://raw.githubusercontent.com/securities-js/market-data/f6a731c6b08b6271fa36874d54fa2898e7b1efca/us/symbol/" +
                encodeURIComponent(sym) +
                "/prices/" +
                y +
                ".json",
            ).catch(() => {
              throw Error(
                sym +
                  " · " +
                  y +
                  " is unavailable at the fixed archive. Retry or import a private CSV.",
              );
            });
            if (file.symbol !== sym)
              throw Error("Stock archive mismatch for " + sym);
            return file.prices
              .filter((p) => p.date >= from && p.date <= to)
              .map((p) => ({
                date: p.date,
                price: p.close,
                bar: { open: p.open, high: p.hi, low: p.lo, volume: p.volume },
              }));
          }),
        );
        quotes.push(...batch.flat());
      }
      data[sym] = quotes.sort((a, b) => a.date.localeCompare(b.date));
      if (s.splitAware && chainSplits(quotes, stock.splits, from, to))
        normalized.push(sym);
    }
  }
  const lookup = symbols.map((k) => new Map(data[k]?.map((r) => [r.date, r])));
  const exits = symbols.map((k) => {
    const row = data[k]?.at(-1);
    if (row?.settlement != null && !daily(k) && !calendar.has(row.date))
      throw Error(k + " settlement needs a US trading session.");
    return row?.settlement != null
      ? { date: row.date, amount: row.settlement }
      : null;
  });
  const prices: number[][] = [],
    dates: string[] = [],
    closed: boolean[][] = [],
    bars: Market["bars"] = Object.fromEntries(symbols.map((k) => [k, []]));
  const anyDaily = symbols.some(daily);
  for (let day = Date.parse(from); day <= Date.parse(to); day += 86400000) {
    const d = new Date(day).toISOString().slice(0, 10),
      session = calendar.has(d);
    if (
      monthly
        ? new Date(day + 86400000).getUTCDate() !== 1
        : !session && !anyDaily
    )
      continue;
    const shut = symbols.map((k) => !monthly && !session && !daily(k));
    if (shut.some(Boolean) && !prices.length) continue;
    const row = symbols.map((k, j) => {
      const record = lookup[j].get(d);
      bars[k].push(record?.bar || null);
      const exit = exits[j];
      if (exit && exit.date < from)
        throw Error(k + " already settled before the selected dates.");
      if (exit && d > exit.date) return prices.at(-1)![j];
      if (shut[j]) return prices.at(-1)![j];
      if (!record || !Number.isFinite(record.price) || record.price <= 0)
        throw Error(
          k +
            " • missing price on " +
            d +
            ". Adjust dates or supply a complete CSV.",
        );
      return record.price;
    });
    dates.push(d);
    prices.push(row);
    closed.push(shut);
  }
  if (prices.length < 2) throw Error("Include at least two sessions.");
  const identities =
    s.kind === "csv" && symbols.some((k) => data[k]?.some((r) => r.identity))
      ? Object.fromEntries(
          symbols.map((k, j) => [
            k,
            dates.map((d) => lookup[j].get(d)?.identity ?? null),
          ]),
        )
      : undefined;
  const version = await fingerprint({
    symbols,
    dates,
    prices,
    bars,
    exits,
    identities,
  });
  return {
    dates,
    symbols,
    prices,
    bars,
    closed,
    identities,
    exits,
    version,
    monthly,
    daily: anyDaily,
    normalized,
    label: monthly
      ? "Monthly benchmark"
      : s.kind === "csv"
        ? "Private CSV · " + (s.adjusted ? "adjusted" : "price only")
        : "Archive · price only",
  };
}
export function saveAs(name: string, s: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([s], { type: "text/plain" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function validateRun(r: Run, m: Market) {
  const valid = (n: number, max: number) =>
    Number.isInteger(n) && n >= 0 && n < max;
  const numbers = (a: number[]) =>
    Array.isArray(a) &&
    a.length === m.symbols.length &&
    a.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) &&
    total(a) <= 1.00000001;
  const order = (a: number[]) =>
    Array.isArray(a) &&
    a.length === m.symbols.length &&
    new Set(a).size === a.length &&
    a.every((j) => valid(j, m.symbols.length));
  if (
    typeof r.title !== "string" ||
    ![r.capital, r.bps, r.rate].every(Number.isFinite) ||
    (r.score != null && !Number.isFinite(r.score)) ||
    (r.finished != null && !["Abandoned", "Completed"].includes(r.finished))
  )
    throw Error("Invalid run header");
  if (
    r?.v !== 2 ||
    !["Hardcore", "Personal", "Sandbox"].includes(r.mode) ||
    !valid(r.clock, m.dates.length) ||
    !Array.isArray(r.branches) ||
    r.branches.length > 12 ||
    !valid(r.active, r.branches.length) ||
    (r.against != null &&
      (!valid(r.against, r.branches.length) || r.against === r.active)) ||
    (r.mode === "Hardcore" &&
      (r.branches.length !== 1 || r.key === "personal")) ||
    !(
      r.capital > 0 &&
      r.capital <= 1e12 &&
      r.bps >= 0 &&
      r.bps < 10000 &&
      r.rate >= 0 &&
      r.rate <= 100
    ) ||
    r.version !== (m.version || "demo-1")
  )
    throw Error("Incompatible save or price version.");
  if (
    (r.finished && r.mode !== "Hardcore") ||
    (r.finished === "Completed" &&
      (r.clock !== m.dates.length - 1 || r.score == null)) ||
    (r.finished !== "Completed" && r.score != null) ||
    (r.score != null && (r.score < 0 || r.score > 100))
  )
    throw Error("Invalid result state.");
  for (const [index, b] of r.branches.entries()) {
    if (
      index === 0 ? b.parent !== -1 || b.split !== 0 : !valid(b.parent, index)
    )
      throw Error("Invalid timeline ancestry.");
    if (
      !valid(b.split, r.clock + 1) ||
      !Array.isArray(b.changes) ||
      b.changes.length > 5000 ||
      typeof b.name !== "string"
    )
      throw Error("Invalid branch");
    let prior = -1;
    for (const a of b.changes) {
      if (a.at < prior || (a.flows != null && !Array.isArray(a.flows)))
        throw Error("Invalid instruction sequence.");
      prior = a.at;
      if (
        !valid(a.at, r.clock + 1) ||
        (a.order && !numbers(a.order)) ||
        (a.plan && (!numbers(a.plan.weights) || a.plan.lookback < 2)) ||
        (a.trade && !valid(a.trade.asset, m.symbols.length))
      )
        throw Error("Invalid edit");
      if (
        (a.note != null && typeof a.note !== "string") ||
        (a.cover && !order(a.cover)) ||
        (a.trade && !Number.isFinite(a.trade.amount))
      )
        throw Error("Invalid instruction");
      if (
        a.plan &&
        (!Number.isInteger(a.plan.lookback) ||
          a.plan.lookback > 999 ||
          ![...strategies, "Custom rule"].includes(a.plan.strategy) ||
          !["None", "Daily", "Monthly", "Quarterly", "Yearly"].includes(
            a.plan.frequency,
          ))
      )
        throw Error("Invalid strategy");
      if (
        a.plan &&
        ((a.plan.strategy === "Custom rule") !== !!a.plan.rule ||
          (a.plan.otherwise && !a.plan.rule))
      )
        throw Error("Inconsistent trading rule.");
      if (a.plan?.otherwise) parseRule(a.plan.otherwise, m.symbols);
      if (a.plan?.rule) parseRule(a.plan.rule, m.symbols);
      for (const f of a.flows || [])
        if (
          !iso(f.date) ||
          !iso(f.until) ||
          f.until < f.date ||
          !Number.isFinite(f.amount) ||
          !order(f.order) ||
          !["Proportional", "Priority", "Manual", "Cash only"].includes(
            f.policy,
          ) ||
          !["Once", "Weekly", "Monthly", "Yearly"].includes(f.repeat)
        )
          throw Error("Invalid cash flow");
    }
  }
}
export const storeRun = async (r: Run, m: Market) => {
  const batch: [string, unknown][] = [["run:" + r.id, r]];
  if (r.source?.kind === "csv" && !(await get("csv:" + r.version)))
    batch.push(["csv:" + r.version, m]);
  const list = (await get<{ id: string; text: string }[]>("runs")) || [];
  batch.push([
    "runs",
    [
      { id: r.id, text: r.mode + " · " + r.title + " · " + m.dates[r.clock] },
      ...list.filter((x) => x.id !== r.id),
    ],
  ]);
  await setMany(batch);
};
export const listRuns = () => get<{ id: string; text: string }[]>("runs");
export const removeRun = async (id: string) => {
  await del("run:" + id);
  await set(
    "runs",
    ((await listRuns()) || []).filter((r) => r.id !== id),
  );
};
export const readRun = (id: string) => get<Run>("run:" + id);
export async function restore(r: Run, privateFile?: string) {
  if (
    typeof r?.version !== "string" ||
    r?.v !== 2 ||
    !["gfc", "covid", "inflation", "personal"].includes(r.key)
  )
    throw Error("Unrecognized save");
  const s = r.source;
  if (
    (r.key === "personal") !== (r.mode === "Personal") ||
    (r.key === "personal"
      ? !s || !["archive", "csv"].includes(s.kind)
      : s != null && s.kind !== "demo")
  )
    throw Error("Invalid replay source.");
  if (
    s &&
    (!Array.isArray(s.symbols) ||
      s.symbols.length > 30 ||
      (s.calendar === "Mixed" &&
        (!Array.isArray(s.dailySymbols) ||
          s.dailySymbols.some((k) => !s.symbols.includes(k)))) ||
      s.symbols.some(
        (k) => typeof k !== "string" || !/^[A-Z0-9.^_/-]{1,25}$/.test(k),
      ))
  )
    throw Error("Invalid security list");
  let m: Market | undefined;
  if (s?.kind === "csv") {
    m = privateFile
      ? await loadMarket(s, parseCsv(privateFile, !!s.adjusted, s.columns))
      : await get("csv:" + r.version);
    if (!m) throw Error("Select the matching private CSV alongside this save.");
  } else if (s?.kind === "archive") m = await loadMarket(s);
  else if (r.key !== "personal")
    m = await demo(r.key, r.version?.startsWith("history-"));
  if (!m) throw Error("Missing market data");
  if (s?.kind === "csv" && s.symbols.join("|") !== m.symbols.join("|"))
    throw Error("Private file assets do not match the save.");
  if (r.version !== (m.version || "demo-1"))
    throw Error(
      "Missing or changed price version " +
        r.version.slice(0, 64) +
        ". Restore the matching data file.",
    );
  validateRun(r, m);
  return m;
}
