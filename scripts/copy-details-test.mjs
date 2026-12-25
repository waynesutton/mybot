// node scripts/copy-details-test.mjs
import assert from "node:assert/strict";
import { build } from "esbuild";
import { MOODS, moodChoices, choices } from "../shared/moves.ts";
import { parseVoiceCommands } from "../src/voicecmd.ts";
import { tonguePatch, incisorPatch } from "../src/tongue-cue.ts";

const bundle = await build({ entryPoints: ["src/mimic.ts"], bundle: true, format: "esm", write: false });
const { Mimic, ZERO_SAMPLE } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

const names = "Confused Sleepy Excited Bored Laughing Proud Relieved Worried Disgusted Unimpressed".split(" ");
assert.deepEqual(MOODS.slice(23).map(m => m.label), names);
for (const name of names) {
  const id = name.toLowerCase();
  assert.equal(parseVoiceCommands("look " + name, [], "person").cmds[0]?.f, id);
  assert.ok(!moodChoices(true).some(m => m.id === id));
}
assert.equal(parseVoiceCommands("go to sleep", [], "person").cmds[0]?.k, "sleep");

for (const [id, commands] of Object.entries({
  biteLip: ["Bite lip", "bite your lower lip", "bite your bottom lip", "lip bite"],
  pout: ["Pout", "make a sad pout", "pout your lips"],
})) {
  for (const command of commands) {
    assert.equal(parseVoiceCommands(command, [], "person").cmds[0]?.g, id, command);
    assert.notEqual(parseVoiceCommands(command, [], "clay").cmds[0]?.g, id);
  }
  assert.ok(!choices("person", true).some(m => m.id === id));
}
const strip = new Uint8ClampedArray(32*16*4);
for (let i=0;i<strip.length;i+=4) strip.set([164,91,82,255],i);
assert.equal(incisorPatch(strip),0);
for (let x=9;x<20;x++) strip.set([177,167,144,255],(32*7+x)*4);
assert.equal(incisorPatch(strip),1);
for (let x=9;x<20;x++) strip.set([215,120,122,255],(32*7+x)*4);
assert.equal(incisorPatch(strip),0);

function patch(length, width, skin) {
  const a = new Uint8ClampedArray(32 * 16 * 4);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
    const inside = y < length && Math.abs(x - 15.5) < width / 2;
    a.set([...(inside ? [185, 83, 106] : skin), 255], 4 * (32*y+x));
  }
  return tonguePatch(a);
}
for (const skin of [[75,49,39], [170,118,83], [236,192,156]]) {
  assert.equal(patch(15, 10, skin), 1);
  assert.equal(patch(6, 10, skin), 0);
  assert.equal(patch(14, 4, skin), 0);
  assert.equal(patch(14, 32, skin), 0);
}

function landmarks({ x = 0, y = 0, flare = 0, puff = 0 } = {}) {
  const p = [];
  for (const [i, dx, dy] of [[1,x,.5+y],[168,0,.1],[98,-.24-flare,.56],[327,.24+flare,.56],
    [132,-.94-puff,.92],[361,.94+puff,.92],[234,-1.1,.48],[454,1.1,.48]]) p[i] = {x:dx,y:dy,z:0};
  return p;
}

for (const fps of [15,30,60]) for (const directFit of [true,false]) {
  let t = 0;
  const m = new Mimic();
  m.directFit = directFit;
  const hold = (motion, scores = {}, sample = {}, seconds = .8) => {
    let o;
    for (let i=0; i<seconds*fps; i++) o = m.step({...ZERO_SAMPLE,aligned:landmarks(motion),...sample},t+=1000/fps,{cheekPuff:0,...scores});
    return o.face;
  };
  m.startCalibration();
  hold({}, {}, {}, 2);
  const lifted = hold({x:.05,y:-.06,flare:.04});
  assert.ok(lifted.noseLeft > .8 && lifted.noseUp > .8 && lifted.noseFlare > .8);
  const lowered = hold({x:-.05,y:.06});
  assert.ok(lowered.noseRight > .8 && lowered.noseDown > .8);
  const turn = hold({x:.05,y:.06,puff:.1}, {}, {yaw:.56});
  assert.ok(!turn.noseRight && !turn.noseDown && !turn.cheekPuff);
  assert.ok(hold({puff:.1}).cheekPuff > .8);
  assert.equal(hold({puff:.1}, {}, {lip:.24}).cheekPuff, 0);
  assert.ok(hold({}, {mouthRollLower:.5, mouthRollUpper:.6}).lowerLipBite < .02);
  const edge = {incisors:.8, mouthRollLower:.027};
  hold({});
  assert.equal(hold({}, edge, {lip:.043}, .12).lowerLipBite, 0, "Brief tooth flash");
  assert.ok(hold({}, edge, {lip:.043}).lowerLipBite > .8, "Held tooth edge");
  assert.equal(hold({}).lowerLipBite,0, "Bite released");
  assert.ok(hold({}, {mouthRollLower:.105, mouthShrugLower:.38}, {lip:.02}).lowerLipBite > .7, "Weak lower roll with lifted lip");
  assert.equal(hold({}, edge, {lip:.33}).lowerLipBite, 0);
  assert.equal(hold({}, {...edge,mouthSmileLeft:.7,mouthSmileRight:.7}, {lip:.08}).lowerLipBite, 0);
  assert.equal(hold({}, {...edge,mouthPucker:.8}, {lip:.05}).lowerLipBite, 0);
  assert.equal(hold({}, {incisors:1}).lowerLipBite, 0);
  assert.equal(hold({}, {tongueOut:1}).tongueOut, 0);
  assert.equal(hold({}, {}, {lip:.24}).tongueOut, 0);
  assert.equal(hold({}, {tongueOut:1}, {lip:.24}, .06).tongueOut, 0);
  assert.ok(hold({}, {tongueOut:1}, {lip:.24}).tongueOut > .8);
  const rest = hold({});
  assert.ok(!rest.tongueOut && !rest.noseLeft && !rest.noseUp && !rest.cheekPuff);
  const absent = hold({}, {}, {aligned:undefined});
  assert.ok(!absent.noseLeft && !absent.cheekPuff);
}
console.log("Ten mood commands, Bite lip, Pout, mouth patch checks and calibrated face signals passed at 15, 30 and 60 fps in both modes");
