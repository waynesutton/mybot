// node scripts/mood-poses.mjs 47501 (or prod)
// Exercise the rendered pose and the actual mood controls. No audio or camera access.
import { execFileSync } from "node:child_process";

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 90000 }).trim();
const target = process.argv[2] || "47501";
const base = target === "prod" ? "https://secret-bass-765.convex.site" : "http://127.0.0.1:" + Number(target);

async function verify() {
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
    scream: w => w.jawOpen > .75 && (b.styleId === "baymax" ? b.mouthState().vis < .01 : b.mouthState().vis > .95) && !b.isTalking(),
    skeptical: w => w.browOuterUpLeft - w.browOuterUpRight > .65 && w.eyeLookX > .4,
    bashful: w => w.mouthSmileLeft > .3 && w.eyeLookX < -.2 && w.eyeLookY < -.1,
    flirty: w => w.mouthSmileLeft > .5 && w.eyeLookX > .3,
    cry: w => w.mouthFrownLeft > .9 && w.browInnerUp > .8,
    smitten: w => w.mouthSmileLeft > .8 && w.eyeLookY > (b.isPortrait ? 0 : .1),   // a portrait looks at you, not past you
    softSmile: w => w.mouthSmileLeft > .5 && w.jawOpen < .01,
    smirk: w => w.mouthSmileLeft > .35 && w.jawOpen < .01 && (!b.isPortrait || w.mouthSmileRight < .2),
    amazed: w => w.mouthSmileLeft > .4 && w.jawOpen > .25 && w.eyeWideLeft > .4 && w.browDownLeft < .01,
    indignant: w => w.browDownLeft > .8 && w.jawOpen > .15 && w.jawOpen < .4,
    afraid: w => w.eyeWideLeft > .4 && w.eyeWideRight > .4 && w.browInnerUp > .5,
  };
  const looks = ["person", "alloy", "broski", "clay", "feelings", "orb", "joystick", "visor", "baymax", "lumi", "visi"];
  for (const look of looks) {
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
      if (id === "scream") {
        b.setVoiceLevel(0);
        if (render().jawOpen > .01) fail("Silent speech gap did not close the jaw");
        b.setVoiceLevel(.35);
        if (render().jawOpen < .1) fail("Voice could not move the jaw");
        b.setVoiceLevel(null);
        b.setTracking({ yaw:0, pitch:0, roll:0, blinkL:0, blinkR:0, jaw:0 });
        if (render().jawOpen > .01) fail("Tracked closure did not win");
        b.setTracking(null);
        if (!check(render())) fail("Pose did not resume");
      }
      button.click();
      const neutral = render();
      if (b.selectedMood !== null || neutral.jawOpen > .01 || neutral.browDownLeft > .01 ||
          (!b.isPortrait && b.mouthState().vis > .01)) fail(id + " stuck after release");
    }
  }
  // Visi can also be controlled independently via its own Feeling menu.
  const menu = [...document.querySelectorAll("#visi-options label")].find(el => el.firstChild?.textContent === "Feeling").querySelector("select");
  for (const value of ["scream", "rest"]) {
    menu.value = value;
    menu.dispatchEvent(new Event("change"));
    const w = render();
    if (value === "rest" ? w.jawOpen > .01 : !poses.scream(w)) fail("Visi selector lost the shared mouth");
  }
  return { looks: looks.length, poses: looks.length * Object.keys(poses).length };
}

const tab = bear("open", base + "/?style=person", "--id");
try {
  const result = JSON.parse(bear("eval", tab, "(" + verify + ")()"));
  if (!result?.poses) throw Error("No rendered poses");
  console.log("Passed", result.poses, "pose and release checks across", result.looks, "looks, including speech, Copy face and the Visi menu.");
} finally {
  bear("close", tab);
}
