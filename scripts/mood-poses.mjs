// node scripts/mood-poses.mjs 47501 (or prod)
// Exercise the rendered pose and the actual mood controls. No audio or camera access.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { MOODS, moodChoices } from "../shared/moves.ts";
import { parseVoiceCommands } from "../src/voicecmd.ts";

for (const id of ["realHappy", "happyPlus"]) {
  const mood = MOODS.find(m => m.id === id);
  assert.ok(mood.manualOnly && mood.ask);
  for (const auto of [true, false]) assert.ok(!moodChoices(auto).some(m => m.id === id));
  for (const style of ["person", "aumi"]) {
    for (const phrase of [mood.label, "look " + mood.label.replace("+", "plus")]) {
      assert.deepEqual(parseVoiceCommands(phrase, [], style).cmds, [{ k: "feeling", f: id, label: mood.label }]);
    }
  }
}
assert.equal(parseVoiceCommands("look happy").cmds[0]?.f, "delighted");
assert.deepEqual(parseVoiceCommands("I'm real happy").cmds, []);

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 90000 }).trim();
const target = process.argv[2] || "47501";
const base = target === "prod" ? "https://secret-bass-765.convex.site" : "http://127.0.0.1:" + Number(target);

async function verify(look) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; i < 100 && !window.broski; i++) await wait(50);
  const b = window.broski;
  const fail = message => { throw Error(b.styleId + " / " + b.selectedMood + " / " + message); };
  b.debugStill = b.debugFreeze = b.blinkHold = true;
  b.debugScale = .48;
  b.setMouth(false);
  b.setFeeling(null);
  const render = () => {
    b.debugAdvance(1.5);
    b.pump();
    if (b.gl.getError()) fail("WebGL error");
    return b.faceWeights();
  };
  const poses = {
    angry: w => w.browDownLeft > .95 && w.jawOpen < .01,
    stern: w => w.browDownLeft > .5 && w.browDownLeft < .8 && w.eyeBlinkLeft > .18 && w.jawOpen < .01,
    furious: w => w.browDownLeft > .9 && w.jawOpen > .25 && w.jawOpen < .5 && (!b.isPortrait || (w.noseSneerLeft > .85 && w.eyeBlinkLeft > .14)),
    scream: w => w.jawOpen > .75 && (b.faceless ? b.mouthState().vis < .01 : b.mouthState().vis > .95) && !b.isTalking(),
    skeptical: w => w.browOuterUpLeft - w.browOuterUpRight > .65 && w.eyeLookX > .4,
    bashful: w => w.mouthSmileLeft > .3 && w.eyeLookX < -.2 && w.eyeLookY < -.1,
    flirty: w => w.mouthSmileLeft > .5 && w.eyeLookX > .3,
    cry: w => w.mouthFrownLeft > .9 && w.browInnerUp > .8,
    smitten: w => w.mouthSmileLeft > .8 && w.eyeLookY > (b.isPortrait ? 0 : .1),   // a portrait looks at you, not past you
    softSmile: w => w.mouthSmileLeft > .5 && w.jawOpen < .01,
    smirk: w => w.mouthSmileLeft > .35 && w.jawOpen < .01 && (!b.isPortrait || w.mouthSmileRight < .2),
    amazed: w => w.mouthSmileLeft > .4 && w.jawOpen > .25 && w.eyeWideLeft > .4 && w.browDownLeft < .01,
    indignant: w => w.browDownLeft > .8 && w.jawOpen > .15 && w.jawOpen < .4,
    confused: w => w.browOuterUpLeft > .55 && (!b.isPortrait || w.mouthRight > .4),
    sleepy: w => w.eyeBlinkLeft > .4 && w.jawOpen > .1,
    excited: w => w.mouthSmileLeft > .85 && w.eyeWideLeft > .5,
    bored: w => w.eyeLookX < -.3 && w.eyeBlinkLeft > .25,
    laughing: w => w.jawOpen > .45 && w.eyeSquintLeft > .6 && w.mouthSmileLeft > .85,
    realHappy: w => w.eyeBlinkLeft > .95 && w.eyeBlinkRight > .95 && w.jawOpen > .35 && w.jawOpen < .55 && w.mouthSmileLeft > .6,
    happyPlus: w => w.eyeBlinkLeft > .95 && w.eyeBlinkRight > .95 && w.jawOpen > .7 && w.mouthSmileLeft > .8,
    proud: w => w.mouthSmileLeft > .45 && w.jawOpen < .01 && w.eyeLookY < -.1,
    relieved: w => w.mouthSmileLeft > .36 && w.eyeBlinkLeft > .18,
    worried: w => w.browInnerUp > .4 && w.mouthFrownLeft > .4,
    disgusted: w => w.eyeSquintLeft > .45 && (!b.isPortrait || w.noseSneerLeft > .6),
    unimpressed: w => w.browOuterUpLeft > .2 && w.jawOpen < .01 && Math.abs(w.eyeLookX) < .05,
    afraid: w => w.eyeWideLeft > .4 && w.eyeWideRight > .4 && w.browInnerUp > .5,
  };
  b.setStyle(look);
  // Some portraits rest with the lips a little apart, which would look like a stuck mood.
  if (look === "person") b.setPerson({ ...b.getPerson(), lipsApart: 0 });
  const ready = () => b.isPortrait ? b.realActive() : look !== "visi" || b.visi;
  for (let i = 0; i < 160 && !ready(); i++) { b.pump(); await wait(50); }
  if (!ready()) fail("Renderer did not load");
  for (const [id, check] of Object.entries(poses)) {
    const button = document.querySelector('#feelbtns [data-feeling="' + id + '"]');
    button.click();
    const w = render();
    if (b.selectedMood !== id || !check(w)) fail("Unexpected " + id + " pose " + JSON.stringify(w));
    if (id === "scream" || id === "realHappy" || id === "happyPlus") {
      b.setVoiceLevel(0);
      const gap = render();
      if (gap.jawOpen > .01) fail("Silent speech gap did not close the jaw");
      if (id !== "scream" && Math.max(gap.eyeBlinkLeft, gap.eyeBlinkRight) > .1) fail("Speech could not release the lids");
      b.setVoiceLevel(.35);
      if (render().jawOpen < .1) fail("Voice could not move the jaw");
      b.setVoiceLevel(null);
      b.setTracking({ yaw:0, pitch:0, roll:0, blinkL:0, blinkR:0, jaw:0 });
      const copy = render();
      if (copy.jawOpen > .01) fail("Tracked closure did not win");
      if (id !== "scream" && Math.max(copy.eyeBlinkLeft, copy.eyeBlinkRight) > .1) fail("Tracking could not open the eyes");
      b.setTracking(null);
      if (!check(render())) fail("Pose did not resume");
    }
    button.click();
    const neutral = render();
    if (b.selectedMood !== null || neutral.jawOpen > .01 || neutral.browDownLeft > .01 ||
        (!b.isPortrait && b.mouthState().vis > .01)) fail(id + " stuck after release");
  }
  return Object.keys(poses).length;
}

const tab = bear("open", base + "/?style=person", "--id");
try {
  const looks = ["person", "alloy", "broski", "clay", "feelings", "orb", "joystick", "visor", "baymax", "lumi", "visi", "sila", "2x", "aumi"];
  let count = 0;
  for (const look of looks) {
    const poses = Number(bear("eval", tab, "(" + verify + ")(" + JSON.stringify(look) + ")"));
    if (!poses) throw Error("No rendered poses for " + look);
    count += poses;
    console.log(look, poses);
  }
  console.log("Passed", count, "pose and release checks across", looks.length, "looks, including speech and Copy face.");
} finally {
  bear("close", tab);
}
