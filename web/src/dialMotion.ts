import { tau, unit } from "./instrument.ts";

export type Dial = { x: number; y: number; rx: number; ry: number };
export function skyDial(w: number, h: number): Dial {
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

export function seaDial(w: number, h: number): Dial {
  return {
    x: w * 0.5,
    y: h * 0.57,
    rx: w * (w < h ? 0.492 : 0.48) * 0.916,
    ry: h * 0.084,
  };
}

export function projectSea(dial: Dial, angle: number, radius: number) {
  const z = Math.cos(angle) * radius;
  const scale = 1 / (1 - 0.402 * z);
  return [
    dial.x + dial.rx * Math.sin(angle) * radius * scale,
    dial.y + dial.ry * z * scale,
  ] as const;
}

// The two components on the water share a perspective divisor. It cancels
// in atan2, so dragging the reflected tip can drive the same physical hand.
export function angleAt(dial: Dial, x: number, y: number, sea: boolean) {
  const u = (x - dial.x) / dial.rx;
  const v = (y - dial.y) / dial.ry;
  if (u * u + v * v < 0.011) return;
  return Math.atan2(u, sea ? v : -v);
}

export function turnDistance(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// An unwrapped angle keeps a drag across twelve continuous. Once the user
// lets go, the clock eases back to one revolution a minute from that point.
export type Spin = {
  angle: number;
  intensity: number;
  trail: readonly { a: number; age: number }[];
};
export function rotation() {
  let angle = 1.03,
    goal = angle,
    pause = 0,
    intensity = 0;
  const trail: { a: number; age: number }[] = [];
  return {
    aim(value: number) {
      goal = angle + turnDistance(angle, value);
      pause = 1.12;
    },
    step(seconds: number, held: boolean, reduced: boolean): Spin {
      if (reduced) {
        angle = goal;
        intensity = 0;
        trail.length = 0;
      } else if (seconds > 0) {
        const before = angle;
        const follow = held ? seconds : Math.min(pause, seconds);
        if (follow) {
          angle += (goal - angle) * (1 - Math.exp(-follow * (held ? 28 : 12)));
          if (!held) pause -= follow;
        }
        if (seconds > follow) {
          angle += ((seconds - follow) * tau) / 60;
          goal = angle;
        }
        const rate = Math.abs(angle - before) / seconds;
        intensity +=
          ((held ? 1 : unit(rate * 0.24)) - intensity) *
          (1 - Math.exp(-seconds * 6));
        for (const sample of trail) sample.age += seconds;
        while (trail.length && trail[trail.length - 1].age > 2) trail.pop();
        trail.unshift({ a: angle, age: 0 });
      }
      return { angle, intensity, trail };
    },
  };
}

export function followDials(
  stage: HTMLElement,
  reduced: MediaQueryList,
  redraw: () => void,
) {
  const motion = rotation();
  const listeners = new AbortController();
  const { signal } = listeners;
  let drag:
    | { id: number; x: number; y: number; sea: boolean; captured: boolean }
    | undefined;
  function point(e: PointerEvent) {
    const box = stage.getBoundingClientRect();
    return {
      x: e.clientX - box.left,
      y: e.clientY - box.top,
      w: box.width,
      h: box.height,
    };
  }
  function aim(e: PointerEvent, sea: boolean) {
    const { x, y, w, h } = point(e);
    const angle = angleAt(sea ? seaDial(w, h) : skyDial(w, h), x, y, sea);
    if (angle === undefined) return;
    motion.aim(angle);
    if (reduced.matches) redraw();
  }
  function blocked(e: PointerEvent) {
    return (e.target as Element).closest(
      "header,dialog,input,button:not(.epoch)",
    );
  }
  stage.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0 || blocked(e)) return;
      const { x, y, h } = point(e);
      const year = (e.target as Element).closest(".epoch");
      drag = { id: e.pointerId, x, y, sea: y > h * 0.51, captured: false };
      // A normal year tap stays native. Only take capture once it becomes a drag.
      if (!year) stage.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  stage.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      // A second held mouse button can delay pointerup after left release.
      if (e.pointerType === "mouse" && !(e.buttons & 1)) {
        release(e);
        return;
      }
      if (!drag.captured) {
        const { x, y } = point(e);
        if (Math.hypot(x - drag.x, y - drag.y) < 6) return;
        if (!stage.hasPointerCapture(e.pointerId))
          stage.setPointerCapture(e.pointerId);
        stage.classList.add("turning");
        drag.captured = true;
      }
      aim(e, drag.sea);
    },
    { signal },
  );
  const release = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return;
    if (e.type === "lostpointercapture" && e.target !== stage) return;
    if (e.type === "pointerup" && drag.captured) aim(e, drag.sea);
    drag = undefined;
    stage.classList.remove("turning");
  };
  stage.addEventListener("pointerup", release, { signal });
  stage.addEventListener("pointercancel", release, { signal });
  stage.addEventListener("lostpointercapture", release, { signal });
  stage.addEventListener(
    "focusin",
    (e) => {
      const button = (e.target as Element).closest(".epoch:focus-visible");
      if (!button || drag) return;
      const { left, width } = button.getBoundingClientRect();
      const box = stage.getBoundingClientRect();
      const column = (left + width / 2 - box.left) / box.width;
      motion.aim((column - 0.5) * 2.16);
      if (reduced.matches) redraw();
    },
    { signal },
  );
  return {
    step: (seconds: number) => motion.step(seconds, !!drag, reduced.matches),
    disconnect() {
      listeners.abort();
      stage.classList.remove("turning");
    },
  };
}
