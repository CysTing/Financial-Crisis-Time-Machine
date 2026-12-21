import { useEffect, useRef, useState } from "react";
import * as charts from "echarts/core";
import {
  LineChart,
  BarChart,
  CandlestickChart,
  HeatmapChart,
} from "echarts/charts";
import {
  TooltipComponent,
  MarkLineComponent,
  GridComponent,
  LegendComponent,
  VisualMapComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { View } from "./Charts.tsx";
import { Readout, type ReadTable } from "./Readout.tsx";
import { colors } from "./Charts.tsx";
import { avg, sd, total, score, money, pct, dateText } from "./model.ts";
import { publicationSession } from "./marketMath.ts";
import events from "./events.json";
charts.use([
  CanvasRenderer,
  LineChart,
  BarChart,
  CandlestickChart,
  HeatmapChart,
  TooltipComponent,
  MarkLineComponent,
  GridComponent,
  LegendComponent,
  VisualMapComponent,
]);
export function visibleEvents(start: string, end: string) {
  return events.filter(
    (e) =>
      e.publication_date >= start &&
      (e.publication_date < end ||
        (e.publication_date === end &&
          (!e.published_at || e.published_at.slice(11, 16) <= "16:00"))),
  );
}
const ema = (p: number[], n: number) => {
  let a = p[0];
  return p.map((v) => (a += ((v - a) * 2) / (n + 1)));
};
const returns = (a: number[]) => a.slice(1).map((v, i) => v / a[i] - 1);
function corr(a: number[], b: number[]) {
  if (a.length < 2 || b.length !== a.length) return null;
  const x = avg(a),
    y = avg(b),
    den = sd(a) * sd(b) * (a.length - 1);
  return den ? total(a.map((v, i) => (v - x) * (b[i] - y))) / den : null;
}
const menus = [
  [],
  ["Bollinger", "SMA 20 / 50", "RSI 14", "MACD", "Volume"],
  [
    "Drawdown",
    "Volatility",
    "Sharpe",
    "Correlation",
    "Returns",
    "Distribution",
    "Recovery",
  ],
  ["Weights", "Sectors", "Contribution"],
  ["Compounding", "Cash flows", "Realized / open", "Return", "Costs"],
  ["Announcements"],
];
export default function Lab(view: View & { mode: number }) {
  const {
    mode,
    m,
    r,
    at,
    select,
    range: [lo, hi],
    results,
  } = view;
  const [reading, read] = useState(false),
    table = useRef<ReadTable | null>(null);
  const [kind, K] = useState(0),
    [j, J] = useState(0),
    ref = useRef<HTMLDivElement>(null);
  const result = results[r.active],
    all = result.points,
    points = all.slice(lo, hi + 1),
    dates = m.dates.slice(lo, hi + 1),
    current = all[at],
    sym = m.symbols[j],
    list = visibleEvents(m.dates[0], m.dates[r.clock]);
  const choice = menus[mode][kind];
  const bars = m.bars?.[sym],
    candles =
      !!bars &&
      bars
        .slice(lo, hi + 1)
        .every(
          (bar) =>
            bar &&
            Number.isFinite(bar.open) &&
            Number.isFinite(bar.low) &&
            Number.isFinite(bar.high),
        );
  const year = m.monthly ? 12 : m.daily ? 365 : 252;
  const histogram = mode === 2 && kind === 5;
  let status = "";
  if (mode === 1) {
    if (kind === 4 && !bars?.slice(lo, hi + 1).some((b) => b?.volume != null))
      status = "No volume field in this series.";
    else if (hi + 1 < [20, 50, 15, 34, 0][kind])
      status = "More sessions needed for " + choice;
    else status = candles ? "OHLC · USD" : "Closing prices only";
  } else if (mode === 2)
    status =
      "Peak decline " +
      pct(score(all.slice(0, at + 1), all).dd) +
      " · " +
      (current.draw < -0.000001 ? "Below peak" : "At peak");
  useEffect(() => {
    if (!ref.current || mode === 5) return;
    const plot = charts.init(ref.current);
    const ro = new ResizeObserver(() => plot.resize());
    ro.observe(ref.current);
    const lines: Record<string, unknown>[] = [];
    const line = (
      name: string,
      data: (number | null)[],
      color: string,
      more = {},
    ) =>
      lines.push({
        name,
        type: "line",
        showSymbol: false,
        lineStyle: { width: 2 },
        color,
        data: data.map((n) =>
          n == null || !isFinite(n) ? null : +n.toFixed(4),
        ),
        ...more,
      });
    const heat = mode === 2 && kind === 3;
    let categories = dates;
    if (mode === 1) {
      const p = m.prices
        .slice(0, hi + 1)
        .map((v, i) =>
          m.exits?.[j] && m.dates[i] > m.exits[j]!.date ? NaN : v[j],
        );
      if (kind <= 1) {
        if (candles)
          lines.push({
            type: "candlestick",
            name: sym,
            data: bars!
              .slice(lo, hi + 1)
              .map((b, k) => [b!.open, p[k + lo], b!.low, b!.high]),
            itemStyle: {
              color: "#91e9dc",
              color0: "#fb6659",
              borderColor: "#91e9dc",
              borderColor0: "#fb6659",
            },
          });
        else line(sym, p.slice(lo), colors[0]);
        const band = (n: number, s = 0) =>
          dates.map((_, k) => {
            const values = p.slice(Math.max(0, lo + k - n + 1), lo + k + 1);
            return values.length === n ? avg(values) + s * sd(values) : null;
          });
        line("SMA 20", band(20), colors[1]);
        if (kind === 1) line("SMA 50", band(50), colors[2]);
        else {
          line("+2σ", band(20, 2), colors[2]);
          line("−2σ", band(20, -2), colors[2]);
        }
      } else if (kind === 2) {
        line(
          "RSI · simple 14",
          dates.map((_, k) => {
            const n = k + lo;
            if (n < 14) return null;
            const d = p.slice(n - 13, n + 1).map((v, i) => v - p[n - 14 + i]),
              s = total(d.map(Math.abs));
            return s ? (100 * total(d.map((x) => Math.max(x, 0)))) / s : 50;
          }),
          colors[1],
        );
      } else if (kind === 3) {
        const slow = ema(p, 26),
          macd = ema(p, 12).map((v, i) => v - slow[i]);
        line(
          "MACD",
          macd.map((v, i) => (i < 25 ? null : v)).slice(lo),
          colors[1],
        );
        line(
          "Signal",
          ema(macd, 9)
            .map((v, i) => (i < 33 ? null : v))
            .slice(lo),
          colors[0],
        );
      } else
        line(
          "Volume",
          dates.map((_, i) => bars?.[lo + i]?.volume ?? null),
          colors[2],
          { type: "bar" },
        );
    } else if (mode === 2) {
      if (histogram) {
        const series = results.map((path) =>
          path.points
            .slice(Math.max(1, lo), hi + 1)
            .map((p) => p.returns * 100),
        );
        const bound = Math.max(
          0.01,
          ...series.map((a) => a.reduce((s, v) => Math.max(s, Math.abs(v)), 0)),
        );
        const step = bound / 6;
        categories = Array.from(
          { length: 13 },
          (_, k) => ((k - 6) * step).toFixed(bound < 1 ? 3 : 2) + "%",
        );
        series.forEach((arr, i) => {
          const counts = categories.map(() => 0);
          arr.forEach(
            (v) =>
              counts[Math.max(0, Math.min(12, 6 + Math.round(v / step)))]++,
          );
          line(r.branches[i].name, counts, colors[i], { type: "bar" });
        });
      } else if (kind === 6) {
        results.forEach((path, i) => {
          let age = 0;
          line(
            r.branches[i].name,
            path.points
              .slice(0, hi + 1)
              .map((p) => (age = p.draw < -1e-10 ? age + 1 : 0))
              .slice(lo),
            colors[i],
            { areaStyle: { opacity: 0.11 } },
          );
        });
      } else if (heat) {
        const values = m.symbols.map((_, i) =>
          returns(
            m.prices.slice(Math.max(0, at - 63), at + 1).map((row) => row[i]),
          ),
        );
        lines.push({
          type: "heatmap",
          data: values.flatMap((a, i) =>
            values.map((b, k) => [i, k, corr(a, b)?.toFixed(2) ?? "-"]),
          ),
          label: { show: values.length <= 8, color: "white" },
        });
      } else
        results.forEach((path, i) =>
          line(
            r.branches[i].name,
            points.map((_, k) => {
              const t = lo + k,
                p = path.points[t];
              if (kind === 0) return p.draw * 100;
              if (kind === 4) return p.returns * 100;
              const a = path.points
                .slice(Math.max(1, t - 20), t + 1)
                .map((p) => p.returns);
              if (a.length < 21) return null;
              const d = sd(a);
              return kind === 1
                ? 100 * d * Math.sqrt(year)
                : d > 0
                  ? (avg(a) / d) * Math.sqrt(year)
                  : null;
            }),
            colors[i],
            kind === 4 ? { type: "bar" } : {},
          ),
        );
    } else if (mode === 3) {
      const sectors: Record<string, string> = {
        VTSMX: "Broad equity",
        VBTLX: "Bonds",
        KO: "Consumer staples",
        JNJ: "Health care",
        SPY: "Broad equity",
        QQQ: "Broad equity",
        AGG: "Bonds",
        VBMFX: "Bonds",
        VWESX: "Bonds",
        BND: "Bonds",
        IEF: "Bonds",
        TLT: "Bonds",
        SHY: "Bonds",
        GLD: "Gold",
        AAPL: "Technology",
        MSFT: "Technology",
        AMZN: "Consumer",
        JPM: "Financials",
        BNB: "Crypto",
        LINK: "Crypto",
        DOT: "Crypto",
        SOL: "Crypto",
        AVAX: "Crypto",
        XMR: "Crypto",
        XLM: "Crypto",
        BCH: "Crypto",
        SILVER: "Silver",
        GOLD: "Gold",
        WTI: "Oil",
        BTC: "Crypto",
        ETH: "Crypto",
        XRP: "Crypto",
        DOGE: "Crypto",
        ADA: "Crypto",
        LTC: "Crypto",
      };
      const tags = points.map((_, k) => [
        ...m.symbols.map((s) =>
          kind !== 1
            ? s
            : (r.source?.kind === "csv"
                ? m.identities?.[s]?.[lo + k]?.sector
                : sectors[s]) || "Unclassified",
        ),
        "USD cash",
      ]);
      Array.from(new Set(tags.flat())).forEach((name, i) =>
        line(
          name,
          points.map((p, t) =>
            total(
              tags[t].map((s, k) =>
                s !== name
                  ? 0
                  : kind === 2
                    ? (p.pnl[k] ?? p.interest - p.fees)
                    : (100 * (p.held[k] ?? p.cash)) / (p.value || 1),
              ),
            ),
          ),
          colors[i % colors.length],
          kind === 2 ? {} : { stack: "weight", areaStyle: { opacity: 0.54 } },
        ),
      );
    } else {
      if (kind === 3) {
        results.forEach((path, i) =>
          line(
            r.branches[i].name,
            path.points.slice(lo, hi + 1).map((p) => (p.performance - 1) * 100),
            colors[i],
          ),
        );
      } else if (kind === 4) {
        line(
          "Cumulative costs",
          points.map((p) => p.fees),
          colors[3],
        );
        line(
          "Cash interest",
          points.map((p) => p.interest),
          colors[2],
        );
      } else {
        const series =
          kind === 0
            ? ["Account", "Net invested"]
            : kind === 1
              ? ["Cash flows", "Interest"]
              : ["Realized", "Open"];
        series.forEach((s, k) =>
          line(
            s,
            points.map((p) =>
              kind === 0
                ? k
                  ? p.net
                  : p.value
                : kind === 1
                  ? k
                    ? p.interest
                    : p.flow
                  : k
                    ? p.open
                    : p.realized,
            ),
            colors[k],
            kind === 1 ? { type: "bar" } : {},
          ),
        );
      }
    }
    const axis = {
      axisLabel: { color: "#a4becb", hideOverlap: true },
      splitLine: { lineStyle: { color: "#24343e" } },
    };
    const valueText = (v: unknown) =>
      typeof v === "number" && Number.isFinite(v)
        ? v.toLocaleString("en-US", { maximumFractionDigits: 6 })
        : "Unavailable";
    table.current = {
      time: !heat && !histogram,
      headings: heat ? m.symbols : categories,
      values: (i: number) => {
        if (heat)
          return m.symbols.map((name, j) => [
            name,
            String(
              (lines[0].data as string[][])[i * m.symbols.length + j][2],
            ).replace(/^-$/, "Unavailable"),
          ]);
        return lines.map((series) => {
          const value = (series.data as unknown[])[i];
          return [
            String(series.name),
            Array.isArray(value)
              ? ["Open", "Close", "Low", "High"]
                  .map((label, k) => label + " " + valueText(value[k]))
                  .join(" · ")
              : valueText(value),
          ];
        });
      },
    };
    if (!heat && !histogram && lines[0] && at >= lo && at <= hi)
      lines[0].markLine = {
        symbol: "none",
        silent: true,
        animation: false,
        lineStyle: { color: "#ffe54e", opacity: 0.8, width: 1, type: "dashed" },
        label: { show: false },
        data: [{ xAxis: at - lo }],
      };
    plot.setOption({
      animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      animationDuration: 380,
      textStyle: { fontFamily: "Exo 2" },
      legend: { type: "scroll", textStyle: { color: "#fff" }, top: 8 },
      tooltip: {
        trigger: heat ? "item" : "axis",
        renderMode: "richText",
        confine: true,
      },
      grid: {
        left: 12,
        right: 22,
        top: 58,
        bottom: heat ? 76 : 24,
        containLabel: true,
      },
      xAxis: { ...axis, type: "category", data: heat ? m.symbols : categories },
      yAxis: heat
        ? { ...axis, type: "category", data: m.symbols }
        : { ...axis, type: "value", scale: true },
      visualMap: heat
        ? {
            min: -1,
            max: 1,
            orient: "horizontal",
            bottom: 0,
            left: "center",
            inRange: { color: ["#963b43", "#17232f", "#187c74"] },
          }
        : undefined,
      series: lines,
    });
    if (!heat && !histogram)
      plot.getZr().on("click", (e) => {
        if (!plot.containPixel({ gridIndex: 0 }, [e.offsetX, e.offsetY]))
          return;
        const [i] = plot.convertFromPixel({ gridIndex: 0 }, [
          e.offsetX,
          e.offsetY,
        ]);
        if (dates[i]) select(lo + i);
      });
    return () => {
      ro.disconnect();
      plot.dispose();
    };
  }, [mode, kind, j, r, lo, hi, at]);
  if (mode === 5)
    return (
      <div className="eventList">
        <p>
          Published through {dateText(m.dates[r.clock])} · Historical context
        </p>
        {list.length === 0 && (
          <p>No sourced announcements in the revealed period.</p>
        )}
        {list.reverse().map((e) => {
          const i = publicationSession(m.dates, e);
          if (i < 0 || i > r.clock) return null;
          return (
            <article key={e.headline}>
              <button onClick={() => select(i)}>
                {e.publication_date}　{e.headline}
              </button>
              <p>{e.explanation}</p>
              <small>
                First eligible close · {dateText(m.dates[i])} · Portfolio{" "}
                {pct(all[i]?.returns)} · {m.symbols[0]}{" "}
                {i > 0 ? pct(m.prices[i][0] / m.prices[i - 1][0] - 1) : "—"}　
              </small>
              <a href={e.source_url} target="_blank" rel="noreferrer">
                Source ↗
              </a>
            </article>
          );
        })}
      </div>
    );
  return (
    <div className="lab">
      {reading && table.current && (
        <Readout
          {...view}
          table={table.current}
          title={choice + " · values"}
          close={() => read(false)}
        />
      )}
      <div className="row">
        <button
          className="action gold"
          onClick={() => {
            view.select(at);
            read(true);
          }}
        >
          Values
        </button>
        {mode === 1 && (
          <select
            aria-label="Instrument"
            value={j}
            onChange={(e) => J(+e.target.value)}
          >
            {m.symbols.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        )}
        {menus[mode].map((name, i) => (
          <button
            key={name}
            className="action"
            aria-pressed={kind === i}
            onClick={() => {
              view.select(at);
              K(i);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        ref={ref}
        className="ec"
        role="img"
        aria-label={
          choice +
          " through " +
          m.dates[hi] +
          ". Selected close " +
          m.dates[at] +
          ", " +
          sym +
          " " +
          money(m.prices[at][j], 2) +
          ", portfolio " +
          money(current.value, 2) +
          ", drawdown " +
          pct(current.draw)
        }
      />
      <small>
        {status}{" "}
        {mode === 2
          ? histogram
            ? " · Session count by return bucket"
            : kind === 6
              ? " · Sessions below the previous peak"
              : " · Percentages except Sharpe and correlation · 21 sessions / " +
                year +
                " annualized · 63-session correlations"
          : ""}
        {mode === 3
          ? kind === 2
            ? "Cumulative USD · Cash includes fees and interest"
            : "Percent of portfolio"
          : ""}
        {mode === 4
          ? (kind === 3 ? "Compounded return (%) · " : "") +
            "P&L " +
            money(current.profit) +
            " · Net invested " +
            money(current.net) +
            " · Return " +
            pct(current.performance - 1)
          : ""}
        　{dateText(m.dates[at])}
      </small>
    </div>
  );
}
