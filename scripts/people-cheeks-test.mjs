// node scripts/people-cheeks-test.mjs <port|url>
// Puff cheeks on the real renderer: hair stays in front of the cheek, and the
// other mouth actions, breathing, speech and Copy face hand over cleanly.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { defaultPerson, portraits, HAIR_KEYS, CUSTOM_HAIR } from "../src/person-params.ts";

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 60000 })).stdout.trim();
const at = process.argv[2] || "5391", base = /^\d+$/.test(at) ? "http://127.0.0.1:" + at : at;

async function start() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 200 && !window.__personReal?.builds; i++) await wait(50);
  const s = window.broski;
  cancelAnimationFrame(s.raf);
  s.debugFreeze = s.debugStill = s.blinkHold = true; s.debugScale = .5;
  s.setSideInset(0, true); s.setHeadRegion(null); s.focus("face"); s.camT.c = [...s.camT.t];
  s.setFeeling(null); s.setCamera(0, 0, 3); s.debugAdvance(2);
  window.puffRead = () => { s.pump(); return Object.fromEntries(["puffLeft", "puffRight", "lipTuck", "lowerLipBite", "mouthPoutLower", "tongueOut", "mouthPucker", "jawOpen"].map(k => [k, s.fw[k] ?? 0])); };
  return true;
}

async function hair(look, yaw) {
  const s = window.broski, n = s.personStats().builds;
  s.setPerson(look); s.pump();
  for (let i = 0; i < 80 && s.personStats().builds === n; i++) await new Promise(r => setTimeout(r, 25));
  // Fill the cheeks by themselves, so the head pose, brows and gaze match.
  const steps = [s.sp.puffL.step, s.sp.puffR.step];
  const shoot = async air => {
    s.sp.puffL.step = s.sp.puffR.step = () => air;
    s.debugAdvance(1); s.setCamera(yaw, 0, 3); s.fr = { s: 1, y: 0 }; s.pump();
    const pending = s.capture(); s.pump();
    // The renderer reuses this buffer.
    return { px: (await pending).px.slice() };
  };
  const rest = await shoot(0), full = await shoot(.95);
  [s.sp.puffL.step, s.sp.puffR.step] = steps;
  let hairAt = 0, after = 0, moved = 0, swept = 0;
  // The dye is pure green, which skin, lips and the page never are.
  const green = (d, i) => d[i + 1] > d[i] * 1.25 && d[i + 1] > d[i + 2] * 1.25;
  for (let i = 0; i < rest.px.length; i += 4) {
    const a = green(rest.px, i), b = green(full.px, i);
    if (a) hairAt++;
    if (b) after++;
    const changed = Math.abs(rest.px[i + 1] - full.px[i + 1]) > 12;
    if (changed) moved++;
    // Hair in both pictures only changes when the strands themselves move.
    if (a && b && changed) swept++;
  }
  s.debugAdvance(1);
  return JSON.stringify({ hairAt, kept: +(after / hairAt).toFixed(4), swept: +(swept / hairAt).toFixed(4), moved, error: s.gl.getError() || window.__personReal.error });
}

function mixes() {
  const s = window.broski, out = {}, read = window.puffRead;
  const clear = () => { s.clearPreview(); s.setBreath(null); s.debugAdvance(3); };
  for (const id of ["biteLip", "pout", "pucker", "tongueOut", "tonguePlayful"]) {
    // Switch both ways halfway through, and look at every frame of the change.
    for (const [first, second] of [[id, "puffCheeks"], ["puffCheeks", id]]) {
      clear(); s.toggleGesture(first); s.debugAdvance(1); s.toggleGesture(second);
      let clash = 0;
      for (let t = 0; t < 1.1; t += .05) { s.debugAdvance(.05); const f = read(), air = Math.max(f.puffLeft, f.puffRight); clash = Math.max(clash, Math.min(air, Math.max(f.lipTuck, f.mouthPoutLower)), f.jawOpen > .12 ? air : 0); }
      out[first + ">" + second] = { clash, end: read() };
      s.debugAdvance(4); out[first + ">" + second].after = read();
    }
  }
  for (const level of ["light", "mid", "heavy"]) { clear(); s.setBreath(level); s.debugAdvance(2); s.toggleGesture("puffCheeks"); s.debugAdvance(1); out[level] = { end: read(), breath: s.breath }; }
  clear(); s.toggleGesture("puffCheeks"); s.debugAdvance(1); s.voiceLevel = .6; s.debugAdvance(.4); out.speech = read(); s.voiceLevel = null; clear();
  s.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 });
  s.setRawFace({ jawOpen: 0, cheekPuff: 1 }); s.debugAdvance(1.5); out.camera = read();
  s.setRawFace({ jawOpen: 0, lowerLipBite: 1 }); s.debugAdvance(1.5); out.cameraBite = read();
  s.setTracking(null); s.setRawFace(null); clear(); out.rest = read();
  return JSON.stringify(out);
}

