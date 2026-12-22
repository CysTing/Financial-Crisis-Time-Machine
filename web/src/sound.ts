let ctx: AudioContext | undefined,
  master: GainNode | undefined,
  music: GainNode | undefined,
  effects: GainNode | undefined;

let buffers: Promise<AudioBuffer[]> | undefined;
let enabled = false,
  mix = [1, 0, 0];
export function sound(on: boolean) {
  enabled = false;
  if (!on) {
    fadeScene();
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
          g.gain.value = mix[i];
          s.buffer = buffer;
          s.loop = true;
          s.connect(g);
          g.connect(i === 2 ? effects! : music!);
          s.start();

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
  activeCue?.();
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

export const isSoundEnabled = () => enabled;
let activeCue: (() => void) | undefined;
let sceneBus: GainNode | undefined;
let noise: AudioBuffer | undefined;

// Every scene has its own bus. A jump, pause or skip fades the outgoing tails.
let scoreBus: GainNode | undefined;
function fadeScene() {
  const c = ctx;
  for (const bus of [scoreBus, sceneBus])
    if (bus && c) {
      bus.gain.setTargetAtTime(0, c.currentTime, 0.034);
      window.setTimeout(() => bus.disconnect(), 250);
    }
  sceneBus = scoreBus = undefined;
}
// Short, slightly detuned pairs of strings and a felt hammer transient. Longer
// decay in the bass leaves room between the phrases for the environmental sounds.
function key(frequency: number, delay: number, velocity: number) {
  if (!ctx || !enabled || !music || document.hidden) return;
  const c = ctx,
    t = c.currentTime + delay;
  if (!scoreBus) {
    scoreBus = c.createGain();
    scoreBus.connect(music);
  }
  const bus = scoreBus;
  const damper = 3.5 + 100 / frequency;
  [1, 1.002, 2.001, 3.005, 4.014, 6.029].forEach((harmonic, i) => {
    const osc = c.createOscillator(),
      env = c.createGain();
    const peak = velocity * [0.64, 0.36, 0.43, 0.164, 0.09, 0.023][i];
    const duration = damper / (1 + i * 0.41);
    osc.frequency.value = frequency * harmonic;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.009);
    env.gain.exponentialRampToValueAtTime(peak * 0.4, t + 0.23);
    env.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    osc.connect(env);
    env.connect(bus);
    osc.start(t);
    osc.stop(t + duration);
  });
}
function voice(
  from: number,
  to: number,
  duration: number,
  volume: number,
  attack = 0.009,
  delay = 0,
  kind: OscillatorType | "air" = "sine",
) {
  if (!ctx || !enabled || !effects || document.hidden) return;
  const c = ctx,
    t = c.currentTime + delay;
  if (!sceneBus) {
    sceneBus = c.createGain();
    sceneBus.connect(effects);
  }
  const g = c.createGain();
  g.gain.setValueAtTime(0.00001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + attack);
  g.gain.exponentialRampToValueAtTime(0.00001, t + duration);
  g.connect(sceneBus);
  if (kind === "air") {
    if (!noise) {
      noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(),
      filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 1.3;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    s.buffer = noise;
    s.loop = true;
    s.connect(filter);
    filter.connect(g);
    s.start(t, Math.random() * 2);
    s.stop(t + duration);
  } else {
    const s = c.createOscillator();
    s.type = kind;
    s.frequency.setValueAtTime(from, t);
    s.frequency.exponentialRampToValueAtTime(to, t + duration);
    s.connect(g);
    s.start(t);
    s.stop(t + duration);
  }
}

export function thunder() {
  voice(640, 155, 0.66, 0.14, 0.046, 0.09, "air");
  voice(220, 54, 3.7, 0.52, 0.34, 0.12, "air");
  voice(69, 37, 3.21, 0.17, 0.18, 0.15);
  voice(165, 67, 2.72, 0.29, 0.73, 0.91, "air");
}
function engage() {
  // Ratchet and the softer second impact of the pawl.
  voice(1440, 310, 0.08, 0.102, 0.003, 0, "air");
  voice(385, 99, 0.19, 0.058, 0.003, 0.034);
  voice(1230, 235, 0.07, 0.064, 0.002, 0.052, "air");
}
const phrases = [
  [
    [220, 0],
    [329.63, 0.1],
    [493.88, 0.59],
    [440, 1.63],
    [293.66, 2.82],
    [196, 4.88],
    [293.66, 5.05],
    [392, 5.82],
    [329.63, 6.99],
  ],
  [
    [98, 0],
    [146.83, 0.32],
    [293.66, 1.36],
    [261.63, 2.19],
    [220, 3.35],
    [110, 5.47],
    [164.81, 5.58],
    [196, 6.71],
    [146.83, 7.83],
  ],
  [
    [196, 0],
    [293.66, 0.29],
    [440, 1.37],
    [392, 3.19],
    [164.81, 5.52],
    [246.94, 5.67],
    [329.63, 7.42],
  ],
  [
    [146.83, 0],
    [220, 0.26],
    [349.23, 1.07],
    [329.63, 1.95],
    [293.66, 2.93],
    [130.81, 4.94],
    [196, 5.27],
    [293.66, 6.22],
    [261.63, 7.03],
  ],
] as const;

export function ambience(scene: number) {
  const layers: [number, number, number][] = [
    [0.16, 0.12, 0.065],
    [0.01, 0.41, 0.012],
    [0.08, 0.11, 0],
    [0.04, 0.09, 0.07],
  ];
  blend(...layers[scene + 1]);
  let verse = 0;
  function motif() {
    if (!enabled || document.hidden) return;
    const phrase = phrases[scene + 1];
    phrase.forEach(([f, t], i) => {
      if (verse % 2 && i >= 2 && i <= 4) return;
      key(f, t, i === 0 || i === 5 ? 0.12 : 0.082);
    });
    if (scene === 0) {
      // A receding surge below the low storm layer.
      voice(440, 1600, 4.6, 0.07, 1.12, 1.46, "air");
      voice(248, 65, 4.42, 0.19, 1.31, 1.86, "air");
    } else if (scene === 1) {
      // The two-tone airport chime decays into an empty hall.
      for (const [delay, level] of [
        [0, 0.056],
        [0.28, 0.022],
        [0.52, 0.009],
      ]) {
        voice(392, 392, 1.76, level, 0.034, 0.23 + delay);
        voice(329.63, 329.63, 2.42, level * 0.9, 0.043, 0.83 + delay);
      }
    } else if (scene === 2) {
      // Slow alternating strokes, like a pump jack in the distance.
      for (let i = 0; i < 4; i++) {
        voice(124, 56, 0.94, 0.044, 0.073, 0.15 + 2.96 * i);
        voice(256, 790, 1.65, 0.042, 0.29, 1.28 + 2.96 * i, "air");
      }
    }
    verse++;
  }
  activeCue = motif;
  if (scene >= 0) engage();
  motif();
  const loop = window.setInterval(motif, 12400);
  return () => {
    clearInterval(loop);
    activeCue = undefined;
    fadeScene();
  };
}

export function clockMix(paused: boolean) {
  fadeScene();
  if (paused) blend(0, 0, 0);
  else blend(0.046, 0.07, 0.25);
  return fadeScene;
}
export function rewindCue(
  event: "draw" | "tick" | "turn" | "land",
  pitch: number,
) {
  if (event === "tick") {
    voice(670 * pitch, 362, 0.055, 0.064, 0.002);
    voice(1830, 214, 0.058, 0.12, 0.002, 0, "air");
    voice(2180, 302, 0.036, 0.04, 0.002, 0.035, "air");
  } else if (event === "draw") {
    engage();
    key(110, 0, 0.14);
    key(164.81, 0.135, 0.114);
  } else if (event === "turn") {
    engage();
    key(pitch * 164.81, 0.07, 0.105);
  } else {
    voice(282, 118, 0.39, 0.158, 0.016);
    voice(1320, 85, 0.33, 0.13, 0.012, 0, "air");
    [146.83, 220, 329.63].forEach((f, i) => key(f, i * 0.087, 0.14));
  }
}
