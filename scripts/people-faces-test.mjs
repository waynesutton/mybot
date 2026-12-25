// node scripts/people-faces-test.mjs <port|url>
// Check Amazed, Indignant, Puff cheeks and the People wink on the real renderer, plus voice commands and both trays.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { parseVoiceCommands } from "../src/voicecmd.ts";

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 120000 })).stdout.trim();
const at = process.argv[2] || "5391", base = /^\d+$/.test(at) ? "http://127.0.0.1:" + at : at;

const said = (text, style) => parseVoiceCommands(text, [], style).cmds[0];
for (const text of ["puff your cheeks", "Puff out your cheeks.", "blow up your cheeks", "make a pufferfish face"]) assert.equal(said(text, "person")?.g, "puffCheeks", text);
for (const text of ["what is a puffer fish", "my cheeks hurt"]) assert.equal(said(text, "person"), undefined, text);
assert.notEqual(said("puff your cheeks", "clay")?.g, "puffCheeks");
for (const [text, f] of [["look amazed", "amazed"], ["be indignant", "indignant"], ["look offended", "indignant"], ["look surprised", "startled"]]) {
  const cmds = parseVoiceCommands(text, [], "person").cmds;
  assert.ok(cmds.some(c => c.f === f || f === "startled" && c.g === "surprised"), text + JSON.stringify(cmds));
}

// BrowserBear stops one command at 20 seconds, so each part runs on its own.
async function action(part) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 200 && !window.__personReal?.builds; i++) await wait(50);
  const b = window.broski, out = {};
  b.debugFreeze = b.debugStill = b.blinkHold = true;
  const read = () => { b.pump(); const w = b.fw; return { ...Object.fromEntries(["lipTuck", "lowerLipBite", "mouthFrownLeft", "mouthPoutLower", "puffLeft", "puffRight", "eyeBlinkLeft", "eyeBlinkRight", "browRaise", "browInnerUp", "browDownLeft", "browDownRight", "cheekSquintLeft", "cheekSquintRight", "eyeWideLeft", "mouthPucker", "mouthFunnel"].map(k => [k, w[k] ?? 0])), jaw: window.__realExpr[0], smile: window.__realExpr[3], feeling: b.feeling, active: b.activeGestures(false), error: b.gl.getError() }; };
  const run = seconds => { const all = []; for (let t = 0; t < seconds; t += .1) { b.debugAdvance(.1); all.push(read()); } return all; };
  const settle = f => { b.setFeeling(f); b.debugAdvance(2.5); };
  settle(null);
  if (part === "moods") {
    out.rest = read();
    for (const f of ["amazed", "indignant"]) {
      settle(f); out[f] = read();
      b.voiceLevel = 0; b.debugAdvance(1); out[f + "Pause"] = read(); b.voiceLevel = null;
      settle(null); out[f + "After"] = read();
    }
  } else if (part === "lipActs") {
    for (const id of ["biteLip", "pout"]) {
      settle("delighted");
      const button = document.querySelector('#quickacts [data-gesture="' + id + '"]');
      button.click(); b.debugAdvance(1.1); out[id] = read();
      button.click(); b.debugAdvance(1); out[id+"Stop"] = read();
      button.click(); b.debugAdvance(1); b.voiceLevel=.65; b.debugAdvance(.35);
      out[id+"Speech"] = read(); b.voiceLevel=null; b.debugAdvance(3);
      button.click(); b.debugAdvance(4); out[id+"End"] = read();
    }
  } else if (part === "puff") {
    out.before = read(); b.toggleGesture("puffCheeks"); out.play = run(3.8);
    b.toggleGesture("puffCheeks"); b.debugAdvance(1); out.midway = read(); b.toggleGesture("puffCheeks"); b.debugAdvance(1); out.stopped = read();
  } else if (part === "yield") {
    b.toggleGesture("puffCheeks"); b.debugAdvance(1); b.voiceLevel = .6; b.debugAdvance(.35); out.speaking = read(); b.voiceLevel = null; b.debugAdvance(2.5);
    b.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 }); b.setRawFace({ jawOpen: 0 }); b.debugAdvance(1.5);
    b.toggleGesture("puffCheeks"); b.debugAdvance(1); out.camera = read(); b.setTracking(null); b.setRawFace(null); b.debugAdvance(3);
    settle("scream"); const before = read(); b.toggleGesture("puffCheeks"); b.debugAdvance(1.2); const during = read(); b.debugAdvance(3.5);
    out.scream = { before, during, after: read() };
  } else if (part === "wink") {
    out.before = read();
    for (const id of ["winkRight", "winkLeft"]) { b.perform(id); b.debugAdvance(.62); out[id] = read(); b.debugAdvance(2.5); out[id + "After"] = read(); }
  } else {
    b.clearPreview();
    for (const id of ["alloy", "clay"]) {
      b.setStyle(id); b.toggleGesture("puffCheeks"); b.perform("puffCheeks"); b.debugAdvance(1); b.pump();
      const puff = b.fw.puffLeft ?? 0, active = b.activeGestures(false);
      // The short wink stays as it was away from People.
      b.perform("winkRight"); b.debugAdvance(.9); b.pump();
      out[id] = { active, puff, wink: b.activeGestures(false), error: b.gl.getError() };
    }
  }
  b.setFeeling(null); b.setStyle("person"); b.debugFreeze = b.debugStill = b.blinkHold = false;
  return JSON.stringify(out);
}

