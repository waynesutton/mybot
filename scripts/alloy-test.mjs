// node scripts/alloy-test.mjs [port|prod]
// Check the actual style and palette controls without a camera, microphone or paid service.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";

const target = process.argv[2] || "47503";
const base = target === "prod" ? "https://secret-bass-765.convex.site" : "http://127.0.0.1:" + Number(target);
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 90000 }).trim();

async function verify(width, height) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = document.createElement("iframe");
  frame.width = width;
  frame.height = height;
  document.body.replaceChildren(frame);
  const w = frame.contentWindow;
  const get = selector => w.document.querySelector(selector);
  const click = selector => get(selector).click();
  let checks = 0;
  function check(test, description) {
    if (!test) throw Error(width + " / " + description);
    checks++;
  }
  async function open(query) {
    await new Promise(resolve => { frame.onload = resolve; frame.src = "/" + query; });
    for (let i = 0; i < 150 && !w.broskiLive; i++) await wait(50);
    const b = w.broski;
    b.debugStill = b.debugFreeze = b.blinkHold = true;
    b.debugScale = .55;
    return b;
  }
  const storageKey = "broski-style";
  const saved = localStorage.getItem(storageKey);
  try {
    // The README links use public names while the saved values keep their original IDs.
    const links = { gloss: "broski", visi: "visi", clay: "clay", people: "person",
      feelings: "feelings", flat: "broski", lumi: "lumi", alloy: "alloy", sila: "sila", visor: "visor", baymax: "baymax", "2x": "2x", aumi: "aumi", orrivu: "orrivu" };
    for (const [name, id] of Object.entries(links)) {
      const scene = await open("?style=" + name);
      check(scene.styleId === id && !scene.orbOn && scene.flatOn === (name === "flat"), name + " style link");
      if (id === "person") {
        click("#personedit");
        const lines = '.pc-pane[data-tab="skin"] input[aria-label="Expression lines"]';
        const input = get(lines);
        check(input?.value === "0", "Expression lines starts at zero under Skin");
        input.value = "67";
        input.dispatchEvent(new w.Event("input"));
        check(scene.portraitLight.wrinkles === .67 && input.getAttribute("aria-valuetext") === "67%", "Expression lines updates shading");
        click(".pc-tabs button:nth-child(2)");
        check(!get(lines), "Expression lines leaves with Skin");
        click(".pc-tabs button:first-child");
        check(get(lines)?.value === "67", "Skin restores Expression lines");
      }
    }
    let b = await open("?style=orb");
    const orb = () => b.styleId === "feelings" && b.orbOn && b.getColors().headMid === "#454545" &&
      get("#orb-colour").ariaPressed === "true" && get("#mood-colour").ariaPressed === "false";
    check(orb(), "legacy Orb link");
    // Flat shares Gloss's style and Orb is a palette, so neither adds a button.
    const styles = new Set(Object.values(links).filter(id => id !== "clay"));
    const buttons = [...get("#styles").children];
    check(buttons.length === styles.size && buttons.every(button => styles.delete(button.dataset.style)),
      "one picker button per style including Alloy");
    b.setFeeling("furious");
    b.debugAdvance(1.6);
    check(orb() && b.selectedMood === "furious", "Orb across moods");
    b.setFeelingMix({ skeptical: .7, afraid: .3 });
    check(orb(), "Orb across mixed expressions");
    b.setFeeling("scream");
    click("#mood-colour");
    check(!b.orbOn && b.moodColoursOn && b.getColors().headMid !== "#454545" && b.selectedMood === "scream", "back to mood colours");
    click("#orb-colour");
    check(orb() && localStorage.getItem(storageKey) === "orb", "Orb choice saved");
    b = await open("");
    check(orb(), "legacy saved Orb");
    click("#swatches button");
    check(!b.orbOn && !b.moodColoursOn && get("#swatches button").ariaPressed === "true", "custom palette clears Orb");
    click("#mood-colour");
    check(b.moodColoursOn && get("#mood-colour").ariaPressed === "true", "restore mood colours after a swatch");
    b = await open("?style=alloy");
    for (let i = 0; i < 200 && !b.realActive(); i++) await wait(65);
    check(b.styleId === "alloy" && b.realActive(), "Alloy ready");
    check(!get("#breakdown") && !get("#portrait-light").hidden && get("#feelings-colour").hidden && get("#mouthtoggle").disabled &&
      !get("#portrait-light > label") && !get("#materials").hidden, "Alloy controls");
    b.setMouth(false);
    check(b.mouthOn, "permanent faceplate");
    b.bgOn = false;
    const render = (duration = 1.6) => {
      b.debugAdvance(duration);
      b.pump();
      const small = document.createElement("canvas");
      small.width = small.height = 128;
      const ctx = small.getContext("2d");
      ctx.drawImage(b.canvas,0,0,128,128);
      const pixels = ctx.getImageData(0,0,128,128).data;
      let hash = 0, bright = 0;
      for (let i=0; i<pixels.length; i+=4) {
        hash = Math.imul(hash,31) + pixels[i];
        if (pixels[i]>135 && pixels[i+3]>150) bright++;
      }
      check(!b.gl.getError() && bright>90, "lit mesh with no WebGL errors");
      return hash;
    };
    const poses = new Set();
    const moodButtons = [...w.document.querySelectorAll("#feelbtns [data-feeling]")];
    for (const button of moodButtons) {
      b.setFeeling(button.dataset.feeling);
      poses.add(render());
      await wait(0);
    }
    check(moodButtons.length >= 23 && poses.size === moodButtons.length, "every mood renders differently: " + poses.size + " of " + moodButtons.length);
    b.setFeeling(null);
    const turns = new Set();
    for (const [yaw,pitch] of [[0,0],[.52,.08],[-1.55,0],[2.85,.03],[.18,-.6],[-.15,.58]]) {
      b.setCamera(yaw,pitch,4.6);
      turns.add(render());
    }
    check(turns.size === 6, "front, angled, side, rear and elevated views");
    b.setCamera(0,.06,5.2);
    b.perform("winkLeft");
    render(.3);
    check(b.faceWeights().eyeBlinkLeft>.85 && b.faceWeights().eyeBlinkRight<.2, "one eye closed");
    const person = { ...b.getPerson(), hair: 8, glasses: 3, hat: 1, beard: 2 };
    b.setPerson(person);
    b.setStyle("person");
    render();
    await wait(60);
    check(!get("#materials").hidden && !get("#portrait-light").hidden && !get("#portrait-light > label"), "People controls restored");
    b.setStyle("alloy");
    render();
    check(w.__personReal.hairTris === 0, "no People hair");
    b.setStyle("person");
    render();
    check(w.__personReal.hairTris > 0 && JSON.stringify(person) === JSON.stringify(b.getPerson()), "People look preserved");
    b.setStyle("clay");
    check(!b.mouthOn, "graphic mouth preference retained");
    return checks;
  } finally {
    frame.remove();
    if (saved === null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey,saved);
  }
}

const tab = bear("open", base+"/visi-license.txt", "--id");
try {
  for (const [width,height] of [[390,844],[1280,800]]) {
    // Style loads and shader compilation together can exceed BrowserBear's per-command timeout.
    bear("eval", tab, "window.alloyResult=null; ("+verify+")("+width+","+height+")" +
      ".then(count=>window.alloyResult={count},e=>window.alloyResult={error:String(e)}); true");
    const deadline = Date.now() + 90000;
    let count = 0;
    while (Date.now() < deadline) {
      await pause(500);
      const result = JSON.parse(bear("eval", tab, "window.alloyResult || {}"));
      if (result.error) throw Error(result.error);
      if (result.count) { count = result.count; break; }
    }
    assert.ok(count > 25, width + " Alloy checks incomplete");
    console.log(width+"×"+height+" passed "+count+" Alloy and Orb checks");
  }
} finally { bear("close",tab); }
