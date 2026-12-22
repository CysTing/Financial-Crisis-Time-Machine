import { glow, seed, unit, wave, type Brush } from "./instrument.ts";
import { brokenStone } from "./masonry.ts";

// A small field of turbulent density, shared by spray, dust and chimney smoke.
// Generate it once. The moving plumes are made of overlapping puffs at
// different depths, each following a different velocity and lifetime.
function cloud(rgb: number[], grain: number) {
  const s = 96;
  const sprite = document.createElement("canvas");
  sprite.width = s;
  sprite.height = s;
  const ctx = sprite.getContext("2d")!;
  const pixels = ctx.createImageData(s, s);
  const noise = new Float32Array(s * s);
  for (let k = 3; k <= s; k *= 2) {
    const g = Float32Array.from(
      { length: (k + 1) ** 2 },
      (_, j) => seed(j + k * 9) - 0.5,
    );
    for (let y = 0; y < s; y++) {
      const v = (y * k) / s,
        b = Math.floor(v),
        fy = v - b;
      for (let x = 0; x < s; x++) {
        const u = (x * k) / s,
          fx = u % 1,
          i = b * (k + 1) + Math.floor(u);
        const a = g[i] * (1 - fx) + g[i + 1] * fx;
        const d = g[i + k + 1] * (1 - fx) + g[i + k + 2] * fx;
        noise[y * s + x] += (a * (1 - fy) + d * fy) * (3 / k) ** 0.34;
      }
    }
  }
  for (let i = 0; i < s * s; i++) {
    const u = ((i % s) * 2) / s - 1,
      v = (Math.floor(i / s) * 2) / s - 1;
    const edge = unit(1 - u * u - v * v);
    const light = 1 - v * 0.29 + noise[i] * 0.54;
    for (let j = 0; j < 3; j++) pixels.data[i * 4 + j] = rgb[j] * light;
    pixels.data[i * 4 + 3] = 255 * edge * unit(0.49 + grain * noise[i]);
  }
  ctx.putImageData(pixels, 0, 0);
  return sprite;
}

function crest() {
  const sprite = document.createElement("canvas");
  sprite.width = 220;
  sprite.height = 26;
  const ctx = sprite.getContext("2d")!;
  for (let i = 0; i < 280; i++) {
    const u = seed(i + 1),
      x = u * 220,
      y = seed(i + 390) ** 2;
    ctx.fillStyle = i % 4 ? "#f7eada" : "#1b1717";
    ctx.globalAlpha = Math.sin(u * Math.PI) * (0.75 - y * 0.53);
    ctx.fillRect(
      x,
      7 + 12 * y + 3 * Math.sin(12 * u) + 1.7 * Math.sin(45 * u),
      1 + seed(i * 8) * 14,
      1 + seed(i + 7) * 1.44,
    );
  }
  return sprite;
}
let sprites: ReturnType<typeof makeSprites> | undefined;
function makeSprites() {
  return {
    foam: cloud([177, 170, 158], 2.6),
    dust: cloud([149, 132, 117], 1.12),
    smoke: cloud([49, 45, 42], 0.83),
    mist: cloud([148, 155, 151], 1.23),
    crest: crest(),
  };
}

function puff(
  c: Brush,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha: number,
) {
  if (alpha <= 0 || rx <= 0 || ry <= 0) return;
  c.globalAlpha = unit(alpha);
  c.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2);
}

// A perspective field of moving wave crests. Distant ripples are close
// together, while nearby whitecaps spread, move faster and catch less light.
function current(
  c: Brush,
  w: number,
  h: number,
  water: number,
  t: number,
  rough: number,
) {
  const count = w < h ? 114 : 252;
  const range = h - water;
  for (let i = 0; i < count; i++) {
    const depth = (seed(i + 7) + t * (0.064 + 0.05 * seed(i + 4)) * rough) % 1;
    const x = (seed(i + 19) - 0.5) * 1.5 * (0.77 + depth * 0.64);
    if (Math.abs(x) > 0.72) continue;
    const size = range * (0.045 + 0.32 * depth) * (0.54 + seed(i + 54));
    const y = water + range * depth ** 2;
    const sun = Math.exp(-Math.abs(x) * 11);
    const light = (0.26 + sun * 0.48) * Math.sin(Math.PI * depth) ** 0.72;
    const chop = wave(i + t * (1.9 + seed(i + 34) * 2.1));
    puff(
      c,
      sprites!.crest,
      w * (x + 0.5) + 0.17 * size * Math.sin(i + t),
      y + size * 0.022 * chop,
      size,
      Math.max(0.9, size * 0.053),
      light * chop ** 2 * rough,
    );
  }
}

