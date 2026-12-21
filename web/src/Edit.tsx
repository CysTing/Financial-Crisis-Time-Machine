import { useState } from "react";
import {
  basePlan,
  strategies,
  edit,
  money,
  total,
  weights,
  type Market,
  type Run,
  type Point,
  type Change,
  type Flow,
  type Policy,
} from "./model.ts";
import {
  formula,
  parseRule,
  testRule,
  scheduled,
  ops,
  type Condition,
} from "./rules.ts";
import { Panel } from "./Setup.tsx";
type Props = {
  m: Market;
  r: Run;
  p: Point;
  at: number;
  close: () => void;
  update: (r: Run) => void;
  fork: boolean;
  initial: string;
};
export function Editor({ m, r, p, at, close, update, fork, initial }: Props) {
  const [tab, T] = useState(initial),
    [name, N] = useState(""),
    [err, E] = useState(""),
    [amount, A] = useState(1000),
    [buy, B] = useState(1),
    [asset, J] = useState(0),
    [note, annotate] = useState("");
  const [w, W] = useState(
    p.held.map((x) => +((x / (p.value || 1)) * 100).toFixed(2)),
  );
  const [strategy, S] = useState("Buy and Hold"),
    [frequency, F] = useState("None"),
    [n, L] = useState(50);
  const [cadence, setCadence] = useState(
      p.plan.rule ? p.plan.frequency : "Daily",
    ),
    [reverse, setReverse] = useState(p.plan.otherwise ?? ""),
    [saved, Saved] = useState("");
  const [formulaMode, G] = useState(false),
    [expr, X] = useState(
      p.plan.rule ||
        formula([
          { symbol: m.symbols[0], op: "crossesBelow", n: 50, join: "&&" },
        ]),
    );
  const [flows, H] = useState(p.flows),
    [policy, P] = useState<Policy>("Proportional"),
    [order, Y] = useState(() => m.symbols.map((_, i) => i));
  const [date, D] = useState(m.dates[at]),
    [until, U] = useState(m.dates.at(-1)!),
    [repeat, Q] = useState<Flow["repeat"]>("Once");
  let conditions: Condition[] = [],
    issue = "";
  try {
    conditions = parseRule(expr, m.symbols);
  } catch (e) {
    issue = String(e);
  }
  let reverseIssue = "";
  if (reverse)
    try {
      parseRule(reverse, m.symbols);
    } catch (e) {
      reverseIssue = String(e);
    }
  const trigger = !issue && testRule(conditions, m, at);
  const fallback =
    reverse && !reverseIssue && testRule(parseRule(reverse, m.symbols), m, at);
  const outcome =
    p.owed > 0
      ? "Withdrawal takes priority. No order will queue."
      : !scheduled(m, at, cadence)
        ? "Outside the scheduled check. No order will queue."
        : trigger && trigger.hit
          ? fallback && fallback.hit
            ? "Both match. Primary target wins."
            : "Primary target queues for the next eligible close."
          : fallback && fallback.hit
            ? "Return to the starting allocation at the next eligible close."
            : "Hold current positions.";
  const presetKey = "ftm:preset:" + m.symbols.join("|");
  function preset(save: boolean) {
    try {
      if (save) {
        if (
          issue ||
          reverseIssue ||
          total(w) > 100.0000001 ||
          w.some((x) => x < 0)
        )
          throw Error("Check your formula and weights.");
        localStorage.setItem(
          presetKey,
          JSON.stringify({ expr, reverse, w, cadence }),
        );
        Saved("Saved locally for these assets.");
      } else {
        const data = JSON.parse(localStorage.getItem(presetKey) || "null");
        if (
          !data ||
          !Array.isArray(data.w) ||
          data.w.length !== w.length ||
          !data.w.every(Number.isFinite) ||
          !["Daily", "Monthly", "Quarterly", "Yearly"].includes(data.cadence)
        )
          throw Error("No compatible preset for these assets.");
        parseRule(data.expr, m.symbols);
        if (data.reverse) parseRule(data.reverse, m.symbols);
        X(data.expr);
        W(data.w);
        setReverse(data.reverse || "");
        setCadence(data.cadence);
        Saved("Preset loaded. Confirm to apply it.");
      }
    } catch (e) {
      Saved(String(e));
    }
  }
  function modify(i: number, change: Partial<Condition>) {
    X(formula(conditions.map((c, k) => (k === i ? { ...c, ...change } : c))));
  }
  const funding = tab === "Fund withdrawal";
  const shortfall = Math.max(0, (funding ? p.owed : amount) - p.cash);
  const sales = shortfall / (1 - r.bps / 10000);
  const enough = sales <= total(p.held) + 1e-6;
  let toSell = sales;
  const preview = order.map((j) => {
    const value =
      !funding && policy === "Proportional"
        ? (p.held[j] * sales) / (total(p.held) || 1)
        : Math.min(p.held[j], Math.max(0, toSell));
    toSell -= value;
    return { j, value };
  });
  function submit() {
    try {
      const a: Change = { at };
      let title = name;
      if (tab === "Trade") {
        if (
          !(amount > 0) ||
          (buy === 1 && amount * (1 + r.bps / 10000) > p.cash + 1e-7) ||
          (buy === -1 && amount > p.held[asset] + 1e-7)
        )
          throw Error("Check amount, available cash, holdings and fees.");
        a.trade = { asset, amount: buy * amount };
      } else if (tab === "Cash flows") {
        a.flows = flows;
        a.afterClose = true;
      } else if (tab === "Fund withdrawal") a.cover = order;
      else {
        const plan = {
          strategy,
          frequency,
          weights: w.map((v) => v / 100),
          lookback: n,
        };
        if (
          tab === "Allocation" ||
          tab === "Rule" ||
          ["Buy and Hold", "User-Defined Allocation"].includes(strategy)
        ) {
          if (total(w) > 100.0000001 || w.some((v) => v < 0))
            throw Error("Use positive allocations totalling at most 100%.");
        }
        if (tab === "Allocation") {
          a.plan = { ...plan, strategy: "Buy and Hold", frequency: "None" };
          if (!title && fork) title = total(w) === 0 ? "Cash" : "Custom";
        } else if (tab === "Rule") {
          if (issue || reverseIssue) throw Error(issue || reverseIssue);
          a.plan = {
            ...plan,
            rule: expr,
            strategy: "Custom rule",
            frequency: cadence,
            otherwise: reverse || undefined,
          };
        } else {
          if (n < 2 || n > 999 || !Number.isInteger(n))
            throw Error("Lookback must be 2–999 sessions.");
          a.plan = plan;
        }
      }
      if (note.trim()) a.note = note.trim();
      update(edit(r, a, fork, title));
      close();
    } catch (e) {
      E(String(e));
    }
  }
  const buttons = [
    "Allocation",
    "Trade",
    "Strategy",
    "Rule",
    ...(r.mode === "Personal" ? ["Cash flows"] : []),
  ];
  const amountField = (
    <div className="row">
      <label>
        Direction
        <select value={buy} onChange={(e) => B(+e.target.value)}>
          <option value="1">{tab === "Trade" ? "Buy" : "Deposit"}</option>
          <option value="-1">{tab === "Trade" ? "Sell" : "Withdraw"}</option>
        </select>
      </label>
      <label>
        Amount · USD
        <input
          type="number"
          value={amount || ""}
          onChange={(e) => A(+e.target.value)}
        />
      </label>
    </div>
  );
  const symbolOptions = m.symbols.map((s, i) => (
    <option key={s} value={i}>
      {s}
    </option>
  ));
  const allocation = (
    <>
      <div className="row spread">
        <h3>Target weights · %</h3>
        <div className="row">
          <button className="action" onClick={() => W(m.symbols.map(() => 0))}>
            All cash
          </button>
          <button
            className="action"
            onClick={() => W(basePlan(m).weights.map((v) => 100 * v))}
          >
            Reset
          </button>
        </div>
      </div>
      <div className="row">
        {w.map((v, i) => (
          <label key={i}>
            {m.symbols[i]}
            <input
              type="number"
              min="0"
              max="100"
              value={v || ""}
              placeholder="0"
              onChange={(e) =>
                W(w.map((v, j) => (i === j ? +e.target.value : v)))
              }
            />
          </label>
        ))}
      </div>
      <p>
        USD cash　{(100 - total(w)).toFixed(2)}%{" "}
        {tab === "Allocation" && "· New target replaces automatic rebalancing."}
      </p>
    </>
  );
  return (
    <Panel
      title={(fork ? "Fork" : "Manage") + " · " + m.dates[at]}
      close={close}
    >
      <small>
        {money(p.value)} total · {money(p.cash)} cash · {r.bps} bps per side ·{" "}
        {p.pending
          ? "Pending " + p.pending + " may be replaced"
          : "No queued trade"}
      </small>
      {fork && (
        <label>
          New timeline name
          <input
            maxLength={22}
            placeholder="Optional"
            value={name}
            onChange={(e) => N(e.target.value)}
          />
        </label>
      )}
      {tab !== "Fund withdrawal" && (
        <div className="row">
          {buttons.map((s) => (
            <button
              className="action"
              key={s}
              aria-pressed={tab === s}
              onClick={() => {
                T(s);
                E("");
              }}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {tab === "Trade" && (
        <>
          <label>
            Position · {money(p.held[asset])}
            <select value={asset} onChange={(e) => J(+e.target.value)}>
              {symbolOptions}
            </select>
          </label>
          {amountField}
          <small>
            One-time dollar order. Existing strategy resumes on its next signal.
          </small>
        </>
      )}
      {tab === "Strategy" && (
        <div className="row">
          <label>
            Strategy
            <select
              value={strategy}
              onChange={(e) => {
                S(e.target.value);
                F(
                  e.target.value === "Buy and Hold"
                    ? "None"
                    : e.target.value === "Moving Average Trend"
                      ? "Daily"
                      : "Monthly",
                );
              }}
            >
              {strategies
                .filter(
                  (s) =>
                    s !== "Traditional 60/40" ||
                    basePlan(m).strategy === "Traditional 60/40",
                )
                .map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </select>
          </label>
          <label>
            Frequency
            <select value={frequency} onChange={(e) => F(e.target.value)}>
              {["None", "Daily", "Monthly", "Quarterly", "Yearly"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Lookback
            <input
              type="number"
              value={n}
              onChange={(e) => L(+e.target.value)}
            />
          </label>
        </div>
      )}
      {tab === "Rule" && (
        <>
          <div className="row">
            <button
              className="action"
              disabled={!!issue && formulaMode}
              onClick={() => G(!formulaMode)}
            >
              {formulaMode ? "Visual builder" : "Advanced formula"}
            </button>
            <label>
              Check rule
              <select
                value={cadence}
                onChange={(e) => setCadence(e.target.value)}
              >
                {["Daily", "Monthly", "Quarterly", "Yearly"].map((k) => (
                  <option key={k} value={k}>
                    {k === "Daily" ? "Every close" : k}
                  </option>
                ))}
              </select>
            </label>
            <button className="action" onClick={() => preset(true)}>
              Save preset
            </button>
            <button className="action" onClick={() => preset(false)}>
              Load preset
            </button>
            {saved && <small role="status">{saved}</small>}
            <small>
              Group conditions with parentheses in formulas. AND runs before OR.
            </small>
          </div>
          {formulaMode || issue ? (
            <textarea
              rows={3}
              aria-label="Rule formula"
              value={expr}
              onChange={(e) => X(e.target.value)}
            />
          ) : (
            conditions.map((c, i) => (
              <div key={i} className="row">
                {i > 0 && (
                  <select
                    aria-label="Connect"
                    value={c.join}
                    onChange={(e) => modify(i, { join: e.target.value })}
                  >
                    <option value="&&">AND</option>
                    <option value="||">OR</option>
                  </select>
                )}
                <select
                  aria-label="Asset"
                  value={c.symbol}
                  onChange={(e) => modify(i, { symbol: e.target.value })}
                >
                  {m.symbols.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <select
                  aria-label="Operator"
                  value={c.op}
                  onChange={(e) => modify(i, { op: e.target.value })}
                >
                  {ops.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <select
                  aria-label="Indicator"
                  value={c.kind}
                  onChange={(e) =>
                    modify(i, {
                      kind: e.target.value,
                      level: e.target.value === "rsi" ? 70 : 100,
                    })
                  }
                >
                  <option value="sma">SMA</option>
                  <option value="rsi">RSI</option>
                  <option value="price">Price</option>
                </select>
                {c.kind !== "price" && (
                  <input
                    aria-label="Sessions"
                    style={{ width: 80 }}
                    type="number"
                    min={2}
                    max={999}
                    value={c.n}
                    onChange={(e) =>
                      modify(i, {
                        n: Math.max(2, Math.min(999, +e.target.value)),
                      })
                    }
                  />
                )}
                {c.kind !== "sma" && (
                  <input
                    aria-label="Threshold"
                    style={{ width: 88 }}
                    type="number"
                    step="any"
                    min={0}
                    max={c.kind === "rsi" ? 100 : 1e12}
                    value={c.level}
                    onChange={(e) =>
                      modify(i, { level: Math.max(0, +e.target.value) })
                    }
                  />
                )}
                {i > 0 && (
                  <button
                    onClick={() =>
                      X(formula(conditions.filter((_, j) => i !== j)))
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
            ))
          )}
          {formulaMode && (
            <small>
              Example · above(rsi(close({m.symbols[0]}), 14), 70) ||
              below(close({m.symbols[0]}), 50)
            </small>
          )}
          {!issue && !formulaMode && (
            <code style={{ overflowWrap: "anywhere" }}>
              {formula(conditions)}
            </code>
          )}
          <div className="row">
            <button
              className="action"
              onClick={() => {
                X(
                  "crossesBelow(close(" +
                    m.symbols[0] +
                    "), sma(close(" +
                    m.symbols[0] +
                    "), 50))",
                );
                setReverse(
                  "crossesAbove(close(" +
                    m.symbols[0] +
                    "), sma(close(" +
                    m.symbols[0] +
                    "), 50))",
                );
                setCadence("Daily");
                W(m.symbols.map(() => 0));
              }}
            >
              50-session exit &amp; re-entry
            </button>
          </div>
          <label>
            Optional return signal · restore{" "}
            {basePlan(m).strategy === "Traditional 60/40"
              ? "60/40"
              : m.symbols[0]}
            <input
              value={reverse}
              onChange={(e) => setReverse(e.target.value)}
              placeholder="Leave empty to hold positions"
            />
          </label>
          {reverseIssue && <p className="error">{reverseIssue}</p>}
          {issue ? (
            <p className="error">{issue}</p>
          ) : (
            <>
              <small>
                At {m.dates[at]} · {trigger && trigger.detail}{" "}
                {fallback && " · Return signal · " + fallback.detail}
              </small>
              {!reverseIssue && (
                <p role="status" className="gold">
                  {outcome}
                </p>
              )}
              {conditions.length < 8 && (
                <button
                  className="action"
                  onClick={() =>
                    X(
                      formula([
                        ...conditions,
                        { ...conditions[0], join: "&&", open: 0, close: 0 },
                      ]),
                    )
                  }
                >
                  + Condition
                </button>
              )}
            </>
          )}
        </>
      )}
      {(tab === "Allocation" ||
        tab === "Rule" ||
        (tab === "Strategy" &&
          ["Buy and Hold", "User-Defined Allocation"].includes(strategy))) &&
        allocation}
      {tab === "Cash flows" && (
        <>
          <div className="row">
            <label>
              First date
              <input
                type="date"
                min={m.dates[at]}
                max={m.dates.at(-1)}
                value={date}
                onChange={(e) => D(e.target.value)}
              />
            </label>
            <label>
              Repeat
              <select
                value={repeat}
                onChange={(e) => Q(e.target.value as Flow["repeat"])}
              >
                {(m.monthly
                  ? ["Once", "Monthly", "Yearly"]
                  : ["Once", "Weekly", "Monthly", "Yearly"]
                ).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Until
              <input
                type="date"
                min={date}
                value={until}
                onChange={(e) => U(e.target.value)}
              />
            </label>
          </div>
          {amountField}
          {buy === -1 && (
            <label>
              Shortfall rule
              <select
                value={policy}
                onChange={(e) => P(e.target.value as Policy)}
              >
                {["Proportional", "Priority", "Manual", "Cash only"].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  ),
                )}
              </select>
            </label>
          )}
        </>
      )}
      {(funding ||
        (tab === "Cash flows" && buy === -1 && policy === "Priority")) && (
        <>
          <small>
            Sale order · Choose an asset at any rank to swap places.
          </small>
          <div className="row">
            {order.map((j, i) => (
              <label key={i}>
                Rank {i + 1}
                <select
                  aria-label={"Sale rank " + (i + 1)}
                  value={j}
                  onChange={(e) => {
                    const other = order.indexOf(+e.target.value);
                    const next = order.slice();
                    next[i] = order[other];
                    next[other] = j;
                    Y(next);
                  }}
                >
                  {symbolOptions}
                </select>
              </label>
            ))}
          </div>
        </>
      )}
      {(funding || (tab === "Cash flows" && buy === -1)) && (
        <div className="difference">
          <b>At this close · {money(shortfall, 2)} cash shortfall</b>
          {!shortfall ? (
            "Covered by available cash."
          ) : !funding && policy === "Cash only" ? (
            "Wait for cash. No assets will be sold."
          ) : !funding && policy === "Manual" ? (
            "Playback will pause for a funding decision."
          ) : !enough ? (
            "The request would remain unpaid. Current holdings cannot cover it after fees."
          ) : (
            <>
              {preview
                .filter((x) => x.value >= 0.005)
                .map((x) => (
                  <div key={x.j} className="row spread">
                    <span>Sell {m.symbols[x.j]}</span>
                    <span>{money(x.value, 2)}</span>
                  </div>
                ))}
              <small>
                Estimated fees {money(sales - shortfall, 2)} · Prices and
                proceeds are checked again at the eligible close.
              </small>
            </>
          )}
        </div>
      )}
      {tab === "Cash flows" && (
        <>
          <button
            className="action"
            disabled={
              !(
                amount > 0 &&
                date >= m.dates[at] &&
                date <= until &&
                until <= m.dates.at(-1)!
              )
            }
            onClick={() =>
              H([
                ...flows,
                { date, until, amount: amount * buy, repeat, order, policy },
              ])
            }
          >
            + Add to schedule
          </button>
          {flows.map((f, i) => (
            <div key={i} className="row spread">
              <span>
                {f.date}　{f.repeat}　{money(f.amount)}　
                {f.amount < 0
                  ? f.policy +
                    (f.policy === "Priority"
                      ? " · " + f.order.map((j) => m.symbols[j]).join(" → ")
                      : "")
                  : ""}
              </span>
              <button onClick={() => H(flows.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          ))}
        </>
      )}
      {tab === "Fund withdrawal" && (
        <p>
          {money(p.owed)} due · {money(p.cash)} held as cash. Confirm a sale to
          cover the remainder.
        </p>
      )}
      <small>
        Earliest trade close · {m.dates[at + 1] || "No later session"} · Orders
        wait for eligible sessions. Changing a target replaces a queued order.
      </small>
      {p.pending &&
        ["Trade", "Allocation", "Strategy", "Rule"].includes(tab) && (
          <p className="gold">
            This replaces the pending {p.pending} instruction{" "}
            {fork ? "on the new path only." : "on this path."}
          </p>
        )}
      {tab === "Rule" && (
        <small>
          This rule replaces the scheduled strategy. Checks use only prices
          revealed by the selected close.
        </small>
      )}
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      <label>
        Decision journal · optional
        <input
          value={note}
          maxLength={180}
          onChange={(e) => annotate(e.target.value)}
          placeholder="Why make this decision now?"
        />
      </label>
      <button className="primary" onClick={submit}>
        {fork
          ? "Create timeline"
          : tab === "Cash flows"
            ? "Apply schedule"
            : "Confirm decision"}
      </button>
    </Panel>
  );
}
