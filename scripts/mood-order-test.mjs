// A People avatar takes up a mood eyes first, then mouth, then brows and head.
// node scripts/mood-order-test.mjs [port]   With a port it also checks every mood in the real engine.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { MoodOrder } from "../src/mood-order.ts";
import { MOODS } from "../shared/moves.ts";

const rest = { a: 0 }, full = { a: 1 }, back = { a: .2 };
const half = (rows, part) => rows.findIndex(r => r[part] >= .5);
function play(fps, seconds, want, together = () => false) {
  const order = new MoodOrder(rest), rows = [];
  for (let i = 0; i < seconds * fps; i++) {
    order.step(want(i / fps), 1 / fps, together(i / fps));
    rows.push({ eyes: order.eyes.a, mouth: order.mouth.a, brows: order.brows.a, head: order.head.a });
  }
  return rows;
}
for (const fps of [24, 30, 60]) {
  const rows = play(fps, 2, () => full);
  assert.ok(rows[0].eyes > .2 && !rows[0].mouth && !rows[0].brows && !rows[0].head, "the eyes answer on the first frame");
  assert.ok(half(rows, "eyes") < half(rows, "mouth") && half(rows, "mouth") < half(rows, "brows"), fps + " fps order");
  assert.ok(half(rows, "brows") / fps < .3, "the whole face has answered within 0.3 seconds");
  for (const part of ["eyes", "mouth", "brows", "head"]) {
    assert.ok(rows.at(-1)[part] > .99, part + " arrives");
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i][part] >= rows[i - 1][part], part + " never doubles back");
  }
  const same = play(fps, 1, () => full, () => true);
  assert.ok(same.every(r => r.eyes === r.mouth && r.eyes === r.brows && r.eyes === r.head), "a tracked face moves together");
}
// Moods that change every 0.1 seconds must not starve the parts that wait.
const busy = play(60, 2, t => Math.floor(t * 10) % 2 ? back : full);
assert.ok(busy.at(-1).brows > .1, "quick changes still reach the brows");
const taken = play(60, 1, () => full, t => t > .02);
assert.ok(taken[10].brows > .5, "the camera does not wait for a mood");
console.log("Mood order, arrival, quick changes and tracking passed");

if (process.argv[2]) {
  const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 90000, maxBuffer: 2e7 }).trim();
  const at = process.argv[2], base = /^\d+$/.test(at) ? "http://127.0.0.1:" + at : at;
  const tab = bear("open", base + "/?style=person", "--id");
  try {
    const result = JSON.parse(bear("eval", tab, "(" + (async ids => {
      for (let i = 0; i < 200 && !window.__personReal?.ready; i++) await new Promise(r => setTimeout(r, 60));
      const scene = window.broski;
      scene.debugFreeze = scene.debugStill = true;
      const parts = { eyes: /^eye(Wide|Squint|Slant|Look|Blink)/, mouth: /^(mouth|jaw)/, brows: /^brow/, head: /^(yaw|pitch|roll)$/ };
      const step = () => { scene.nextBlink = 1e9; scene.stepEngine(1 / 60); scene.computeWeights(); return { ...scene.faceWeights(), yaw: scene.pose.yaw, pitch: scene.pose.pitch, roll: scene.pose.roll }; };
      const settle = id => { scene.setFeeling(id); let last; for (let i = 0; i < 300; i++) last = step(); return last; };
      const report = {};
      for (const id of ids) {
        let last = settle("calm"); scene.setFeeling(id);
        const rows = [last]; let jump = 0;
        for (let i = 0; i < 200; i++) {
          const now = step(); rows.push(now);
          for (const k in now) if (k !== "mouthCurve") jump = Math.max(jump, Math.abs(now[k] - (last[k] ?? 0)));
          last = now;
        }
        const when = {};
        for (const [part, match] of Object.entries(parts)) {
          // The change that moves most speaks for its part.
          let key = "", size = part === "head" ? .03 : .12;
          for (const k in last) if (match.test(k) && Math.abs(last[k] - (rows[0][k] ?? 0)) > size) { key = k; size = Math.abs(last[k] - (rows[0][k] ?? 0)); }
          if (key) when[part] = rows.findIndex(r => Math.abs((r[key] ?? 0) - (rows[0][key] ?? 0)) >= size / 2);
        }
        report[id] = { when, jump };
      }
      return JSON.stringify(report);
    }) + ")(" + JSON.stringify(MOODS.map(m => m.id)) + ")"));
    const report = typeof result === "string" ? JSON.parse(result) : result, ids = Object.keys(report);
    assert.equal(ids.length, MOODS.length);
    const bad = [];
    for (const [id, { when, jump }] of Object.entries(report)) {
      const seen = ["eyes", "mouth", "brows"].filter(p => when[p] !== undefined);
      for (let i = 1; i < seen.length; i++) if (when[seen[i]] < when[seen[i - 1]] - 1) bad.push(`${id}: ${seen[i]} ${when[seen[i]]} before ${seen[i - 1]} ${when[seen[i - 1]]}`);
      if (when.head !== undefined && seen.some(p => when[p] > when.head)) bad.push(id + ": the head leads " + JSON.stringify(when));
      if (jump > .3) bad.push(id + ": a jump of " + jump.toFixed(2));
    }
    assert.deepEqual(bad, []);
    console.log(ids.length + " moods keep the order in the engine");
  } finally { bear("close", tab); }
}
