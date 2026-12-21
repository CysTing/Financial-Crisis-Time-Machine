let ctx: AudioContext | undefined,
  master: GainNode | undefined,
  music: GainNode | undefined,
  effects: GainNode | undefined;
let sources: AudioBufferSourceNode[] = [];
let buffers: Promise<AudioBuffer[]> | undefined;
let enabled = false,
  mix = [1, 0, 0];
export function sound(on: boolean) {
  enabled = false;
  if (!on) {
    if (master && ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
    return true;
  }
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return false;
    }
    const c = ctx;
    master = c.createGain();
    master.connect(c.destination);
    music = c.createGain();
    effects = c.createGain();
    music.connect(master);
    effects.connect(master);
    levels(0.48, 0.5);
    buffers = Promise.all(
      ["glass", "storm", "mechanical"].map(async (name) =>
        c.decodeAudioData(
          await (await fetch("./" + name + ".wav")).arrayBuffer(),
        ),
      ),
    );
    buffers
      .then((list) => {
        list.forEach((buffer, i) => {
          const s = c.createBufferSource(),
            g = c.createGain();
          s.buffer = buffer;
          s.loop = true;
          s.connect(g);
          g.connect(i === 2 ? effects! : music!);
          s.start();
          sources.push(s);
          gains.push(g);
        });
        blend(...(mix as [number, number, number]));
      })
      .catch(() =>
        console.warn("Atmosphere unavailable. Control tones remain enabled."),
      );
  }
  enabled = true;
  void ctx.resume().catch(() => {
    enabled = false;
  });
  master!.gain.setTargetAtTime(1, ctx.currentTime, 0.025);
  return true;
}
const gains: GainNode[] = [];
export function levels(a: number, b: number) {
  if (music && effects) {
    music.gain.value = a;
    effects.gain.value = b;
  }
}
export function blend(glass: number, storm: number, mechanical: number) {
  mix = [glass, storm, mechanical];
  gains.forEach((g, i) =>
    g.gain.setTargetAtTime(mix[i], ctx!.currentTime, 0.38),
  );
}
export function tone(
  kind: "turn" | "queue" | "fill" | "lock" | "storm" = "turn",
) {
  const c = ctx;
  if (!c || !enabled) return;
  const start = c.currentTime,
    notes = {
      turn: [1110],
      queue: [440],
      fill: [659, 988],
      lock: [98, 196],
      storm: [55, 42, 70],
    }[kind];
  notes.forEach((f, j) => {
    const o = c.createOscillator(),
      g = c.createGain(),
      t = start + j * 0.086,
      d = kind === "turn" ? 0.055 : kind === "storm" ? 1.55 : 0.39;
    o.type = kind === "storm" ? "triangle" : "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.15, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(effects!);
    o.start(t);
    o.stop(t + d);
  });
}
