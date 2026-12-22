import {
  useMemo,
  useRef,
  useEffect,
  type RefObject,
  type PointerEvent,
} from "react";
import { clamp, type Market } from "./model.ts";
import {
  surface,
  oval,
  glow,
  seed,
  wave,
  unit,
  tau,
  type Brush,
} from "./instrument.ts";
import { tone, thunder } from "./sound.ts";
import { waterfront } from "./waterfront.ts";

export const settings = [
  { file: "horizon", title: "", accent: "#b09b7b", light: "#ead9bd" },
  {
    file: "wall",
    title: "Financial crisis",
    accent: "#bc897a",
    light: "#ebc7b3",
  },
  { file: "pandemic", title: "Pandemic", accent: "#96aaa4", light: "#d9dfd6" },
  { file: "rates", title: "Rate shock", accent: "#c3a073", light: "#ede0c4" },
];

export function Scenery({ file }: { file: string }) {
  return (
    <picture className="scenery" data-plate={file} aria-hidden>
      <source
        media="(aspect-ratio < 1/1)"
        srcSet={"./scenes/" + file + "-tall.webp"}
      />
      <img
        alt=""
        src={"./scenes/" + file + ".webp"}
        fetchPriority={file === "horizon" ? "high" : "auto"}
      />
    </picture>
  );
}

// Clock graduations share an axis with the eclipse, even on the portrait plates.
export function graduations(
  c: Brush,
  radius: number,
  metal: string,
  light: string,
  full = false,
) {
  const r = radius;
  const sweep = full ? Math.PI : Math.PI * 0.665;
  c.save();
  c.lineCap = "round";
  for (const [size, thickness, alpha] of [
    [1.28, 0.8, 0.69],
    [1.144, 1.05, 0.92],
    [1.01, 1.05, 0.83],
    [0.996, 0.46, 0.79],
    [0.965, 0.55, 0.4],
  ]) {
    c.strokeStyle = metal;
    c.globalAlpha = alpha;
    c.lineWidth = thickness;
    c.beginPath();
    c.arc(0, 0, r * size, -Math.PI / 2 - sweep, -Math.PI / 2 + sweep);
    c.stroke();
  }
  for (let n = -180; n < 180; n++) {
    const a = (n * tau) / 360;
    if (Math.abs(a) > sweep) continue;
    c.save();
    c.rotate(a);
    const major = n % 15 === 0,
      minor = n % 5 === 0;
    c.globalAlpha =
      (major ? 0.99 : minor ? 0.95 : 0.74) *
      (full ? 1 : unit((sweep - Math.abs(a)) * 9));
    c.strokeStyle = minor ? light : metal;
    c.lineWidth = Math.max(0.58, (major ? 0.005 : minor ? 0.0036 : 0.0027) * r);
    c.beginPath();
    c.moveTo(0, -1.012 * r);
    c.lineTo(0, -r * (major ? 1.073 : minor ? 1.047 : 1.03));
    if (n % 2 === 0 || major) {
      c.moveTo(0, -0.987 * r);
      c.lineTo(0, -r * (major ? 0.936 : minor ? 0.952 : 0.976));
    }
    if (n % 5 === 0) {
      c.moveTo(0, -r * 1.145);
      c.lineTo(0, -r * (major ? 1.16 : 1.149));
    }
    c.stroke();
    if (minor) {
      c.fillStyle = light;
      c.fillRect(-0.65, -r * 1.235, 1.3, 1.3);
    }
    c.restore();
  }
  c.restore();
}

export function hand(
  c: Brush,
  length: number,
  angle: number,
  light: string,
  width = 1,
) {
  const r = length / 168;
  c.save();
  c.rotate(angle);
  c.scale(r * width, r);
  const g = c.createLinearGradient(-6, 0, 6, 0);
  ["#392c24", "#977355", light, "#fff5e5", "#ad8962", "#392e23"].forEach(
    (a, i) => g.addColorStop(i / 5, a),
  );
  c.fillStyle = g;
  c.shadowOffsetY = 2;
  c.shadowBlur = 6;
  c.shadowColor = "#070707da";
  c.beginPath();
  c.moveTo(0, -172);
  for (const [x, y] of [
    [1, -156],
    [4, -153],
    [1, -148],
    [1, -130],
    [3, -125],
    [1, -122],
    [3, -17],
    [5, -6],
    [0, 25],
    [-5, -6],
    [-3, -17],
    [-1, -122],
    [-3, -125],
    [-1, -130],
    [-1, -148],
    [-4, -153],
    [-1, -156],
  ])
    c.lineTo(x, y);
  c.closePath();
  c.fill();
  oval(c, 0, 0, 10, 10, "#36271d", 1.5, g);
  oval(c, 0, 0, 6.5, 6.5, light, 1, "#261913");
  oval(c, -1, -1, 2, 2, "", 0, light);
  c.restore();
}

