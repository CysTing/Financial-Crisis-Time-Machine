import { useEffect, useRef, useState } from "react";
import {
  VolumeX,
  Volume2,
  FolderOpen,
  Settings2,
  UserRound,
  MoveLeft,
  Rewind as RewindIcon,
} from "lucide-react";
import { crises, demo } from "./data.ts";
import { clamp, makeRun, money, type Run, type Market } from "./model.ts";
import { tone, levels, sound, isSoundEnabled, ambience } from "./sound.ts";
import { Panel } from "./Setup.tsx";
import { World, TradingRing, settings } from "./World.tsx";
import { Rewind } from "./Rewind.tsx";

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
  const [on, enable] = useState(isSoundEnabled),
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
    <div
      className="audio"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault();
          e.stopPropagation();
          show(false);
        }
      }}
    >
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
          show(false);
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

function Monogram() {
  return (
    <div className="monogram" aria-hidden>
      <img src="./orbit.svg" alt="" />
      FTM
    </div>
  );
}

export function Dial({
  open,
  start,
}: {
  open: (panel: string) => void;
  start: (r: Run, m: Market) => void;
}) {
  const [scenario, S] = useState(-1),
    [historical, setHistorical] = useState(true),
    [m, M] = useState<Market>(),
    [index, I] = useState(0),
    [mode, P] = useState<"Hardcore" | "Sandbox">("Hardcore"),
    [capital, C] = useState(100000),
    [retry, retryFetch] = useState(0),
    [picker, D] = useState(false),
    [edit, E] = useState(false),
    [err, fail] = useState(""),
    [rewinding, wind] = useState(false);
  const c = crises[scenario],
    overview = !c,
    setting = settings[scenario + 1],
    date = m?.dates[index] || c?.date;
  const focus = useRef<string>(""),
    spot = useRef<HTMLElement>(null),
    hovered = useRef(-1);
  const change = (idx: number) => {
    if (scenario !== idx) {
      M(undefined);
      I(0);
      fail("");
    } else if (m && c) I(m.dates.indexOf(c.date));
    hovered.current = -1;
    focus.current = idx < 0 ? ".epoch-" + scenario : ".back";
    S(idx);
    D(false);
    E(false);
  };
  useEffect(() => {
    if (!c) return;
    let ok = true;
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
  }, [c, historical, retry]);
  useEffect(() => {
    if (focus.current)
      spot.current
        ?.querySelector<HTMLElement>(focus.current)
        ?.focus({ preventScroll: true });
    focus.current = "";
  }, [scenario, rewinding]);
  useEffect(() => {
    if (!rewinding) return ambience(scenario);
  }, [scenario, rewinding]);
  const launch = () => {
    if (m)
      start(
        makeRun(m, mode, c.key, c.name, index, clamp(capital, 1, 1e12), 5),
        m,
      );
  };
  const confirm = () => {
    if (!m) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      tone("lock");
      launch();
    } else wind(true);
  };
  return (
    <main
      ref={spot}
      className="gateway"
      data-scene={setting.file}
      style={
        {
          "--accent": setting.accent,
          "--light": setting.light,
        } as React.CSSProperties
      }
      onKeyDown={(e) => {
        if (e.key === "Escape" && !picker && !overview && !rewinding && !edit)
          change(-1);
      }}
    >
      {!rewinding && <World scene={scenario} hovered={hovered} />}
      <header className="timeHead">
        {!rewinding &&
          (overview ? (
            <Monogram />
          ) : (
            <button className="back" onClick={() => change(-1)}>
              <MoveLeft strokeWidth={1.4} />
              All crises
            </button>
          ))}
        {!rewinding && (
          <>
            <button
              className="shortcut"
              aria-label="Personal simulator"
              onClick={() => open("Personal simulator")}
            >
              <UserRound />
              <span>Personal simulator</span>
            </button>
            <button
              className="shortcut"
              aria-label="Saved runs"
              onClick={() => open("Saved runs")}
            >
              <FolderOpen />
              <span>Saved runs</span>
            </button>
          </>
        )}
        <Audio />
      </header>
      {rewinding ? (
        <Rewind
          scene={scenario}
          date={date}
          finish={launch}
          cancel={() => {
            focus.current = ".rewindAction";
            wind(false);
          }}
        />
      ) : overview ? (
        <>
          <div className="skyCopy">
            <h1>
              Financial
              <br />
              <span>Time Machine</span>
            </h1>
            <div className="inscription">Select a crisis</div>
          </div>
          <nav aria-label="Crisis timeline" className="epochs">
            {crises.map((k, i) => (
              <button
                key={k.key}
                className={"epoch epoch-" + i}
                onClick={() => change(i)}
                onPointerEnter={() => {
                  hovered.current = i;
                }}
                onPointerLeave={() => {
                  hovered.current = -1;
                }}
                onFocus={() => {
                  hovered.current = i;
                }}
                onBlur={() => {
                  hovered.current = -1;
                }}
                onKeyDown={(e) => {
                  if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
                    const next = (i + (e.key === "ArrowRight" ? 1 : 2)) % 3;
                    spot.current
                      ?.querySelector<HTMLElement>(".epoch-" + next)
                      ?.focus();
                  }
                }}
              >
                <strong>{k.date.slice(0, 4)}</strong>
                <span>{settings[i + 1].title}</span>
              </button>
            ))}
          </nav>
        </>
      ) : (
        <div className="selection" key={c.key}>
          <div className="skyCopy">
            <h1 className="inscription">{setting.title}</h1>
            <DateFace day={date} click={() => D(true)} />
            <div className="intensity" aria-label={"Severity " + c.level}>
              <span aria-hidden>{"╱".repeat(4 - scenario)}</span>
              {c.level}
            </div>
          </div>
          {m && (
            <TradingRing
              m={m}
              index={index}
              select={I}
              color={setting.accent}
            />
          )}
          {err && (
            <button className="alert" onClick={() => D(true)}>
              {err} · Choose source
            </button>
          )}
          <div className="launchDeck">
            <div className="capital">
              <span className="inscription">Capital</span>
              {edit ? (
                <input
                  aria-label="Capital"
                  type="number"
                  min={1}
                  max={1e12}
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

            <button className="rewindAction" disabled={!m} onClick={confirm}>
              <RewindIcon fill="currentColor" strokeWidth={0.5} />
              {m
                ? "Rewind to " + date.slice(0, 4)
                : err
                  ? "Unavailable"
                  : "Loading…"}
            </button>
            <div className="modeBox">
              {(["Hardcore", "Sandbox"] as const).map((v) => (
                <button
                  key={v}
                  aria-label={v}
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
          <button
            className="sourceSwitch"
            aria-label="Campaign data"
            onClick={() => D(true)}
          >
            {historical ? "Historical" : "Synthetic demo"}
          </button>
        </div>
      )}
      {picker && (
        <Panel title="Select a moment" close={() => D(false)}>
          <div className="row">
            {["Historical", "Synthetic demo"].map((name, i) => (
              <button
                key={name}
                className="action"
                aria-pressed={historical === (i === 0)}
                onClick={() => {
                  if (historical !== (i === 0) || err) {
                    M(undefined);
                    if (err) retryFetch((n) => n + 1);
                    fail("");
                    setHistorical(i === 0);
                  }
                }}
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
              Generated prices for seven ETFs. The 60/40 portfolio holds SPY and
              AGG. This is a practice scenario.
            </small>
          )}
          {crises.map((k, i) => (
            <button
              key={i}
              className="option"
              onClick={() => {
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
        </Panel>
      )}
    </main>
  );
}
