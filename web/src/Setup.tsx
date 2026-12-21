import { useRef, useMemo, useState, useEffect, type ReactNode } from "react";
import { PricePreview } from "./PricePreview.tsx";
import { Universe } from "./Universe.tsx";
import {
  type Span,
  inspectDates,
  intersect,
  sharedWindow,
} from "./marketMath.ts";
import { YearRing } from "./YearRing.tsx";
import { X, Trash2 } from "lucide-react";
import {
  archives,
  json,
  stockCutoff,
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
  const opener = useRef(document.activeElement);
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
    return () => {
      siblings.forEach((el, i) => (el.inert = previous[i]));
      const button = opener.current;
      if (button instanceof HTMLElement && button.isConnected)
        button.focus({ preventScroll: true });
    };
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
    [csv, T] = useState(""),
    [columns, mapColumns] = useState<string[]>([]),
    [calendar, K] = useState("US"),
    [dailySymbols, setDaily] = useState<string[]>([]),
    [sessions, setSessions] = useState<string[]>([]),
    [windows, setWindows] = useState<Span[]>([]),
    [adjusted, D] = useState(false),
    [currency, setCurrency] = useState("USD"),
    [fx, setFX] = useState(1),
    [checked, setChecked] = useState<Market>(),
    [review, setReview] = useState<string>(""),
    [err, E] = useState(""),
    [busy, U] = useState(false),
    [first, W] = useState(0);
  const frozen = !privateData && syms.some((k) => Object.hasOwn(archives, k));
  const limit = frozen ? stockCutoff : new Date().toISOString().slice(0, 10);
  const [csvTarget, target] = useState("");
  const headers = useMemo(() => csvHeaders(csv), [csv]);
  const { rows, issue } = useMemo(() => {
    if (!privateData || !csv) return {};
    try {
      return { rows: parseCsv(csv, adjusted, columns) };
    } catch (e) {
      return { issue: String(e) };
    }
  }, [csv, privateData, adjusted, columns]);
  useEffect(() => {
    if (privateData && !sessions.length)
      json<string[]>("calendar.json")
        .then(setSessions)
        .catch(() => E("Session calendar unavailable. Retry when connected."));
  }, [privateData, sessions]);
  const checks = useMemo(
    () =>
      Object.entries(rows || {}).map(([name, prices]) =>
        inspectDates(
          prices,
          calendar === "Daily" ||
            (calendar === "Mixed" && dailySymbols.includes(name)),
          sessions,
        ),
      ),
    [rows, sessions, dailySymbols, calendar],
  );
  const ranges = checks.map((c) => c.spans);
  const [sharedFrom, sharedTo] = sharedWindow(ranges);
  const revision = useRef(0);
  const names = privateData ? Object.keys(rows || {}) : syms;
  useEffect(() => {
    revision.current++;
    setChecked(undefined);
    setReview("");
    E("");
  }, [
    privateData,
    from,
    to,
    csv,
    columns,
    adjusted,
    currency,
    fx,
    syms,
    dailySymbols,
    calendar,
  ]);
  useEffect(
    () => () => {
      revision.current++;
    },
    [],
  );
  async function launch(preview = false) {
    const attempt = revision.current;
    U(true);
    E("");
    try {
      const source: Source = {
        kind: privateData ? "csv" : "archive",
        symbols: names,
        from,
        to,
        calendar,
        dailySymbols:
          privateData && calendar === "Mixed" ? dailySymbols : undefined,
        adjusted,
        splitAware: !privateData,
        currency: privateData ? currency : "USD",
        usdPerUnit: privateData && currency !== "USD" ? fx : 1,
        columns: privateData ? columns : undefined,
      };
      const m = checked ?? (await loadMarket(source, rows));
      if (attempt !== revision.current) return;
      if (preview) {
        setChecked(m);
        setReview(
          m.symbols.length +
            (m.symbols.length === 1 ? " asset · " : " assets · ") +
            m.dates.length.toLocaleString() +
            " closes · " +
            m.dates[0] +
            " – " +
            m.dates.at(-1) +
            (m.normalized?.length
              ? " · Split adjustments applied to " + m.normalized.join(", ")
              : "") +
            (m.daily
              ? " · Calendar days. US holdings remain at their last close on closed dates."
              : ""),
        );
        return;
      }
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
      if (attempt === revision.current) E(String(e));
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
              target("");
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
          {csvTarget && (
            <p>
              {csvTarget} needs a private price history for these dates. Select
              the matching USD file or download a template.
            </p>
          )}
          <div className="row">
            <label>
              Price history
              <input
                type="file"
                accept=".csv"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setDaily([]);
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
                  (csvTarget || "example") + ".csv",
                  "Date,Symbol,Open,High,Low,Close,Volume\n2024-01-02,TEST,10,11,9,10,100\n2024-01-03,TEST,10,12,9,11,110\n2024-01-04,TEST,11,12,10,11,140".replaceAll(
                    "TEST",
                    csvTarget || "TEST",
                  ),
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
                <option value="Mixed">By symbol</option>
              </select>
            </label>
            <label>
              Currency
              <select
                value={currency}
                onChange={(e) => {
                  setCurrency(e.target.value);
                  setFX(e.target.value === "USD" ? 1 : 0);
                }}
              >
                {[
                  "USD",
                  "HKD",
                  "EUR",
                  "GBP",
                  "JPY",
                  "CAD",
                  "AUD",
                  "CNY",
                  "SGD",
                  "CHF",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {currency !== "USD" && (
              <label>
                USD per {currency} · constant conversion
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={fx || ""}
                  onChange={(e) => setFX(+e.target.value)}
                />
                <small>
                  One fixed rate for the whole replay. For varying exchange
                  rates, convert each observation to USD before import.
                </small>
              </label>
            )}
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
            session. Data before 1970 is excluded. Private files stay on this
            device. For ticker changes, repeat a stable SecurityID alongside the
            dated Symbol. Use separate IDs when a ticker is reused. Optional
            Sector, Membership and Exchange apply only to each supplied date.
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
              {calendar === "Mixed" && (
                <small>
                  Select daily assets. Others follow US trading sessions.
                </small>
              )}
              {Object.entries(rows).map(([n, a], i) => (
                <small key={n}>
                  {calendar === "Mixed" && (
                    <label>
                      <input
                        type="checkbox"
                        aria-label={"Daily · " + n}
                        checked={dailySymbols.includes(n)}
                        onChange={(e) =>
                          setDaily(
                            e.target.checked
                              ? [...dailySymbols, n]
                              : dailySymbols.filter((x) => x !== n),
                          )
                        }
                      />
                      Daily
                    </label>
                  )}
                  {n} · {a.length} prices · {a[0].date} – {a.at(-1)!.date}
                  {checks[i].gaps.length > 0 && (
                    <span className="error">
                      {" "}
                      · {checks[i].gaps.length} missing · first{" "}
                      {checks[i].gaps[0]}
                    </span>
                  )}
                </small>
              ))}
              <button
                className="action"
                disabled={!sharedFrom}
                onClick={() => {
                  A(sharedFrom);
                  B(sharedTo);
                }}
              >
                Use shared history
              </button>
              <small>
                {sharedFrom
                  ? "Longest uninterrupted overlap · " +
                    sharedFrom +
                    " – " +
                    sharedTo
                  : "No complete shared window of two or more sessions."}
              </small>
            </div>
          )}
          {issue && <p className="error">{issue}</p>}
        </>
      ) : (
        <>
          <div className="row">
            {[
              ["MSFT", "IBM"],
              ["AAPL", "MSFT"],
              ["VTSMX", "VBTLX"],
              ["BTC", "ETH"],
              ["GOLD"],
              ["GOLD", "SILVER"],
              ["GOLD", "WTI"],
            ].map((a) => (
              <button
                key={a.join()}
                className="action"
                onClick={() => {
                  S(a);
                  W(0);

                  A(
                    a.includes("MSFT") || a.includes("VBTLX")
                      ? "2025-01-02"
                      : a.length === 1 || a.includes("SILVER")
                        ? "1970-01-01"
                        : a.includes("WTI")
                          ? "1986-01-01"
                          : "2024-01-02",
                  );
                  B(
                    Object.hasOwn(archives, a[0])
                      ? stockCutoff
                      : a.includes("SILVER")
                        ? "2026-09-30"
                        : a.includes("GOLD")
                          ? "2026-11-30"
                          : "2024-12-31",
                  );
                }}
              >
                {a.join(" + ")}
              </button>
            ))}
          </div>
          {names.some((n) => commodities.includes(n)) && (
            <p>
              Monthly average USD prices · Gold and silver per troy ounce, WTI
              per barrel. Hypothetical benchmark units. Source ·{" "}
              <a href="https://github.com/datasets/gold-prices">DataHub gold</a>{" "}
              /{" "}
              <a href="https://github.com/datasets/oil-prices">
                US EIA via DataHub
              </a>{" "}
              /{" "}
              <a href="https://doi.org/10.5281/zenodo.23738959">
                AlyawmGold silver, converted to month-end · CC BY 4.0
              </a>
              .
            </p>
          )}
          <Universe
            onWindows={setWindows}
            selected={syms}
            choose={(items) => {
              if (
                items.some((k) => Object.hasOwn(archives, k)) &&
                to > stockCutoff
              ) {
                B(stockCutoff);
                if (from >= stockCutoff) A("2025-01-02");
              }
              S(items);
              W(0);
              E("");
            }}
            range={(lo, hi) => {
              A(lo);
              B(hi);
            }}
            importSymbol={(k) => {
              P(true);
              T("");
              W(0);
              E("");
              target(k);
            }}
          />
          <small>
            US prices stop on 31 December 2025. No live feed. Personal replays
            account for recorded splits and exclude dividends. Some years load
            from a fixed copy of the source archive on GitHub.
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
      <YearRing
        windows={privateData ? intersect(ranges) : windows}
        limit={limit}
        from={from}
        to={to}
        change={(x, y) => {
          A(x);
          B(y);
        }}
      />
      <div className="row">
        {[from, to].map((d, i) => (
          <label key={i}>
            {i ? "Through" : "From"}
            <input
              type="date"
              min="1970-01-01"
              max={limit}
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
      <button
        className="action"
        disabled={!names.length || busy}
        onClick={() => launch(true)}
      >
        Verify selected dates
      </button>
      {review && <p role="status">{review}</p>}
      {checked && <PricePreview key={checked.version} m={checked} />}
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
        onClick={() => launch()}
      >
        {busy ? "Checking sessions…" : "Start personal replay"}
      </button>
    </Panel>
  );
}
