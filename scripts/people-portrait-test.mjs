// Run with a preview port or "prod". No camera, microphone or remote writes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { defaultPerson, encodePerson, decodePerson, portraits, SKIN } from "../src/person-params.ts";

async function measure(look, tones) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; i < 100 && !window.__personReal?.ready; i++) await wait(50);
  if (!window.__personReal?.ready) throw Error("People renderer unavailable");
  const scene = window.broski;
  scene.debugFreeze = true;
  scene.debugStill = true;
  scene.debugMask = true;
  scene.blinkHold = true;
  scene.setFeeling("calm");
  scene.focus("face");
  scene.setCamera(0,0,3.3);
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 800;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  async function capture() {
    await new Promise(resolve => {
      scene.onClipFrame = () => {
        const view = scene.canvas, width = view.width * 800 / view.height;
        // Clear the previous frame or it would fill in a hole on a moving face.
        ctx.clearRect(0,0,720,800);
        ctx.drawImage(view, (720-width)/2, 0, width, 800);
        scene.onClipFrame = null;
        resolve();
      };
    });
    if (scene.canvas.getContext("webgl2").getError()) throw Error("WebGL error");
    if (ctx.getImageData(360,10,1,1).data[3]) throw Error("Expected transparent background");
    const head = ctx.getImageData(300,270,120,240).data;
    for (let i=3; i<head.length; i+=4) {
      if (head[i] < 255) throw Error("Background visible through head at pixel "+(i>>2));
    }
  }
  const results = [];
  for (let skin = 0; skin < tones; skin++) {
    const builds = scene.personStats().builds;
    scene.setPerson({ ...look, skin });
    for (let i = 0; i < 50 && scene.personStats().builds === builds; i++) await wait(40);
    if (scene.personStats().builds === builds) throw Error("Portrait did not update");
    for (const yaw of [.32, -.32]) {
      scene.setTracking({yaw, pitch:0, roll:0, blinkL:0, blinkR:0, jaw:.34});
      scene.setRawFace({jawOpen:.34, mouthSmileLeft:.74, mouthSmileRight:.74});
      scene.debugAdvance(3);
      await capture();
      if (window.__realExpr[0] < .32 || window.__realExpr[3] < .6) throw Error("Expected a talking smile");
      // A fine black seam is darker than BOTH sides of the jaw. A genuine
      // shadow under the chin stays dark for more than four pixels.
      const pixels = ctx.getImageData(yaw>0 ? 294 : 386, 544, 40, 60).data;
      let count = 0;
      for (let i = 40*4; i < 40*56; i++) {
        const near = Math.min(pixels[4*(i-160)],pixels[4*(i+160)]);
        if (!pixels[4*i+3]) throw Error("Camera missed the jaw");
        if (pixels[4*i] < near*.64 && near-pixels[4*i] > 22) count++;
      }
      results.push(count);
    }
  }
  // Inspect the same head from the front, three-quarter, profile and back.
  scene.setTracking(null);
  scene.setRawFace(null);
  scene.debugAdvance(4);
  for (const yaw of [0, Math.PI/4, Math.PI/2, Math.PI]) {
    scene.setCamera(yaw,0,3.3);
    await capture();
  }
  // Compare settled shapes, then let a speech pause and a closed kiss
  // take over with Startled still selected.
  scene.debugStill = false;
  scene.setCamera(0,0,3.3);
  async function pose(mood) {
    scene.setFeeling(mood);
    scene.debugAdvance(1);
    await capture();
    return scene.faceWeights();
  }
  const curious = await pose("curious");
  const surprised = await pose("startled");
  if (!(curious.mouthFunnel > .1 && curious.jawOpen > .1 &&
      surprised.mouthFunnel > .2 && surprised.jawOpen > curious.jawOpen + .08 &&
      surprised.eyeWideLeft > curious.eyeWideLeft)) throw Error("Indistinct reactions");
  scene.setVoiceLevel(0);
  const pause = await pose("startled");
  scene.setVoiceLevel(null);
  scene.setTracking({yaw:0, pitch:0, roll:0, blinkL:0, blinkR:0, jaw:0});
  scene.setRawFace({jawOpen:0, mouthPucker:.9});
  const kiss = await pose("startled");
  if (kiss.mouthPucker < .8) throw Error("Missed tracked pucker");
  scene.setTracking(null);
  scene.setRawFace(null);
  const rest = await pose(null);
  for (const frame of [pause, kiss, rest]) {
    if (frame.jawOpen > .01 || frame.mouthFunnel > .01) throw Error("Mood held the lips open");
  }
  return results;
}