// Perspective projection of the trading plane. Equal angles give closer, finer marks at the far edge.
function drawPlane(c: Brush, w: number, h: number, scene: number) {
  const radius = w * (w < h ? 0.492 : 0.48),
    depth = h * 0.084,
    origin = h * 0.57,
    lens = 0.402;
  const project = (a: number, r: number) => {
    const z = Math.cos(a) * r,
      scale = 1 / (1 - lens * z);
    return [
      w / 2 + radius * 0.916 * Math.sin(a) * r * scale,
      origin + depth * z * scale,
    ] as const;
  };
  const { accent, light } = settings[scene + 1];
  const unitW = Math.max(0.72, Math.min(w / 1586, h / 992));
  const metal = c.createLinearGradient(0, 0.51 * h, 0, 0.72 * h);
  metal.addColorStop(0, accent + "73");
  metal.addColorStop(0.35, accent + "ab");
  metal.addColorStop(0.85, light);
  metal.addColorStop(1, accent);
  const circle = (
    r: number,
    width: number,
    a: number,
    dy = 0,
    dark = false,
  ) => {
    c.beginPath();
    for (let i = 0; i <= 400; i++) {
      const [x, y] = project((tau * i) / 400, r);
      c.lineTo(x, y + dy);
    }
    c.globalAlpha = a;
    c.strokeStyle = dark ? "#130f0d" : metal;
    c.lineWidth = width * unitW;
    c.stroke();
  };
  c.save();
  c.save();
  c.beginPath();
  c.rect(0, h * 0.577, w, h * 0.25);
  c.clip();
  circle(1, 9, 0.72, h * 0.005, true);
  circle(0.986, 13, 0.72, 0, true);
  c.restore();
  for (const [r, v, b] of [
    [1, 1.7, 0.91],
    [0.994, 0.88, 0.75],
    [0.961, 0.9, 0.78],
    [0.929, 0.7, 0.6],
    [0.85, 1.1, 0.81],
    [0.84, 0.72, 0.62],
    [0.736, 0.68, 0.63],
    [0.57, 0.86, 0.73],
    [0.505, 0.65, 0.48],
    [0.39, 0.62, 0.72],
    [0.295, 0.7, 0.53],
    [0.202, 0.8, 0.46],
  ])
    circle(r, v, b);
  c.strokeStyle = metal;
  for (let j = 0; j < 720; j++) {
    if ((w < 700 && j % 2) || (w < 460 && j % 3)) continue;
    const a = (j * tau) / 720,
      major = j % 20 === 0,
      mid = j % 5 === 0;
    c.beginPath();
    c.moveTo(...project(a, 0.989));
    c.lineTo(...project(a, major ? 0.9 : mid ? 0.929 : 0.953));
    if (j % 2 === 0) {
      c.moveTo(...project(a, 0.851));
      c.lineTo(...project(a, major ? 0.81 : 0.839));
    }
    if (mid) {
      c.moveTo(...project(a, 0.572));
      c.lineTo(...project(a, major ? 0.527 : 0.552));
      c.moveTo(...project(a, 0.738));
      c.lineTo(...project(a, major ? 0.72 : 0.73));
    }
    c.globalAlpha =
      (major ? 0.94 : mid ? 0.84 : 0.61) * (0.69 + 0.25 * Math.cos(a));
    c.lineWidth = (major ? 2.3 : mid ? 1.3 : 0.76) * unitW;
    c.stroke();
    if (major) {
      c.beginPath();
      c.moveTo(...project(a, 0.225));
      c.lineTo(...project(a, 0.994));
      c.globalAlpha = 0.26;
      c.lineWidth = 0.8 * unitW;
      c.stroke();
    }
  }
  c.restore();
}
function star(c: Brush, x: number, y: number, r: number, col: string) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(0, -1.4);
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(0.08, -0.09, 1, 0);
    c.rotate(Math.PI / 2);
  }
  c.fill();
  c.restore();
}

