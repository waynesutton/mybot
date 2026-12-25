// The face a People avatar makes while you talk to it.
// node scripts/listen-face-test.mjs [port]   With a port it also checks the real renderer.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { ListenFace } from "../src/listen-face.ts";

// Speech with a breath, as microphone levels.
function listen(level, seconds, { fps = 60, hear = 0, on = () => true } = {}) {
  const face = new ListenFace(), out = [];
  let heard = false;
  for (let i = 0; i < seconds * fps; i++) {
    const t = i / fps;
    if (!heard && t >= hear) { heard = true; face.hear(); }
    out.push({ t, ...face.step(1 / fps, on(t), level(t)) });
  }
  return out;
}
const talk = t => t % 2.6 < 2 ? .45 + .35 * Math.sin(t * 21) ** 2 : .01;
const shut = rows => { const runs = []; for (const r of rows) if (r.blink > .8) { const last = runs.at(-1); if (last && r.t - last.end < .05) last.end = r.t; else runs.push({ start: r.t, end: r.t }); } return runs; };
for (const fps of [24, 30, 60]) {
  const rows = listen(talk, 14, { fps }), blinks = shut(rows);
  assert.ok(blinks.length >= 2 && blinks.length <= 4, fps + " fps blinks " + blinks.length);
  for (const b of blinks) {
    assert.ok(b.end - b.start > .2 && b.end - b.start < .45, "slow, and never asleep " + (b.end - b.start));
    assert.ok(b.start % 2.6 > 2, "the blink waits for a pause " + b.start);
    const after = rows.filter(r => r.t > b.end && r.t < b.end + 1);
    assert.ok(Math.max(...after.map(r => r.up)) > .4, "the brows lift after it");
    assert.ok(rows.find(r => r.t >= b.end).down > .2, "the brows ease down during it");
  }
  for (let i = 1; i < blinks.length; i++) assert.ok(blinks[i].start - blinks[i - 1].start > 3.4);
  const late = rows.at(-1);
  assert.ok(late.smile > .15 && late.smile <= .2, "a faint smile");
  for (let i = 1; i < rows.length; i++) for (const k of ["up", "down", "smile", "blink"])
    assert.ok(Math.abs(rows[i][k] - rows[i - 1][k]) < 12 / fps, `${k} jumps at ${rows[i].t}`);
}
assert.ok(listen(talk, 4, { hear: 9 }).every(r => !r.smile && !r.blink && !r.up), "noise before confirmed speech does nothing");
assert.ok(shut(listen(t => .5 + .4 * Math.sin(t * 9) ** 2, 12)).length >= 1, "someone who never pauses still gets a blink");
assert.ok(shut(listen(t => talk(t) + .1, 12)).length >= 2, "a noisy room still has pauses");
assert.ok(listen(t => t < 2 ? talk(t) : 0, 6).at(-1).smile < .01, "the smile fades in silence");
assert.ok(listen(talk, 6, { on: t => t < 2 }).at(-1).smile < .01, "something else can take the face");
const twice = new ListenFace(); twice.hear(); const first = twice.step(.02, true, .5).lead;
twice.step(.02, false, 0); twice.hear(); assert.equal(twice.step(.02, true, .5).lead, -first, "the next turn smiles on the other side");
console.log("Listening smile, slow blinks, brow shifts and release passed");

if (process.argv[2]) {
  const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 60000 }).trim();
  const at = process.argv[2], base = /^\d+$/.test(at) ? "http://127.0.0.1:" + at : at;
  const tab = bear("open", base + "/?style=person", "--id");
  try {
    const result = JSON.parse(bear("eval", tab, "(" + (async () => {
      for (let i = 0; i < 150 && !window.__personReal?.ready; i++) await new Promise(r => setTimeout(r, 60));
      const scene = window.broski, level = t => t % 2.6 < 2 ? .45 + .35 * Math.sin(t * 21) ** 2 : .01;
      scene.debugFreeze = true;
      // Step through a turn and keep the extremes a frame would draw.
      const turn = (seconds, hear = true) => {
        scene.setAssist(null); for (let t = 0; t < 2; t += 1 / 30) scene.stepEngine(1 / 30);
        scene.setAssist("listening"); if (hear) scene.acknowledgeSpeech();
        const o = { blink: 0, smile: 0, uneven: 0, brow: 0, jaw: 0, press: 0 };
        let shut = 0;
        for (let t = 0; t < seconds; t += 1 / 30) {
          scene.setMicLevel(level(t)); scene.stepEngine(1 / 30); scene.computeWeights();
          const w = scene.fw;
          shut = w.eyeBlinkLeft > .8 && w.eyeBlinkRight > .8 ? shut + 1 / 30 : 0;
          o.blink = Math.max(o.blink, shut); o.smile = Math.max(o.smile, w.mouthSmileLeft, w.mouthSmileRight);
          o.uneven = Math.max(o.uneven, Math.abs(w.mouthSmileLeft - w.mouthSmileRight)); o.brow = Math.max(o.brow, w.browRaise); o.jaw = Math.max(o.jaw, w.jawOpen);
        }
        return o;
      };
      const out = {};
      scene.setFeeling("calm"); out.quiet = turn(6, false); out.calm = turn(6);
      scene.setFeeling("stern"); out.sternQuiet = turn(6, false); out.stern = turn(6);
      scene.setFeeling("calm"); scene.setStill(true); out.still = turn(6); scene.setStill(false);
      scene.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 }); out.copy = turn(6); scene.setTracking(null);
      scene.setAssist("thinking"); for (let t = 0; t < 1.5; t += 1 / 30) scene.stepEngine(1 / 30); scene.computeWeights(); out.after = scene.fw.mouthSmileLeft + scene.fw.mouthSmileRight;
      await new Promise(r => { scene.onClipFrame = () => { scene.onClipFrame = null; r(); }; });
      return JSON.stringify({ ...out, error: scene.realR?.state.error ?? null });
    }).toString() + ")()"));
    const { quiet, calm, stern, sternQuiet, still, copy, after } = result, note = JSON.stringify(result);
    assert.equal(result.error, null);
    assert.ok(calm.blink > .2 && quiet.blink < .2, "a slow blink only while you talk " + note);
    assert.ok(calm.smile > quiet.smile + .15 && calm.smile < .5 && calm.uneven > .15, "a faint, uneven smile " + note);
    assert.ok(calm.brow > quiet.brow + .12, "the brows move " + note);
    assert.ok(Math.abs(calm.jaw - quiet.jaw) < .001, "listening never opens the mouth " + note);
    assert.ok(stern.smile < sternQuiet.smile + .06, "a stern face does not smile " + note);
    assert.ok(still.smile < .03 && still.blink < .2, "Still stays still " + note);
    assert.ok(copy.smile < .05, "Copy face owns the face " + note);
    assert.ok(after < .02, "thinking lets it go " + note);
    console.log("Listening passed on the real renderer");
  } finally { bear("close", tab); }
}
