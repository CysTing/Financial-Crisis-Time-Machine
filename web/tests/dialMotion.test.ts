import { test } from "node:test";
import assert from "node:assert/strict";
import {
  angleAt,
  projectSea,
  rotation,
  seaDial,
  skyDial,
  turnDistance,
} from "../src/dialMotion.ts";
import { tau } from "../src/instrument.ts";

test("Steering either face gives the same angle across the entire clock", () => {
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
    [768, 1024],
    [640, 450],
  ]) {
    const sky = skyDial(w, h),
      sea = seaDial(w, h);
    assert.equal(angleAt(sky, sky.x, sky.y, false), undefined);
    for (let i = 0; i < 360; i++) {
      const a = (tau * i) / 360;
      const [x, y] = projectSea(sea, a, 0.948);
      const reflected = angleAt(sea, x, y, true)!;
      const upright = angleAt(
        sky,
        sky.x + sky.rx * Math.sin(a),
        sky.y - sky.ry * Math.cos(a),
        false,
      )!;
      assert.ok(Math.abs(turnDistance(a, reflected)) < 1e-10);
      assert.ok(Math.abs(turnDistance(a, upright)) < 1e-10);
      assert.ok(x > 0 && x < w && y > h * 0.51 && y < h * 0.71);
    }
  }
});

test("The hand crosses the angle seam by the short arc and stays put while held", () => {
  const motion = rotation();
  motion.aim(Math.PI - 0.04);
  const start = motion.step(0.8, true, false).angle;
  motion.aim(-Math.PI + 0.04);
  const end = motion.step(0.8, true, false).angle;
  assert.ok(Math.abs(end - start - 0.08) < 1e-6);
  assert.ok(Math.abs(motion.step(6, true, false).angle - end) < 1e-6);
  const released = motion.step(1.12, false, false).angle;
  assert.ok(Math.abs(released - end) < 1e-6);
  assert.ok(
    Math.abs(motion.step(60, false, false).angle - released - tau) < 1e-6,
  );
});

test("Reduced motion allows direct positioning without drift or a wake", () => {
  const motion = rotation();
  motion.step(0.3, false, false);
  motion.aim(0.33);
  const spin = motion.step(0, true, true);
  assert.ok(Math.abs(spin.angle - 0.33) < 1e-8);
  assert.equal(motion.step(30, false, true).angle, spin.angle);
  assert.equal(spin.trail.length, 0);
});
