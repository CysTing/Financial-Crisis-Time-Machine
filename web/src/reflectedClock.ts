import { oval, glow, seed, wave, tau, unit, type Brush } from "./instrument.ts";
import {
  projectSea,
  seaDial,
  skyDial,
  type Dial,
  type Spin,
} from "./dialMotion.ts";

type Point = readonly [number, number];
const ink = "#160f0c",
  brass = "#b49567",
  pearl = "#f3dfbc";

function line(
  c: Brush,
  a: Point,
  b: Point,
  color: string | CanvasGradient,
  thickness: number,
) {
  c.beginPath();
  c.moveTo(...a);
  c.lineTo(...b);
  c.strokeStyle = color;
  c.lineWidth = thickness;
  c.stroke();
}

function glint(c: Brush, [x, y]: Point, size: number, shine: number) {
  glow(c, x, y, size * 2.75, size * 2.42, "#e4b375", 0.4 * shine);
  c.save();
  c.translate(x, y);
  c.globalAlpha *= shine;
  c.fillStyle = "#fff3d7";
  c.beginPath();
  c.moveTo(0, -size * 1.37);
  for (let j = 0; j < 4; j++) {
    c.quadraticCurveTo(0, 0, j % 2 ? size * 1.37 : size, 0);
    c.rotate(Math.PI / 2);
  }
  c.fill();
  c.restore();
}

// Construct the same openwork spear in the two clock faces. The tip and its
// engraved bands use the dial projection. A minimum bevel keeps the water's
// edge visible even when the reflected hand is almost edge-on.
function spear(
  c: Brush,
  dial: Dial,
  tip: Point,
  scale: number,
  sea: boolean,
  t: number,
  spin: Spin,
) {
  const { angle, intensity } = spin;
  const dx = tip[0] - dial.x,
    dy = tip[1] - dial.y;
  const length = Math.hypot(dx, dy);
  const thick = scale * (sea ? 0.89 + 0.17 * Math.abs(Math.cos(angle)) : 1);
  c.save();
  c.translate(dial.x, dial.y);
  c.rotate(Math.atan2(dy, dx));
  const path = (
    points: Point[],
    fill: string | CanvasGradient,
    border: string,
    stroke: number,
  ) => {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x * length, y * thick);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = stroke;
    c.strokeStyle = border;
    c.stroke();
  };
  const bevel = c.createLinearGradient(0, -5 * thick, 0, 5 * thick);
  const colors = ["#624127", brass, "#fff3d8", "#e4bf8e", "#7a502e", "#c4a77b"];
  if (Math.sin(angle) < 0) colors.reverse();
  colors.forEach((col, i) => bevel.addColorStop(i / 5, col));
  const heel = Math.min(43 * scale, length * 0.28) / length;
  if (sea) {
    // A second, broken specular edge just below the hand follows the swell.
    c.save();
    c.rotate(-Math.atan2(dy, dx));
    c.globalCompositeOperation = "screen";
    for (let i = 1; i < 84; i++) {
      const f = i / 84,
        x = dx * f,
        y = dy * f + scale * (6 + 4 * Math.sin(i * 0.42 + t * 4));
      c.globalAlpha = (0.11 + 0.44 * wave(i + 4 * t)) * Math.sin(f * Math.PI);
      line(c, [x - 9 * scale, y], [x + 11 * scale, y], brass, 1.55 * scale);
    }
    c.restore();
  }
  c.lineJoin = "round";
  c.shadowColor = "#080504";
  c.shadowBlur = 4;
  c.shadowOffsetY = sea ? 2 : 1;
  path(
    [
      [-heel, 0],
      [-heel * 0.65, -4],
      [0, -3.8],
      [0.58, -1.36],
      [0.69, -2.4],
      [0.74, 0],
      [0.69, 2.4],
      [0.58, 1.36],
      [0, 3.8],
      [-heel * 0.65, 4],
    ],
    bevel,
    ink,
    1.25 * scale,
  );
  path(
    [
      [0.6, 0],
      [0.72, -3],
      [0.792, -9],
      [1, 0],
      [0.792, 9],
      [0.72, 3],
    ],
    bevel,
    ink,
    1.2 * scale,
  );
  c.shadowBlur = 0;
  c.shadowOffsetY = 0;
  path(
    [
      [0.71, 0],
      [0.793, -5.75],
      [0.94, 0],
      [0.793, 5.75],
    ],
    "#241812",
    "#fae5bb",
    0.74 * scale,
  );
  path(
    [
      [0.755, 0],
      [0.794, -2.4],
      [0.905, 0],
      [0.794, 2.4],
    ],
    pearl,
    brass,
    0.58 * scale,
  );
  line(c, [0, 0], [length * 0.686, 0], "#fff0cf", Math.max(0.84, scale));
  for (const f of [0.54, 0.561, 0.67, 0.92]) {
    const b = (f === 0.67 ? 4.35 : 3.4) * thick;
    line(c, [length * f, -b], [length * f, b], ink, 3.1 * scale);
    line(c, [length * f, -b], [length * f, b], pearl, 1.12 * scale);
  }
  if (!sea) {
    oval(
      c,
      -heel * 0.73 * length,
      0,
      6.8 * scale,
      6.8 * scale,
      ink,
      1.2,
      bevel,
    );
    oval(
      c,
      -heel * 0.73 * length,
      0,
      4.1 * scale,
      4.1 * scale,
      pearl,
      0.83,
      ink,
    );
  }
  const phase = (t * 0.36) % 1;
  glow(
    c,
    length * (0.1 + 0.83 * phase),
    0,
    43 * scale,
    5 * scale,
    "#ffdda4",
    Math.sin(Math.PI * phase) ** 2 * (0.68 + intensity * 0.28),
  );
  c.restore();
}

