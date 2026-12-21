import { useEffect, useState } from "react";
import { type Span, intersect, sharedWindow } from "./marketMath.ts";
import Papa from "papaparse";
import { json, archives, commodities, cryptoSymbols } from "./data.ts";
type Identity = {
  id: string;
  name?: string;
  issuer?: string;
  security?: string;
  exchange?: string;
  start?: string;
  end?: string;
  splits: number;
};
const templates: Record<string, string> = {
  SHY: "Short Treasury ETF · 1–3 years",
  IEF: "Intermediate Treasury ETF · 7–10 years",
  TLT: "Long Treasury ETF · 20+ years",
  LQD: "Investment grade corporate bond ETF",
  HYG: "High yield corporate bond ETF",
  GLD: "Gold-backed exchange-traded shares",
  DBC: "Commodity futures fund",
};
const bondSymbols = [
  "VBTLX",
  "VBMFX",
  "BND",
  "VWESX",
  "SHY",
  "IEF",
  "TLT",
  "LQD",
  "HYG",
];
type Entry = [string, string, string, string];
type Audit = {
  checked: string;
  windows: Record<string, [string, string][]>;
  nasdaqRevision: string;
  status: Record<string, string>;
  nasdaqArchive: string[];
  sp500: { complete: number; directory: number };
  nasdaq: { complete: number; directory: number };
};
type Manifest = {
  files: Record<string, { from?: string; through?: string }>;
  audit: Audit;
};
const base = [...cryptoSymbols, ...commodities, ...Object.keys(archives)];

