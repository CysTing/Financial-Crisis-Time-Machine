import { seed, unit, type Brush } from "./instrument.ts";

type Point = [number, number];
type Section = {
  // Each row follows a fracture across the column, from the left edge to the right.
  cuts: Point[][];
  recessOffset: number;
  at: number;
  drift: number;
  ground: number;
};

// The phone plate has its own architecture. These are local coordinates in the
// uncropped artwork (475 × 844 or 1586 × 992), independent of display size.
// prettier-ignore
function sections(scene: number, tall: boolean): Section[] {
  if (scene === 0) return tall ? [
    {at: 1.16, drift: 22, ground: 421, recessOffset: 13, cuts:[
      [[81,353],[85,355],[88,352],[92,357]],
      [[80,373],[84,368],[89,374],[92,371]],
      [[80,382],[85,384],[87,381],[92,387]],
      [[79,405],[83,401],[88,406],[91,400]],
    ]},
    {at: 4.72, drift: 26, ground: 418, recessOffset: 14, cuts:[
      [[61,342],[65,346],[68,344],[73,346]],
      [[61,357],[66,363],[69,365],[73,370]],
      [[60,374],[65,378],[68,375],[72,381]],
      [[60,402],[64,398],[67,407],[71,403]],
    ]},
  ] : [
    {at: 1.16, drift: 48, ground: 470, recessOffset: 35, cuts:[
      [[277,340],[287,333],[294,346],[306,340]],
      [[274,368],[284,374],[299,366],[305,374]],
      [[271,413],[282,408],[296,418],[304,411]],
      [[268,449],[277,453],[293,439],[301,442]],
    ]},
    {at: 1.48, drift: 66, ground: 466, recessOffset: 24, cuts:[
      [[331,352],[340,350],[350,360],[356,355]],
      [[330,380],[338,384],[345,377],[358,387]],
      [[331,404],[338,398],[344,404],[358,396]],
    ]},
    {at: 4.72, drift: 60, ground: 476, recessOffset: -39, cuts:[
      [[142,277],[156,286],[166,281],[179,290]],
      [[137,316],[153,328],[161,333],[173,340]],
      [[132,349],[148,343],[160,354],[170,347]],
      [[127,394],[139,402],[152,394],[164,408]],
      [[122,445],[137,439],[147,456],[158,452]],
    ]},
  ];
  if (scene === 2) return tall ? [
    {at: 1.89, drift: 18, ground: 403, recessOffset: 13, cuts:[
      [[62,326],[67,332],[72,328]],[[62,352],[66,358],[72,351]],[[62,384],[68,378],[72,385]],
    ]},
  ] : [
    {at: 1.89, drift: 51, ground: 418, recessOffset: -48, cuts:[
      [[99,232],[108,239],[119,247],[136,237]],
      [[94,276],[107,269],[117,277],[132,272]],
      [[91,307],[102,314],[114,302],[127,310]],
      [[83,365],[91,372],[113,360],[124,373]],
    ]},
  ];
  // On the opening screen, water gradually strips the cracked cladding.
  if(scene < 0) return tall ? [
    {at: 2.55, drift: 16, ground: 426, recessOffset: -12, cuts:[
      [[92,362],[98,356]],[[91,381],[97,377]],[[91,397],[97,389]],
    ]},
  ] : [
    {at: 2.55, drift: 48, ground: 506, recessOffset: -34, cuts:[
      [[317,403],[332,383]],[[314,433],[324,434],[327,426]],[[310,451],[318,444],[325,454]],
    ]},
    {at: 5.76, drift: 53, ground: 494, recessOffset: -49, cuts:[
      [[48,330],[58,320],[67,316],[73,309],[86,304]],
      [[45,358],[53,360],[63,348],[72,372],[81,365]],
      [[41,399],[52,392],[64,397],[69,384],[78,390]],
      [[36,438],[50,445],[61,438],[71,433]],
    ]},
  ];
  return [];
}

function polygon(points: Point[], close = true) {
  const p = new Path2D();
  for (const [x, y] of points) p.lineTo(x, y);
  if (close) p.closePath();
  return p;
}

