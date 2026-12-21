import { useState, type PointerEvent } from "react";
import {
  clamp,
  money,
  pct,
  dateText,
  type Market,
  type Point,
  type Run,
  type Result,
} from "./model.ts";
import { comparisonIndex } from "./comparison.ts";
export const colors = [
  "#eef7ff",
  "#fff500",
  "#46dbdb",
  "#ff9576",
  "#b793ff",
  "#82ef9e",
  "#ffaacc",
  "#ffae19",
  "#a5b1ff",
  "#85bdda",
  "#ffc17a",
  "#b8e47e",
];
export type View = {
  m: Market;
  r: Run;
  results: Result[];
  at: number;
  select: (n: number) => void;
  range: [number, number];
  zoom: (v: [number, number]) => void;
};
const compactDollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const line = (
  arr: number[],
  x: (n: number) => number,
  y: (v: number) => number,
) =>
  arr
    .map((v, i) => (i ? "L" : "M") + x(i).toFixed(2) + " " + y(v).toFixed(2))
    .join("");
export function Plot({
  m,
  r,
  results,
  at,
  select,
  range: [lo, hi],
  zoom,
}: View) {
  const [hover, H] = useState(-1);
  const dates = m.dates.slice(lo, hi + 1);
  const last = Math.max(1, hi - lo),
    active = r.active,
    main = results[active].points;
  const values = results.map((b) =>
    b.points.slice(lo, hi + 1).map((p) => p.value),
  );
  const min = Math.min(...values.map((a) => Math.min(...a))),
    max = Math.max(...values.map((a) => Math.max(...a)));
  const scale = Math.max(max - min, max * 0.012, 1);
  const low = min - scale * 0.15,
    high = max + scale * 0.15;
  const dd = main.slice(lo, hi + 1).map((p) => p.draw),
    otherDraw =
      results[comparisonIndex(r)]?.points
        .slice(lo, hi + 1)
        .map((p) => p.draw) ?? [],
    depth = Math.max(0.01, -Math.min(...dd, ...otherDraw) * 1.08);
  const x = (n: number) => 100 + (n / last) * 865,
    y = (n: number) => 38 + (258 * (high - n)) / (high - low),
    z = (n: number) => 400 - (n / depth) * 85;
  const pos = (e: PointerEvent<SVGSVGElement>) => {
    if (lo === hi) return lo;
    const rect = e.currentTarget.getBoundingClientRect();
    return (
      lo +
      Math.round(
        clamp((((e.clientX - rect.left) * 1000) / rect.width - 100) / 865) *
          last,
      )
    );
  };
  const selected = hover >= lo && hover <= hi ? hover : at,
    loc = x(selected - lo);
  const sibling = comparisonIndex(r),
    other = values[sibling],
    decision = r.branches[active].split;
  const dateIndices = new Map(dates.map((d, i) => [d, i]));
  const draw = (list: number[]) => line(list, x, y);
  const tickCount = Math.min(window.innerWidth < 760 ? 3 : 7, last);
  const totalLength = Math.max(1, r.clock),
    full = main.map((p) => p.value),
    mn = Math.min(...full),
    mx = Math.max(...full);
  return (
    <div className="plots">
      <svg
        viewBox="0 0 1000 584"
        preserveAspectRatio="none"
        onPointerMove={(e) => H(pos(e))}
        onPointerLeave={() => H(-1)}
        onPointerDown={(e) => select(pos(e))}
        role="img"
        aria-label={"Account values and drawdown through " + dates.at(-1)}
      >
        <defs>
          <pattern
            id="hatch"
            width="12"
            height="12"
            patternUnits="userSpaceOnUse"
          >
            <path d="M0 12L12 0" stroke="#fff200" opacity=".32" />
          </pattern>
          <linearGradient id="loss" x2="0" y2="1">
            <stop stopColor="#c42321" stopOpacity=".44" />
            <stop offset="1" stopColor="#991111" stopOpacity="0" />
          </linearGradient>
        </defs>
        {Array.from({ length: tickCount + 1 }, (_, j) =>
          Math.round((last * j) / tickCount),
        ).map(
          (k) =>
            dates[k] && (
              <g key={k}>
                <path
                  d={"M" + x(k) + " 38V296 M" + x(k) + " 400V485"}
                  className="grid"
                />
                {[319, 509].map((t) => (
                  <text
                    key={t}
                    x={x(k)}
                    y={t}
                    textAnchor={
                      k === last ? "end" : k === 0 ? "start" : "middle"
                    }
                  >
                    {m.monthly
                      ? dates[k].slice(0, 7)
                      : dateText(dates[k], false)}
                  </text>
                ))}
              </g>
            ),
        )}
        {[0, 1, 2, 3, 4].map((n) => {
          const v = low + ((high - low) * n) / 4;
          return (
            <g key={n}>
              <text className="axisValue" x="92" y={y(v) + 5} textAnchor="end">
                {Math.abs(v) >= 100000 ? compactDollars.format(v) : money(v)}
              </text>
              <path d={"M100 " + y(v) + "H965"} className="grid" />
            </g>
          );
        })}
        {other && (
          <path
            d={
              draw(values[active]) +
              draw(other)
                .replace(/^M/, "L")
                .split("L")
                .slice(1)
                .reverse()
                .map((p) => "L" + p)
                .join("") +
              "Z"
            }
            fill="url(#hatch)"
            fillRule="evenodd"
          />
        )}
        {values.map((a, j) => (
          <g key={j}>
            <path d={draw(a)} className="series" stroke={colors[j]} />
            <circle
              cx={x(a.length - 1)}
              cy={y(a.at(-1)!)}
              r={j === active ? 6 : 4}
              fill={colors[j]}
            />
          </g>
        ))}
        <text className="chartTitle" x="9" y="378">
          DRAWDOWN　/　{r.branches[active].name.toUpperCase()}
        </text>
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <path d={"M100 " + z(-k * depth) + "H965"} className="grid" />
            <text
              className="axisValue"
              x="92"
              y={z(-k * depth) + 5}
              textAnchor="end"
            >
              {pct(-k * depth)}
            </text>
          </g>
        ))}
        <path
          d={line(dd, x, z) + "L" + x(dd.length - 1) + " 400H100Z"}
          fill="url(#loss)"
        />
        {otherDraw.length > 0 && (
          <path
            d={line(otherDraw, x, z)}
            stroke={colors[sibling]}
            className="series"
            strokeDasharray="5 5"
            opacity=".78"
          />
        )}
        <path d={line(dd, x, z)} stroke="#ff413d" className="series" />
        {main
          .slice(lo, hi + 1)
          .map(
            (p, i) =>
              p.flow !== 0 && (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(p.value)}
                  fill={p.flow > 0 ? "#91ffcd" : "#ff937e"}
                  r="5"
                />
              ),
          )}
        {results[active].fills
          .filter((f) => f.date >= dates[0] && f.date <= dates.at(-1)!)
          .map((f, j) => {
            const n = dateIndices.get(f.date)!;
            return (
              <circle
                key={j}
                cx={x(n)}
                cy={y(values[active][n])}
                fill={f.amount > 0 ? "#7bdfff" : "#ffa070"}
                r="3.5"
              >
                <title>
                  {f.asset} {money(f.amount)}
                </title>
              </circle>
            );
          })}
        {decision >= lo && decision <= hi && active > 0 && (
          <g>
            <path d={"M" + x(decision - lo) + " 38V296"} stroke="#fff500" />
            <text
              x={clamp(x(decision - lo), 182, 877)}
              y="26"
              textAnchor="middle"
              style={{ fill: "#fff500" }}
            >
              {dateText(m.dates[decision], false)} · Decision
            </text>
          </g>
        )}
        {loc >= 100 && loc <= 965 && (
          <g>
            <path
              d={"M" + loc + " 38V296 M" + loc + " 400V485"}
              stroke="#ffec00"
              strokeDasharray="4 4"
            />
            <circle
              cx={loc}
              cy={y(main[selected].value)}
              r="6"
              fill="#050809"
              stroke="#fff500"
              strokeWidth="2"
            />
          </g>
        )}
        <rect
          x="100"
          y="539"
          width="865"
          height="36"
          stroke="#647785"
          fill="#ffffff05"
        />
        <path
          d={line(
            full,
            (n) => 100 + (n / totalLength) * 865,
            (v) => 570 - ((v - mn) / (mx - mn || 1)) * 26,
          )}
          stroke="#ceddeb"
          fill="none"
        />
        <rect
          x={100 + (lo / totalLength) * 865}
          y="539"
          width={((hi - lo) / totalLength) * 865}
          height="36"
          stroke="#fff500"
          fill="#fff50014"
        />
      </svg>
      {hover >= lo && hover <= hi && (
        <div
          className="tooltip"
          style={{ left: clamp(loc / 10, 18, 76) + "%" }}
        >
          {dateText(m.dates[hover])}
          {results.map((v, j) => (
            <div key={j} style={{ color: colors[j] }}>
              {r.branches[j].name}　{money(v.points[hover].value, 2)} ·{" "}
              {pct(v.points[hover].draw)}
            </div>
          ))}
          <small>
            Drawdown {pct(main[hover].draw)}{" "}
            {main[hover].flow ? " · Flow " + money(main[hover].flow) : ""}
          </small>
        </div>
      )}
      <div className="sliders">
        <input
          type="range"
          aria-label="First chart date"
          min={0}
          max={totalLength}
          value={lo}
          onChange={(e) =>
            zoom([Math.min(+e.target.value, Math.max(0, hi - 1)), hi])
          }
        />
        <input
          type="range"
          aria-label="Last chart date"
          min={0}
          max={totalLength}
          value={hi}
          onChange={(e) =>
            zoom([lo, Math.min(r.clock, Math.max(lo + 1, +e.target.value))])
          }
        />
      </div>
    </div>
  );
}
export function Arc({ m, r, select, at, results }: View) {
  const start = Math.max(0, r.clock - 32),
    n = Math.max(1, r.clock - start);
  const x = (i: number) => 278 + ((i - start) / n) * 924,
    y = (v: number) => 32 + 123 * ((v - 740) / 620) ** 2;
  const dec = r.active ? r.branches[r.active].split : -100,
    small = window.innerWidth < 760;
  const inspect = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    select(
      Math.min(
        r.clock,
        start +
          Math.round(
            clamp((((e.clientX - b.left) * 1480) / b.width - 278) / 924) * n,
          ),
      ),
    );
  };
  return (
    <svg
      className="arc"
      viewBox="0 0 1480 222"
      preserveAspectRatio="none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        inspect(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) inspect(e);
      }}
      role="slider"
      tabIndex={0}
      aria-label="Inspect a past session"
      aria-valuemin={0}
      aria-valuemax={r.clock}
      aria-valuenow={at}
      aria-valuetext={m.dates[at]}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight")
          select(clamp(at + (e.key === "ArrowLeft" ? -1 : 1), 0, r.clock));
      }}
    >
      <path
        d="M78 173 Q740 -109 1402 173 Q740 64 78 173"
        stroke="#e1f6ff"
        fill="none"
        strokeWidth="2.4"
        className="rim"
      />
      {Array.from({ length: 151 }, (_, i) => {
        const a = 120 + (i / 150) * 1240;
        return (
          <path
            key={i}
            d={"M" + a + " " + (y(a) + 6) + "v" + (i % 10 ? 6 : 15)}
            stroke="white"
            opacity={i % 10 ? 0.55 : 1}
          />
        );
      })}
      {m.dates.slice(start, r.clock + 1).map((d, k) => {
        const i = start + k,
          u = x(i),
          v = y(u),
          picked = i === at || i === dec || i === r.clock,
          flow = results[r.active].points[i].flow;
        return (
          <g key={i} fill={picked ? "#fff500" : "white"}>
            {(picked || flow !== 0) && (
              <circle
                cx={u}
                cy={v + 15}
                fill={flow ? "#68ffcb" : "#fff500"}
                className="beam"
                r="5"
              />
            )}
            {i === dec && (
              <path
                d={"M" + u + " " + v + "l8 10 -8 10 -8 -10Z"}
                stroke="#fff500"
                fill="none"
                strokeWidth="2"
              />
            )}
            {(i === at ||
              (i === r.clock && Math.abs(i - at) > n / 6) ||
              (i === dec && Math.abs(i - at) > n / 6 && r.clock - i > n / 6) ||
              (k % Math.ceil(n / (small ? 3 : 8)) === 0 &&
                Math.abs(i - at) > n / (small ? 5 : 12) &&
                r.clock - i > n / (small ? 5 : 12) &&
                Math.abs(i - dec) > n / (small ? 5 : 12))) && (
              <text textAnchor="middle" x={u} y={v + (i === at ? 36 : 38)}>
                {m.monthly
                  ? d.slice(0, 7)
                  : dateText(d, false).replace("Sept", "Sep")}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