function bearing(
  c: Brush,
  d: Dial,
  s: number,
  sea: boolean,
  t: number,
  spin: Spin,
) {
  c.save();
  c.translate(d.x, d.y);
  c.scale(s * (sea ? 1.68 : 1), s * (sea ? 0.66 : 1));
  const gilding = c.createLinearGradient(-12, -12, 14, 14);
  ["#60462b", "#f1d5aa", "#a7804b", "#584029", "#d4b180", pearl].forEach(
    (color, i) => gilding.addColorStop(i / 5, color),
  );
  glow(c, 0, 0, 47, 42, "#c6995f", 0.22 + spin.intensity * 0.38);
  oval(c, 0, 0, 19, 19, ink, 2, gilding);
  oval(c, 0, 0, 16.8, 16.8, pearl, 0.85, "#21180f");
  oval(c, 0, 0, 11.3, 11.3, brass, 0.9, gilding);
  oval(c, 0, 0, 8.8, 8.8, ink, 1.2, "#201a16");
  c.rotate(spin.angle * (sea ? -1 : 1));
  c.fillStyle = pearl;
  for (let j = 0; j < 36; j++) {
    c.fillRect(-0.43, 12.4, 0.86, j % 3 === 0 ? 3.5 : 1.7);
    if (j % 9 === 0) {
      c.beginPath();
      c.moveTo(-2.6, 18);
      c.lineTo(0, 25);
      c.lineTo(2.6, 18);
      c.fill();
    }
    c.rotate(tau / 36);
  }
  glint(c, [0, 0], 6.2, 1);
  glint(c, [0, -17], 4.3, 0.38 + 0.5 * wave(3 * t));
  c.restore();
}

