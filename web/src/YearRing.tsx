import { useState, type PointerEvent } from "react";
import { clamp } from "./model.ts";

export function YearRing({
  windows,
  limit,
  from,
  to,
  change,
}: {
  windows: [string, string][];
  limit: string;
  from: string;
  to: string;
  change: (a: string, b: string) => void;
}) {
  const [end, pick] = useState(false);
  const today = limit,
    year = +today.slice(0, 4);
  const a = clamp(+from.slice(0, 4), 1970, year),
    b = clamp(+to.slice(0, 4), 1970, year);
  const selected = end ? b : a;
  const inYear = (y: number) =>
    windows.filter(([x, z]) => +x.slice(0, 4) <= y && +z.slice(0, 4) >= y);
  const choose = (y: number) => {
    const candidates = inYear(y);
    const last = candidates.at(-1)?.[1],
      first = candidates[0]?.[0];
    if (end)
      change(
        from,
        last?.startsWith(String(y)) ? last : y === year ? today : y + "-12-31",
      );
    else change(first?.startsWith(String(y)) ? first : y + "-01-01", to);
  };
  const go = (e: PointerEvent<SVGSVGElement>) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    const angle = Math.atan2(p.x - 160, 151 - p.y);
    if (angle >= -1.68 && angle <= 1.68)
      choose(
        clamp(
          Math.round(1970 + (angle / Math.PI + 0.5) * (year - 1970)),
          end ? a : 1970,
          end ? year : b,
        ),
      );
  };
  return (
    <details className="years">
      <summary>
        Time dial · {from || "From"} — {to || "Through"}
      </summary>
      <div className="row filters">
        {["First year", "Last year"].map((k, i) => (
          <button
            key={k}
            className="action"
            onClick={() => pick(!!i)}
            aria-pressed={end === !!i}
          >
            {k}
          </button>
        ))}
      </div>
      <svg
        viewBox="0 0 320 165"
        role="slider"
        tabIndex={0}
        aria-label={end ? "Last year" : "First year"}
        aria-valuenow={selected}
        aria-valuemin={end ? a : 1970}
        aria-valuemax={end ? year : b}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          go(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) go(e);
        }}
        onKeyDown={(e) => {
          if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
            e.preventDefault();
            choose(
              clamp(
                selected + (e.key === "ArrowRight" ? 1 : -1),
                end ? a : 1970,
                end ? year : b,
              ),
            );
          }
        }}
      >
        <path d="M29 151 A131 131 0 0 1 291 151" fill="none" stroke="#526b7b" />
        {Array.from({ length: year - 1969 }, (_, i) => {
          const y = 1970 + i,
            x = (i / (year - 1970)) * Math.PI,
            major = y % 10 === 0 || y === year;
          const pos = (radius: number) => ({
            x: 160 - radius * Math.cos(x),
            y: 151 - radius * Math.sin(x),
          });
          const p = pos(131),
            q = pos(y === selected ? 94 : major ? 107 : 119),
            label = pos(147);
          return (
            <g key={i} fill={y >= a && y <= b ? "#e9c18a" : "#b8c6d2"}>
              {!!windows.length && (
                <circle
                  cx={pos(88).x}
                  cy={pos(88).y}
                  r="1.55"
                  fill={inYear(y).length ? "#cbbe96" : "#435363"}
                />
              )}
              <line
                x1={p.x}
                x2={q.x}
                y1={p.y}
                y2={q.y}
                stroke={
                  y === selected
                    ? "white"
                    : y >= a && y <= b
                      ? "#e9c18a"
                      : "#7b8f9c"
                }
                strokeWidth={y === selected ? 3 : 1}
              />
              {major && (
                <text
                  x={label.x}
                  y={label.y + 3}
                  textAnchor="middle"
                  fontSize="10"
                >
                  {y}
                </text>
              )}
            </g>
          );
        })}
        <text
          x="160"
          y="127"
          fill="#eef6ff"
          fontFamily="Libre Caslon Display, Georgia, serif"
          fontSize="42"
          textAnchor="middle"
        >
          {selected}
        </text>
        <text
          x="160"
          y="148"
          fill="#e9c18a"
          fontSize="10"
          textAnchor="middle"
          letterSpacing="3"
        >
          {end ? "END" : "START"}
        </text>
      </svg>
      <small>
        Drag a year or use the arrow keys. Fine-tune the exact dates below.
        {windows.length
          ? "Turquoise dots mark years with shared history. The dial snaps to available dates within a year."
          : "Available history varies by instrument."}
      </small>
    </details>
  );
}
