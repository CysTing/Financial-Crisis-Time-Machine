import { useState } from "react";
import { Panel } from "./Setup.tsx";
import type { View } from "./Charts.tsx";
import { dateText, money, pct, total } from "./model.ts";

export type ReadTable = {
  headings: string[];
  values: (index: number) => [string, string][];
  time: boolean;
};
export function Readout({
  m,
  results,
  r,
  at,
  range: [lo, hi],
  select,
  table,
  title,
  close,
}: View & { table?: ReadTable; title: string; close: () => void }) {
  const [column, pick] = useState(0);
  const dateAxis = !table || table.time;
  const index = dateAxis ? Math.max(0, Math.min(hi - lo, at - lo)) : column;
  const t = lo + index;
  const chosen = results[r.active].points[t];
  const fills = results[r.active].fills.filter((f) => f.date === m.dates[t]);
  const max = dateAxis ? hi - lo : table!.headings.length - 1;
  const change = (n: number) => (dateAxis ? select(lo + n) : pick(n));
  const label = dateAxis ? dateText(m.dates[t]) : table!.headings[index];
  return (
    <Panel title={title} close={close}>
      <div className="row spread">
        <button
          aria-label="Previous observation"
          className="action"
          disabled={!index}
          onClick={() => change(index - 1)}
        >
          ←
        </button>
        <b className="gold">{label}</b>
        <button
          aria-label="Next observation"
          className="action"
          disabled={index === max}
          onClick={() => change(index + 1)}
        >
          →
        </button>
      </div>
      <input
        type="range"
        aria-label="Chart observation"
        aria-valuetext={label}
        min={0}
        max={max}
        value={index}
        onChange={(e) => change(+e.target.value)}
      />
      <div aria-live="polite" aria-atomic className="balanceList">
        {table
          ? table.values(index).map(([name, value], i) => (
              <div key={i}>
                <span>{name}</span>
                <b>{value}</b>
              </div>
            ))
          : results.map((v, j) => (
              <div key={j}>
                <span>{r.branches[j].name}</span>
                <b>
                  {money(v.points[t].value, 2)} · {pct(v.points[t].draw)}{" "}
                  drawdown
                </b>
              </div>
            ))}
      </div>
      {dateAxis && (
        <>
          <h3>
            {r.branches[r.active].name} · {m.dates[t]}
          </h3>
          <div className="balanceList">
            <div>
              <span>Portfolio</span>
              <b>{money(chosen.value, 2)}</b>
            </div>
            <div>
              <span>Invested / cash</span>
              <b>
                {money(total(chosen.held), 2)} / {money(chosen.cash, 2)}
              </b>
            </div>
            <div>
              <span>Net flow at close</span>
              <b>{money(chosen.flow, 2)}</b>
            </div>
          </div>
          {fills.map((f, i) => (
            <small key={i}>
              {f.asset} · {money(f.amount, 2)} · Fee {money(f.fee, 2)} ·{" "}
              {f.reason}
            </small>
          ))}
          {chosen.pending && <small>Queued · {chosen.pending}</small>}
          <details>
            <summary>Holdings and instrument details</summary>
            {m.symbols.map((s, i) => {
              const meta = m.identities?.[s]?.[t],
                exit = m.exits?.[i];
              return (
                <p key={s}>
                  <b>{s}</b> {meta && meta.symbol !== s && " · " + meta.symbol}{" "}
                  · {money(chosen.held[i], 2)} held ·{" "}
                  {exit && exit.date <= m.dates[t]
                    ? "Settled"
                    : money(m.prices[t][i], 4)}
                  {m.closed?.[t][i] ? " · Market closed" : ""}
                  {m.identities && (
                    <small>
                      {" "}
                      · {meta?.exchange || "Venue unknown"} ·{" "}
                      {meta?.sector || "Unclassified"} ·{" "}
                      {meta?.membership || "Membership unknown"}
                    </small>
                  )}
                </p>
              );
            })}
          </details>
        </>
      )}
      <small>
        Use arrows or drag to inspect. The market clock stays at{" "}
        {dateText(m.dates[r.clock])}.
      </small>
    </Panel>
  );
}