async function trays(sizes) {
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
      frame.width = width; frame.height = height; await wait(400);
      for (const [id, group] of [["tray", "#wheelstrip"], ["acttray", "#quickacts"]]) {
        const box = d.getElementById(id);
        for (let i = 0; i < 8 && !box.offsetHeight; i++) { d.getElementById(id === "tray" ? "wheelbtn" : "actbtn").click(); await wait(350); }
        const outer = box.getBoundingClientRect(), shown = [...box.querySelectorAll(group + " button")].filter(b => b.offsetHeight);
        (id === "tray" ? shown.at(-1) : box.querySelector('[data-gesture="sleep"]')).scrollIntoView({block:"nearest"});
        const last = (id === "acttray" ? box.querySelector('[data-gesture="sleep"]') : shown.at(-1)).getBoundingClientRect();
        out[width + "x" + height + " " + id] = { count: shown.length, rows: Object.values(Object.groupBy(shown, b => Math.round(b.getBoundingClientRect().top))).map(r => r.length).join(),
          inside: outer.height > 0 && outer.top >= 0 && outer.bottom <= height, last: last.bottom <= Math.min(outer.bottom, height), clipped: shown.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent) };
      }
    }
    return JSON.stringify(out);
  } finally {
    frame.remove();
    for (const [k, v] of saved) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  }
}

const worker = async (fn, arg) => {
  const tab = await bear("open", base + "/?style=person", "--id");
  try { return JSON.parse(await bear("eval", tab, `(${fn})(${JSON.stringify(arg)})`)); } finally { await bear("close", tab); }
};
// Three tabs at a time, so the browser is not starved.
const jobs = [["lipActs", action, "lipActs"], ["moods", action, "moods"], ["puff", action, "puff"], ["yield", action, "yield"], ["wink", action, "wink"], ["styles", action, "styles"],
  ["small", trays, [[320, 568], [375, 667], [390, 844]]], ["large", trays, [[844, 390], [1280, 800]]]], a = {};
const done = await Promise.allSettled([0, 1, 2].map(async () => { for (let j; (j = jobs.shift());) a[j[0]] = await worker(j[1], j[2]); }));
for (const d of done) if (d.status === "rejected") throw d.reason;
if (process.env.DEBUG) console.log(JSON.stringify(a));

