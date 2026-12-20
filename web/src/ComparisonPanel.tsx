import {
  firstDifferentFill,
  reconcile,
  roundingDifference,
} from "./comparison.ts";
import {
  dateText,
  money,
  pct,
  type Market,
  type Result,
  type Fill,
} from "./model.ts";
const signed = (n: number) =>
  (n >= 0.005 ? "+" : "") + money(Math.abs(n) < 0.005 ? 0 : n, 2);
const trade = (f?: Fill) =>
  f
    ? f.asset +
      " · " +
      (f.reason === "Cash settlement"
        ? "Settled "
        : f.amount > 0
          ? "Bought "
          : "Sold ") +
      money(Math.abs(f.amount), 2) +
      " · " +
      money(f.fee, 2) +
      " fee"
    : "No matching fill";
export function Comparison({
  m,
  path,
  base,
  at,
  left,
  right,
  jump,
}: {
  m: Market;
  path: Result;
  base: Result;
  at: number;
  left: string;
  right: string;
  jump: (i: number) => void;
}) {
  const a = path.points[at],
    b = base.points[at],
    delta = reconcile(a, b);
  const diff = firstDifferentFill(path.fills, base.fills, m.dates[at]);
  const rows = [
    ...m.symbols.map((s, i) => ({ label: s, value: delta.assets[i] })),
    { label: "Net deposits", value: delta.deposits },
    { label: "Interest", value: delta.interest },
    { label: "Fee effect", value: delta.fees },
  ].filter((row) => Math.abs(row.value) >= 0.005);
  const extra = delta.net - rows.reduce((sum, row) => sum + row.value, 0);
  if (Math.abs(extra) >= 0.005)
    rows.push({ label: "Smaller changes", value: extra });
  const rounding = roundingDifference(
    delta.net,
    rows.map((r) => r.value),
  );
  if (rounding) rows.push({ label: "Rounding", value: rounding });
  const maximum = Math.max(...rows.map((v) => Math.abs(v.value)), 0.01);
  return (
    <>
      <div className="compareSummary">
        {[
          { label: left, p: a },
          { label: right, p: b },
        ].map(({ label, p }, i) => {
          return (
            <div key={i}>
              <small>{label}</small>
              <strong>{money(p.value, 2)}</strong>
              <small>Drawdown {pct(p.draw)}</small>
            </div>
          );
        })}
      </div>
      {diff ? (
        <div className="difference">
          <button
            className="row spread"
            onClick={() => jump(m.dates.indexOf(diff.date))}
          >
            First different fill · {dateText(diff.date)} <span>View ↗</span>
          </button>
          {[
            { label: left, result: path },
            { label: right, result: base },
          ].map(({ label, result }, i) => {
            const fills = result.fills.filter((f) => f.date === diff.date);
            return (
              <div key={i}>
                <b>{label}</b>
                {" · "}
                {fills.length
                  ? fills.map((f) => trade(f)).join(" · ")
                  : "No trade at this close"}
              </div>
            );
          })}
        </div>
      ) : (
        <small>Both paths have the same fills so far.</small>
      )}
      <div className="ledger">
        {rows.length === 0 && <small>Balances match to the cent.</small>}
        {rows.map(({ label, value }, i) => (
          <div key={i}>
            <span>{label}</span>
            <span className="impact">
              <i
                style={{
                  width: (Math.abs(value) / maximum) * 50 + "%",
                  left: value < 0 ? 50 + (value / maximum) * 50 + "%" : "50%",
                  background: value < 0 ? "#ff7865" : "#f5e959",
                }}
              />
            </span>
            <span>{signed(value)}</span>
          </div>
        ))}
        <div className="gold">
          <b>Total gap</b>
          <span />
          <b>{signed(delta.net)}</b>
        </div>
      </div>
      <details>
        <summary>Holdings at this close</summary>
        <div className="holdings">
          <b>Asset</b>
          <b>{left}</b>
          <b>{right}</b>
        </div>
        {[...m.symbols, "USD"].map((s, i) => (
          <div className="holdings" key={i}>
            <span>{s}</span>
            <span>{money(a.held[i] ?? a.cash)}</span>
            <span>{money(b.held[i] ?? b.cash)}</span>
          </div>
        ))}
      </details>
    </>
  );
}
