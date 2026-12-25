// node scripts/people-tongue-test.mjs <port>
// Check the tongue's shape, both actions on the real renderer, and the controls at three widths.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { decodePerson, defaultPerson, encodePerson, portraits, P_KEYS } from "../src/person-params.ts";
import { poseTongue, RINGS, SPOKES, TONGUE_FLOATS, tongueIndices } from "../src/person-tongue.ts";
import { parseVoiceCommands } from "../src/voicecmd.ts";

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 120000 }).trim();
const base = "http://127.0.0.1:" + Number(process.argv[2] || 5391);
const sliders = ["mouthShine", "tongueLength", "tongueWidth", "tongueTip", "tongueColor"];

// Links from before these sliders open with neutral values and keep the rest.
const full = Buffer.from(encodePerson({ ...defaultPerson(), ...portraits.Zuri, tongueLength: 81 }), "base64url");
const old = decodePerson(full.subarray(0, 1 + P_KEYS.indexOf("tongueLength")).toString("base64url"));
for (const key of sliders) assert.equal(old[key], 50);
assert.equal(old.noseWings, portraits.Zuri.noseWings);
assert.equal(decodePerson(full.toString("base64url")).tongueLength, 81);

const said = (text, style) => parseVoiceCommands(text, [], style).cmds[0]?.g;
for (const text of ["stick your tongue out", "Stick out your tongue.", "show me your tongue", "tongue out"]) assert.equal(said(text, "person"), "tongueOut", text);
for (const text of ["wiggle your tongue", "do a playful tongue", "silly tongue"]) assert.equal(said(text, "person"), "tonguePlayful", text);
for (const text of ["what is a mother tongue", "how do I bite my tongue less"]) assert.equal(said(text, "person"), undefined, text);
assert.equal(said("stick your tongue out", "clay"), undefined);

// Every slider extreme keeps a closed, finite shape in front of a plain lip and chin.
const mesh = new Float32Array(RINGS * (SPOKES + 1) * TONGUE_FLOATS);
const front = [[-20, -7], [-23, -5], [-27, -6], [-32, -10], [-40, -6], [-52, -8]];
assert.ok(Math.max(...tongueIndices()) < RINGS * (SPOKES + 1));
const reach = {};
for (const length of [0, 50, 100]) for (const width of [0, 100]) for (const tip of [0, 100])
  for (const out of [0, .1, .25, .5, .75, 1]) for (const side of [-1, 0, 1]) for (const curl of [0, 1]) {
    const note = JSON.stringify({ length, width, tip, out, side, curl });
    const got = poseTongue({ lipY: -20, lipZ: -7, corner: 23, front, opening: [[0, -20], [8, -19], [15, -15], [20, -9], [23, -3]],
      jaw: .56, out, side, curl, up: 0, length, width, tip }, mesh);
    assert.ok(mesh.every(Number.isFinite), "Broken vertex: " + note);
    for (let i = 0; i < mesh.length; i += TONGUE_FLOATS) assert.ok(Math.abs(Math.hypot(mesh[i+3], mesh[i+4], mesh[i+5]) - 1) < .01, "Bad normal: " + note);
    if (out === 0) assert.ok(got.tip[2] < -7, "Rests outside the lips: " + note);
    if (out === 1 && !curl) {
      // The underside presses into the lip as it leaves the mouth. The lip must never show
      // through the top, and the free end must hang clear of the chin.
      // Turned aside, its trailing edge may rest on the lip, which curves away there.
      for (let i = 0; i < mesh.length; i += TONGUE_FLOATS) {
        const y = mesh[i+1], z = mesh[i+2], top = mesh[i+8] > .5, past = mesh[i+9];
        if (Math.abs(mesh[i]) > 5 || !(top ? past > 1 : past > 14)) continue;
        const k = front.findIndex(([h], n) => n && y <= front[n-1][0] && y >= h); if (k < 1) continue;
        const [y0, z0] = front[k-1], [y1, z1] = front[k], skin = z0 + (z1 - z0) * (y0 - y) / (y0 - y1);
        assert.ok(z > skin - (top ? 0 : side ? 3.2 : 1), (top ? "Lip shows through by " : "Cuts into the chin by ") + (skin - z).toFixed(1) + " mm, " + past.toFixed(1) + " past the lip: " + note);
      }
      if (!side) reach[length] = got.reach;
    }
    if (out === 1 && side) assert.ok(got.tip[0] * side > 5, "Does not reach the side: " + note);
  }
