// Run with a local Vite port. Compare the same still pose across the range of
// each People control, including settings that only show during an expression.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { P_DEFS, defaultPerson, encodePerson, pMin } from "../src/person-params.ts";

async function test(look, ranges) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = document.createElement("iframe");
  frame.width = 428;
  frame.height = 532;
  document.body.replaceChildren(frame);
  frame.src = "/?style=person#p=" + look;
  const win = frame.contentWindow;
  for (let i=0;i<150 && !win.__personReal?.ready;i++) await wait(60);
  if (!win.__personReal?.ready) throw Error("Realistic renderer unavailable");
  const scene = win.broski, ui = win.broskiPerson;
  scene.debugFreeze = scene.debugStill = scene.blinkHold = true;
  scene.debugScale = 1;
  scene.setFeeling(null);
  scene.setCamera(0,0,4.2);
  scene.debugAdvance(3);
  const base = scene.getPerson();
  const counts = {};
  const values = (lo, hi) => hi >= 100 ? [lo, hi] : Array.from({length:hi+1}, (_,i) => i);
  const errors = [];
  const expect = (ok, msg) => { if (!ok) errors.push(msg); };
  const diff = (a,b) => {
    let n = 0;
    for (let i = 0; i<a.length; i+=4) {
      if (Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2])) > 2) n++;
    }
    return n;
  };
  async function capture(data, key) {
    const builds = scene.personStats().builds;
    const change = JSON.stringify(scene.getPerson()) !== JSON.stringify(data);
    scene.setPerson(data);
    // Background tabs can suspend animation frames before the renderer sees the edit.
    scene.pump();
    for (let i=0; change && i<100 && scene.personStats().builds===builds; i++) await wait(25);
    if (change && scene.personStats().builds===builds) throw Error(key+" did not rebuild");
    if (key==="speech" || key==="smile" || key==="lipsApart") scene.debugAdvance(2);
    const pending = scene.capture();
    scene.pump();
    const image = await pending;
    if (scene.canvas.getContext("webgl2").getError()) throw Error("WebGL error on "+key);
    return image.px;
  }
  // Some controls need an accessory or a visible row of teeth.
  const context = {lipCoverage:{lipColor:11},lipFinish:{lipColor:11},frame:{glasses:2}, tint:{glasses:2}, hatColor:{hat:1}, hatTurn:{hat:1},
    beardLength:{beard:3}, beardCurl:{beard:3}, beardFullness:{beard:3}, beardColor:{beard:3}, hairColor:{hair:2}, highlight:{hair:2},
    hairVolume:{hair:22}, curlSize:{hair:22}, lineUp:{hair:31}, fade:{hair:31}, hairPart:{hair:22}, edges:{hair:27}, hairShine:{hair:22}, hairRoots:{hair:22,hairColor:7},
    hairRed:{hair:22,hairColor:32}, hairGreen:{hair:22,hairColor:32}, hairBlue:{hair:22,hairColor:32},
    zip:{shirtStyle:3}, shirtRed:{shirt:10}, shirtGreen:{shirt:10}, shirtBlue:{shirt:10},
    eyeRed:{eyeColor:10}, eyeGreen:{eyeColor:10}, eyeBlue:{eyeColor:10}};
  // These always work. Use an older portrait so differences read at test resolution.
  const examples = {ageLines:{age:72}, greyHair:{age:64,hair:40,hairColor:1}};
  const tongue = ["tongueLength","tongueWidth","tongueTip","tongueColor","mouthShine"];
  const smiling = ["smileWidth","smileCurve","teethSize","teethShape","teethEven","teeth","teethLength","teethGap","gums","lowerTeeth"];
  // These read best on lips at rest.
  const resting = ["lipLines","lipTwoTone","lipWarmth","lipPads","lipBorder","lipSides","philtrum","lipsApart","lipLiner","lipFinish"];
  await wait(1150);
  // Textures can still be arriving on a busy machine. Wait for two equal frames in a row.
  let still = await capture(base), settled = false, polls = 0;
  for (; polls<40 && !settled; polls++) {
    await wait(200);
    const next = await capture(base);
    settled = diff(still,next)===0;
    still = next;
  }
  expect(settled,"Unstable reference frame");
  const clear = await capture({...base,lipColor:11,lipCoverage:0},"clear gloss");
  expect(diff(still,clear)===0,"Zero lipstick coverage should match bare lips with the same gloss");
  for (const [key,lo,hi] of ranges) {
    if (key === "enamel") {
      scene.setTracking({yaw:0,pitch:0,roll:0,blinkL:0,blinkR:0,jaw:.4});
      scene.setRawFace({jawOpen:.4});
      scene.debugAdvance(3);
    }
    if (tongue.includes(key)) {
      // Track off and the action held partway, so only the slider changes the picture.
      scene.setTracking(null);
      scene.setRawFace(null);
      scene.clearPreview();
      scene.debugAdvance(3);
      scene.toggleGesture("tongueOut");
      scene.debugAdvance(1.3);
    } else if (scene.activeGestures(false).includes("tongueOut")) {
      scene.clearPreview();
      scene.debugAdvance(3);
    }
    if (smiling.includes(key) || resting.includes(key)) {
      // A voice left on by an earlier setting closes resting lips.
      scene.setVoiceSource(null);
      scene.setTracking(null);
      scene.setRawFace(null);
      scene.setFeeling(resting.includes(key) ? null : "delighted");
      scene.debugAdvance(3);
    }
    if (key === "speech") {
      scene.setTracking(null);
      scene.setRawFace(null);
      const sample = () => 1;
      sample.lips = {jaw:.72,round:.6,stretch:0,press:0,bite:0,tongue:0};
      scene.setVoiceSource(sample);
    }
    if (key === "smile") {
      scene.setVoiceSource(null);
      scene.setFeeling("delighted");
    }
    const data = {...base,...context[key],...examples[key]};
    let before;
    counts[key] = [];
    for (const value of values(lo,hi)) {
      const after = await capture({...data,[key]:value},key);
      if (before) {
        const changed = diff(before,after);
        counts[key].push(changed);
        expect(changed > 5,key+" made no visible change at "+value);
      }
      before = after;
    }
  }
  // Check all ten categories against the same editor state used for sharing.
  const editor = win.document.querySelector("#person");
  const mix = ["hairRed","hairGreen","hairBlue"];
  const seen = [];
  ui.open();
  for (const tab of editor.querySelectorAll("[role=tab]")) {
    tab.click();
    const keys = [...editor.querySelectorAll("[data-key]")].map(row=>row.dataset.key);
    // The three custom color values share one color input.
    if (keys.includes("hairColor") && ranges.some(r=>mix.includes(r[0]))) {
      const hair = i => editor.querySelector('[data-key="hair"] [data-v="'+i+'"]');
      const edges = () => editor.querySelector('[data-key="edges"] input');
      ui.set({...base,hair:7,edges:0});
      const groups = [...editor.querySelectorAll('[data-key="hair"] summary')].map(e=>e.textContent);
      expect(groups[0]==="Close cuts" && groups.at(-1)==="Afros and curls","hair menu order");
      hair(24).click();
      expect(scene.getPerson().edges===77 && edges().value==="77","Picked-out afro starts with laid edges");
      hair(7).click();
      expect(scene.getPerson().edges===0,"preview edges leaked into Curly");
      ui.set({...base,hair:24,edges:0});
      expect(edges().value==="0","saved hairline changed");
      edges().value="36";
      edges().dispatchEvent(new win.Event("change"));
      hair(7).click(); hair(24).click();
      expect(scene.getPerson().edges===36,"manual edges overridden");
      ui.set({...base,hair:22,hairColor:0});
      const input = editor.querySelector(".pc-custom input");
      input.value = "#3a7bd5";
      input.dispatchEvent(new win.Event("change"));
      const got = scene.getPerson();
      expect(got.hairColor===32 && got.hairRed===58 && got.hairGreen===123 && got.hairBlue===213,"custom hair color");
      expect(!editor.querySelector('[data-key="hairColor"] [aria-checked=true]'),"custom color should clear the swatches");
      seen.push(...ranges.map(r=>r[0]).filter(k=>mix.includes(k)));
    }
    const eyeMix = ["eyeRed","eyeGreen","eyeBlue"];
    if (keys.includes("eyeColor") && ranges.some(r=>eyeMix.includes(r[0]))) {
      ui.set({...base,eyeColor:0});
      const input = editor.querySelector(".pc-custom input");
      input.value = "#3a7bd5";
      input.dispatchEvent(new win.Event("change"));
      const got = scene.getPerson();
      expect(got.eyeColor===10 && got.eyeRed===58 && got.eyeGreen===123 && got.eyeBlue===213,"custom eye color");
      seen.push(...ranges.map(r=>r[0]).filter(k=>eyeMix.includes(k)));
    }
    const shirtMix = ["shirtRed","shirtGreen","shirtBlue"];
    if (keys.includes("shirt") && ranges.some(r=>shirtMix.includes(r[0]))) {
      ui.set({...base,shirt:0});
      const input = editor.querySelector(".pc-custom input");
      input.value = "#305347";
      input.dispatchEvent(new win.Event("change"));
      const got = scene.getPerson();
      expect(got.shirt===10 && got.shirtRed===48 && got.shirtGreen===83 && got.shirtBlue===71,"custom shirt color");
      seen.push(...ranges.map(r=>r[0]).filter(k=>shirtMix.includes(k)));
    }
    for (const key of keys) {
      const range = ranges.find(r=>r[0]===key);
      if (!range) continue;
      seen.push(key);
      const [,lo,hi] = range;
      const row = () => editor.querySelector('[data-key="'+key+'"]');
      if (context[key]) {
        // No accessories, explicit brow color and a bald head.
        ui.set({...base,browColor:1});
        expect(row().hidden || !row().querySelector(":enabled"),key+" enabled without its feature");
      }
      ui.set({...base,...context[key]});
      expect(!row().hidden && !row().querySelector(":disabled"),key+" disabled with its feature");
      for (const value of values(lo,hi)) {
        if ((key==="hairColor" && value===32) || ((key==="eyeColor" || key==="shirt") && value===10)) continue;   // the custom colors above
        const slider = row().querySelector("input");
        if (slider) {
          slider.value = value;
          slider.dispatchEvent(new win.Event("input"));
        } else {
          const swatch = () => row().querySelector('[data-v="'+value+'"]');
          // A long palette shows one family at a time.
          for (const family of row().querySelectorAll(".pc-tones button")) { if (swatch()) break; family.click(); }
          swatch().click();
          expect(row().querySelector('[aria-checked=true]')?.dataset.v===String(value),key+" selection "+value);
        }
        expect(ui.get()[key]===value && scene.getPerson()[key]===value,key+" assignment "+value);
      }
    }
  }
  return {counts,seen,errors,polls};
}

