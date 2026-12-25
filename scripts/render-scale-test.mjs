// The picture gets smaller only when that makes an avatar smoother, and never flips back and forth.
// node scripts/render-scale-test.mjs
import assert from "node:assert/strict";
import { RenderScale } from "../src/render-scale.ts";

const REFRESH = 1000 / 60;
/** A pretend device. `fixed` ms never change, the rest of `full` follows the pixels, and `cap` is a frame rate limit. */
function play({ fixed = 4, full, cap = 0, density = 3, seconds = 60, vsync = true, hitch = 0, avatar = () => "person", size = () => "390x844" }, scale = new RenderScale(), start = 1000) {
  const changes = [], rows = [];
  let now = start, last = scale.scale, n = 0;
  while (now - start < seconds * 1000) {
    const t = (now - start) / 1000, cost = fixed + ((typeof full === "function" ? full(t) : full) - fixed) * scale.scale ** 2;
    let ms = Math.max(cap, vsync ? Math.ceil(cost / REFRESH - .02) * REFRESH : cost);
    if (hitch && ++n % hitch === 0) ms += 180;
    now += ms; scale.step(now, ms, density, avatar(t), size(t)); rows.push({ t, ms, scale: scale.scale });
    if (scale.scale !== last) { changes.push({ t, scale: scale.scale }); last = scale.scale; }
  }
  return { changes, rows, scale, now, end: rows.at(-1), late: rows.filter(r => r.t > seconds / 2) };
}

const fast = play({ full: 10 });
assert.equal(fast.changes.length, 0, "a fast device always draws every pixel");
assert.equal(play({ full: 10, hitch: 20 }).changes.length, 0, "single hitches do not soften the picture");

// The old rule flipped these about 28 times in 20 seconds.
for (const full of [48, 60, 80]) {
  const { changes, late } = play({ full });
  assert.ok(changes.length <= 9, full + " ms changed " + changes.length + " times in a minute");
  assert.ok(late.filter(r => r.ms > full * .8).length < late.length * .1, full + " ms is smoother than before");
  for (let i = 1; i < changes.length; i++) assert.ok(changes[i].t - changes[i - 1].t > .9, "no quick flips");
}
const mild = play({ full: 31 });
assert.ok(mild.late.filter(r => r.ms < 20).length > mild.late.length * .8, "30 fps becomes 60 when half the pixels fit in one refresh");

// Nothing to gain: both sizes once, then sharp for good.
for (const [name, device] of Object.entries({ "battery saver": { full: 12, cap: 33.4 }, "busy processor": { fixed: 48, full: 50 } })) {
  const { changes, end } = play({ ...device, seconds: 300 });
  assert.equal(end.scale, 1, name + " returns to every pixel");
  assert.deepEqual(changes.map(c => c.scale), [.72, .6, 1], name + " tries both sizes once");
  assert.ok(changes[2].t - changes[0].t < 2.6, name + " is soft for about two seconds");
}

// One drawn pixel per CSS pixel looks soft when it shrinks, so a playable frame rate leaves it alone.
assert.equal(play({ full: 31, density: 1 }).changes.length, 0, "a plain desktop display stays sharp at 30 fps");
assert.ok(play({ full: 90, density: 1 }).end.scale < 1, "a rough frame rate still wins");

// The avatar gets lighter again, or another one takes its place.
const eased = play({ full: t => t < 20 ? 60 : 9, seconds: 60 });
assert.equal(eased.end.scale, 1, "full sharpness returns once there is room");
const swapped = play({ full: t => t < 15 ? 60 : 9, seconds: 30, avatar: t => t < 15 ? "person" : "alloy" });
assert.equal(swapped.end.scale, 1, "a lighter avatar gets every pixel back");
assert.ok(swapped.rows.find(r => r.t > 15).scale === 1, "from its first frame");

const saver = play({ full: 48, seconds: 200 }).scale;
assert.ok(saver.scale < 1);
assert.equal(play({ full: 12, cap: 33.4, seconds: 300 }, saver, 201000).end.scale, 1, "a battery saver that starts later does not leave the picture soft");
const resized = play({ full: 60, seconds: 20, size: t => t > 10 ? "390x600" : "390x844" });
assert.ok(resized.rows.filter(r => r.t > 10 && r.t < 11).every(r => r.scale < 1), "a panel opening does not bring slow frames back");

// Failed tries at more pixels get further apart.
const tries = play({ full: 60, seconds: 600 }).changes.filter((c, i, all) => i && c.scale > all[i - 1].scale).map(c => c.t);
for (let i = 2; i < tries.length; i++) assert.ok(tries[i] - tries[i - 1] >= (tries[i - 1] - tries[i - 2]) * .95, "tries spread out");

// A drag or a hidden tab starts the count again.
const paused = new RenderScale(); let now = 0;
for (let i = 0; i < 400; i++) { now += 60; if (i % 10 === 0) paused.pause(now); paused.step(now, 60, 3, "person", "390x844"); }
assert.equal(paused.scale, 1, "input in progress never changes the resting size");
for (let i = 0; i < 20; i++) { now += 5000; paused.step(now, 5000, 3, "person", "390x844"); }
assert.equal(paused.scale, 1, "a tab coming back is not a slow frame");
console.log("Resting sharpness: fast, slow, capped, busy, desktop, recovery and pauses passed");