assert.ok(reach[0] < reach[50] && reach[50] < reach[100]);
console.log("Shape: 432 poses hold. Length reaches " + [0, 50, 100].map(k => reach[k].toFixed(0)).join(", ") + " mm past the lip");

async function actions() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 200 && !window.__personReal?.builds; i++) await wait(50);
  const b = window.broski, out = {};
  b.debugFreeze = b.debugStill = b.blinkHold = true;
  const read = () => { b.pump(); const w = b.fw; return { out: w.tongueOut ?? 0, side: w.tongueSide ?? 0, jaw: window.__realExpr[0], smile: window.__realExpr[3], feeling: b.feeling, error: b.gl.getError() }; };
  const run = (seconds, step = .1) => { const all = []; for (let t = 0; t < seconds; t += step) { b.debugAdvance(step); all.push({ t: +(t + step).toFixed(2), ...read() }); } return all; };
  b.setFeeling("delighted"); b.debugAdvance(3); out.before = read();
  for (const g of ["tongueOut", "tonguePlayful"]) { b.toggleGesture(g); out[g] = run(5); }
  // A second tap stops early and keeps the mood.
  b.toggleGesture("tongueOut"); b.debugAdvance(1.2); out.midway = read();
  b.toggleGesture("tongueOut"); b.debugAdvance(1.2); out.stopped = read();
  // Speech pulls the tongue in and moves the mouth as usual.
  b.toggleGesture("tongueOut"); b.debugAdvance(1.2); b.voiceLevel = .6; b.debugAdvance(.35); out.speaking = read();
  b.voiceLevel = null; b.debugAdvance(4); out.after = read();
  // Moods that purse or press the lips must not close on it.
  for (const f of ["smitten", "angry", "deflated", "smirk"]) { b.setFeeling(f); b.debugAdvance(2.5); b.toggleGesture("tongueOut"); b.debugAdvance(1.3); out["mood " + f] = read(); b.debugAdvance(4); }
  b.setFeeling(null); b.debugAdvance(2.5);
  for (const g of ["tongueOut", "tonguePlayful"]) { b.toggleGesture(g); b.debugAdvance(1.3); out["neutral " + g] = read(); b.debugAdvance(4); }
  for (const id of ["alloy", "clay"]) { b.setStyle(id); b.toggleGesture("tongueOut"); b.perform("tonguePlayful"); b.debugAdvance(1.2); b.pump(); out[id] = { active: b.activeGestures(false), out: b.fw.tongueOut ?? 0, error: b.gl.getError() }; }
  b.setStyle("person"); b.debugFreeze = b.debugStill = b.blinkHold = false;
  return JSON.stringify(out);
}

async function controls(width, keys) {
  const frame = document.createElement("iframe");
  frame.width = width; frame.height = 844;
  document.body.replaceChildren(frame);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const saved = ["broski-person", "broski-style"].map(k => [k, localStorage.getItem(k)]);
  try {
    await new Promise(r => { frame.onload = r; frame.src = "/?style=person"; });
    const w = frame.contentWindow, d = w.document;
    for (let i = 0; i < 150 && !w.__personReal?.builds; i++) await wait(60);
    const ui = w.broskiPerson, rows = {}, acts = {};
    ui.open(); ui.tab("mouth"); await wait(400);
    for (const key of keys) {
      const row = d.querySelector('[data-key="' + key + '"]'), input = row.querySelector("input");
      row.scrollIntoView({ block: "center" });
      w.broski.tongueUntil = -1;
      input.value = 83; input.dispatchEvent(new w.Event("input"));
      const shown = w.broski.tongueUntil > 0;
      input.dispatchEvent(new w.Event("change"));
      const r = input.getBoundingClientRect(), lab = row.querySelector(".pc-lab");
      rows[key] = { inside: r.left >= 0 && r.right <= width && r.width > 80, label: lab.scrollWidth <= lab.clientWidth + 1, value: ui.get()[key], shown };
    }
    ui.close(); await wait(300);
    const opener = d.querySelector('[aria-controls="acttray"]'); if (opener) opener.click(); await wait(400);
    const buttons = [...d.querySelectorAll('#acttray .people-act')];
    for (const b of buttons) {
      b.scrollIntoView({ block: "nearest" }); await wait(60);
      const r = b.getBoundingClientRect(); b.click();
      const on = w.broski.activeGestures(false).includes(b.dataset.gesture); b.click();
      acts[b.dataset.gesture] = { inside: r.left >= 0 && r.right <= width, tall: b.offsetHeight, fits: b.scrollWidth <= b.clientWidth + 1, on, off: !w.broski.activeGestures(false).includes(b.dataset.gesture) };
    }
    w.broski.setStyle("clay"); await wait(300);
    const hidden = [...d.querySelectorAll(".people-act")].every(b => b.hidden && !b.offsetHeight);
    w.broski.setStyle("person"); await wait(300);
    const back = [...d.querySelectorAll(".people-act")].every(b => !b.hidden);
    return JSON.stringify({ rows, acts, opener: !!opener, hidden, back, wide: d.documentElement.scrollWidth <= width, error: w.broski.gl.getError() });
  } finally {
    frame.remove();
    for (const [k, v] of saved) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  }
}