// The curl runs along the quay. Each fan of foam has a ballistic core, a
// drifting fine mist and individual droplets pulled back into the water.
function breaker(
  c: Brush,
  x: number,
  water: number,
  height: number,
  length: number,
  age: number,
  dir: number,
) {
  if (age < -0.82 || age > 3.72) return;
  const { foam, mist, crest, smoke } = sprites!;
  const span = length * dir;
  for (let i = 0; i < 43; i++) {
    const u = seed(i * 3);
    const a = age - u * 0.54 - seed(i + 13) * 0.16;
    const size = 0.25 + seed(i + 34) * 0.86;
    const rise = (0.17 + 0.85 * Math.sin(u * Math.PI) ** 2) * size;
    // The face of the swell travels into the wall before the spray takes off.
    if (a > -0.81 && a < 0.39) {
      const phase = (a + 0.81) / 1.2;
      const lift = Math.sin(phase * Math.PI);
      const bx = x + span * (u + 0.37 * (1 - phase));
      const by =
        water +
        height * ((1 - phase) ** 2 * 0.17 - lift * (0.07 + 0.094 * rise));
      const r = length * (0.076 + 0.045 * size);
      puff(
        c,
        smoke,
        bx,
        by + height * 0.1,
        r * 1.2,
        height * 0.124,
        0.55 * lift,
      );
      puff(c, foam, bx, by + height * 0.021, r, height * 0.052, 0.48 * lift);
      puff(c, crest, bx, by, r, height * 0.032, 0.74 * lift);
    }
    if (a <= 0) continue;
    const p = a / (0.69 + 0.86 * rise);
    const drift = height * dir * a * (seed(i * 7) - 0.06) * 0.96;
    const cx = x + u * span + drift;
    const top = 4 * height * rise * unit(p) * (1 - unit(p));
    const r = height * (0.07 + 0.21 * size + 0.32 * p);
    if (p < 1) {
      const opacity = Math.sin(Math.PI * p) ** 0.55;
      puff(
        c,
        foam,
        cx - drift * 0.48,
        water - top * 0.51,
        r * 0.78,
        top * 0.5 + r * 0.23,
        0.42 * opacity,
      );
      puff(
        c,
        foam,
        cx - drift * 0.21,
        water - top * 0.83,
        r * 0.55,
        top * 0.27 + r * 0.14,
        0.56 * opacity,
      );
      puff(c, foam, cx, water - top, r * 0.52, r * 0.34, 0.63 * opacity);
    }
    const fog = unit(a / 1.26);
    puff(
      c,
      mist,
      cx + dir * height * a * 0.21,
      water - height * rise * (1 - (1 - fog) ** 3),
      r * 1.3,
      r * 0.72,
      0.2 * unit(a * 3) * unit(1 - a / 2.8),
    );
    puff(
      c,
      crest,
      cx,
      water + height * (0.12 * a + 0.018 * Math.sin(7 * a + i)),
      r * 1.57,
      2.3 + r * 0.035,
      0.39 * unit(a * 7) * unit(1 - a / 2.3),
    );
  }
  c.fillStyle = "#ede2d3";
  for (let i = 0; i < 280; i++) {
    const u = seed(940 + i);
    const a = age - u * 0.54 - seed(i + 15) * 0.27;
    if (a <= 0) continue;
    const energy =
      (0.38 + 0.8 * Math.sin(Math.PI * u)) * (0.4 + seed(i * 3) * 0.76);
    const up = energy * a * 2.95 - a * a * 2.12;
    if (up < 0) continue;
    const radius =
      (0.25 + seed(i * 23) ** 3 * 0.95) * Math.min(1.45, height / 71);
    c.globalAlpha = unit(up * 5) * (0.23 + 0.56 * seed(i * 17));
    c.fillRect(
      x + u * span + height * dir * a * (seed(i + 34) - 0.18) * 1.2,
      water - height * up,
      radius * 1.12,
      radius * (1.08 + Math.abs(energy * 2.95 - a * 4.24)),
    );
  }
}