// The three concentrations of reflected light sit below their corresponding year controls.
function marker(
  c: Brush,
  w: number,
  h: number,
  i: number,
  t: number,
  focus: number,
) {
  const tall = w < h,
    side = i !== 1;
  const x = w * (0.5 + (i - 1) * (tall ? 0.326 : 0.3015)),
    y = h * (side ? (tall ? 0.629 : 0.642) : tall ? 0.676 : 0.671);
  const s = Math.min(h, w * (tall ? 1.31 : 0.7)),
    light = settings[i + 1].light,
    color = settings[i + 1].accent;
  const pulse = Math.min(1, 0.81 + wave(t * 1.7 + 3 * i) * 0.19 + 0.24 * focus);
  const r = s * (0.0142 + 0.0045 * focus);
  c.save();
  c.globalAlpha = pulse;
  glow(c, x, y, 6 * r, 5 * r, color, 0.41);
  glow(c, x, y, r * 1.8, r * 3.6, light, 0.45);
  for (let j = 0; j < 3; j++) {
    const age = ((j + t * 0.35) % 3) / 3;
    const size = r * (2.28 + 3.66 * age);
    c.globalAlpha = pulse * (0.37 + 0.57 * Math.sin(age * Math.PI));
    oval(
      c,
      x,
      y,
      size,
      size * 0.294,
      color,
      Math.max(0.6, s * 0.0012 * (1 - j * 0.21)),
    );
  }
  c.globalAlpha = pulse;
  const shaft = c.createLinearGradient(x, y - s * 0.139, x, y + r * 3);
  shaft.addColorStop(0, color + "00");
  shaft.addColorStop(0.58, color);
  shaft.addColorStop(0.8, light);
  shaft.addColorStop(1, color + "00");
  c.fillStyle = shaft;
  c.fillRect(x - 0.92, y - s * 0.139, 1.84, s * 0.139 + r * 3);
  c.shadowColor = color;
  c.shadowBlur = 12;
  star(c, x, y, r, light);
  c.shadowBlur = 0;
  // Narrow horizontal highlights at varying depths, with waves passing under the fixed pointers.
  const band = tall ? (side ? 0.776 : 0.819) : side ? 0.787 : 0.818;
  glow(c, x, h * band + 0.017 * h, 4.1 * r, 3.8 * r, color, 0.114);
  c.globalCompositeOperation = "screen";
  for (let j = 0; j < 160; j++) {
    const d = seed(j * 5 + 1) ** 1.4,
      amp = 1 - d;
    const drift =
      (seed(j + 19) - 0.5) * (3 + d * 5) + 0.51 * Math.sin(t * 1.32 + j);
    const length = r * (0.14 + seed(j + 12) * 1.19) * (1 + d);
    c.globalAlpha =
      pulse *
      amp *
      (0.12 + 0.61 * wave(j * 7.2 + t * 2.3)) *
      Math.exp(-drift * drift * 0.29);
    c.fillStyle = j % 4 ? color : light;
    const px = x + r * drift,
      py = h * band + (tall ? 0.103 : 0.131) * h * d;
    c.strokeStyle = c.fillStyle;
    c.lineWidth = Math.max(0.69, s * 0.00165);
    c.beginPath();
    c.moveTo(px - length * 0.5, py);
    c.quadraticCurveTo(
      px,
      py + Math.cos(t + j) * r * 0.23,
      px + length * 0.5,
      py - r * 0.084,
    );
    c.stroke();
  }
  c.restore();
}