const tab = bear("open", base + "/?style=person", "--id");
try {
  const a = JSON.parse(bear("eval", tab, `(${actions})()`));
  if (process.env.DEBUG) console.log(JSON.stringify(a));
  const peak = (list, key) => Math.max(...list.map(f => Math.abs(f[key])));
  assert.equal(a.before.out, 0);
  for (const [g, most] of [["tongueOut", .97], ["tonguePlayful", .8]]) {
    const f = a[g], end = f.at(-1);
    assert.ok(peak(f, "out") >= most, g + " reaches " + peak(f, "out"));
    assert.ok(f.every(x => x.out < .15 || x.jaw > .1), g + " pushes through closed lips");
    assert.ok(end.out < .01 && Math.abs(end.jaw - a.before.jaw) < .03, g + " does not close: " + JSON.stringify(end));
    assert.ok(f.every(x => x.feeling === "delighted" && !x.error), g + " changed the mood or failed");
    const moved = f.slice(1).map((x, i) => Math.abs(x.out - f[i].out));
    assert.ok(Math.max(...moved) < .6, g + " jumps");
  }
  assert.ok(peak(a.tongueOut, "side") < .02 && Math.max(...a.tonguePlayful.map(f => f.side)) > .5 && Math.min(...a.tonguePlayful.map(f => f.side)) < -.5, "Only the playful one wags both ways");
  assert.ok(a["neutral tonguePlayful"].smile > a["neutral tongueOut"].smile + .2, "The playful one grins");
  assert.ok(a.midway.out > .9 && a.stopped.out < .02 && a.stopped.feeling === "delighted", "Stop: " + JSON.stringify([a.midway, a.stopped]));
  assert.ok(a.speaking.out < .1 && a.after.out < .01, "Speech: " + JSON.stringify([a.speaking, a.after]));
  for (const [name, f] of Object.entries(a)) if (name.startsWith("mood ")) assert.ok(f.out > .9 && f.jaw > .2, name + " " + JSON.stringify(f));
  for (const id of ["alloy", "clay"]) assert.deepEqual(a[id], { active: [], out: 0, error: 0 });
  console.log("Both actions play, close, stop early and keep the mood. Speech pulls the tongue in");
  for (const width of [320, 390, 1280]) {
    const c = JSON.parse(bear("eval", tab, `(${controls})(${width},${JSON.stringify(sliders)})`)), note = width + " " + JSON.stringify(c);
    for (const r of Object.values(c.rows)) assert.ok(r.inside && r.label && r.shown && r.value === 83, note);
    assert.deepEqual(Object.keys(c.acts), ["tongueOut", "tonguePlayful", "pucker", "biteLip", "pout", "puffCheeks"], note);
    for (const r of Object.values(c.acts)) assert.ok(r.inside && r.fits && r.on && r.off && r.tall >= 36, note);
    assert.ok(c.hidden && c.back && c.wide && !c.error, note);
  }
  console.log("Five sliders and six buttons passed at 320, 390 and 1280 px");
} finally { bear("close", tab); }
