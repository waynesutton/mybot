// node scripts/people-pucker-test.mjs <port|url>
// Check Pucker on the real renderer: timing, moods, speech, Copy face, other styles and the Act tray.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { parseVoiceCommands } from "../src/voicecmd.ts";

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 120000 })).stdout.trim();
const at = process.argv[2] || "5391", base = /^\d+$/.test(at) ? "http://127.0.0.1:" + at : at;

const said = (text, style) => parseVoiceCommands(text, [], style).cmds[0]?.g;
for (const text of ["pucker up", "Pucker your lips.", "purse your lips", "make a duck face", "duck face"]) assert.equal(said(text, "person"), "pucker", text);
for (const text of ["kiss me", "why do lemons make you pucker", "what is a duck"]) assert.equal(said(text, "person"), undefined, text);
assert.equal(said("pucker up", "clay"), undefined);

// BrowserBear stops one command at 20 seconds, so each part runs on its own.
async function action(part) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 200 && !window.__personReal?.builds; i++) await wait(50);
  const b = window.broski, out = {};
  b.debugFreeze = b.debugStill = b.blinkHold = true;
  const read = () => { b.pump(); const w = b.fw; return { gather: w.lipGather ?? 0, purse: w.mouthPucker ?? 0, jaw: window.__realExpr[0], smile: window.__realExpr[3], blink: Math.max(w.eyeBlinkLeft ?? 0, w.eyeBlinkRight ?? 0), brow: w.browRaise ?? 0, feeling: b.feeling, error: b.gl.getError() }; };
  const run = seconds => { const all = []; for (let t = 0; t < seconds; t += .1) { b.debugAdvance(.1); all.push(read()); } return all; };
  const settle = f => { b.setFeeling(f); b.debugAdvance(2.5); };
  if (part === "play") {
    settle(null); out.before = read(); b.toggleGesture("pucker"); out.play = run(3.6);
  } else if (part === "yield") {
    settle(null);
    b.toggleGesture("pucker"); b.debugAdvance(1); out.midway = read();
    b.toggleGesture("pucker"); b.debugAdvance(1); out.stopped = read();
    b.toggleGesture("pucker"); b.debugAdvance(1); b.voiceLevel = .6; b.debugAdvance(.35); out.speaking = read(); b.voiceLevel = null; b.debugAdvance(2.5);
    // Copy face shows only what the camera saw, without the stronger action shape.
    b.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 }); b.setRawFace({ jawOpen: 0, mouthPucker: .8 }); b.debugAdvance(1.5);
    b.toggleGesture("pucker"); b.debugAdvance(1); out.camera = read(); b.setTracking(null); b.setRawFace(null);
  } else if (part === "styles") {
    b.clearPreview();
    for (const id of ["alloy", "clay"]) { b.setStyle(id); b.toggleGesture("pucker"); b.perform("pucker"); b.debugAdvance(1); b.pump(); out[id] = { active: b.activeGestures(false), gather: b.fw.lipGather ?? 0, error: b.gl.getError() }; }
  } else {
    settle(part); const before = read(); b.toggleGesture("pucker"); b.debugAdvance(1.1); const during = read(); b.debugAdvance(3);
    out["mood " + part] = { before, during, after: read() };
  }
  b.setStyle("person"); b.debugFreeze = b.debugStill = b.blinkHold = false;
  return JSON.stringify(out);
}