export function Universe({
  onWindows,
  selected,
  choose,
  range,
  importSymbol,
}: {
  onWindows: (windows: Span[]) => void;
  selected: string[];
  choose: (symbols: string[]) => void;
  range: (from: string, to: string) => void;
  importSymbol: (sym: string) => void;
}) {
  const [query, Q] = useState(""),
    [group, G] = useState("All"),
    [manifest, M] = useState<Manifest>(),
    [identity, identify] = useState<Record<string, Identity>>({}),
    [sp, S] = useState<Record<string, Entry>>({}),
    [nas, N] = useState<Record<string, string>>({}),
    [error, E] = useState("");
  useEffect(() => {
    json<Record<string, Identity>>("instruments.json")
      .then(identify)
      .catch(() => identify({}));
    Promise.all([
      json<Manifest>("coverage.json"),
      json<{ entries: Record<string, Entry> }>("sp500.json"),
    ])
      .then(([m, s]) => {
        M(m);
        S(s.entries);
      })
      .catch(() =>
        E("Directory unavailable. You can still search archive tickers."),
      );
  }, []);
  useEffect(() => {
    const rev = manifest?.audit.nasdaqRevision;
    if (group !== "Nasdaq" || !rev || Object.keys(nas).length) return;
    const directory =
      "https://raw.githubusercontent.com/datasets/nasdaq-listings/" +
      rev +
      "/data/nasdaq-listed.csv";
    const control = new AbortController();
    fetch(directory, { signal: control.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const list: Record<string, string> = Object.create(null);
        for (const [sym, name] of Papa.parse<string[]>(await r.text()).data)
          if (name && /^[A-Z0-9.-]{1,20}$/.test(sym)) list[sym] = name;
        if (!Object.keys(list).length) throw Error();
        N(list);
      })
      .catch(() => {
        if (!control.signal.aborted)
          E("Nasdaq directory unavailable. Showing audited matches only.");
      });
    return () => control.abort();
  }, [group, manifest]);
  const a = manifest?.audit;
  const matched = (k: string) => a?.status[k] === "complete";
  const src =
    group === "S&P 500"
      ? Object.keys(sp)
      : group === "Nasdaq"
        ? Object.keys(nas).length
          ? Object.keys(nas)
          : a?.nasdaqArchive || []
        : group === "2025 verified"
          ? Object.keys(archives).filter(matched)
          : group === "Bonds"
            ? bondSymbols
            : group === "Earlier histories"
              ? Object.keys(archives).filter(
                  (k) => archives[k] < "2025-01-01" && a?.windows[k]?.length,
                )
              : group === "Crypto"
                ? cryptoSymbols
                : group === "Commodities"
                  ? [...commodities, "GLD", "DBC"]
                  : group === "All" && query
                    ? [
                        ...new Set([
                          ...base,
                          ...Object.keys(templates),
                          ...Object.keys(sp),
                          ...Object.keys(nas),
                        ]),
                      ]
                    : base;
  const find = query.trim().toUpperCase();
  const options = src
    .filter(
      (k) =>
        !selected.includes(k) &&
        (!find ||
          [
            k,
            sp[k]?.[0],
            nas[k],
            sp[k]?.[1],
            identity[k]?.name,
            identity[k]?.issuer,
            templates[k],
          ]
            .filter(Boolean)
            .join(" ")
            .toUpperCase()
            .includes(find)),
    )
    .sort(
      (x, y) =>
        Number(y === find) - Number(x === find) ||
        Number(matched(y)) - Number(matched(x)) ||
        x.localeCompare(y),
    );
  const meta = (s: string) => manifest?.files[s];
  const windows = selected.map((k) => {
    const file = meta(k);
    if (file?.from && file.through)
      return [[file.from, file.through]] as [string, string][];
    return a?.windows[k] ?? [];
  });
  useEffect(() => {
    onWindows(intersect(windows));
  }, [manifest, selected, onWindows]);
  const [from, to] = sharedWindow(windows);
  const directoryGroup = group === "S&P 500" || group === "Nasdaq";
  return (
    <>
      <div className="row filters">
        {[
          "All",
          "S&P 500",
          "Nasdaq",
          "2025 verified",
          "Earlier histories",
          "Bonds",
          "Crypto",
          "Commodities",
        ].map((v) => (
          <button
            className="action"
            key={v}
            aria-pressed={v === group}
            onClick={() => {
              if (manifest) E("");
              G(v);
              Q("");
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <input
        aria-label="Search tickers"
        placeholder="Search symbol, company or sector"
        value={query}
        onChange={(e) => Q(e.target.value)}
      />
      <div className="row filters">
        {selected.map((k) => (
          <button
            key={k}
            className="action active"
            onClick={() => choose(selected.filter((s) => s !== k))}
          >
            {k} ×
          </button>
        ))}
        {selected.length > 0 && (
          <button onClick={() => choose([])}>Clear all</button>
        )}
      </div>
      {group === "Bonds" && (
        <small>
          Prices per fund share. Public runs exclude income payments. Import
          adjusted closing prices to include reinvested distributions. Treasury
          yields are not prices.
        </small>
      )}
      {group === "Earlier histories" && (
        <small>
          Coverage ended before 2025. Last price alone does not prove a
          delisting or a cash payout.
        </small>
      )}
      <div className="symbols">
        {options.slice(0, 75).map((k) => {
          const nonStock = cryptoSymbols.includes(k) || commodities.includes(k);
          const local =
              base.includes(k) &&
              a?.windows[k]?.length !== 0 &&
              !(directoryGroup && nonStock),
            info = nonStock && !directoryGroup ? meta(k) : undefined,
            label =
              nonStock && !directoryGroup
                ? cryptoSymbols.includes(k)
                  ? "Crypto"
                  : "Commodity"
                : directoryGroup
                  ? sp[k]?.[0] || nas[k]
                  : templates[k] || identity[k]?.name || sp[k]?.[0] || nas[k];
          return (
            <button
              key={k}
              title={label || k}
              onClick={() =>
                local ? choose([...selected, k]) : importSymbol(k)
              }
            >
              <b>{k}</b>
              {label && <small>{label}</small>}
              <small className={matched(k) ? "gold" : ""}>
                {!local
                  ? "CSV required ↗"
                  : info?.from
                    ? info.from + " — " + info.through
                    : matched(k)
                      ? "2025 verified · from " + a?.windows[k].at(-1)?.[0]
                      : "Last " + archives[k]}
              </small>
            </button>
          );
        })}
      </div>
      <small>
        {options.length} results{" "}
        {options.length > 75 ? " · First 75 shown, refine your search." : ""}{" "}
        {error}
      </small>
      {selected.length > 0 &&
        manifest &&
        (from < to ? (
          <button className="action" onClick={() => range(from, to)}>
            Use verified overlap · {from} – {to}
          </button>
        ) : (
          <p className="error">
            No shared trading window. Remove an asset or import matching
            histories.
          </p>
        ))}
      {selected.some((k) => identity[k]) && (
        <details>
          <summary>Instrument records · USD · US sessions</summary>
          {selected.map((k) => {
            const item = identity[k];
            if (!item) return null;
            return (
              <p key={k}>
                <b>{k}</b> · {item.name || "Issuer uncertain"} ·{" "}
                {item.exchange || "Venue unconfirmed"}
                <br />
                {item.id} · {item.issuer || "No unique issuer link"}{" "}
                {item.security} · {item.splits} recorded splits
                {item.start && (
                  <>
                    <br />
                    Listing record starts {item.start}
                  </>
                )}
                {item.end && <> · ends {item.end}</>}
              </p>
            );
          })}
          <small>
            Directory records can differ from historical issuers. Listing record
            dates are not necessarily IPO dates. No automatic ticker joins.
            Index membership at past dates is unknown unless supplied privately.
          </small>
        </details>
      )}
      {selected.some((k) => a?.windows[k]?.length) && (
        <details>
          <summary>Verified trading windows</summary>
          {selected.map((sym, i) => (
            <p key={sym}>
              {sym} ·{" "}
              {windows[i]
                .map(([start, end]) => start + " – " + end)
                .join(" / ")}
            </p>
          ))}
          <small>
            Use verified overlap picks the longest uninterrupted period shared
            by the selected assets.
          </small>
        </details>
      )}
      {selected.some((s) => s === "AVAX" || s === "SOL") && (
        <small>
          Short series · Coin Metrics USD reference rates, 18–24 May 2026 only.
        </small>
      )}
      {a && (
        <details>
          <summary>
            Coverage · {a.checked} · Why some tickers need a CSV
          </summary>
          <p>
            Complete 2025 closes · S&P 500 {a.sp500.complete} /{" "}
            {a.sp500.directory} share classes · Nasdaq {a.nasdaq.complete} /{" "}
            {a.nasdaq.directory} securities including funds. These are ticker
            matches against the directory snapshots checked on {a.checked}. They
            do not establish past index membership. Listings and company
            identities can change. Verify the issuer before relying on an older
            ticker.
          </p>
          <p>
            Missing years, gaps and ticker changes require your own USD file.
            Search names from{" "}
            <a href="https://en.wikipedia.org/wiki/List_of_S%26P_500_companies">
              Wikipedia
            </a>{" "}
            via{" "}
            <a href="https://github.com/datasets/s-and-p-500-companies">
              DataHub
            </a>{" "}
            · selected fields under{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">
              CC BY-SA 4.0
            </a>
            . The Nasdaq filter requests the{" "}
            <a href="https://github.com/datasets/nasdaq-listings">
              public directory
            </a>{" "}
            on demand. <a href="./coverage.json">Full audit</a>
          </p>
        </details>
      )}
    </>
  );
}