async function controls(names) {
  const ui = window.broskiPerson;
  ui.open();
  ui.tab("skin");
  const click = selector => document.querySelector("#person "+selector).click();
  click(".pc-gallery");
  const gallery = document.querySelector("#portraits");
  if (!gallery.offsetHeight || gallery.children.length !== names.length) throw Error("Portrait gallery");
  // Switching from parted lips should leave Sienna closed at rest, but free to speak.
  const scene = window.broski;
  const jaw = seconds => {
    scene.debugAdvance(seconds);
    scene.pump();
    return scene.faceWeights().jawOpen;
  };
  scene.setFeeling("calm");
  click('[data-portrait="Robin"]');
  if (jaw(2) < .01) throw Error("Expected parted lips on Robin");
  click('[data-portrait="Sienna"]');
  const builds = scene.personStats().builds;
  scene.pump();
  for (let i=0; i<80 && scene.personStats().builds===builds; i++) await new Promise(r=>setTimeout(r,35));
  if (scene.personStats().builds===builds || ui.get().lipsApart || jaw(2) > .01) throw Error("Sienna at rest");
  if (!scene.previewSpeech()) throw Error("Speech preview unavailable");
  const peak = Math.max(...Array.from({length:12}, () => jaw(.15)));
  if (!(peak > .1 && jaw(5) < .01)) throw Error("Sienna after speech");
  const links = names.map(name => {
    click('[data-portrait="'+name+'"]');
    if (gallery.querySelector('[aria-pressed=true]')?.dataset.portrait !== name) throw Error("Portrait selection");
    const initial = ui.link(), original = ui.get();
    const choices = document.querySelector("#portraits + .portrait-ages");
    if (!choices?.offsetHeight || choices.firstChild.textContent!==name+" at") throw Error(name+" missing age controls");
    for (const [i, age] of [26,42,62].entries()) {
      const b = choices.children[i];
      if (b.ariaLabel!==name+" at "+age || b.offsetHeight<44) throw Error(name+" age label or touch target");
      b.click();
      const p = ui.get(), picker = document.querySelector("#portrait-library .portrait-ages");
      if (p.age!==age || b.ariaPressed!=="true" || picker.children[i].ariaPressed!=="true" ||
          document.querySelector("#portrait-grid [aria-pressed=true]")?.dataset.model!==name) throw Error(name+" lost at "+age);
      if (name!=="John" && Object.keys(original).some(k=>k!=="age" && p[k]!==original[k])) throw Error(name+" changed styling");
    }
    return initial;
  });
  ui.tab("mouth");
  if (!gallery.hidden) throw Error("Gallery should close on feature selection");
  // Changing the smile must leave live tracking and speech alone.
  scene.setTracking({yaw:0, pitch:0, roll:0, blinkL:0, blinkR:0, jaw:.3});
  click('[data-key=smile] [data-v="2"]');
  if (scene.activeGestures().includes("smile")) throw Error("Smile interrupted Copy face");
  scene.setTracking(null);
  scene.setAssist("speaking");
  click('[data-key=smile] [data-v="1"]');
  if (scene.activeGestures().includes("smile")) throw Error("Smile interrupted speech");
  scene.setAssist(null);
  const smileLinks = [0, 1, 2].map(smile => {
    const selector = '[data-key=smile] [data-v="'+smile+'"]';
    click(selector);
    if (ui.get().smile !== smile || ui.get().speech !== 1 || !scene.activeGestures().includes("smile") ||
        !document.querySelector("#person "+selector+"[aria-checked=true]")) throw Error("Smile choice");
    return ui.link();
  });
  for (const speech of [0,1,2]) {
    click('[data-key=speech] [data-v="'+speech+'"]');
    if (ui.get().speech !== speech || ui.get().smile !== 2) throw Error("Speaking style");
  }
  for (const key of ["enamel","lipGloss"]) {
    const slider = document.querySelector('#person [data-key="'+key+'"] input');
    slider.value = "84";
    slider.dispatchEvent(new Event("input"));
    if (ui.get()[key] !== 84) throw Error(key);
  }
  click(".pc-preview");
  ui.tab("hair");
  for (const beard of [0,1,2,3]) {
    click('[data-key=beard] [data-v="'+beard+'"]');
    const slider = document.querySelector("#person [data-key=beardLength] input");
    if (!slider || slider.disabled !== !beard || ui.get().beard !== beard) throw Error("Facial hair control");
    if (!slider.disabled) {
      slider.value = "79";
      slider.dispatchEvent(new Event("input"));
      if (ui.get().beardLength !== 79) throw Error("Length control");
    }
  }
  ui.tab("face");
  for (const key of ["ridge","jawAngle","bridge"]) {
    if (key === "bridge") ui.tab("nose");
    const slider = document.querySelector('#person [data-key="'+key+'"] input');
    slider.value = "24";
    slider.dispatchEvent(new Event("input"));
    if (ui.get()[key] !== 24) throw Error(key);
  }
  return {links, smileLinks};
}

