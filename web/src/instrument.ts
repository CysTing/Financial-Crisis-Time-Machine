// Canvas utilities shared by the eclipse dial and rewind.
export type Brush = CanvasRenderingContext2D;
export const tau = 2 * Math.PI;
export const unit = (v: number) => Math.max(0, Math.min(1, v));
export const wave = (v: number) => Math.sin(v * 1.1772) * 0.5 + 0.5;
export function seed(n: number) {
  const x = Math.sin(n * 17.53 + 46.77) * 43758.5453;
  return x - Math.floor(x);
}
export function oval(
  c: Brush,
  x: number,
  y: number,
  w: number,
  h: number,
  stroke: string | CanvasGradient,
  width: number,
  fill?: string | CanvasGradient,
) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, tau);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (width > 0) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
export function glow(
  c: Brush,
  x: number,
  y: number,
  w: number,
  h: number,
  col: string,
  intensity: number,
) {
  if (intensity <= 0 || w <= 0 || h <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, col);
  g.addColorStop(0.24, col + "88");
  g.addColorStop(1, col + "00");
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= unit(intensity);
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
// CSS-pixel drawing surface with a capped backing store on high-DPI phones.
export function surface(canvas: HTMLCanvasElement) {
  const { clientWidth: w, clientHeight: h } = canvas;
  const d = Math.min(devicePixelRatio, 2, 2400 / Math.max(w, h));
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  const c = canvas.getContext("2d")!;
  c.setTransform(d, 0, 0, d, 0, 0);
  return { c, w, h, d };
}