function fallout(
  c: Brush,
  x: number,
  y: number,
  ground: number,
  size: number,
  age: number,
) {
  if (age < 0 || age > 3.8) return;
  const gravity = (ground - y) * 1.86;
  for (let i = 0; i < 82; i++) {
    const a = age - 0.52 * seed(7 + i);
    if (a < 0) continue;
    const cy =
      y +
      size * (seed(i + 11) - 0.42) +
      gravity * a * a -
      size * a * seed(i + 34) * 1.12;
    if (cy > ground) continue;
    const cx = x + size * (seed(i + 4) - 0.28) * (2.21 * a + 0.47);
    const r = size * (0.016 + 0.081 * seed(i + 99) ** 4);
    c.save();
    c.globalAlpha = 0.92;
    c.translate(cx, cy);
    c.rotate(a * 8 + i);
    c.fillStyle = "#201c19";
    c.fillRect(-r, -r, r * 1.76, r * 1.24);
    c.fillStyle = "#998677";
    c.fillRect(-r, -r, 1.76 * r, r * 0.29);
    c.restore();
  }
  for (let i = 0; i < 24; i++) {
    const a = age - seed(i + 9) * 0.85;
    if (a <= 0) continue;
    const rise = 1 - Math.exp(-a * 2);
    const px = x + size * ((seed(i) - 0.35) * (1.12 + a * 1.44));
    const py =
      i % 3
        ? ground - size * rise * seed(i + 19) * 1.86
        : y + size * (a * 0.93 - 0.14);
    const r = size * (0.2 + seed(i + 6) * 0.55 + a * 0.55);
    puff(
      c,
      i % 5 ? sprites!.dust : sprites!.smoke,
      px,
      py,
      r,
      r * 0.91,
      0.72 * unit(a * 4) * unit(1 - a / 2.72),
    );
  }
}

function flare(
  c: Brush,
  x: number,
  y: number,
  size: number,
  t: number,
  fire: boolean,
) {
  const { smoke, dust } = sprites!;
  for (let i = 0; i < 17; i++) {
    const p = (i / 17 + t * 0.29) % 1;
    const r = size * (0.35 + 1.94 * p);
    const cx = x + size * (3 * p + Math.sin(t * 1.75 + p * 8) * p * 0.4);
    const cy = y - size * (3.28 * p + p * Math.cos(i) * 0.5);
    puff(
      c,
      i % 5 ? smoke : dust,
      cx,
      cy,
      r,
      r * 0.81,
      0.94 * Math.sin(Math.PI * p),
    );
  }
  const flicker =
    wave(7 * t + x) * 0.47 + wave(t * 11) * 0.24 + wave(t * 3) * 0.29;
  c.globalAlpha = 1;
  glow(
    c,
    x + size * 0.22,
    y - size * 0.41,
    size * (0.61 + flicker),
    size * 1.48,
    "#d59c61",
    0.18 + flicker * 0.42,
  );
  if (!fire) return;
  c.fillStyle = "#ffda9d";
  for (let i = 0; i < 69; i++) {
    const p = (t * (0.16 + 0.31 * seed(i)) + seed(i + 9)) % 1;
    const px =
      x +
      size * (seed(i + 16) * 2 - 0.8 + p * (0.4 + 0.54 * Math.sin(i + 3 * t)));
    const py = y + size * (seed(i + 7) - p * 4.2);
    const r = size * (0.007 + 0.026 * seed(i + 3));
    c.globalAlpha = 0.95 * Math.sin(Math.PI * p);
    c.fillRect(px, py, r, r * (1 + 2 * seed(i + 9)));
  }
}

function runway(c: Brush, tall: boolean, t: number) {
  const [left, right, y, d] = tall ? [55, 145, 428, 1] : [194, 402, 480, 2.5];
  for (let i = 0; i < 8; i++) {
    const u = i / 7;
    const a = unit(1 - ((t * 1.7 + u * 0.58) % 2) * 3);
    c.globalAlpha = 0.18 + a * 0.82;
    const x = right + (left - right) * u;
    glow(c, x, y, 4 * d, 2.1 * d, "#faf6da", 0.91);
    glow(c, x, y + 3 * d, 0.98 * d, 6 * d, "#efe9dc", 0.45);
  }
  const [x, lampY] = tall ? [457, 288] : [1534, 147];
  c.globalAlpha = 1;
  glow(c, x, lampY, d * 58, d * 65, "#ecf4ee", 0.09 + 0.22 * wave(t * 2.34));
  // Wind-driven rain ends at the tarmac, clear of the clock and chart.
  c.lineWidth = tall ? 0.49 : 0.81;
  c.strokeStyle = "#cad0cd";
  for (let i = 0; i < (tall ? 97 : 238); i++) {
    const lane = seed(i + 218);
    const drop = (seed(i) + t * (0.71 + seed(23 + i))) % 1;
    const x =
      (tall ? 475 : 1586) * (i % 2 ? 0.74 + 0.31 * lane : 0.31 * lane) -
      drop * d * 20;
    const py = drop * y,
      r = d * (2 + seed(i + 45) * 8);
    c.globalAlpha = 0.27 * Math.sin(drop * Math.PI) * seed(i + 91);
    c.beginPath();
    c.moveTo(x, py);
    c.lineTo(x - r * 0.15, py + r);
    c.stroke();
  }
}