const tabs = await Promise.all([0, 1, 2].map(() => bear("open", base + "/?style=person", "--id")));
const note = JSON.stringify, ask = async (tab, fn, ...args) => JSON.parse(await bear("eval", tab, `(${fn})(${args.map(a => note(a)).join()})`));
try {
  await Promise.all(tabs.map(t => bear("eval", t, `(${start})()`)));
  // Mina's face in every cut that hangs beside the cheek.
  const cuts = ["bob", "long", "waves", "fringe", "blunt", "sleek", "silk", "shag", "cascade", "tucked", "curtains", "curly", "blowout", "twistout", "boxbraids", "locs"];
  const jobs = cuts.flatMap(cut => [0, .55].map(yaw => [cut, yaw])), results = [];
  const dye = { hairColor: CUSTOM_HAIR, hairRed: 0, hairGreen: 235, hairBlue: 0, highlight: 0, hairRoots: 0, beard: 0, stubble: 0, hat: 0 };
  await Promise.all(tabs.slice(0, 2).map(async tab => {
    for (let j; (j = jobs.shift());) {
      const look = { ...defaultPerson(), ...portraits.Mina, ...dye, hair: HAIR_KEYS.indexOf(j[0]) };
      results.push([...j, await ask(tab, hair, look, j[1])]);
    }
  }).concat((async () => { globalThis.mixed = await ask(tabs[2], mixes); })()));
  const mixed = globalThis.mixed;
  if (process.env.DEBUG) { for (const r of results) console.log(note(r)); console.log(note(mixed, null, 1)); }
  for (const [cut, yaw, r] of results) {
    assert.ok(!r.error && r.hairAt > 2000 && r.moved > 300, cut + note(r));
    assert.ok(r.kept > .95, cut + " at " + yaw + " loses hair behind the cheek " + note(r));
    // These three sit behind the ears or above the cheek.
    if (!["curly", "curtains", "tucked"].includes(cut)) assert.ok(r.swept > .012, cut + " at " + yaw + " stays put while the cheek fills " + note(r));
  }
  console.log(results.length + " views of " + cuts.length + " cuts move with full cheeks");
  for (const [k, v] of Object.entries(mixed)) if (k.includes(">")) {
    assert.ok(v.clash < .5, k + " clash " + v.clash);
    const [, second] = k.split(">");
    if (second === "puffCheeks") assert.ok(v.end.puffLeft > .7 && v.end.lipTuck < .05 && v.end.tongueOut < .05 && v.end.jawOpen < .08, k + note(v.end));
    else assert.ok(v.end.puffLeft < .05, k + note(v.end));
    if (second === "biteLip") assert.ok(v.end.lipTuck > .9, k + note(v.end));
    if (second === "pout") assert.ok(v.end.mouthPoutLower > .9, k + note(v.end));
    assert.ok(v.after.puffLeft < .02 && v.after.lipTuck < .02 && v.after.mouthPoutLower < .02 && v.after.tongueOut < .02, k + " stuck " + note(v.after));
  }
  for (const l of ["light", "mid", "heavy"]) assert.ok(mixed[l].end.puffLeft > .7 && mixed[l].end.jawOpen < .08, l + note(mixed[l]));
  assert.ok(mixed.speech.puffLeft < .12, note(mixed.speech));
  assert.ok(mixed.camera.puffLeft > .8 && mixed.cameraBite.puffLeft < .02 && mixed.cameraBite.lipTuck > .8, note([mixed.camera, mixed.cameraBite]));
  assert.ok(mixed.rest.puffLeft < .01 && mixed.rest.lipTuck < .01, note(mixed.rest));
  console.log("Bite lip, Pout, Pucker and both tongue actions switch with Puff cheeks. Breathing, speech and Copy face passed");
} finally { await Promise.all(tabs.map(t => bear("close", t))); }
