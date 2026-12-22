import { useEffect, useRef, useState } from "react";
import { Pause, Play, MoveLeft, ChevronsRight } from "lucide-react";
import { clockMix, rewindCue } from "./sound.ts";
import { surface, unit } from "./instrument.ts";
import { paintClock } from "./clockwork.ts";
import { settings, Scenery } from "./World.tsx";
import "./rewind.css";

// Context for the era, deliberately free of prices, results and trading instructions.
const memories = [
  ["Wall Street", "Subprime", "Lehman", "Layoffs", "Mortgage", "Foreclosure"],
  ["Wuhan", "Outbreak", "Pandemic", "Travel", "Isolation", "Vaccine"],
  ["Inflation", "Gas prices", "Groceries", "Rent", "Interest rates", "Pay day"],
];
const duration = 9.6;
const arrivals = [0.48, 1.23, 2.56, 3.24, 4.61, 5.27];
const settle = (x: number) => x * x * (3 - 2 * x);

export function Rewind({
  scene,
  date,
  finish,
  cancel,
}: {
  scene: number;
  date: string;
  finish: () => void;
  cancel: () => void;
}) {
  const [paused, setPause] = useState(false);
  const film = useRef<HTMLElement>(null),
    time = useRef(0),
    done = useRef(false);
  const finishOnce = () => {
    if (!done.current) {
      done.current = true;
      finish();
    }
  };
  const end = useRef(finishOnce);
  const origin = useRef(Date.now());
  end.current = finishOnce;
  useEffect(() => {
    const stage = film.current!,
      canvas = stage.querySelector("canvas")!;
    const words = stage.querySelectorAll<HTMLElement>(".memory");
    const calendar = stage.querySelector("time")!,
      progress = stage.querySelector<HTMLElement>(".filmProgress")!;
    const final = Date.parse(date + "T00:00Z"),
      today = origin.current;
    const format = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    let frame = 0,
      view = surface(canvas),
      previous = performance.now();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let silence: () => void;
    const over = () => end.current();
    const paint = (t: number) => {
      const u = settle(unit((t - 0.36) / 7.6));
      const position = final + (today - final) * (1 - u);
      const value = format.format(position).replace("Sept", "Sep");
      if (calendar.textContent !== value) calendar.textContent = value;
      paintClock(view, t, u, settings[scene + 1]);
      stage.style.setProperty("--appear", String(settle(unit(t / 0.77))));
      words.forEach((el, i) => {
        const age = t - arrivals[i],
          easeIn = 1 - (1 - unit(age / 0.56)) ** 3,
          easeOut = unit((age - 1.29) / 0.65) ** 2;
        const z =
          1 - 0.22 * (1 - easeIn) + 0.028 * unit(age / 1.65) + 0.18 * easeOut;
        const side = i % 2 ? 1 : -1;
        const alpha = unit(age / 0.37) * (1 - unit((age - 1.42) / 0.44));
        el.style.opacity = String(alpha);
        if (!alpha) return;
        el.style.transform =
          "translate(-50%,-50%) translate(" +
          (z - 1) * side * 18 +
          "cqw," +
          (z - 1) * side * 19 +
          "cqh) scale(" +
          z +
          ")";
        el.style.filter = "blur(" + (1 - easeIn + easeOut) * 4 + "px)";
        el.style.setProperty("--ink", String(unit((age - 0.54) / 0.24)));
      });
      calendar.style.opacity = String(unit((t - 0.4) / 0.66));
      stage.style.setProperty(
        "--exit",
        String(settle(unit((t - 8.88) / 0.72))),
      );
      stage.style.setProperty(
        "--arrive",
        String(settle(unit((t - 7.36) / 0.86))),
      );
      progress.style.transform = "scaleX(" + unit(t / duration) + ")";
    };
    function next(now: number) {
      if (done.current) return;
      const last = time.current;
      const t = (time.current =
        last + Math.min(0.12, Math.max(0, (now - previous) / 1000)));
      previous = now;
      if (t >= duration || motion.matches) {
        over();
        return;
      }
      paint(t);
      if (last === 0) rewindCue("draw", 1);
      const tick = (s: number) => Math.floor(1.66 * s + 0.55 * s * s);
      if (t < 7.84 && tick(last) !== tick(t))
        rewindCue("tick", 0.76 + t * 0.108);
      for (let i = 0; i < arrivals.length; i++) {
        if (last < arrivals[i] && t >= arrivals[i])
          rewindCue("turn", [1, 1.5, 1.19, 1.78, 1.33, 2][i]);
      }
      if (last < 7.91 && t >= 7.91) rewindCue("land", 1);
      frame = requestAnimationFrame(next);
    }
    function resume() {
      cancelAnimationFrame(frame);
      previous = performance.now();
      silence = clockMix(paused || document.hidden);
      if (!paused && !document.hidden) frame = requestAnimationFrame(next);
    }
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
      }
      if (
        e.code === "Space" &&
        !(e.target instanceof HTMLButtonElement) &&
        !(e.target instanceof HTMLInputElement)
      ) {
        e.preventDefault();
        setPause((v) => !v);
      }
    }
    const resize = new ResizeObserver(() => {
      view = surface(canvas);
      paint(time.current);
    });
    resize.observe(canvas);
    window.addEventListener("keydown", keys);
    document.addEventListener("visibilitychange", resume);
    motion.addEventListener("change", over);
    resume();
    return () => {
      silence();
      resize.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", resume);
      motion.removeEventListener("change", over);
      window.removeEventListener("keydown", keys);
    };
  }, [date, scene, paused]);
  return (
    <section
      className="timeFilm"
      aria-label={"Rewinding to " + date}
      ref={film}
    >
      <Scenery file={settings[scene + 1].file} />
      <div className="reverseDial" aria-hidden>
        <canvas />
        <time dateTime={date} />
      </div>
      <div className="memories" aria-hidden>
        {memories[scene].map((word) => (
          <span
            key={word}
            className={"memory" + (word === "Travel" ? " cancelled" : "")}
          >
            <b>{word}</b>
          </span>
        ))}
      </div>

      <button className="backFilm" onClick={cancel}>
        <MoveLeft /> Back
      </button>
      <div className="filmActions">
        <button
          aria-label={paused ? "Resume rewind" : "Pause rewind"}
          onClick={() => setPause((v) => !v)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        <button onClick={finishOnce} aria-label="Skip rewind">
          Skip <ChevronsRight />
        </button>
      </div>
      <div className="filmProgress" />
    </section>
  );
}