const bear = (...args) => execFileSync("browserbear",[...args,"--profile","agent"],{encoding:"utf8",timeout:100000}).trim();
const later = promisify(execFile);
const run = async (...args) => (await later("browserbear",[...args,"--profile","agent"],{encoding:"utf8",timeout:100000})).stdout.trim();
const page = "http://127.0.0.1:"+Number(process.argv[2] ?? 5173)+"/visi-license.txt";
const look = encodePerson({...defaultPerson(),hair:0});
const ranges = P_DEFS.map(([key,hi])=>[key,pMin(key),hi]);

/** Check one share of the settings in a tab of its own. */
async function check(share) {
  const id = await run("open",page,"--id");
  try {
    // Keep individual evaluations short during the many geometry rebuilds.
    await run("eval",id,`window.pending = (${test})(${JSON.stringify(look)},${JSON.stringify(share)}); true`);
    for (let i=0; i<30; i++) {
      const result = JSON.parse(await run("eval",id,"Promise.race([pending,new Promise(r=>setTimeout(()=>r(false),5000))])"));
      if (result) return result;
    }
    throw Error("Render checks timed out");
  } finally {
    await run("eval",id,"document.body.replaceChildren(); true");
    bear("close",id);
  }
}

const home = bear("open",page,"--id");
try {
  bear("eval",home,'window.prior = localStorage.getItem("broski-person"); true');
  // Long lists cost the most, so deal them out evenly.
  const shares = Array.from({length:4},()=>[]), load = [0,0,0,0];
  for (const range of [...ranges].sort((a,b)=>(b[2]===100?1:b[2])-(a[2]===100?1:a[2]))) {
    const i = load.indexOf(Math.min(...load));
    shares[i].push(range); load[i] += range[2]===100 || range[2]===255 ? 2 : range[2]+1;
  }
  const results = await Promise.all(shares.map(check));
  const comparisons = results.flatMap(r=>Object.values(r.counts).flat()).length;
  assert.deepEqual(results.flatMap(r=>r.seen).sort(),ranges.map(r=>r[0]).sort());
  assert.deepEqual(results.flatMap(r=>r.errors),[]);
  console.log(`${comparisons} WebGL comparisons passed for ${ranges.length} editor settings and their controls. Settled after ${results.map(r=>r.polls).join(", ")} looks.`);
} finally {
  bear("eval",home,'if (prior===null) localStorage.removeItem("broski-person"); else localStorage.setItem("broski-person",prior); true');
  bear("close",home);
}
