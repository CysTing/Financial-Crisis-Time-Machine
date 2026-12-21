import { useMemo, useRef, useState, useEffect, type PointerEvent } from "react";
import {
  ChevronsRight,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  VolumeX,
  Volume2,
  FolderOpen,
  Settings2,
} from "lucide-react";
import { crises, demo } from "./data.ts";
import { clamp, makeRun, money, type Run, type Market } from "./model.ts";
import { blend, sound, levels, tone } from "./sound.ts";
import Atmosphere, { Lightning } from "./Atmosphere.tsx";
export function Brand({ onClick }: { onClick: () => void }) {
  return (
    <button className="brand" onClick={onClick} aria-label="Time machine home">
      <img src="./orbit.svg" alt="" />
      <span>
        Financial
        <br />
        Time Machine
      </span>
    </button>
  );
}
export function Audio() {
  const [supported, setSupported] = useState(
    typeof AudioContext !== "undefined",
  );
  const [on, enable] = useState(false),
    [open, show] = useState(false);
  const [vol, V] = useState<[number, number]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem("ftm-vol") || "null");
      if (
        Array.isArray(v) &&
        v.length === 2 &&
        v.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
      )
        return [v[0], v[1]];
    } catch {
      /* Storage can be disabled. */
    }
    return [0.48, 0.5];
  });
  useEffect(() => {
    try {
      localStorage.setItem("ftm-vol", JSON.stringify(vol));
    } catch {
      /* Keep in memory. */
    }
    levels(...vol);
  }, [vol]);
  return (
    <div className="audio">
      <button
        disabled={!supported}
        title={
          supported ? undefined : "Web Audio is unavailable in this browser"
        }
        aria-label={
          !supported ? "Sound unavailable" : on ? "Sound off" : "Sound on"
        }
        aria-pressed={on}
        onClick={() => {
          if (!sound(!on)) {
            setSupported(false);
            return;
          }
          levels(...vol);
          tone("lock");
          enable(!on);
        }}
      >
        {on ? <Volume2 /> : <VolumeX />}
        <span>{!supported ? "No audio" : on ? "Sound on" : "Sound off"}</span>
      </button>
      {on && (
        <button aria-label="Sound settings" onClick={() => show(!open)}>
          <Settings2 size={16} />
        </button>
      )}
      {on && open && (
        <div className="volume">
          {["Music", "Effects"].map((n, i) => (
            <label key={n}>
              {n}
              <input
                type="range"
                min="0"
                max="1"
                step=".01"
                value={vol[i]}
                onChange={(e) =>
                  V(i ? [vol[0], +e.target.value] : [+e.target.value, vol[1]])
                }
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
export function DateFace({ day, click }: { day: string; click?: () => void }) {
  const d = new Date(day + "T00:00:00Z");
  return (
    <button
      disabled={!click}
      onClick={click}
      className="dateFace"
      aria-label={"Select date " + day}
    >
      <span>{day.slice(8)}</span>
      <small>
        {d.toLocaleString("en", { month: "short", timeZone: "UTC" })}
      </small>
      <span>{day.slice(0, 4)}</span>
    </button>
  );
}
function orbitLine(x: number) {
  return 478 + 121 * Math.sqrt(Math.max(0, 1 - ((x - 740) / 709) ** 2));
}
function Orb({
  m,
  index,
  select,
}: {
  m: Market;
  index: number;
  select: (n: number) => void;
}) {
  const x = 85 + (index / (m.dates.length - 1)) * 1305,
    y = orbitLine(x);
  const ref = useRef<SVGSVGElement>(null);
  const scrub = (e: PointerEvent<SVGSVGElement>) => {
    const el = ref.current!,
      rect = el.getBoundingClientRect();
    const n = Math.round(
      clamp((((e.clientX - rect.left) / rect.width) * 1480 - 85) / 1305) *
        (m.dates.length - 1),
    );
    if (n !== index) {
      if (Math.abs(n - index) > 3) tone();
      select(n);
    }
  };
  const pts = useMemo(() => {
    const v = m.prices.slice(0, index + 1).map((p) => p[0]),
      min = Math.min(...v),
      max = Math.max(...v);
    return v.map((p, i) => {
      const u = 85 + (i / (m.dates.length - 1)) * 1305;
      return [
        u,
        Math.min(orbitLine(u) - 6, 542 - (158 * (p - min)) / (max - min || 1)),
      ];
    });
  }, [m, index]);
  const path = "M" + pts.map((v) => v.join(",")).join(" L"),
    year = m.dates[index].slice(0, 4);
  const ticks = Array.from({ length: 133 }, (_, i) => {
    const t = (i / 132 - 0.5) * Math.PI * 0.962,
      u = 740 + 709 * Math.sin(t);
    return [u, orbitLine(u)];
  });
  return (
    <svg
      className="orb"
      ref={ref}
      viewBox="0 275 1480 405"
      preserveAspectRatio="none"
      role="slider"
      aria-label="Scrub trading day"
      aria-valuemin={0}
      aria-valuemax={m.dates.length - 1}
      aria-valuenow={index}
      aria-valuetext={m.dates[index]}
      tabIndex={0}
      onKeyDown={(e) => {
        if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          select(
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? m.dates.length - 1
                : clamp(
                    index + (e.key === "ArrowLeft" ? -1 : 1),
                    0,
                    m.dates.length - 1,
                  ),
          );
        }
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        scrub(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e);
      }}
    >
      <defs>
        <linearGradient id="metal">
          <stop stopColor="#608299" />
          <stop offset=".13" stopColor="#f7fcff" />
          <stop offset=".34" stopColor="#9ebaca" />
          <stop offset=".54" stopColor="white" />
          <stop offset=".82" stopColor="#8cb4c8" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <linearGradient id="cliff" x2="0" y2="1">
          <stop stopColor="#b9d5ed" stopOpacity=".35" />
          <stop offset=".24" stopColor="#243743" stopOpacity=".33" />
          <stop offset="1" stopColor="#080d11" stopOpacity=".03" />
        </linearGradient>
        <linearGradient
          id="beam"
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="290"
          x2="0"
          y2="610"
        >
          <stop stopColor="#fff500" stopOpacity="0" />
          <stop offset=".4" stopColor="#fff500" />
          <stop offset="1" stopColor="#fff500" />
        </linearGradient>
        <radialGradient id="glint">
          <stop stopColor="white" />
          <stop offset=".15" stopColor="#c2e7ff" stopOpacity=".85" />
          <stop offset="1" stopColor="#6cabd7" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d="M31 478v63 A709 121 0 0 0 1449 541v-63 A709 121 0 0 1 31 478"
        fill="#020607"
        stroke="url(#metal)"
        opacity=".89"
      />
      <ellipse
        cx="740"
        cy="478"
        rx="709"
        ry="121"
        fill="none"
        stroke="url(#metal)"
        strokeWidth="2.4"
        className="rim"
      />
      <path
        d={
          path +
          " L" +
          x +
          " " +
          y +
          " A709 121 0 0 1 85 " +
          orbitLine(85) +
          " Z"
        }
        fill="url(#cliff)"
      />
      {pts
        .filter((_, i) => i % 2 === 0)
        .map(([u, v], i) => (
          <line
            key={i}
            x1={u}
            x2={u - (26 * (u - 740)) / 709}
            y1={v}
            y2={orbitLine(u) - 2}
            stroke="#91c6ef"
            opacity={0.04 + 0.09 * Math.sin(i) ** 2}
          />
        ))}
      <path
        d={path}
        fill="none"
        stroke="#fff"
        strokeWidth="2.1"
        className="shine"
      />
      <path
        d="M31 478 A709 121 0 0 0 1449 478"
        fill="none"
        stroke="white"
        className="rim"
        strokeWidth="2"
      />
      {ticks.map(([u, v], i) => (
        <path
          key={i}
          d={
            "M" +
            u +
            " " +
            (v + 6) +
            "v" +
            (i % 11 === 0 ? 19 : i % 3 === 0 ? 12 : 8)
          }
          stroke="#edf9ff"
          opacity=".92"
          strokeWidth={i % 11 === 0 ? 3 : 1.4}
        />
      ))}
      <ellipse rx="74" ry="8" fill="url(#glint)">
        <animateMotion
          dur="13s"
          repeatCount="indefinite"
          path="M31 478A709 121 0 1 1 1449 478A709 121 0 1 1 31 478"
        />
      </ellipse>
      <path
        d={"M" + x + " 291V" + (y + 25)}
        stroke="#fff500"
        strokeWidth="3"
        className="beam"
      />
      <ellipse cx={x} cy={y} rx="15" ry="2.3" className="beam" fill="#fff600" />
      {[-1, 0, 1].map((offset) => {
        const u = clamp(x, 100, 1380) + offset * 358;
        return (
          u > 48 &&
          u < 1432 && (
            <text
              key={offset}
              x={u}
              y={orbitLine(u) + 52}
              textAnchor="middle"
              fill={offset ? "white" : "#fff500"}
              fontFamily="Orbitron"
              fontWeight="800"
              fontSize="25"
            >
              {+year + offset}
            </text>
          )
        );
      })}
    </svg>
  );
}
export function Dial({
  open,
  start,
}: {
  open: (panel: string) => void;
  start: (r: Run, m: Market) => void;
}) {
  const [scenario, S] = useState(0),
    [historical, setHistorical] = useState(true),
    [m, M] = useState<Market>(),
    [index, I] = useState(0),
    [mode, P] = useState<"Hardcore" | "Sandbox">("Hardcore"),
    [capital, C] = useState(100000);
  const [picker, D] = useState(false),
    [edit, E] = useState(false),
    [err, fail] = useState("");
  const c = crises[scenario],
    date = m?.dates[index] || c.date;
  const [cold, show] = useState(() => {
    try {
      if (sessionStorage.getItem("ftm-opened")) return false;
    } catch {
      /* Storage can be disabled. */
    }
    return;
    !matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    try {
      sessionStorage.setItem("ftm-opened", "1");
    } catch {
      /* No session storage. */
    }
    const t = setTimeout(() => show(false), 2300);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    let ok = true;
    M(undefined);
    fail("");
    demo(c.key, historical)
      .then((d) => {
        if (ok) {
          M(d);
          I(d.dates.indexOf(c.date));
        }
      })
      .catch((e) => {
        if (ok) fail(String(e));
      });
    return () => {
      ok = false;
    };
  }, [scenario, historical]);
  useEffect(() => {
    blend(0.72, scenario === 0 ? 0.19 : 0.05, 0.08);
  }, [scenario]);
  const change = (idx: number) => {
    tone("lock");
    S((idx + 3) % 3);
    D(false);
  };
  const progress = m ? index / (m.dates.length - 1) : 0.5;
  return (
    <main className="dial">
      <Atmosphere cursor={(85 + 1305 * progress) / 1480} water={0.43} />
      <Lightning active={!scenario} />
      <div className="homeHead">
        <Brand onClick={() => D(!picker)} />
        <button
          aria-label="Saved runs"
          className="library"
          onClick={() => open("Saved runs")}
        >
          <FolderOpen size={18} /> <span>Saved runs</span>
        </button>
      </div>
      <div className="hero">
        <button className="era" onClick={() => D(!picker)}>
          {c.name}
          <ChevronDown size={17} />
        </button>
        <DateFace day={date} click={() => D(!picker)} />
      </div>
      {m && <Orb m={m} index={index} select={I} />}
      {err && (
        <button className="alert" onClick={() => D(true)}>
          {err} · Choose source
        </button>
      )}
      <div className="edge">
        <button
          className="sourceSwitch"
          aria-label="Campaign data"
          onClick={() => D(true)}
        >
          {historical ? "VTSMX　/　Historical" : "SPY　/　Synthetic demo"} ▾
        </button>
        <span>
          Severity &nbsp; / &nbsp; {c.level} <i>{"▰".repeat(4 - scenario)}</i>
        </span>
      </div>
      <div className="scrub">
        <button
          aria-label="Previous crisis"
          onClick={() => change(scenario - 1)}
        >
          <ChevronLeft />
        </button>
        <button onClick={() => D(!picker)}>Scrub time</button>
        <button aria-label="Next crisis" onClick={() => change(scenario + 1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="console">
        <div className="capital">
          <span>Capital / USD</span>
          {edit ? (
            <input
              aria-label="Capital"
              type="number"
              autoFocus
              value={capital || ""}
              onChange={(e) => C(+e.target.value)}
              onBlur={() => {
                C(clamp(capital, 1, 1e12));
                E(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          ) : (
            <button onClick={() => E(true)}>{money(capital)}</button>
          )}
        </div>
        <button
          className="enter"
          disabled={!m}
          onClick={() => {
            if (m) {
              tone("lock");
              start(makeRun(m, mode, c.key, c.name, index, capital, 5), m);
            }
          }}
        >
          Enter {date.slice(0, 4)} <ChevronsRight strokeWidth={4} />
        </button>
        <div className="modeBox">
          <span>Mode</span>
          <div>
            {(["Hardcore", "Sandbox"] as const).map((v) => (
              <button
                key={v}
                aria-pressed={mode === v}
                onClick={() => {
                  tone();
                  P(v);
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>
      <button
        className="personalLink"
        onClick={() => open("Personal simulator")}
      >
        Personal simulator &nbsp; / &nbsp; 1970 – Today{" "}
        <ChevronRight size={15} />
      </button>
      {picker && (
        <div className="shade" onClick={() => D(false)}>
          <section
            className="panel compact"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row spread">
              <h2>Select a moment</h2>
              <button onClick={() => D(false)}>Close</button>
            </div>
            <div className="row">
              {["Historical", "Synthetic demo"].map((name, i) => (
                <button
                  key={name}
                  className="action"
                  aria-pressed={historical === (i === 0)}
                  onClick={() => setHistorical(i === 0)}
                >
                  {name}
                </button>
              ))}
            </div>
            {historical ? (
              <small>
                Actual US closes · VTSMX stocks and VBTLX bonds, plus MSFT, JPM,
                JNJ and KO. Reported distributions credit cash on their recorded
                dates. Simulated trades and fees. Data via{" "}
                <a
                  href="https://github.com/securities-js/market-data"
                  target="_blank"
                  rel="noreferrer"
                >
                  securities-js (CC BY 4.0)
                </a>
                .
              </small>
            ) : (
              <small>
                Generated prices for seven ETFs. The 60/40 portfolio holds SPY
                and AGG. This is a practice scenario.
              </small>
            )}
            {crises.map((k, i) => (
              <button
                key={i}
                className="option"
                onClick={() => {
                  if (i === scenario && m) I(m.dates.indexOf(c.date));
                  change(i);
                }}
              >
                {k.date.slice(0, 4)} &nbsp; {k.name}
              </button>
            ))}
            {m && (
              <label>
                Trading day
                <input
                  type="date"
                  min={m.dates[0]}
                  max={m.dates.at(-1)}
                  value={date}
                  onChange={(e) => {
                    const n = m.dates.findIndex((d) => d >= e.target.value);
                    if (n >= 0) I(n);
                  }}
                />
              </label>
            )}
            <p>
              Drag the ring to change the day. Earlier sessions use a monthly
              60/40 portfolio. Changing the data resets the starting date.
            </p>
            <button className="primary" onClick={() => D(false)}>
              Set date
            </button>
            <button
              className="option"
              onClick={() => {
                D(false);
                open("Personal simulator");
              }}
            >
              Explore 1970 – today / Import CSV
            </button>
          </section>
        </div>
      )}
      {cold && (
        <button className="cold" onClick={() => show(false)}>
          <small>15 &nbsp; SEP &nbsp; 2008</small>
          <strong>{crises[0].news}</strong>
          <small>Skip opening &nbsp; ›</small>
        </button>
      )}
    </main>
  );
}
