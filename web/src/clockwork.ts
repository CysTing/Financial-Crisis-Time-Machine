import { surface, oval, seed, wave, unit, tau } from "./instrument.ts";
import { graduations, hand } from "./World.tsx";

// Reuse the eclipse's clock hand. It makes twelve counterclockwise turns
// and decelerates to a stop as the date counter reaches the chosen session.
export function paintClock(
  { c, w, h }: ReturnType<typeof surface>,
  t: number,
  u: number,
  { accent, light }: { accent: string; light: string },
) {
  if (!w || !h) return;
  c.clearRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h / 2);
  const r = w * 0.374;
  const angle = -tau * u;
  const arrive = unit((t - 7.25) / 0.86);
  const release =
    (1 - unit((t - 7.91) / 0.51)) *
    Math.sin(Math.max(t - 7.91, 0) * 30) *
    0.047;
  const dial = c.createRadialGradient(0, 0, 0, 0, 0, r);
  dial.addColorStop(0, "#141311fb");
  dial.addColorStop(0.77, "#09090afa");
  dial.addColorStop(0.96, "#0e0d0dfa");
  dial.addColorStop(1, accent + "4d");
  oval(c, 0, 0, r, r, accent, 1, dial);
  c.save();
  c.rotate(-angle * 0.5);
  graduations(c, r, accent, light, true);
  c.restore();
  // Each corona moves at a different speed around the same axis.
  for (let i = 0; i < 3; i++) {
    c.save();
    c.rotate(angle * (i + 1) * (i % 2 ? -1 : 1));
    for (let j = 0; j < 6; j++) {
      c.rotate(tau / 6);
      const size = r * (j === 0 ? 0.018 : 0.008);
      oval(c, 0, -r * [1.01, 1.144, 1.28][i], size, size, accent, 1, light);
    }
    c.restore();
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = light;
  c.font = "600 " + r * 0.115 + "px 'Cormorant Garamond',serif";
  for (let n = 0; n < 12; n++) {
    const a = (n * tau) / 12;
    c.fillText(
      String(n || 12),
      Math.sin(a) * r * 0.832,
      -Math.cos(a) * r * 0.832,
    );
  }
  c.globalAlpha = 0.46;
  oval(c, 0, 0, r * 0.705, r * 0.705, accent, 0.85);
  for (let i = 0; i < 78; i++) {
    const a = seed(i) * tau + angle * 0.8,
      distance = r * (1 + seed(i + 72) * 0.31);
    c.globalAlpha = 0.92 * wave(i + t * 2);
    c.fillRect(distance * Math.sin(a), -distance * Math.cos(a), 1.1, 1.1);
  }
  c.globalAlpha = 1;
  hand(c, r * 0.58, angle - tau / 5 + release / 12, light, 1.49);
  hand(c, r * 0.949, 12 * angle + release, light, 0.815);
  c.globalAlpha = 0.46 + arrive * 0.54;
  oval(c, 0, 0, r * 0.036, r * 0.036, accent, 1, "#141313");
  oval(c, 0, 0, r * 0.016, r * 0.016, "", 0, light);
  c.restore();
}