// A Nola share code from before the Smile setting, with Expressive speech.
const legacy = decodePerson("AQU_KQAyOysdJ0cyHQA0OSsBBAI4PiY8RzcJEAMBAAAAAAAhMgIAAE5YADIlKBdJRQI");
assert.deepEqual([legacy.smile, legacy.speech, legacy.enamel, legacy.lipGloss], [1, 2, 69, 73]);
const browser = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 45000 }).trim();
const look = { ...defaultPerson(), ...portraits.Mara, hair:0, skin:3, freckles:76, brow:3, iris:39, complexion:93, liner:48, eyeColor:0 };
const host = process.argv[2] === "prod" ? "https://secret-bass-765.convex.site" : `http://localhost:${Number(process.argv[2] ?? 5173)}`;
const tab = browser("open", `${host}/?style=person#p=${encodePerson(look)}`, "--id");
// Measuring all tones can exceed a single BrowserBear command on a busy GPU.
function run(expression) {
  browser("eval", tab, "window.portraitCheck = " + expression + "; true");
  for (let i = 0; i < 24; i++) {
    const result = JSON.parse(browser("eval", tab, "Promise.race([portraitCheck,new Promise(r=>setTimeout(()=>r(false),4000))])"));
    if (result) return result;
  }
  throw Error("Portrait checks timed out");
}
try {
  const results = run(`(${measure})(${JSON.stringify(look)},${SKIN.length})`);
  console.log("Dark seam pixels for each left/right pair", results);
  assert.ok(results.length === SKIN.length*2 && results.every(n => n < 3));
  // Two older looks still have saved links but no gallery buttons.
  const names = Object.keys(portraits).filter(name => name !== "Inez" && name !== "Cora");
  const {links, smileLinks} = run(`(${controls})(${JSON.stringify(names)})`);
  assert.deepEqual(smileLinks.map(url => decodePerson(new URLSearchParams(new URL(url).hash.slice(1)).get("p")).smile), [0,1,2]);
  for (const [i,name] of names.entries()) {
    const params = new URLSearchParams(new URL(links[i]).hash.slice(1));
    assert.deepEqual(decodePerson(params.get("p")), { ...defaultPerson(), ...portraits[name] }, name);
  }
  console.log(`Jaw and opacity passed at both angles on ${SKIN.length} tones plus four neutral views. All ${names.length} portraits, links and ${names.length*3} age shortcuts passed.`);
} finally {
  browser("close", tab);
}