const { moods: m, puff, yield: y, wink, styles } = a, note = JSON.stringify;
assert.ok(m.amazed.jaw > .3 && m.amazed.smile > .4 && m.amazed.eyeWideLeft > .5 && m.amazed.browInnerUp > .4 && m.amazed.browDownLeft < .01, "Amazed " + note(m.amazed));
assert.ok(m.indignant.browDownLeft > .8 && m.indignant.mouthFunnel > .5 && m.indignant.jaw > .15 && m.indignant.smile < .05 && m.indignant.eyeWideLeft > .3, "Indignant " + note(m.indignant));
for (const f of ["amazed", "indignant"]) {
  assert.ok(m[f].feeling === f && m[f + "Pause"].jaw < .1, f + " keeps the mouth closed between words " + note(m[f + "Pause"]));
  assert.ok(Math.abs(m[f + "After"].jaw - m.rest.jaw) < .01 && m[f + "After"].browDownLeft < .02 && m[f + "After"].smile < .02, f + " stuck " + note(m[f + "After"]));
}
const acts = a.lipActs;
assert.ok(acts.biteLip.lipTuck > .94 && acts.biteLip.lowerLipBite > .94 && acts.biteLip.jaw < .02, note(acts.biteLip));
assert.ok(acts.pout.mouthPoutLower > .94 && acts.pout.mouthFrownLeft > .7 && acts.pout.browInnerUp > .8 && acts.pout.lipTuck < .01, note(acts.pout));
for (const [id, f] of Object.entries(acts)) {
  assert.ok(!f.error && f.feeling==="delighted", note(f));
  if (/Stop|Speech|End/.test(id)) assert.ok(f.lipTuck < .02 && f.mouthPoutLower < .02, id + note(f));
  if (/Stop|End/.test(id)) assert.ok(!f.active.length && f.smile > .4, id + note(f));
}
console.log("Bite lip and Pout play, stop, release, restore the mood and yield to speech");
const peak = Math.max(...puff.play.map(f => f.puffLeft)), end = puff.play.at(-1);
assert.ok(peak > .8 && !puff.before.puffLeft && end.puffLeft < .01 && end.mouthPucker < .02, "Puff timing " + note([peak, end]));
assert.ok(puff.play.every(f => !f.error && f.jaw < .08 && f.eyeBlinkLeft < .1), "Lips stay shut and eyes open");
assert.ok(puff.play.some(f => f.puffLeft - f.puffRight > .1) && puff.play.some(f => f.puffRight - f.puffLeft > .1), "The air moves");
assert.ok(puff.midway.puffLeft > .7 && puff.stopped.puffLeft < .02, "Stop " + note(puff.stopped));
assert.ok(y.speaking.puffLeft < .12 && y.camera.puffLeft < .02, "Speech and Copy face win " + note([y.speaking, y.camera]));
assert.ok(y.scream.during.puffLeft > .7 && y.scream.during.jaw < .12 && y.scream.after.puffLeft < .01 && Math.abs(y.scream.after.jaw - y.scream.before.jaw) < .04, "Scream comes back " + note(y.scream));
for (const [id, near, far] of [["winkRight", "Right", "Left"], ["winkLeft", "Left", "Right"]]) {
  const p = wink[id], after = wink[id + "After"];
  assert.ok(p["eyeBlink" + near] > .9 && p["eyeBlink" + far] < .1 && p.smile > .6 && p.jaw > .03 && p["browDown" + near] > .35 && p["browDown" + far] < .05, id + note(p));
  assert.ok(after["eyeBlink" + near] < .1 && after.smile < .02 && after["browDown" + near] < .02 && !after.active.length, id + " stuck " + note(after));
}
for (const id of ["alloy", "clay"]) assert.deepEqual(styles[id], { active: [], puff: 0, wink: [], error: 0 }, id);
console.log("Amazed, Indignant, Puff cheeks and Wink play, stop, release and yield to speech and Copy face");
const t = { ...a.small, ...a.large };
for (const [size, r] of Object.entries(t)) console.log(size, note(r));
for (const [size, r] of Object.entries(t)) assert.ok(r.inside && r.last && !r.clipped.length && (size.endsWith("acttray") ? r.count === 20 && r.rows === "5,5,5,5" : r.count === 33), size + " " + note(r));
