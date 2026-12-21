import { useEffect, useRef, useState } from "react";
import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  Mesh,
  Vector2,
} from "three";
const fragment = `
uniform float time;uniform vec2 size;uniform float water;uniform float cursor;
float rand(vec2 x){vec3 p=fract(vec3(x.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+1.),f.x),f.y);}
float cloud(vec2 p){float v=0.,a=.5;for(int i=0;i<6;i++){v+=a*noise(p);p=mat2(1.61,1.24,-1.24,1.61)*p+.18;a*=.53;}return v;}
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 float d=water-uv.y,x=uv.x,t=time;
 vec3 col=vec3(.006,.021,.026);
 if(d<0.){
 vec2 p=uv*vec2(6.,4.)+vec2(t*.014,0.);
 float density=cloud(p+cloud(p*1.8-t*.017));
 float edge=exp(-abs(density-.52)*32.)*.45+max(0.,.6-density);
 float light=cloud(uv*4.+2.6);
 col+=vec3(.17,.29,.37)*pow(light,3.)*(edge*3.+.2)*smoothstep(.5,.97,uv.y);
 col+=vec3(.018,.037,.044)*density;
 }else{
 float r=pow(d+.01,.68);
 vec2 p=vec2((x-.5)*28.,r*175.);
 float z=noise(p+vec2(0.,time*1.65))*.44+noise(p*vec2(3.,4.)+vec2(time,time*2.))*.38+noise(p*vec2(8.,10.)+time*4.)*.18;
 float wobble=(z-.5)*(.03+d*.35);
 float dist=abs(x-cursor+wobble);
 float spec=pow(max(0.,z),5.)*6.;
 float ring=exp(-abs(d-.065+.21*pow(abs(x-.5)*2.,2.))*18.);
 col+=(vec3(.31,.53,.65)*(.05+.5*spec)*(.18+ring*.75)+vec3(1.,.79,.05)*exp(-dist*80.)*(.13+spec*1.6))*exp(-d*9.);
 }
 gl_FragColor=vec4(col,1.);
}`;
export default function Atmosphere({
  cursor,
  water,
}: {
  cursor: number;
  water: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    pos = useRef(cursor);
  pos.current = cursor;
  useEffect(() => {
    const canvas = ref.current!;
    if (!canvas.getContext("webgl2")) return;
    const renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "low-power",
    });
    const uniforms = {
      time: { value: 0 },
      size: { value: new Vector2() },
      water: { value: water },
      cursor: { value: cursor },
    };
    const scene = new Scene(),
      cam = new OrthographicCamera(-1, 1, 1, -1, 0, 2),
      mesh = new Mesh(
        new PlaneGeometry(2, 2),
        new ShaderMaterial({
          uniforms,
          vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
          fragmentShader: fragment,
        }),
      );
    scene.add(mesh);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      last = -1000;
    let previous = 0,
      slow = 0,
      quality = 1;
    const render = (t: number) => {
      if (!document.hidden && previous && !reduced.matches) {
        const elapsed = t - previous;
        slow = elapsed > 35 && elapsed < 500 ? slow + 1 : Math.max(0, slow - 1);
        if (slow >= 5 && quality > 0.52) {
          quality *= 0.74;
          slow = 0;
          resize();
        }
      }
      previous = t;
      if (
        !document.hidden &&
        ((t - last >= (quality < 0.6 ? 47 : 31) && !reduced.matches) ||
          last < 0 ||
          pos.current !== uniforms.cursor.value)
      ) {
        last = t;
        uniforms.cursor.value = pos.current;
        uniforms.time.value = t / 1000;
        renderer.render(scene, cam);
      }
      frame = requestAnimationFrame(render);
    };
    const resize = () => {
      const w = Math.max(
          1,
          Math.round(quality * Math.min(1440, canvas.clientWidth)),
        ),
        h = (canvas.clientHeight * w) / (canvas.clientWidth || 1);
      renderer.setSize(w, h, false);
      uniforms.size.value.set(w, h);
      last = -1000;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    render(0);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
      mesh.material.dispose();
      mesh.geometry.dispose();
      renderer.dispose();
    };
  }, [water]);
  return <canvas className="atmosphere" ref={ref} aria-hidden />;
}
export function Lightning({ active }: { active: boolean }) {
  const [flash, set] = useState(0);
  useEffect(() => {
    if (!active || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const start = setTimeout(() => set(1), 1900),
      id = setInterval(() => set((x) => x + 1), 10500);
    return () => {
      clearTimeout(start);
      clearInterval(id);
    };
  }, [active]);
  if (!active || !flash) return null;
  const end = flash % 2 ? 1170 : 240;
  const bolt = (x: number, y: number, d: number, n: number, mag: number) =>
    Array.from(
      { length: n + 1 },
      (_, i) =>
        (i ? "L" : "M") +
        (x +
          (d * i) / n +
          Math.sin(71 * i + 12 * flash) * mag * Math.sin((Math.PI * i) / n)) +
        "," +
        (y + (i * 340) / n),
    ).join(" ");
  return (
    <svg
      key={flash}
      className="lightning"
      viewBox="0 0 1480 1060"
      preserveAspectRatio="none"
      aria-hidden
    >
      <path
        d={bolt(end - 135, 52, 135, 70, 26)}
        stroke="white"
        strokeWidth="2"
      />
      <path
        d={bolt(end - 70, 160, 170, 45, 22)}
        stroke="#b1ddff"
        opacity=".7"
      />
    </svg>
  );
}