// Project the broken stone as a prism. Its original fluted face rotates about
// two axes. The thickness and exposed sides become visible as the face turns.
function tumble(
  c: Brush,
  stone: CanvasPattern,
  texture: HTMLCanvasElement,
  points: Point[],
  face: Path2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  spin: number,
  depth: number,
) {
  const yaw = Math.cos(spin),
    side = Math.sin(spin),
    roll = spin * 0.73;
  const co = Math.cos(roll),
    si = Math.sin(roll);
  c.save();
  c.translate(x + dx, y + dy);
  c.rotate(roll);
  const edge = -Math.abs(side) * depth;
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i],
      [bx, by] = points[(i + 1) % points.length];
    if ((by - ay) * yaw >= 0) continue;
    const a = (ax - x) * yaw,
      b = (bx - x) * yaw;
    const light = unit(((ax - bx) * co + (ay - by) * si) / depth);
    const flank = polygon([
      [a, ay - y],
      [a + edge, ay - y],
      [b + edge, by - y],
      [b, by - y],
    ]);
    c.fillStyle = stone;
    c.fill(flank);
    c.fillStyle = light > 0.4 ? "#97775749" : "#1813129e";
    c.fill(flank);
  }
  c.scale(yaw, 1);
  c.translate(-x, -y);
  c.clip(face);
  if (yaw > 0) c.drawImage(texture, 0, 0);
  else {
    c.fillStyle = stone;
    c.fill(face);
  }
  c.fillStyle = "rgba(18,14,12," + (1 - yaw) * 0.47 + ")";
  c.fill(face);
  c.strokeStyle = "#d1bfa789";
  c.lineWidth = 1;
  c.stroke(face);
  c.restore();
}

export function brokenStone(
  img: HTMLImageElement,
  scene: number,
  tall: boolean,
) {
  const groups = sections(scene, tall);
  if (!groups.length) return [];
  // Only cache the portion occupied by the facade, with the same grade as
  // the image beneath. No image readback or layout queries in the frame loop.
  const texture = document.createElement("canvas");
  texture.width = tall ? 142 : 440;
  texture.height = tall ? 437 : 515;
  const ctx = texture.getContext("2d")!;
  ctx.filter = getComputedStyle(img).filter;
  ctx.drawImage(img, 0, 0, tall ? 475 : 1586, tall ? 844 : 992);
  const stone = ctx.createPattern(texture, "repeat")!;
  stone.setTransform(
    new DOMMatrix().translate(tall ? -77 : -289, tall ? -391 : -462),
  );
  return groups.map(({ cuts, at, drift, ground, recessOffset }) => {
    const [x, y] = cuts[0][1];
    // Continue the adjacent bay into the gap, behind the fractured edges.
    const recess = ctx.createPattern(texture, "repeat")!;
    recess.setTransform(new DOMMatrix().translate(recessOffset, 0));
    const shade = ctx.createLinearGradient(x, y, x, ground);
    shade.addColorStop(0, "#0b0706cc");
    shade.addColorStop(0.56, scene === 2 ? "#25100844" : "#100b0871");
    shade.addColorStop(1, "#130f0a80");
    const blocks = cuts.slice(1).map((row, i) => {
      const top = cuts[i];
      const points = [...top, ...row.slice().reverse()];
      const face = polygon(points);
      const cx = (top[0][0] + row.at(-1)![0]) / 2,
        cy = (top[0][1] + row.at(-1)![1]) / 2;
      const depth = (top.at(-1)![0] - top[0][0]) * 0.64;
      const delay = (cuts.length - i - 2) * 0.135;
      const vx = drift * (0.64 + seed(i + x) * 0.98);
      const spin = (i % 2 ? 1 : -1) * (1.33 + seed(6 + i) * 3.5);
      const seam = polygon(top, false);
      return (c: Brush, age: number) => {
        const s = age - delay;
        if (s < -0.26) return;
        c.save();
        c.globalAlpha = unit(4 * s + 1);
        c.lineWidth = tall ? 0.7 : 1.6;
        c.strokeStyle = "#110d0b";
        c.stroke(seam);
        if (s > 0) {
          // The exposed cavity stays broken until the player leaves this scene.
          c.fillStyle = recess;
          c.fill(face);
          c.fillStyle = shade;
          c.fill(face);
          const dy = (tall ? 105 : 226) * s * s;
          if (cy + dy < ground + depth) {
            c.globalAlpha = unit((ground + depth - cy - dy) / (depth * 2));
            tumble(
              c,
              stone,
              texture,
              points,
              face,
              cx,
              cy,
              vx * s,
              dy,
              spin * s,
              depth,
            );
          }
        }
        c.restore();
      };
    });
    return {
      x,
      y,
      drift,
      ground,
      at,
      draw(c: Brush, t: number) {
        for (const block of blocks) block(c, t - at);
      },
    };
  });
}
