// node scripts/copy-details-test.mjs
import assert from "node:assert/strict";
import { build } from "esbuild";
import { MOODS, moodChoices, choices, movesFor } from "../shared/moves.ts";
import { parseVoiceCommands } from "../src/voicecmd.ts";
import { tonguePatch, incisorPatch } from "../src/tongue-cue.ts";

const bundle = await build({ entryPoints: ["src/mimic.ts"], bundle: true, format: "esm", write: false });
const { Mimic, ZERO_SAMPLE } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

// Camera signals reproduce parts of an Act. Scripted actions still need
// a deliberate request, even when their individual movements are visible.
const mirrored = ["smile", "winkRight", "winkLeft", "blink", "squint", "tongueOut", "pucker", "biteLip", "pout", "puffCheeks"];
const pose = ["nod", "tilt", "shake", "lookAround", "doubleBlink", "angry", "surprised"];
const manual = ["think", "listen", "leanIn", "tonguePlayful", "sleep", "headBob", "sway", "bounce", "breathLight", "breathMid", "breathHeavy"];
assert.deepEqual(movesFor("person").map(m => m.id).sort(), [...mirrored, ...pose, ...manual].sort(),
  "Classify each People action and add a replay for new camera signals");

const names = "Confused Sleepy Excited Bored Laughing Proud Relieved Worried Disgusted Unimpressed".split(" ");
assert.deepEqual(MOODS.slice(23, 23 + names.length).map(m => m.label), names);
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

// Tooth colour mixed with the lower lip in a small camera frame.
for (let i=0;i<strip.length;i+=4) strip.set([145,99,90,255],i);
for (let x=8;x<11;x++) strip.set([217,167,155,255],(32*8+x)*4);
assert.equal(incisorPatch(strip),.25);

function patch(length, width, skin, offset = 0, glare = -1) {
  const a = new Uint8ClampedArray(32 * 16 * 4);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
    const inside = y !== glare && y < length && Math.abs(x - 15.5 - offset) < width / 2;
    a.set([...(inside ? [185, 83, 106] : skin), 255], 4 * (32*y+x));
  }
  return tonguePatch(a);
}
for (const skin of [[75,49,39], [170,118,83], [236,192,156]]) {
  assert.equal(patch(15, 10, skin), 1);
  for (const offset of [-6, 6]) assert.equal(patch(14, 8, skin, offset, 7), 1);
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
  assert.ok(hold({}, {}, {lip:.043}, .9/fps).lowerLipBite > .8, "One blurred frame");
  assert.equal(hold({}).lowerLipBite,0, "Bite released");
  const subtle = {mouthRollLower:.029, mouthShrugLower:.075};
  assert.ok(hold({}, subtle, {lip:.004}).lowerLipBite > .85, "Small sealed bite");
  assert.equal(hold({}, {...subtle, mouthRollUpper:.03}).lowerLipBite,0,"Both lips pressed");
  assert.equal(hold({}, {...subtle, mouthFrownLeft:.45}).lowerLipBite,0,"Sad pout");
  assert.equal(hold({}, subtle, {yaw:.32}).lowerLipBite,0,"Turned away");
  hold({});
  assert.ok(hold({}, {incisors:.25}, {lip:.038}).lowerLipBite > .8, "Faint tooth edge");
  assert.equal(hold({}, {incisors:.25}, {lip:.038,jaw:.28}).lowerLipBite,0,"Open vowel");
  hold({});
  assert.ok(hold({}, {mouthRollLower:.105, mouthShrugLower:.38}, {lip:.02}).lowerLipBite > .7, "Weak lower roll with lifted lip");
  assert.equal(hold({}, edge, {lip:.33}).lowerLipBite, 0);
  assert.equal(hold({}, {...edge,mouthSmileLeft:.7,mouthSmileRight:.7}, {lip:.08}).lowerLipBite, 0);
  assert.equal(hold({}, {...edge,mouthPucker:.8}, {lip:.05}).lowerLipBite, 0);
  assert.equal(hold({}, {incisors:1}).lowerLipBite, 0);
  assert.equal(hold({}, {tongueOut:1}).tongueOut, 0);
  assert.equal(hold({}, {}, {lip:.24}).tongueOut, 0);
  assert.equal(hold({}, {tongueOut:1}, {lip:.24}, .06).tongueOut, 0);
  assert.ok(hold({}, {tongueOut:1}, {lip:.24}).tongueOut > .8);
  assert.ok(hold({}, {tongueOut:.8}, {lip:.05, yaw:.21}).tongueOut > .8);
  assert.ok(hold({}, {}, {lip:.05}, .9/fps).tongueOut > .65, "One missed color frame");
  assert.equal(hold({}, {tongueOut:1}, {lip:.05, yaw:.62}).tongueOut, 0);
  assert.equal(hold({}, {}, {lip:.05}).tongueOut, 0);
  assert.equal(hold({}, {mouthFunnel:.9, tongueOut:.8}, {lip:.24}).tongueOut, 0, "Rounded vowel");
  const rest = hold({});
  assert.ok(!rest.tongueOut && !rest.noseLeft && !rest.noseUp && !rest.cheekPuff);
  const absent = hold({}, {}, {aligned:undefined});
  assert.ok(!absent.noseLeft && !absent.cheekPuff);
}
console.log("Ten mood commands, Bite lip, Pout, mouth patch checks and calibrated face signals passed at 15, 30 and 60 fps in both modes");