// Reproject past angles on each face. Age and travelled distance fade
// the trail without making it jump sides when a drag reverses.
function wake(
  c: Brush,
  at: (a: number) => Point,
  spin: Spin,
  s: number,
  sea: boolean,
  t: number,
) {
  const { angle, intensity, trail } = spin;
  if (trail.length < 2) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  let prev = at(angle),
    distance = 0;
  for (let i = 1; i < trail.length; i++) {
    const { a, age } = trail[i];
    const from = trail[i - 1].a;
    const arc = Math.abs(a - from);
    if (arc < 0.0001) continue;
    const count = Math.ceil(arc / 0.04);
    for (let j = 1; j <= count; j++) {
      distance += arc / count;
      if (distance > 1.3) break;
      const p = at(from + ((a - from) * j) / count);
      c.globalAlpha =
        (1 - age * 0.5) ** 2 *
        (1 - distance / 1.3) ** 2 *
        (0.63 + 0.33 * intensity);
      line(c, prev, p, pearl, Math.max(0.82, 1.95 * s));
      if (j === count && i % 3 === 1)
        glow(c, p[0], p[1], s * 21, s * (sea ? 7 : 20), "#dcab69", 0.34);
      prev = p;
    }
    if (distance > 1.3) break;
  }
  for (let i = 0; i < 58; i++) {
    const f = (t * 0.67 + seed(i)) % 1;
    const sample = trail[Math.floor(f * seed(i + 19) * trail.length)];
    const [x, y] = at(sample.a);
    const size = (0.96 + 1.5 * seed(i * 2 + 8)) * s;
    const scatter = s * f * (11 + 37 * intensity);
    c.globalAlpha = Math.sin(Math.PI * f) * (0.28 + 0.64 * intensity);
    c.fillStyle = pearl;
    c.fillRect(
      x + scatter * (seed(i * 3) - 0.5),
      y + scatter * (seed(i + 51) - 0.62),
      sea ? size * 2 : size,
      size * 0.78,
    );
  }
  c.restore();
}

function ripple(
  c: Brush,
  seaAt: (a: number) => Point,
  s: number,
  t: number,
  spin: Spin,
) {
  const [x, y] = seaAt(spin.angle);
  c.save();
  c.globalCompositeOperation = "screen";
  for (let i = 0; i < 3; i++) {
    const phase = ((t * 1.5 + i) % 3) / 3;
    const birth = spin.trail.find((sample) => sample.age >= phase * 2);
    if (!birth) continue;
    const r = s * (9 + (57 + 29 * spin.intensity) * phase);
    c.globalAlpha = (1 - phase) * 0.77;
    oval(c, ...seaAt(birth.a), r, r * 0.212, pearl, 1.2 * s);
  }
  for (let j = 0; j < 79; j++) {
    const u = seed(j) ** 1.52;
    const dist = s * (8 + u * 47);
    const dx = dist * (seed(j + 6) - 0.5 + 0.19 * Math.sin(3 * t + j));
    const py = y + s * (4 + u * 58 + Math.cos(4 * t + j));
    const len = (0.19 + 0.84 * seed(j + 8)) * dist;
    c.globalAlpha = (1 - u) * (0.14 + 0.65 * wave(j + t * 4.3));
    line(
      c,
      [x + dx - len * 0.5, py],
      [x + dx + len * 0.5, py],
      pearl,
      s * (0.72 + seed(j + 4)),
    );
  }
  c.restore();
}

