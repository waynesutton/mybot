// Run with a local Vite port. Lip styles, natural shades, lipstick, facial hair, the resting gap and older links.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { BARE_LIPS, BARE_LIP_NAMES, LIPS, LIP_FINISHES, LIP_LOOKS, LIP_NAMES, P_KEYS, decodePerson, defaultPerson, encodePerson, pMax, portraits } from "../src/person-params.ts";

// A link saved before the lip controls stops after Lower teeth.
// The natural shades and the facial hair settings came later still.
const saved = { ...defaultPerson(), ...portraits.Andre };
for (const first of ["lipTwoTone", "lipNatural"]) {
  const before = P_KEYS.indexOf(first);
  const old = decodePerson(btoa(atob(encodePerson(saved).replace(/-/g, "+").replace(/_/g, "/")).slice(0, 1 + before)));
  for (const [i, k] of P_KEYS.entries()) assert.equal(old[k], i < before ? saved[k] : defaultPerson()[k], k + " in an older link");
}
assert.equal(BARE_LIPS.length, BARE_LIP_NAMES.length);
assert.equal(BARE_LIPS.length - 1, pMax("lipNatural"));
assert.equal(LIPS.length, LIP_NAMES.length);
assert.equal(new Set(LIP_NAMES).size, LIP_NAMES.length);
const lipKeys = Object.keys(LIP_LOOKS.Natural).sort();
for (const [name, set] of Object.entries(LIP_LOOKS)) assert.deepEqual(Object.keys(set).sort(), lipKeys, name + " sets every lip slider");

async function verify(width) {
  const frame = document.createElement("iframe");
  frame.width = width; frame.height = 844;
  document.body.replaceChildren(frame);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const saved = ["broski-person", "broski-person-slots", "broski-style"].map(k => [k, localStorage.getItem(k)]);
  const check = (ok, msg) => { if (!ok) throw Error(width + "px / " + msg); };
  try {
    await new Promise(r => { frame.onload = r; frame.src = "/?style=person"; });
    const w = frame.contentWindow, q = s => w.document.querySelector(s);
    for (let i = 0; i < 100 && !w.__personReal?.ready; i++) await wait(60);
    const scene = w.broski, ui = w.broskiPerson;
    ui.open(); ui.tab("mouth"); await wait(300);
    const looks = [...w.document.querySelectorAll("[data-look]")];
    const lipstick = ui.get().lipColor;
    for (const b of looks) {
      check(b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth + 1, b.textContent + " fits");
      b.click();
      check(b.ariaPressed === "true" && looks.filter(x => x.ariaPressed === "true").length === 1, b.textContent + " selected");
      check(ui.get().lipColor === lipstick, b.textContent + " keeps the lipstick");
      check(+q("[data-key=upperLip] input").value === ui.get().upperLip, b.textContent + " moves the sliders");
    }
    const shades = [...w.document.querySelectorAll("[data-key=lipNatural] button")];
    for (const b of shades) {
      check(b.offsetHeight >= 44 || b.offsetWidth >= 40, b.title + " fits");
      b.click();
      check(ui.get().lipNatural === +b.dataset.v && b.ariaChecked === "true", b.title + " selected");
      check(ui.get().lipColor === lipstick, b.title + " keeps the lipstick");
      check(q("[data-key=lipNatural] output").textContent === b.title, b.title + " named");
      check(!+b.dataset.v || b.querySelector("i"), b.title + " shows both shades");
    }
    const slider = q("[data-key=lipPads] input");
    slider.value = 3; slider.dispatchEvent(new w.Event("input"));
    check(!looks.some(b => b.ariaPressed === "true"), "a moved slider clears the style");
    q('[data-key=lipColor] [data-v="0"]').click();
    check(q("[data-key=lipFinish] button").disabled && !q("[data-key=lipLiner] input").disabled, "bare lips keep the liner");
    q('[data-key=lipColor] [data-v="23"]').click();
    for (const b of w.document.querySelectorAll("[data-key=lipFinish] button")) {
      check(!b.disabled && b.offsetHeight >= 44, b.textContent + " available");
      b.click(); check(ui.get().lipFinish === +b.dataset.v, b.textContent + " selected");
    }
    // Every facial hair setting waits for facial hair, then draws at both ends.
    ui.tab("hair");
    const groom = ["beardLength", "beardCurl", "beardFullness"].map(k => q(`[data-key=${k}] input`));
    check(groom.every(i => i.disabled), "facial hair settings wait");
    q('[data-key=beard] [data-v="3"]').click();
    for (const k of ["beardLength", "beardCurl", "beardFullness"]) for (const v of [0, 100]) {
      const input = q(`[data-key=${k}] input`);
      check(!input.disabled, k + " available");
      input.value = v; input.dispatchEvent(new w.Event("input")); input.dispatchEvent(new w.Event("change"));
      check(ui.get()[k] === v, k + " set");
      await wait(180); scene.pump(); check(!scene.gl.getError(), k + " drawn");
    }
    ui.set({ beard: 0 }); ui.tab("mouth");
    // The resting gap gives way to words and smiles, then comes back.
    scene.debugFreeze = scene.blinkHold = true; scene.setFeeling(null);
    const pose = s => { for (let t = 0; t < s; t += .1) { scene.debugAdvance(.1); scene.pump(); } return { ...scene.fw }; };
    ui.set({ lipsApart: 0 }); const shut = pose(3).jawOpen;
    ui.set({ lipsApart: 100 }); const apart = pose(3);
    check(apart.lipsApart > .06 && apart.jawOpen > shut + .05, "rests apart");
    const voice = () => 0; voice.lips = { jaw: 0, round: 0, stretch: 0, press: 1, bite: 0, tongue: 0 };
    scene.setVoiceSource(voice);
    const spoken = pose(1); check(spoken.jawOpen < .01 && spoken.lipsApart < .005, "closes on M, B and P");
    scene.setVoiceSource(null); check(pose(3).lipsApart > .06, "opens again after speech");
    scene.setFeeling("delighted"); check(pose(3).lipsApart < .01, "a smile opens the lips its own way");
    scene.setFeeling(null); pose(3);
    scene.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 }); scene.setRawFace({ jawOpen: 0 });
    check(pose(3).jawOpen < .02, "Copy face can close them");
    check(!scene.gl.getError(), "WebGL");
    return looks.length + shades.length;
  } finally {
    frame.remove();
    for (const [k, v] of saved) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  }
}
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 60000 }).trim();
for (const width of [320, 390, 1280]) {
  const tab = bear("open", "http://127.0.0.1:" + Number(process.argv[2] || 5391) + "/visi-license.txt", "--id");
  try { assert.equal(+bear("eval", tab, `(${verify})(${width})`), Object.keys(LIP_LOOKS).length + BARE_LIPS.length); }
  finally { bear("close", tab); }
}
console.log(`${Object.keys(LIP_LOOKS).length} lip styles, ${BARE_LIPS.length - 1} natural shades, ${LIPS.length - 1} lipsticks, ${LIP_FINISHES.length} finishes, the resting gap and older links passed at 320, 390 and 1280 px`);
