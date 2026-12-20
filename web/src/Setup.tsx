import { useRef, useMemo, useState, useEffect, type ReactNode } from "react";
import { X, Trash2 } from "lucide-react";
import {
  archives,
  commodities,
  cryptoSymbols,
  loadMarket,
  parseCsv,
  fields,
  csvHeaders,
  listRuns,
  readRun,
  saveAs,
  restore,
  removeRun,
} from "./data.ts";
import {
  makeRun,
  type Market,
  type Run,
  type Source,
  basePlan,
  weights,
} from "./model.ts";
type Props = { start: (r: Run, m: Market) => void; close: () => void };
export function Panel({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const siblings: HTMLElement[] = [];
    let parent: HTMLElement | null = dialog.current;
    while (parent && parent.parentElement && parent.id !== "root") {
      for (const el of Array.from(parent.parentElement.children))
        if (el !== parent && el instanceof HTMLElement) siblings.push(el);
      parent = parent.parentElement;
    }
    const previous = siblings.map((el) => el.inert);
    siblings.forEach((el) => (el.inert = true));
    return () => siblings.forEach((el, i) => (el.inert = previous[i]));
  }, []);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [close]);
  return (
    <div
      ref={dialog}
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section role="dialog" aria-modal aria-label={title} className="panel">
        <div className="row spread">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close} autoFocus>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function Library({ start, close }: Props) {
  const [list, L] = useState<Awaited<ReturnType<typeof listRuns>>>([]),
    [err, F] = useState(""),
    [csv, C] = useState<File>(),
    [file, S] = useState<File>();
  useEffect(() => {
    listRuns()
      .then(L)
      .catch(() => F("Local saves unavailable in this browser."));
  }, []);
  async function open(id?: string) {
    try {
      F("Restoring…");
      const r: Run = id ? await readRun(id) : JSON.parse(await file!.text());
      const m = await restore(r, await csv?.text());
      start(id ? r : { ...r, id: crypto.randomUUID() }, m);
    } catch (e) {
      F(String(e));
    }
  }
  return (
    <Panel title="Saved runs" close={close}>
      <p>
        Stored in this browser. Download a portable copy from Report before
        clearing site data.
      </p>
      {!list?.length && <small>No local runs yet.</small>}
      {list?.map((v) => (
        <div key={v.id} className="row spread">
          <button onClick={() => open(v.id)}>{v.text}</button>
          <button
            aria-label="Delete local run"
            onClick={async () => {
              if (confirm("Remove this saved run?")) {
                await removeRun(v.id);
                L(await listRuns());
              }
            }}
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <hr />
      <h3>Restore a portable save</h3>
      <label>
        Simulation file
        <input
          type="file"
          accept=".json"
          onChange={(e) => S(e.target.files?.[0])}
        />
      </label>
      <label>
        Matching private CSV, if required
        <input
          type="file"
          accept=".csv"
          onChange={(e) => C(e.target.files?.[0])}
        />
      </label>
      {err && <p role="status">{err}</p>}
      <button className="primary" disabled={!file} onClick={() => open()}>
        Restore as new run
      </button>
    </Panel>
  );
}
export function Personal({ start, close }: Props) {
  const [privateData, P] = useState(false),
    [from, A] = useState("2024-01-02"),
    [to, B] = useState("2024-12-31"),
    [capital, C] = useState(10000),
    [rate, R] = useState(0),
    [fees, F] = useState(5);
  const [syms, S] = useState(["BTC", "ETH"]),
    [query, Q] = useState(""),
    [csv, T] = useState(""),
    [columns, mapColumns] = useState<string[]>([]),
    [calendar, K] = useState("US"),
    [adjusted, D] = useState(false),
    [err, E] = useState(""),
    [busy, U] = useState(false),
    [first, W] = useState(0);
  const choices = [
    ...cryptoSymbols,
    ...commodities,
    ...Object.keys(archives),
  ].filter((s) => s.includes(query.trim().toUpperCase()));
  const headers = useMemo(() => csvHeaders(csv), [csv]);
  const { rows, issue } = useMemo(() => {
    if (!privateData || !csv) return {};
    try {
      return { rows: parseCsv(csv, adjusted, columns) };
    } catch (e) {
      return { issue: String(e) };
    }
  }, [csv, privateData, adjusted, columns]);
  const names = privateData ? Object.keys(rows || {}) : syms;
  async function launch() {
    U(true);
    E("");
    try {
      const source: Source = {
        kind: privateData ? "csv" : "archive",
        symbols: names,
        from,
        to,
        calendar,
        adjusted,
        columns: privateData ? columns : undefined,
      };
      const m = await loadMarket(source, rows);
      const r = makeRun(
        m,
        "Personal",
        "personal",
        names.join(" / "),
        0,
        capital,
        fees,
        source,
      );
      r.rate = rate;
      r.branches[0].name = first < names.length ? names[first] : "Cash";
      r.branches[0].changes = [
        {
          at: 0,
          plan: {
            ...basePlan(m),
            strategy: "Buy and Hold",
            weights: weights(m, first),
            frequency: "None",
          },
        },
      ];
      start(r, m);
    } catch (e) {
      E(String(e));
    } finally {
      U(false);
    }
  }
  return (
    <Panel title="Personal simulator" close={close}>
      <div className="row">
        {["Market archive", "Private CSV"].map((s, i) => (
          <button
            key={i}
            className="action"
            aria-pressed={privateData === !!i}
            onClick={() => {
              P(!!i);
              W(0);
              E("");
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {privateData ? (
        <>
          <div className="row">
            <label>
              USD price history
              <input
                type="file"
                accept=".csv"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    mapColumns([]);
                    W(0);
                    T(await f.text());
                  }
                }}
              />
            </label>
            <button
              onClick={() =>
                saveAs(
                  "example.csv",
                  "Date,Symbol,Open,High,Low,Close,Volume\n2024-01-02,TEST,10,11,9,10,100\n2024-01-03,TEST,10,12,9,11,110\n2024-01-04,TEST,11,12,10,11,140",
                )
              }
            >
              Download template ↓
            </button>
          </div>
          <div className="row">
            <label>
              Calendar
              <select value={calendar} onChange={(e) => K(e.target.value)}>
                <option value="US">US sessions</option>
                <option value="Daily">Daily · crypto</option>
              </select>
            </label>
            <label>
              Price field
              <select value={+adjusted} onChange={(e) => D(!!+e.target.value)}>
                <option value={0}>Close</option>
                <option value={1}>Adj Close</option>
              </select>
            </label>
          </div>
          <small>
            Use Date, Symbol and Close or Adj Close. Optional Open, High, Low
            and Volume with Close. A final Settlement value specifies a
            confirmed cash payout per unit at delisting. Include each trading
            session. Private files stay on this device.
          </small>
          {csv && (
            <details>
              <summary>Map CSV columns · {headers.length} fields</summary>
              <div className="row">
                {headers.map((header, i) => (
                  <label key={i}>
                    {header}
                    <select
                      value={columns[i] || ""}
                      onChange={(e) => {
                        const next = columns.slice();
                        next[i] = e.target.value;
                        mapColumns(next);
                        W(0);
                      }}
                    >
                      <option value="">Automatic</option>
                      {[...fields, "Ignore"].map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </details>
          )}
          {rows && (
            <div className="stack">
              {Object.entries(rows).map(([n, a]) => (
                <small key={n}>
                  {n} · {a.length} prices · {a[0].date} – {a.at(-1)!.date}
                </small>
              ))}
              <button
                className="action"
                onClick={() => {
                  A(
                    Object.values(rows!)
                      .map((a) => a[0].date)
                      .sort()
                      .at(-1)!,
                  );
                  B(
                    Object.values(rows!)
                      .map((a) => a.at(-1)!.date)
                      .sort()[0],
                  );
                }}
              >
                Use shared history
              </button>
            </div>
          )}
          {issue && <p className="error">{issue}</p>}
        </>
      ) : (
        <>
          <div className="row">
            {[["AAPL", "MSFT"], ["BTC", "ETH"], ["GOLD"], ["GOLD", "WTI"]].map(
              (a) => (
                <button
                  key={a.join()}
                  className="action"
                  onClick={() => {
                    S(a);
                    W(0);
                    Q("");
                    A(
                      a.length === 1
                        ? "1970-01-01"
                        : a.includes("WTI")
                          ? "1986-01-01"
                          : "2024-01-02",
                    );
                    B(a.includes("GOLD") ? "2026-11-30" : "2024-12-31");
                  }}
                >
                  {a.join(" + ")}
                </button>
              ),
            )}
          </div>
          {names.some((n) => commodities.includes(n)) && (
            <p>
              Monthly average USD prices · Gold per troy ounce, WTI per barrel.
              Hypothetical benchmark units. Source ·{" "}
              <a href="https://github.com/datasets/gold-prices">DataHub gold</a>{" "}
              /{" "}
              <a href="https://github.com/datasets/oil-prices">
                US EIA via DataHub
              </a>
              .
            </p>
          )}
          <input
            placeholder="Search tickers · AAPL, BTC, MSFT…"
            aria-label="Search tickers"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
          <div className="row">
            {names.map((s) => (
              <button
                className="action active"
                key={s}
                onClick={() => {
                  S(syms.filter((v) => v !== s));
                  W(0);
                }}
              >
                {s} ×
              </button>
            ))}
          </div>
          <div className="symbols">
            {choices
              .filter((v) => !syms.includes(v))
              .map((k) => (
                <button key={k} onClick={() => S([...syms, k])}>
                  {k}{" "}
                  <small>
                    {archives[k] ||
                      (commodities.includes(k) ? "Monthly" : "Crypto")}
                  </small>
                </button>
              ))}
          </div>
          <small>
            Coverage · Crypto from Coin Metrics through May 2026. US tickers
            show their last catalogue date. For other US tickers, SOL, daily
            gold, silver, oil, bonds or funds use a private USD CSV.
          </small>
          <small>
            {choices.length} catalogue entries · Some years or trading days may
            be absent. Symbols without complete history, including OTC listings,
            can use private CSVs. USD price returns exclude separate dividend
            payments. Check splits at the source.
          </small>
          <small>
            US series via{" "}
            <a
              href="https://github.com/securities-js/market-data"
              target="_blank"
              rel="noreferrer"
            >
              securities-js
            </a>{" "}
            ·{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            . Daily USD prices extracted from{" "}
            <a href="https://github.com/coinmetrics/data">Coin Metrics</a> ·{" "}
            <a href="https://creativecommons.org/licenses/by-nc/4.0/">
              CC BY-NC 4.0
            </a>
            .
          </small>
        </>
      )}
      <div className="row">
        {[from, to].map((d, i) => (
          <label key={i}>
            {i ? "Through" : "From"}
            <input
              type="date"
              min="1970-01-01"
              max={new Date().toISOString().slice(0, 10)}
              value={d}
              onChange={(e) => (i ? B : A)(e.target.value)}
            />
          </label>
        ))}
        <label>
          Initial target
          <select value={first} onChange={(e) => W(+e.target.value)}>
            {[...names, "USD cash"].map((v, i) => (
              <option key={v} value={i}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <label>
          Starting USD
          <input
            type="number"
            value={capital}
            onChange={(e) => C(+e.target.value)}
          />
        </label>
        <label>
          Cost per side · bps
          <input
            type="number"
            value={fees}
            onChange={(e) => F(+e.target.value)}
          />
        </label>
        <label>
          Cash savings APY %
          <input
            type="number"
            step=".1"
            value={rate}
            onChange={(e) => R(+e.target.value)}
          />
        </label>
      </div>
      <small>
        Zero keeps cash idle. A nonzero rate models a constant annual savings
        rate for all uninvested USD. Schedule deposits or withdrawals from the
        terminal.
      </small>
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      <button
        className="primary"
        disabled={
          busy ||
          !names.length ||
          !(
            capital > 0 &&
            capital <= 1e12 &&
            rate >= 0 &&
            rate <= 100 &&
            fees >= 0 &&
            fees < 10000
          )
        }
        onClick={launch}
      >
        {busy ? "Checking sessions…" : "Start personal replay"}
      </button>
    </Panel>
  );
}