// The two spindles share a shaft of light. Break it into ripples below the horizon.
function reflection(
  c: Brush,
  sky: Dial,
  sea: Dial,
  tip: Point,
  echo: Point,
  h: number,
  s: number,
  t: number,
  spin: Spin,
) {
  const y = h * 0.511;
  const { angle, intensity } = spin;
  const x = sky.x;
  const thread = c.createLinearGradient(x, sky.y, x, y);
  thread.addColorStop(0, pearl + "c7");
  thread.addColorStop(0.22, brass + "21");
  thread.addColorStop(0.64, brass + "11");
  thread.addColorStop(1, pearl + "ea");
  line(c, [x, sky.y], [x, y], thread, 1.5 * s);
  c.save();
  c.globalCompositeOperation = "screen";
  for (let i = 0; i < 32; i++) {
    const u = i / 32;
    const dx = Math.sin(6 * t + i * 13) * 6 * u * s;
    c.globalAlpha = 0.32 + 0.4 * wave(7 * t + i);
    const yy = y + (sea.y - y) * u;
    line(
      c,
      [x + dx - s * (1 + 6 * u), yy],
      [x + dx + s * (1 + 6 * u), yy],
      pearl,
      s * 1.4,
    );
  }
  c.restore();
  glint(c, [x, y], s * 8, 0.74);
  // The light leaving the upper pointer refracts at the waterline. Its
  // travelling beads keep the link legible against the detailed backdrop.
  const contact: Point = [tip[0] * 0.8 + echo[0] * 0.2, y];
  c.save();
  const reveal = unit((Math.abs(Math.sin(angle)) - 0.44) * 2.15);
  c.globalAlpha = reveal * (0.51 + 0.38 * intensity);
  const ray = c.createLinearGradient(...tip, ...contact);
  ray.addColorStop(0, pearl);
  ray.addColorStop(0.37, brass + "8c");
  ray.addColorStop(0.76, brass + "be");
  ray.addColorStop(1, pearl);
  line(c, tip, contact, ray, Math.max(0.78, 1.02 * s));
  line(c, contact, echo, pearl, Math.max(0.72, 1.08 * s));
  glint(c, contact, 9 * s, 0.94);
  for (let i = 0; i < 6; i++) {
    const u = (t * 0.53 + i / 6) % 1;
    const a = u < 0.66 ? tip : contact,
      b = u < 0.66 ? contact : echo,
      f = u < 0.66 ? u / 0.66 : (u - 0.66) / 0.34;
    const pos: Point = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    glint(c, pos, (i % 3 === 0 ? 4 : 1.7) * s, 1);
  }
  c.restore();
}

// Fade the light behind both inscriptions. Measure the real type once
// at layout time, keeping the canvas frame loop independent of the DOM.
export function letteringMask(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const labels = canvas
    .closest("main")!
    .querySelectorAll(".skyCopy h1,.skyCopy .inscription");
  const boxes = Array.from(labels, (el) => el.getBoundingClientRect());
  return (c: Brush) => {
    for (const box of boxes) {
      c.save();
      c.translate(
        box.left - rect.left + box.width / 2,
        box.top - rect.top + box.height / 2,
      );
      c.scale(box.width * 0.68, box.height * 0.72 + 4);
      const fade = c.createRadialGradient(0, 0, 0.68, 0, 0, 1);
      fade.addColorStop(0, "rgba(0,0,0,.93)");
      fade.addColorStop(1, "transparent");
      c.globalCompositeOperation = "destination-out";
      c.fillStyle = fade;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
  };
}

export function paintHands(
  c: Brush,
  w: number,
  h: number,
  t: number,
  spin: Spin,
  mask: (c: Brush) => void,
) {
  const sky = skyDial(w, h),
    sea = seaDial(w, h);
  const s = Math.max(0.58, Math.min(h / 950, w / 810, 1.85));
  const skyAt = (a: number): Point => {
    const dx = sky.rx * Math.sin(a),
      dy = -sky.ry * Math.cos(a);
    // The lower part of the vertical dial is submerged.
    const limit = Math.min(
      0.991,
      (h * 0.504 - sky.y) / Math.max(0.001, dy),
      (w * 0.472) / Math.max(0.001, Math.abs(dx)),
    );
    return [sky.x + dx * limit, sky.y + dy * limit];
  };
  const seaAt = (a: number) => projectSea(sea, a, 0.948);
  const tip = skyAt(spin.angle),
    echo = seaAt(spin.angle);
  reflection(c, sky, sea, tip, echo, h, s, t, spin);
  ripple(c, seaAt, s, t, spin);
  for (const plane of [false, true]) {
    const dial = plane ? sea : sky,
      end = plane ? echo : tip;
    wake(c, plane ? seaAt : skyAt, spin, s, plane, t);
    spear(c, dial, end, s, plane, t, spin);
    if (!plane) mask(c);
    bearing(c, dial, s, plane, t, spin);
    const size = s * (11.5 + 4 * spin.intensity + 2 * wave(3.2 * t));
    glow(c, ...end, 4 * size, (plane ? 1.26 : 3.4) * size, "#e4ac63", 0.53);
    glint(c, end, size, 0.99);
  }
}
