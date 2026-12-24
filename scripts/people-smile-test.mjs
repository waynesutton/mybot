// node scripts/people-smile-test.mjs <port>
// Hold each People smile on the real renderer and read back the pose it makes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { parseVoiceCommands } from "../src/voicecmd.ts";

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 60000 }).trim();

async function poses() {
  for (let i = 0; i < 200 && !window.__personReal?.builds; i++) await new Promise(r => setTimeout(r, 50));
  const b = window.broski, out = {};
  b.debugFreeze = b.debugStill = b.blinkHold = true;
  const read = () => {
    b.pump();
    const [jaw, , , smile] = window.__realExpr, [left, right] = window.__realSide;
    return { jaw, left: smile * left, right: smile * right, error: b.gl.getError() };
  };
  // Some portraits rest with the lips a little apart. Close them, so any gap left is a stuck smile.
  const person = { ...b.getPerson(), lipsApart: 0 };
  for (const smile of [0, 1, 2]) {
    b.setPerson({ ...person, smile });
    for (const mood of ["delighted", "softSmile", "smirk"]) {
      b.setFeeling(mood); b.debugAdvance(3);
      out[mood + smile] = read();
    }
  }
  // A one-time Smile still shows teeth over a mood that keeps the lips together.
  b.setPerson({ ...person, smile: 1 });
  b.setFeeling("softSmile"); b.debugAdvance(3);
  b.perform("smile"); b.debugAdvance(.85);
  out.smileOverSoft = read();
  b.debugAdvance(3);
  out.softAgain = read();
  b.setFeeling(null); b.debugAdvance(3);
  out.rest = read();
  b.setPerson(person);
  return JSON.stringify(out);
}

const tab = bear("open", "http://127.0.0.1:" + Number(process.argv[2] || 5391) + "/?style=person", "--id");
let r;
try { r = JSON.parse(bear("eval", tab, `(${poses})()`)); } finally { bear("close", tab); }
for (const [name, p] of Object.entries(r)) assert.equal(p.error, 0, name);
assert.ok(r.delighted0.jaw < .01 && r.delighted1.jaw > .045 && r.delighted1.jaw < .09 && r.delighted2.jaw > r.delighted1.jaw, "Closed, Natural and Broad");
for (const n of [0, 1, 2]) {
  const soft = r["softSmile" + n], smirk = r["smirk" + n];
  assert.ok(soft.jaw < .01 && soft.left > .5 && soft.right > .5, "Soft smile " + JSON.stringify(soft));
  assert.ok(smirk.jaw < .01 && smirk.left > .6 && smirk.right < .2, "Smirk " + JSON.stringify(smirk));
}
assert.ok(r.smileOverSoft.jaw > .06, "Act > Smile stayed shut " + JSON.stringify(r.smileOverSoft));
assert.ok(r.softAgain.jaw < .01 && r.softAgain.left > .5, "Soft smile did not come back");
assert.ok(r.rest.left < .02 && r.rest.right < .02 && r.rest.jaw < .01, "A smile stuck");
const said = text => parseVoiceCommands(text).cmds[0];
for (const [text, f] of [["smirk", "smirk"], ["give me a smirk", "smirk"], ["soft smile", "softSmile"], ["show me a soft smile", "softSmile"]])
  assert.equal(said(text)?.f, f, text);
assert.equal(said("smile")?.g, "smile");
console.log("Three smile settings, Soft smile, Smirk, release and voice commands passed");
