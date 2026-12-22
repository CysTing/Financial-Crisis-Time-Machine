import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { gsap } from "gsap";
import { Play, Pause, GitFork, ChevronRight } from "lucide-react";
import { Audio, Brand, Dial, DateFace } from "./Dial.tsx";
import Atmosphere from "./Atmosphere.tsx";
import { blend, tone } from "./sound.ts";
import { Panel, Personal, Library } from "./Setup.tsx";
import { Readout } from "./Readout.tsx";
import { Comparison } from "./ComparisonPanel.tsx";
import { advanceBy, comparisonIndex, replayCopy } from "./comparison.ts";
import { Editor } from "./Edit.tsx";
import { Plot, Arc, colors } from "./Charts.tsx";
import { saveAs, storeRun } from "./data.ts";
import {
  modes,
  edit,
  total,
  clamp,
  dateText,
  pct,
  money,
  score,
  type Run,
  type Market,
  type Result,
} from "./model.ts";
import "./app.css";
import "./terminal.css";
import "./gateway.css";
const Lab = lazy(() => import("./Lab.tsx"));
type Session = { r: Run; m: Market };
type State = Session & { results: Result[]; benchmark: Result };
let saveQueue = Promise.resolve();
function App() {
  const [session, setSession] = useState<Session>(),
    [current, C] = useState<State>(),
    [modal, M] = useState(""),
    [error, E] = useState(""),
    [intro, I] = useState(false);
  const worker = useRef<Worker | null>(null),
    loaded = useRef<Market | null>(null),
    seq = useRef(0);
  function home() {
    seq.current++;
    setSession(undefined);
    C(undefined);
    E("");
    M("");
    I(false);
  }
  function start(r: Run, m: Market) {
    M("");
    I(
      modal !== "Saved runs" &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    setSession({ r, m });
  }
  useEffect(() => {
    if (!session) return;
    const { r, m } = session;
    const id = ++seq.current;
    const w = (worker.current ??= new Worker(
      new URL("./worker.ts", import.meta.url),
      { type: "module" },
    ));
    w.onerror = () => E("Replay worker failed. Reopen the simulator.");
    w.onmessage = ({ data }) => {
      if (data.id !== seq.current) return;
      if (data.error) {
        E(data.error);
        return;
      }
      const run = { ...r, clock: data.end };
      if (r.finished === "Completed" && r.score != null) {
        const calculated = score(
          data.results[0].points,
          data.benchmark.points,
        ).score;
        if (Math.abs(calculated - r.score) > 1e-7) {
          E("Saved score does not match the replay.");
          setSession(undefined);
          return;
        }
      }
      C({ m, r: run, results: data.results, benchmark: data.benchmark });
      saveQueue = saveQueue
        .then(() => storeRun(run, m))
        .catch(() => {
          if (id === seq.current)
            E(
              "Autosave unavailable. Open Report and download a portable save.",
            );
        });
    };
    w.postMessage({ id, r, m: loaded.current === m ? undefined : m });
    loaded.current = m;
  }, [session]);
  return (
    <>
      {current && <Audio />}
      {current ? (
        <Terminal
          key={current.r.id}
          {...current}
          home={home}
          intro={intro}
          skip={() => I(false)}
          update={(r) => setSession({ r, m: current.m })}
        />
      ) : (
        <Dial open={M} start={start} />
      )}
      {modal === "Saved runs" && <Library start={start} close={() => M("")} />}
      {modal === "Personal simulator" && (
        <Personal start={start} close={() => M("")} />
      )}
      {error && (
        <div className="alert" role="alert">
          <span>{error}</span>
          {current && error.startsWith("Autosave") && (
            <button
              onClick={() =>
                saveAs("time-machine.json", JSON.stringify(current.r))
              }
            >
              Download save
            </button>
          )}
          <button aria-label="Dismiss" onClick={() => E("")}>
            ×
          </button>
        </div>
      )}
    </>
  );
}
function Terminal({
  m,
  r,
  results,
  benchmark,
  home,
  intro,
  skip,
  update,
}: State & {
  home: () => void;
  intro: boolean;
  skip: () => void;
  update: (r: Run) => void;
}) {
  const [modal, M] = useState(""),
    [tab, T] = useState("Allocation"),
    [mode, K] = useState(0),
    [playing, P] = useState(false),
    [speed, V] = useState(1),
    [range, Z] = useState<[number, number]>([
      Math.max(0, r.clock - (m.monthly ? 12 : 29)),
      r.clock,
    ]),
    [selected, A] = useState(r.clock),
    at = Math.min(selected, r.clock),
    [duration, U] = useState(m.monthly ? "1Y" : "1M"),
    [folded, fold] = useState(false),
    [paused, Q] = useState(false);
  const host = useRef<HTMLElement>(null),
    tl = useRef<gsap.core.Timeline | null>(null);
  const b = r.branches[r.active],
    path = results[r.active],
    p = path.points[Math.min(at, r.clock)] || path.points.at(-1)!,
    last = path.points.at(-1)!,
    clock = r.clock,
    end = m.dates.length - 1;
  const hard = r.mode === "Hardcore",
    locked = !!r.finished,
    done = clock === end,
    alt = comparisonIndex(r),
    other = results[alt]?.points[Math.min(at, clock)];
  const base = other || benchmark.points[Math.min(at, clock)],
    gap = p.value - base.value,
    summary = score(
      path.points,
      benchmark.points,
      m.monthly ? 12 : m.daily ? 365 : 252,
    );
  const trades = path.fills.filter((f) => f.date <= m.dates[at]),
    trade = trades.at(-1);
  const view = {
    r,
    m,
    results,
    range: [Math.min(range[0], clock), Math.min(range[1], clock)] as [
      number,
      number,
    ],
    at: Math.min(at, clock),
    select: (i: number) => {
      P(false);
      const next = clamp(i, 0, clock);
      A(next);
      if (next < range[0] || next > range[1]) {
        const width = range[1] - range[0];
        const lo = clamp(
          next - Math.floor(width / 2),
          0,
          Math.max(0, clock - width),
        );
        Z([lo, Math.min(clock, lo + width)]);
      }
      tone();
    },
    zoom: (z: [number, number]) => {
      P(false);
      A(clamp(at, z[0], z[1]));
      U("");
      Z(z);
    },
  };
  const wait = results.findIndex((s) => s.points.at(-1)?.manual);
  const step = (amount = 1) => {
    if (done || locked || wait !== -1) {
      P(false);
      return;
    }
    const n = Math.min(end, clock + amount);
    A(n);
    Z(([lo, hi]) => [
      Math.max(0, n - Math.max(m.monthly ? 12 : 29, hi - lo)),
      n,
    ]);
    update({ ...r, clock: n });
  };
  function open(v: string, tab = "Allocation") {
    P(false);
    T(tab);
    M(v);
    tone();
  }
  function finish() {
    const abandoned = !done;
    if (
      abandoned &&
      !confirm("Abandon this attempt without a score and unlock Sandbox?")
    )
      return;
    update({
      ...r,
      finished: abandoned ? "Abandoned" : "Completed",
      score: abandoned ? undefined : summary.score,
    });
    M("Report");
  }
  useEffect(() => {
    if (!intro) return;
    const ctx = gsap.context(() => {
      const timeline = (tl.current = gsap.timeline({ onComplete: skip }));
      const panels = [".chartPanel", ".inspector", ".playback"];
      gsap.set([...panels, ".bar"], { opacity: 0 });
      panels.forEach((name, i) => {
        const el = host.current!.querySelector(name) as HTMLElement;
        const rect = el.getBoundingClientRect();
        const offset = {
          x: window.innerWidth / 2 - rect.left - rect.width / 2,
          y: window.innerHeight / 2 - rect.top - rect.height / 2,
          scale: i === 1 ? 1.08 : i === 2 ? 0.94 : 0.96,
        };
        const t = [0, 2.7, 5.25][i];
        timeline.call(
          () => {
            tone("lock");
            blend(i === 2 ? 0.6 : 0.24, 0.54, i === 1 ? 0.7 : 0.16);
          },
          [],
          t,
        );
        timeline.fromTo(
          name,
          { ...offset, opacity: 0, scale: 0.7, filter: "blur(12px)" },
          {
            ...offset,
            opacity: 1,
            filter: "blur(0px)",
            duration: 0.72,
            ease: "power3.out",
          },
          t,
        );
        if (i !== 2)
          timeline.to(
            name,
            {
              opacity: 0,
              scale: offset.scale * 1.13,
              filter: "blur(7px)",
              duration: 0.4,
            },
            t + 2.1,
          );
        timeline.to(
          name,
          {
            opacity: 1,
            x: 0,
            y: 0,
            scale: 1,
            filter: "none",
            duration: 1.35,
            ease: "power3.inOut",
          },
          7.65,
        );
      });
      timeline.to(".bar", { opacity: 1, duration: 0.62 }, 8.48);
    }, host);
    return () => {
      ctx.revert();
      tl.current = null;
    };
  }, [intro]);
  useEffect(() => {
    if (!intro) {
      blend(0.07, Math.min(0.52, -last.draw * 2), 0.025);
      if (last.draw < -0.15) tone("storm");
    }
  }, [intro, Math.floor(last.draw * 10)]);
  useEffect(() => {
    if (trade?.date === m.dates[clock] && !intro) tone("fill");
  }, [clock, trade?.date]);
  useEffect(() => {
    if (done || locked || wait !== -1) {
      P(false);
      return;
    }
    if (!playing || intro || modal) return;
    const id = setTimeout(
      () => step(speed > 4 ? 5 : 1),
      Math.max(95, 730 / speed),
    );
    return () => clearTimeout(id);
  }, [playing, speed, r, intro, modal]);
  useEffect(() => {
    if (selected > clock) A(clock);
    if (range[1] > clock) Z([Math.max(0, clock - 29), clock]);
  }, [clock]);
  const editor = modal === "Fork here" || modal === "Manage";
  const close = () => M("");
  function go(v: Run) {
    tone("queue");
    A(v.clock);
    update(v);
  }
  function showRange(s: string) {
    U(s);
    Z([
      s === "YTD"
        ? m.dates.findIndex((x) => x.slice(0, 4) === m.dates[clock].slice(0, 4))
        : s === "All"
          ? 0
          : Math.max(
              0,
              clock -
                ({
                  "1M": 29,
                  "3M": 65,
                  "6M": 130,
                  "1Y": 12,
                  "5Y": 60,
                  "10Y": 120,
                }[s] || 0),
            ),
      clock,
    ]);
  }
  return (
    <main ref={host} className={"terminal " + (intro ? "entering" : "")}>
      <Atmosphere cursor={0.82} water={0.11} />
      <header inert={intro} className="bar">
        <Brand onClick={home} />
        <nav className="nav">
          {["Replay", "Lab", "Report"].map((v, i) => (
            <button
              key={v}
              aria-label={v}
              aria-pressed={i === 0 ? mode === 0 : i === 1 && mode > 0}
              onClick={() =>
                i ? open(i === 1 ? "Analysis lab" : "Report") : K(0)
              }
            >
              {v}
            </button>
          ))}
        </nav>
        <div className="source">
          <b>{r.mode}</b>
          <span> /　{m.label}</span>
        </div>
      </header>
      <div inert={intro} className="desk">
        <section className="chartPanel">
          <div className="chartHead">
            <button
              className="sectionTitle"
              onClick={() => open("Analysis lab")}
            >
              {mode ? modes[mode] : "Portfolio value"} ﹀
            </button>
            {mode === 0 && (
              <button
                className="inspectValues"
                aria-label="Read comparison values"
                onClick={() => open("Close details")}
              >
                Values
              </button>
            )}
            <div className="ranges">
              {(m.monthly
                ? ["1Y", "5Y", "10Y", "All"]
                : ["1M", "3M", "6M", "YTD", "All"]
              ).map((s) => (
                <button
                  key={s}
                  aria-pressed={duration === s}
                  onClick={() => showRange(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          {mode === 0 ? (
            <Plot {...view} />
          ) : (
            <Suspense fallback={<p>Loading charts…</p>}>
              <Lab key={mode} mode={mode} {...view} />
            </Suspense>
          )}
        </section>
        <aside className={"inspector" + (folded ? " folded" : "")}>
          <button
            className="sheetHandle"
            aria-expanded={!folded}
            onClick={() => {
              P(false);
              fold(!folded);
            }}
          >
            {folded ? "Show" : "Hide"} trade inspector · {dateText(m.dates[at])}
          </button>
          <DateFace
            day={m.dates[Math.min(at, clock)]}
            click={() => open("Inspect date")}
          />
          <button
            className="gap"
            title="Compare holdings, trades and costs"
            onClick={() => open("Decision attribution")}
          >
            <strong>
              {gap > 0.005 ? "+" : ""}
              {money(gap)}
            </strong>
            <span className="cap">
              {Math.abs(gap) < 0.005
                ? "Paths aligned"
                : gap > 0
                  ? b.name + " ahead"
                  : (other ? r.branches[alt].name : m.symbols[0]) + " ahead"}
            </span>
          </button>
          {r.branches.length > 2 && (
            <label className="against">
              Compare with{" "}
              <select
                aria-label="Compare with"
                value={alt}
                onChange={(e) => {
                  P(false);
                  update({ ...r, against: +e.target.value });
                }}
              >
                {r.branches.map(
                  (v, i) =>
                    i !== r.active && (
                      <option value={i} key={i}>
                        {String.fromCharCode(i + 65)} · {v.name}
                      </option>
                    ),
                )}
              </select>
            </label>
          )}
          <div className="branches">
            {r.branches.map((k, j) => (
              <button
                key={j}
                onClick={() => {
                  P(false);
                  update({
                    ...r,
                    active: j,
                    against: j === alt ? r.active : r.against,
                  });
                  tone();
                }}
                aria-pressed={j === r.active}
              >
                <span style={{ color: colors[j] }}>
                  {String.fromCharCode(65 + j)}　{k.name}
                </span>
                <b>
                  {money(
                    (results[j].points[at] || results[j].points.at(-1)!).value,
                  )}
                </b>
              </button>
            ))}
            {!other && (
              <div>
                <span>Ref · {m.symbols[0]}</span>
                <span>{money(base.value)}</span>
              </div>
            )}
          </div>
          <button
            className="tradeInfo"
            onClick={() => open("Decision attribution")}
          >
            <span className="cap">Trade / decision</span>
            <span>{trade?.reason || p.plan.strategy}</span>
            <span>
              {trade
                ? "Decision · " + dateText(trade.signal)
                : "Pending first trade"}
            </span>
            <span>
              {trade && p.cash >= p.value - 0.001
                ? "Sold to cash · " + dateText(trade.date)
                : trade
                  ? trade.asset +
                    " " +
                    (trade.amount > 0 ? "bought" : "sold") +
                    " · " +
                    dateText(trade.date)
                  : "No fills yet"}
            </span>
            {p.pending && <small className="gold">Queued · {p.pending}</small>}
            {p.notice && <small>{p.notice}</small>}
            {p.owed > 0 && (
              <small className="gold">Unpaid · {money(p.owed)}</small>
            )}
          </button>
          <div className="ticket">
            {wait !== -1 ? (
              <button
                className="fork"
                onClick={() => {
                  update({
                    ...r,
                    active: wait,
                    against: wait === alt ? r.active : r.against,
                  });
                  A(clock);
                  open("Manage", "Fund withdrawal");
                }}
              >
                Fund withdrawal
              </button>
            ) : hard ? (
              <button
                className="fork"
                onClick={() =>
                  locked ? open("Report") : done ? finish() : open("Manage")
                }
                disabled={at !== clock && !locked}
              >
                {locked ? "Open result" : done ? "Finish run" : "Make decision"}
              </button>
            ) : (
              <button
                className="fork"
                onClick={() => open("Fork here")}
                disabled={at === end || r.branches.length >= 12}
              >
                <GitFork size={20} /> Fork here
              </button>
            )}
            <div className="row spread">
              {!hard && (
                <button
                  disabled={at !== clock || done}
                  onClick={() => open("Manage")}
                >
                  Trade / strategy
                </button>
              )}
              {r.mode === "Personal" && (
                <button
                  disabled={at !== clock}
                  onClick={() => open("Manage", "Cash flows")}
                >
                  Cash flows
                </button>
              )}
              {hard && !locked && (
                <button onClick={finish}>
                  {done ? "Save score" : "End attempt"}
                </button>
              )}
              <button onClick={() => open("Report")}>Journal</button>
            </div>
          </div>
        </aside>
      </div>
      <section inert={intro} className="playback">
        <Arc {...view} />
        <div className="playControls">
          <button
            className="play"
            aria-label={playing ? "Pause market" : "Play market"}
            disabled={locked || done || wait !== -1}
            onClick={() => P(!playing)}
          >
            {playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <select
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => V(+e.target.value)}
          >
            {[1, 2, 4, 10, 30].map((k) => (
              <option key={k} value={k}>
                {k}×
              </option>
            ))}
          </select>
        </div>
        <button
          className="next"
          disabled={wait !== -1}
          onClick={() => {
            P(false);
            if (at !== clock) {
              A(clock);
              return;
            }
            if (done || locked) {
              if (hard && !locked) finish();
              else open("Report");
            } else {
              tone();
              step();
            }
          }}
        >
          {at !== clock
            ? "Latest"
            : done || locked
              ? "Results"
              : m.monthly
                ? "Next mo."
                : "Next day"}{" "}
          <Play fill="currentColor" size={18} />
        </button>
        <div className="bottom">
          <button onClick={() => open("Inspect date")}>
            Inspect · {dateText(m.dates[Math.min(at, clock)])}
          </button>
          <span>
            {m.label}　/　{r.bps} bps
          </span>
          <span>
            {locked ? r.finished : "Clock · " + dateText(m.dates[clock])}
          </span>
        </div>
      </section>
      {intro && (
        <div className="skip">
          <button
            onClick={() => {
              Q(!paused);
              paused ? tl.current?.resume() : tl.current?.pause();
            }}
          >
            {paused ? "Resume" : "Pause"}
          </button>
          <button onClick={skip}>Skip entrance　›</button>
        </div>
      )}
      {editor && (
        <Editor
          m={m}
          r={r}
          p={p}
          at={at}
          close={close}
          fork={modal === "Fork here"}
          update={go}
          initial={tab}
        />
      )}
      {modal === "Close details" && (
        <Readout {...view} title={modal} close={close} />
      )}
      {modal && modal !== "Close details" && !editor && (
        <Panel title={modal} close={close}>
          {modal === "Analysis lab" &&
            modes.map((v, i) => (
              <button
                className="option"
                key={v}
                onClick={() => {
                  K(i);
                  tone();
                  close();
                }}
              >
                0{i + 1}　{v}
                <ChevronRight size={18} />
              </button>
            ))}
          {modal === "Inspect date" && (
            <>
              <label>
                Revealed through {dateText(m.dates[clock])}
                <input
                  type="date"
                  value={m.dates[at]}
                  min={m.dates[0]}
                  max={m.dates[clock]}
                  onChange={(e) => {
                    const n = m.dates.findIndex((d) => d >= e.target.value);
                    if (n >= 0 && n <= clock) A(n);
                  }}
                />
              </label>
              <input
                type="range"
                aria-label="Inspect session"
                min={0}
                max={clock}
                value={at}
                onChange={(e) => A(+e.target.value)}
              />
              <p>
                Inspecting {dateText(m.dates[at])}. The market clock stays
                fixed.
              </p>
              <button
                className="primary"
                onClick={() => {
                  Z([Math.max(0, at - 20), Math.min(clock, at + 10)]);
                  close();
                }}
              >
                View selection
              </button>
              {!hard && !locked && at < clock && (
                <>
                  <button
                    className="action"
                    onClick={() => {
                      update(replayCopy(r, at));
                      close();
                    }}
                  >
                    Rewind into a new run
                  </button>
                  <small>
                    Copies {b.name} through this date into a separate save. The
                    original timelines stay intact.
                  </small>
                </>
              )}
              {!done && !locked && wait === -1 && (
                <>
                  <h3>Advance from {dateText(m.dates[clock])}</h3>
                  <div className="row">
                    {(["week", "month", "year"] as const).map(
                      (unit) =>
                        (!m.monthly || unit !== "week") && (
                          <button
                            className="action"
                            key={unit}
                            onClick={() => {
                              step(advanceBy(m.dates, clock, unit) - clock);
                              close();
                            }}
                          >
                            + 1 {unit}
                          </button>
                        ),
                    )}
                  </div>
                  <small>
                    All paths process intervening closes and stop for a manual
                    withdrawal. The diamond marks a fork. The dot marks the
                    latest close.
                  </small>
                </>
              )}
            </>
          )}
          {modal === "Decision attribution" && (
            <>
              <h3>
                {b.name} vs {other ? r.branches[alt].name : m.symbols[0]} ·{" "}
                {dateText(m.dates[at])}
              </h3>
              <Comparison
                m={m}
                path={path}
                base={results[alt] ?? benchmark}
                at={at}
                left={b.name}
                right={other ? r.branches[alt].name : m.symbols[0]}
                jump={(i) => {
                  A(i);
                  Z([Math.max(0, i - 15), Math.min(clock, i + 10)]);
                  K(0);
                  close();
                }}
              />
              <p>
                {p.plan.strategy} ·{" "}
                {p.plan.frequency === "None"
                  ? "No scheduled rebalance"
                  : p.plan.frequency}
                　{p.pending && "Pending " + p.pending}
              </p>
              {trade && (
                <p>
                  Last fill · {trade.reason} · Signalled {trade.signal} ·
                  Executed {trade.date}
                </p>
              )}
              {(p.pending || p.owed > 0) && at === clock && !locked && (
                <button
                  className="action"
                  onClick={() => {
                    go(edit(r, { at, cancel: true }));
                    close();
                  }}
                >
                  Cancel pending instruction
                </button>
              )}
            </>
          )}
          {modal === "Report" && (
            <>
              <h3>
                {b.name} · {dateText(m.dates[clock])} · {m.label}
              </h3>
              <p>
                Value {money(last.value, 2)}　 P&L {money(last.profit, 2)}　
                Costs {money(last.fees, 2)}
                <br />
                Return {pct(summary.ret)}　 Drawdown {pct(summary.dd)}　 Sharpe{" "}
                {isFinite(summary.sharpe) ? summary.sharpe.toFixed(2) : "—"}
              </p>
              <details>
                <summary>Cash and return breakdown</summary>
                <div className="balanceList">
                  {(
                    [
                      ["Initial funding", r.capital],
                      ["Deposits", last.deposits],
                      ["Withdrawals paid", -last.withdrawals],
                      ["Net contributions", last.net],
                      ["Invested", total(last.held)],
                      ["Available cash", last.cash],
                      ["Unpaid requests", last.owed],
                      ["Savings interest", last.interest],
                      ["Distributions", last.distributions],
                      ["Realized gain", last.realized],
                      ["Open gain", last.open],
                      ["Fees paid", last.fees],
                      [
                        "Versus benchmark",
                        last.value - benchmark.points[clock].value,
                      ],
                    ] as [string, number][]
                  ).map(([label, value]) => (
                    <div key={label}>
                      <span>{label}</span>
                      <b>{money(value, 2)}</b>
                    </div>
                  ))}
                </div>
                <small>
                  Gains already include fees. The benchmark starts with initial
                  capital and has no scheduled cash flows. Compare compounded
                  returns when cash flows differ.
                </small>
              </details>
              <p>
                Benchmark · {m.symbols[0]} buy and hold　/　Rate {r.rate}% on
                idle cash　/　{r.bps} bps per side
              </p>
              {hard && (
                <>
                  <h3>
                    {r.finished || "In progress"}{" "}
                    {r.score != null
                      ? " · " + r.score.toFixed(1) + " / 100"
                      : ""}
                  </h3>
                  <p>
                    35% preservation · 35% drawdown · 15% Sharpe · 15% relative
                    performance. Personal simulation score only.
                  </p>
                  <div className="scoreDetails">
                    {[
                      "Preservation",
                      "Drawdown",
                      "Sharpe",
                      "Relative return",
                    ].map((s, i) => (
                      <div key={s}>
                        <span>{s}</span>
                        <meter min={0} max={1} value={summary.factors[i]} />
                        <b>
                          {(summary.factors[i] * (i < 2 ? 35 : 15)).toFixed(1)}{" "}
                          / {i < 2 ? 35 : 15}
                        </b>
                      </div>
                    ))}
                  </div>
                  {locked ? (
                    <button
                      className="primary"
                      onClick={() => {
                        update({
                          ...r,
                          id: crypto.randomUUID(),
                          mode: "Sandbox",
                          finished: undefined,
                          score: undefined,
                        });
                        close();
                      }}
                    >
                      Open Sandbox copy
                    </button>
                  ) : (
                    <button className="action" onClick={finish}>
                      {done
                        ? "Complete and score"
                        : "Abandon and unlock Sandbox"}
                    </button>
                  )}
                </>
              )}
              <div className="row">
                <button
                  className="primary"
                  onClick={() =>
                    saveAs(
                      "time-machine-" + m.dates[clock] + ".json",
                      JSON.stringify(r),
                    )
                  }
                >
                  Download save
                </button>
                <button
                  className="action"
                  onClick={() =>
                    saveAs(
                      "journal.csv",
                      [
                        "Signal,Date,Symbol,Notional,Fee",
                        ...path.fills.map((f) =>
                          [f.signal, f.date, f.asset, f.amount, f.fee].join(
                            ",",
                          ),
                        ),
                      ].join("\n"),
                    )
                  }
                >
                  Trade CSV
                </button>
                <button
                  className="action"
                  onClick={() =>
                    saveAs(
                      "performance-" + m.dates[clock] + ".csv",
                      [
                        "Date,Value,Cash,NetDeposits,Profit,Realized,Open,Fees,Interest,Distributions,PerformanceReturn,Drawdown,Flow,Unpaid,DepositsToDate,WithdrawalsToDate",
                        ...path.points.map((v, i) =>
                          [
                            m.dates[i],
                            v.value,
                            v.cash,
                            v.net,
                            v.profit,
                            v.realized,
                            v.open,
                            v.fees,
                            v.interest,
                            v.distributions,
                            v.performance - 1,
                            v.draw,
                            v.flow,
                            v.owed,
                            v.deposits,
                            v.withdrawals,
                          ].join(","),
                        ),
                      ].join("\n"),
                    )
                  }
                >
                  Performance CSV
                </button>
                <button className="action" onClick={home}>
                  Return to dial
                </button>
              </div>
              <small>
                Local autosave · Imports require the original CSV on another
                device. Educational simulation.{" "}
                {m.income && (
                  <>
                    Cash distributions {money(last.distributions, 2)} · VTSMX
                    total US stocks / VBTLX total US bonds. Reported
                    distributions credited as cash on the archive date to
                    pre-close holders. Trades are simulated.{" "}
                    <a
                      href="https://github.com/securities-js/market-data"
                      target="_blank"
                      rel="noreferrer"
                    >
                      securities-js
                    </a>{" "}
                    ·{" "}
                    <a href="https://creativecommons.org/licenses/by/4.0/">
                      CC BY 4.0
                    </a>{" "}
                    · {m.version}
                  </>
                )}
                {!!m.normalized?.length && (
                  <>
                    Split-normalized to starting units ·{" "}
                    {m.normalized.join(", ")}.{" "}
                  </>
                )}
                {r.source?.currency && r.source.currency !== "USD" && (
                  <>
                    Fixed FX · 1 {r.source.currency} = {r.source.usdPerUnit}{" "}
                    USD.{" "}
                  </>
                )}
                {m.monthly &&
                  "Monthly averages from DataHub, US EIA and AlyawmGold. Hypothetical benchmark units."}{" "}
                {m.label.includes("Archive") &&
                  "USD price history via securities-js (CC BY 4.0) and Coin Metrics (CC BY-NC 4.0). No dividends added."}
              </small>
              <h3>Decisions · {b.changes.length}</h3>
              {[...b.changes]
                .reverse()
                .slice(0, 100)
                .map((a, i) => (
                  <div key={i}>
                    <b>{dateText(m.dates[a.at])}</b>　
                    {a.plan?.strategy ||
                      (a.trade
                        ? (a.trade.amount > 0 ? "Buy " : "Sell ") +
                          m.symbols[a.trade.asset] +
                          " " +
                          money(Math.abs(a.trade.amount))
                        : a.flows
                          ? "Cash flow schedule"
                          : a.cover
                            ? "Fund withdrawal"
                            : a.cancel
                              ? "Cancellation"
                              : "Target allocation")}{" "}
                    {a.note && <small>{a.note}</small>}
                    {a.plan?.rule && <p>{a.plan.rule}</p>}
                  </div>
                ))}
              <h3>Journal / {path.fills.length} fills</h3>
              {[...path.fills]
                .reverse()
                .slice(0, 150)
                .map((f, i) => (
                  <div key={i}>
                    <div className="row spread">
                      <span>
                        {f.signal} → {f.date}　{f.asset}
                      </span>
                      <b>{money(f.amount, 2)}</b>
                    </div>
                    <small>
                      {f.reason} · Fee {money(f.fee, 2)}
                    </small>
                  </div>
                ))}
            </>
          )}
        </Panel>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