export function World({
  scene,
  hovered,
}: {
  scene: number;
  hovered: RefObject<number>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      image =
        canvas.parentElement!.querySelector<HTMLImageElement>(".lit img")!,
      reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const fixed = document.createElement("canvas"),
      metal = settings[scene + 1];
    let scenery: ReturnType<typeof waterfront>,
      view = surface(canvas),
      frame = 0,
      elapsed = 0,
      last = 0,
      lightning = -1,
      angle = 0;
    const emphasis = [0, 0, 0];
    function projectSky(w: number, h: number) {
      const tall = w < h;
      const r = tall
        ? Math.min(0.216 * h, Math.max(0.194 * h, 0.34 * w))
        : 0.322 * h;
      return {
        x: w * 0.5,
        y: h * (tall ? 0.309 : 0.354),
        rx: tall ? r : Math.min(0.201 * w, r * 1.17),
        ry: r,
      };
    }
    function prepare() {
      view = surface(canvas);
      const { w, h, d } = view;
      fixed.width = canvas.width;
      fixed.height = canvas.height;
      if (!w || !h) return;
      scenery = reduced.matches ? undefined : waterfront(image, scene, w, h);
      const c = fixed.getContext("2d")!;
      c.setTransform(d, 0, 0, d, 0, 0);
      const { x, y, rx, ry } = projectSky(w, h);
      c.save();
      c.translate(x, y);
      c.scale(rx / ry, 1);
      graduations(c, ry, metal.accent, metal.light);
      c.restore();
      drawPlane(c, w, h, scene);
    }
    function paint(now: number) {
      const { w, h, c } = view;
      if (!w || !h) return;
      // Keep the first impact in view even when the picture is slow to
      // decode or the player switches tabs during a collapse.
      if (last && scenery) elapsed += (now - last) / 1000;
      last = now;
      const tall = w < h,
        home = scene < 0,
        t = reduced.matches ? 0 : elapsed;
      const { x, y, rx, ry } = projectSky(w, h);
      c.clearRect(0, 0, w, h);
      if (scenery && t > 0) {
        scenery(c, t);
        if (t < 0.79) {
          c.save();
          c.globalCompositeOperation = "destination-in";
          c.globalAlpha = t / 0.79;
          c.fillRect(0, 0, w, h);
          c.restore();
        }
      }
      c.drawImage(fixed, 0, 0, w, h);
      // Confine each strike to the two cloud banks above the exchange.
      if (scene === 0 && t > 0) {
        const cycle = t % 9.4,
          n = Math.floor(t / 9.4);
        if (cycle > 0.69 && cycle < 1.89) {
          const alpha =
            Math.exp(-(((cycle - 0.95) * 6) ** 2)) +
            0.36 * Math.exp(-(((cycle - 1.37) * 10) ** 2));
          glow(
            c,
            w * 0.847,
            h * 0.164,
            w * 0.225,
            h * 0.34,
            "#dfbfb2",
            alpha * 0.41,
          );
          glow(
            c,
            w * 0.216,
            h * 0.058,
            w * 0.171,
            h * 0.22,
            "#dcae9a",
            alpha * 0.33,
          );
          if (lightning !== n && cycle > 1) {
            thunder();
            lightning = n;
          }
        }
      }
      const target = home ? hovered.current : -1;
      angle += ((target < 0 ? 0 : (target - 1) * 0.41) - angle) * 0.14;
      for (let j = 0; j < 28; j++) {
        const a = j * 2.4 + t * (j % 2 ? 0.016 : -0.012),
          r = j % 2 ? 1.144 : 1.28;
        if (Math.cos(a) < -0.42) continue;
        const px = x + Math.sin(a) * rx * r,
          py = y - Math.cos(a) * ry * r;
        const b = Math.max(
          0.9,
          ry * (j % 7 === 0 ? 0.025 : j % 3 === 0 ? 0.014 : 0.008),
        );
        if (py < h * 0.072 && Math.abs(px - w * 0.5) > w * 0.143) continue;
        const g = c.createRadialGradient(
          px - b * 0.32,
          py - b * 0.5,
          0.01,
          px,
          py,
          b,
        );
        g.addColorStop(0, "#faf3e3");
        g.addColorStop(0.34, metal.light);
        g.addColorStop(0.68, metal.accent);
        g.addColorStop(1, "#32251e");
        oval(c, px, py, b, b, metal.accent, 0.68, g);
      }

      c.save();
      c.translate(x, h * (tall ? 0.188 : 0.179));
      hand(
        c,
        h * (tall ? 0.105 : 0.168),
        angle + 0.012 * Math.sin(t * 0.85),
        metal.light,
      );
      c.restore();
      c.save();
      for (let j = 0; j < 92; j++) {
        const a = seed(j + 5) * tau + t * 0.006,
          dist = 1.05 + 0.24 * seed(j + 144);
        const px = x + Math.cos(a) * rx * dist,
          py = y + Math.sin(a) * ry * dist;
        if (py > h * 0.5) continue;
        c.globalAlpha = wave(t * 0.93 + j) * 0.68;
        c.fillStyle = metal.light;
        c.fillRect(px, py, 1.25, 1.36);
      }
      c.restore();
      if (home) {
        for (let j = 0; j < 3; j++) {
          emphasis[j] += ((target === j ? 1 : 0) - emphasis[j]) * 0.18;
          marker(c, w, h, j, t, emphasis[j]);
        }
        const d = Math.min(w, h);
        c.save();
        c.translate(w * 0.5, h * 0.954);
        c.strokeStyle = metal.accent;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(-0.19 * d, 0);
        c.lineTo(-0.026 * d, 0);
        c.moveTo(0.026 * d, 0);
        c.lineTo(0.19 * d, 0);
        c.stroke();
        star(c, 0, 0, 0.009 * d, metal.light);
        c.restore();
      }
    }
    function step(now: number) {
      if (now - last >= 1000 / 32) paint(now);
      frame = requestAnimationFrame(step);
    }
    function reset() {
      cancelAnimationFrame(frame);
      last = 0;
      if (document.hidden) return;
      prepare();
      paint(performance.now());
      if (!reduced.matches) frame = requestAnimationFrame(step);
    }
    const ro = new ResizeObserver(reset);
    ro.observe(canvas);
    image.addEventListener("load", reset);
    reduced.addEventListener("change", reset);
    document.addEventListener("visibilitychange", reset);
    reset();
    return () => {
      ro.disconnect();
      image.removeEventListener("load", reset);
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", reset);
      reduced.removeEventListener("change", reset);
    };
  }, [scene, hovered]);
  return (
    <div className="world" aria-hidden>
      {settings.map((s, i) => (
        <div
          className={"landscape" + (scene === i - 1 ? " lit" : "")}
          key={s.file}
        >
          <Scenery file={s.file} />
        </div>
      ))}
      <canvas ref={ref} />
    </div>
  );
}
// Only closes through the scrubbed session enter the path or its vertical scale.
export function TradingRing({
  m,
  index,
  select,
  color,
}: {
  m: Market;
  index: number;
  select: (i: number) => void;
  color: string;
}) {
  const last = m.dates.length - 1;
  const x = (i: number) => 100 + (800 * i) / last;
  const floor = (v: number) => 146 - 47 * ((v - 500) / 400) ** 2;
  const cursor = x(index),
    level = floor(cursor);
  const points = useMemo(() => {
    const a = m.prices.slice(0, index + 1).map((row) => row[0]),
      min = Math.min(...a),
      max = Math.max(...a);
    return a
      .map(
        (p, i) =>
          x(i).toFixed(1) +
          "," +
          (98 - ((p - min) / (max - min || 1)) * 72).toFixed(1),
      )
      .join(" ");
  }, [m, index]);
  function scrub(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.round(
      clamp(((e.clientX - rect.left) / rect.width - 0.1) / 0.8) * last,
    );
    if (i !== index) {
      if (Math.abs(i - index) > 3) tone();
      select(i);
    }
  }
  return (
    <div
      className="orb"
      role="slider"
      aria-label="Scrub trading day"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={index}
      aria-valuetext={m.dates[index]}
      tabIndex={0}
      onKeyDown={(e) => {
        const shifts: Record<string, number> = {
          ArrowRight: 1,
          ArrowLeft: -1,
          ArrowUp: 1,
          ArrowDown: -1,
          PageDown: -21,
          PageUp: 21,
          Home: -last,
          End: last,
        };
        if (Object.hasOwn(shifts, e.key)) {
          e.preventDefault();
          select(clamp(index + shifts[e.key], 0, last));
        }
      }}
      onPointerLeave={(e) => e.currentTarget.classList.remove("inspecting")}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        scrub(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse")
          e.currentTarget.classList.add("inspecting");
        if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e);
      }}
    >
      <svg
        className="historyTrace"
        viewBox="0 0 1000 235"
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient id="wash" x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".48" />
            <stop offset="1" stopColor={color} stopOpacity=".04" />
          </linearGradient>
        </defs>
        <path
          className="historyWash"
          d={
            "M" +
            points +
            " L" +
            cursor +
            " " +
            level +
            " Q" +
            (cursor + 100) / 2 +
            " " +
            (level - ((cursor - 100) * ((-94 * (cursor - 500)) / 160000)) / 2) +
            " 100 99Z"
          }
          fill="url(#wash)"
        />
        <polyline
          points={points}
          fill="none"
          stroke="var(--light)"
          strokeWidth="1.3"
          vectorEffect="non-scaling-stroke"
          className="pulseLine"
        />
        <path
          stroke={color}
          d="M100 99Q500 193 900 99"
          strokeWidth=".9"
          fill="none"
        />
        <line
          x1={cursor}
          x2={cursor}
          y1="7"
          y2={level + 29}
          stroke="var(--light)"
          strokeWidth="1.25"
          className="pulseLine"
        />
      </svg>
      <output className="dayQuote" aria-hidden>
        {m.symbols[0]} · {m.dates[index]} · ${m.prices[index][0].toFixed(2)}
      </output>
      <i
        className="needle"
        style={{ left: cursor / 10 + "%", top: level / 2.35 + "%" }}
      />
      {[0, index, last].map((v, i) =>
        i === 1 || Math.abs(x(v) - cursor) > 145 ? (
          <span
            key={i}
            className={i === 1 ? "chosen" : ""}
            style={{
              left: x(v) / 10 + "%",
              top: (floor(x(v)) + 53) / 2.35 + "%",
            }}
          >
            {m.dates[v].slice(0, 4)}
          </span>
        ) : null,
      )}
    </div>
  );
}