// Match the picture's CSS cover crop (or fill on extra-wide and tablet
// screens). A resized viewport and a newly decoded picture both re-anchor it.
export function waterfront(
  img: HTMLImageElement,
  scene: number,
  w: number,
  h: number,
) {
  if (!img.complete || !img.naturalWidth) return;
  const tall = img.naturalWidth < img.naturalHeight;
  const width = tall ? 475 : 1586,
    height = tall ? 844 : 992;
  const rect = img.getBoundingClientRect();
  const stage = img.parentElement!.getBoundingClientRect();
  const fit = getComputedStyle(img).objectFit;
  const scale = Math.max(
    rect.width / img.naturalWidth,
    rect.height / img.naturalHeight,
  );
  const sx = fit === "fill" ? rect.width : img.naturalWidth * scale;
  const sy = fit === "fill" ? rect.height : img.naturalHeight * scale;
  const dx = rect.left - stage.left + (rect.width - sx) * 0.5,
    dy = rect.top - stage.top + (rect.height - sy) * 0.51;
  const line = tall
    ? [429, 432, 439, 436][scene + 1]
    : [514, 517, 515, 503][scene + 1];
  const wall = scene === 0;
  const crop = Math.max(0, (-dx * width) / sx);
  const reach = tall ? Math.max(82, 130 - crop) : Math.max(195, 495 - crop);
  const rough = [0.99, 1.34, 0.65, 0.82][scene + 1];
  const stacks = tall
    ? [
        [424, 353, 24],
        [337, 383, 14],
        [302, 405, 8],
        [36, 365, 28],
      ]
    : [
        [1465, 316, 57],
        [1193, 381, 42],
        [1104, 429, 25],
        [142, 280, 64],
        [398, 235, 32],
      ];
  const blocks = brokenStone(img, scene, tall);
  const { mist, dust } = (sprites ??= makeSprites());
  return (c: Brush, t: number) => {
    c.save();
    c.translate(dx, dy);
    c.scale(sx / width, sy / height);
    if (scene === 1) runway(c, tall, t);
    if (scene === 2) {
      for (const [i, [x, y, r]] of stacks.entries())
        flare(c, x, y, r, t + i, i >= 3);
    }
    for (const { x, y, drift, ground, at, draw } of blocks) {
      const age = t - at;
      draw(c, t);
      if (age < 0) continue;
      fallout(c, x, y, ground, drift * (age < 9.4 ? 1 : 0.53), age % 9.4);
    }

    for (let side = 0; side < 2; side++) {
      const dir = side ? -1 : 1,
        edge = side ? width - crop : crop;
      for (let i = 0; i < 18; i++) {
        const u =
          (i / 18 + t * (0.045 + 0.04 * seed(i + 18)) + side * 0.34) % 1;
        const r = reach * (0.1 + 0.17 * seed(i));
        puff(
          c,
          scene === 1 ? mist : dust,
          edge + dir * reach * (u - 0.07),
          line -
            reach *
              (0.03 +
                u * (0.05 + seed(i + 38) * 0.19) +
                0.034 * Math.sin(i + t)),
          r,
          r * 0.57,
          (0.22 + 0.31 * seed(i + 12)) * Math.sin(u * Math.PI),
        );
      }
      if (scene <= 0) {
        // Stagger the two shores. Vary the energy and the point of impact.
        const interval = side ? 4.65 : 4.13;
        const time = t + (side ? (wall ? 0.21 : 2.4) : wall ? 2.27 : 0.18);
        for (let next = 0; next <= 1; next++) {
          const age = (time % interval) - next * interval;
          if (age < -0.82) continue;
          const n = Math.floor(time / interval) + side * 12 + next;
          const x = edge + dir * reach * (0.01 + 0.24 * seed(n));
          const power =
            (tall ? 51 : 114) *
            (wall ? 1.12 : 0.94) *
            (0.71 + 0.37 * seed(n + 1));
          breaker(c, x, line, power, reach * 0.54, age, dir);
        }
      }
    }
    c.restore();
    c.save();
    current(c, w, h, dy + (sy * line) / height, t, rough);
    c.restore();
  };
}
