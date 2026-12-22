import { useState } from "react";
import { type Market, money, pct } from "./model.ts";

export function PricePreview({ m }: { m: Market }) {
  const [index, setIndex] = useState(0);
  const [cursor, seek] = useState(m.dates.length - 1);
  const sym = m.symbols[index];
  const exit = m.exits?.[index];
  const prices = m.prices
    .map((row) => row[index])
    .slice(
      0,
      exit && exit.date <= m.dates.at(-1)!
        ? m.dates.indexOf(exit.date) + 1
        : undefined,
    );
  const low = Math.min(...prices),
    high = Math.max(...prices);
  const step = Math.max(1, Math.ceil(prices.length / 520));
  const x = (i: number) => 8 + (484 * i) / Math.max(1, prices.length - 1);
  const y = (v: number) => 85 - ((v - low) * 74) / (high - low || 1);
  const trace = prices
    .map((p, i) =>
      i % step === 0 || i === prices.length - 1
        ? x(i).toFixed(1) + "," + y(p).toFixed(2)
        : "",
    )
    .filter(Boolean)
    .join(" ");
  const i = Math.min(cursor, prices.length - 1);
  const meta = m.identities?.[sym]?.[i];
  return (
    <section className="pricePreview">
      <div className="row spread">
        <label>
          Price preview
          <select
            aria-label="Preview asset"
            value={index}
            onChange={(e) => setIndex(+e.target.value)}
          >
            {m.symbols.map((s, j) => (
              <option key={s} value={j}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <div>
          <strong>{money(prices[i], prices[i] < 1 ? 6 : 2)}</strong>
          <br />
          <small>
            {m.dates[i]} · {pct(prices[i] / prices[0] - 1)} from start
          </small>
        </div>
      </div>
      <svg
        viewBox="0 0 500 96"
        role="img"
        aria-label={sym + " price history. Range " + low + " to " + high}
      >
        <path
          d="M8 11H492M8 48H492M8 85H492"
          stroke="#324552"
          strokeDasharray="3 3"
        />
        <polyline
          points={trace}
          fill="none"
          stroke="#c6cbb2"
          strokeWidth="1.7"
        />
        <path d={"M" + x(i) + " 5V92"} stroke="#e9c18a" />
        <circle cx={x(i)} cy={y(prices[i])} fill="#e9c18a" r="4" />
      </svg>
      <input
        type="range"
        min={0}
        max={prices.length - 1}
        value={i}
        onChange={(e) => seek(+e.target.value)}
        aria-label="Preview close"
        aria-valuetext={m.dates[i] + " · " + prices[i] + " USD"}
      />
      <small>
        {m.closed?.[i][index]
          ? "Closed · previous quote"
          : m.monthly
            ? "Monthly mean"
            : "USD close"}{" "}
        · {m.bars?.[sym]?.[i]?.open != null ? "OHLC" : "Price"}
        {m.bars?.[sym]?.[i]?.volume != null ? " + volume" : ""}
        {exit && exit.date <= m.dates.at(-1)!
          ? " · Settlement " + exit.date + " " + money(exit.amount, 2)
          : ""}
      </small>
      {meta && (
        <p>
          {meta.symbol} · {meta.exchange || "Venue unknown"} ·{" "}
          {meta.sector || "Unclassified"} ·{" "}
          {meta.membership || "Membership unknown"}
        </p>
      )}
    </section>
  );
}