async function tray(sizes) {
  const wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const saved = ["broski-person", "broski-style"].map(k => [k, localStorage.getItem(k)]);
  const frame = document.createElement("iframe");
  document.body.replaceChildren(frame);
  try {
    [frame.width, frame.height] = sizes[0];
    await new Promise(r => { frame.onload = r; frame.src = "/?style=person"; });
    const w = frame.contentWindow, d = w.document;
    for (let i = 0; i < 150 && !w.__personReal?.builds; i++) await wait(60);
    for (const [width, height] of sizes) {
      frame.width = width; frame.height = height; await wait(500);
      if (!d.querySelector("#acttray").offsetHeight) { d.querySelector('[aria-controls="acttray"]').click(); await wait(400); }
      const box = d.querySelector("#acttray"), outer = box.getBoundingClientRect();
      const shown = [...box.querySelectorAll("#quickacts button")].filter(b => b.offsetHeight);
      const rows = Object.values(Object.groupBy(shown, b => Math.round(b.getBoundingClientRect().top))).map(r => r.length);
      box.querySelector('[data-gesture="sleep"]').scrollIntoView({block:"nearest"});
      const sleep = box.querySelector('[data-gesture="sleep"]').getBoundingClientRect();
      out[width + "x" + height] = { rows, open: outer.height > 0, inside: outer.top >= 0 && outer.bottom <= height, scrolls: box.scrollHeight - box.clientHeight,
        sleep: sleep.bottom <= Math.min(outer.bottom, height), narrow: Math.min(...shown.map(b => b.offsetWidth)), clipped: shown.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent) };
    }
    return JSON.stringify(out);
  } finally {
    frame.remove();
    for (const [k, v] of saved) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  }
}

const parts = ["play", "yield", "styles", "delighted", "angry", "scream", "softSmile", "deflated"], a = {};
let t;
const worker = async work => {
  const tab = await bear("open", base + "/?style=person", "--id");
  try { await work(tab); } finally { await bear("close", tab); }
};
const actions = async tab => { for (let part; (part = parts.shift());) Object.assign(a, JSON.parse(await bear("eval", tab, `(${action})(${JSON.stringify(part)})`))); };
const layout = async tab => { t = JSON.parse(await bear("eval", tab, `(${tray})(${JSON.stringify([[320, 568], [375, 667], [390, 844], [844, 390], [1280, 800]])})`)); };
const done = await Promise.allSettled([worker(actions), worker(actions), worker(layout)]);
for (const d of done) if (d.status === "rejected") throw d.reason;
{
  const peak = Math.max(...a.play.map(f => f.gather)), end = a.play.at(-1);
  assert.equal(Object.keys(a).filter(k => k.startsWith("mood ")).length, 5);
  if (process.env.DEBUG) console.log(JSON.stringify(a));
  // Wayne asked for a subtle pucker, so the strength has a ceiling as well as a floor.
  assert.ok(peak > .4 && peak < .5 && a.before.gather === 0 && end.gather < .01 && end.purse < .02, "Timing: " + JSON.stringify([peak, end]));
  assert.ok(a.play.every(f => !f.error && f.jaw < .1), "The lips stay together");
  assert.ok(a.play.every(f => f.blink < .1) && Math.max(...a.play.map(f => f.brow)) > a.before.brow + .12, "Eyes stay open and the brows lift");
  assert.ok(Math.max(...a.play.slice(1).map((f, i) => Math.abs(f.gather - a.play[i].gather))) < .6, "No jump");
  for (const [name, m] of Object.entries(a)) if (name.startsWith("mood ")) {
    assert.ok(m.during.gather > .33 && m.during.jaw < .16 && m.during.smile < .3, name + JSON.stringify(m.during));
    assert.ok(m.after.gather < .01 && m.after.feeling === m.before.feeling && Math.abs(m.after.jaw - m.before.jaw) < .04 && Math.abs(m.after.smile - m.before.smile) < .04, name + " did not come back: " + JSON.stringify(m));
  }
  assert.ok(a.midway.gather > .33 && a.stopped.gather < .02, "Stop: " + JSON.stringify([a.midway, a.stopped]));
  assert.ok(a.speaking.gather < .1, "Speech: " + JSON.stringify(a.speaking));
  assert.ok(a.camera.gather < .01 && a.camera.purse > .5, "Copy face: " + JSON.stringify(a.camera));
  for (const id of ["alloy", "clay"]) assert.deepEqual(a[id], { active: [], gather: 0, error: 0 });
  console.log("Pucker plays, stops, returns to five moods and yields to speech and Copy face");
  console.log(JSON.stringify(t));
  for (const [size, r] of Object.entries(t)) assert.ok(r.open && r.inside && !r.clipped.length && r.sleep && r.rows.join() === "5,5,5,5", size + " " + JSON.stringify(r));
}
