// Node 24. Pass a Vite port or a preview URL. Use a disposable BrowserBear tab.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { defaultPerson, pMax, portraits } from "../src/person-params.ts";

const exec = promisify(execFile);
const bear = async (...args) => (await exec("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 90000 })).stdout.trim();
const base = process.argv[2] || "5173";
const url = new URL("/?style=person", /^\d+$/.test(base) ? "http://127.0.0.1:"+base : base);

// Each pair renders the SAME pose and timestamp. Toggle only the preference
// read by the hair draw, so body movement cannot make a static cut pass.
async function measure(looks, fallback) {
  const wait = ms => new Promise(r => setTimeout(r,ms));
  for (let i=0; i<300 && !window.__personReal?.builds; i++) await wait(50);
  const scene = window.broski;
  if (!scene?.realActive()) throw Error("Real People mesh unavailable");
  await wait(500);
  cancelAnimationFrame(scene.raf);
  if (fallback) {
    // Exercise the same branch as an unavailable portrait mesh, in this tab only.
    scene.realFailed = true;
    scene.realR = null;
  }
  scene.debugFreeze = scene.debugStill = scene.blinkHold = scene.bgOn = true;
  scene.debugScale = 1;
  scene.setFeeling(null);
  scene.focus("face");
  scene.setHeadRegion(null);
  scene.setSideInset(0,true);
  scene.camT.c = [...scene.camT.t];
  scene.portraitLight.enabled = false;
  const view = scene.canvas, size = 384;
  for (const axis of ["width","height"]) view.style.setProperty(axis,size+"px","important");
  const frame = document.createElement("canvas");
  frame.width = frame.height = size;
  const ctx = frame.getContext("2d",{willReadFrequently:true});
  const prototype = MediaQueryList.prototype;
  const original = Object.getOwnPropertyDescriptor(prototype,"matches");
  let reduced = false;
  const draw = () => {
    scene.fr = {s:1,y:0};
    scene.pump();
    if (scene.gl.getError()) throw Error("WebGL error");
  };
  const pixels = () => {
    draw();
    ctx.clearRect(0,0,size,size);
    ctx.drawImage(view,0,0,size,size);
    return ctx.getImageData(0,0,size,size).data;
  };
  const difference = () => {
    const a = pixels();
    reduced = true;
    const b = pixels();
    if (!fallback && window.__hairSway.amt !== 0) throw Error("Reduced motion ignored");
    reduced = false;
    let count = 0;
    for (let i=0; i<a.length; i+=4) {
      if (Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+
          Math.abs(a[i+3]-b[i+3]) > 18) count++;
    }
    return count;
  };
  const rows = [];
  try {
    Object.defineProperty(prototype,"matches",{...original,get() {
      return this.media.includes("prefers-reduced-motion") ? reduced : original.get.call(this);
    }});
    for (const look of looks) {
      const before = scene.personStats()?.builds;
      const changed = scene.getPerson().hair !== look.hair;
      // Watch tied styles from the side so the tail is visible during a nod.
      const angle = [5,6,16,17].includes(look.hair) ? 1.32 : 0;
      scene.setPerson(look);
      scene.setCamera(angle,0,3.45);
      draw();
      if (changed && !fallback) {
        for (let i=0; i<100 && scene.personStats().builds===before; i++) await wait(30);
        if (scene.personStats().builds===before) throw Error("No rebuild for cut "+look.hair);
      }
      const builds = scene.personStats()?.builds;
      const row = fallback ? {style:look.hair} : {style:window.__cards.style, triangles:window.__cards.hairTris};
      for (const action of ["turn","headBob","sway","bounce"]) {
        scene.clearPreview();
        scene.setCamera(angle,0,3.45);
        scene.debugAdvance(2);
        draw();
        if (action !== "turn") scene.toggleGesture(action);
        let peak = 0;
        for (let i=1; i<=16; i++) {
          if (action==="turn") scene.setCamera(angle+.82*Math.sin(i*.27),0,3.45);
          scene.debugAdvance(.05);
          if (i===9 || i===12 || i===16) peak = Math.max(peak,difference());
          else draw();
        }
        if (action!=="turn" && !scene.activeGestures(false).includes(action)) throw Error("Missing "+action);
        row[action] = peak;
      }
      if (!fallback) row.rebuilds = scene.personStats().builds-builds;
      rows.push(row);
      await wait(1);
    }
  } finally {
    Object.defineProperty(prototype,"matches",original);
  }
  return rows;
}

const fallback = process.argv.includes("--fallback");
const looks = Array.from({length:fallback ? 8 : pMax("hair")+1},(_,hair) => ({...defaultPerson(),...portraits.Hana, hair}));
async function share(looks) {
  const tab = await bear("open",url.href,"--id");
  try {
    const run = js => bear("eval",tab,js);
    await run("void ("+measure+")("+JSON.stringify(looks)+","+fallback+").then(rows=>window.motionResult={rows},e=>window.motionResult={error:String(e)})");
    for (let i=0; i<300 && await run("!!window.motionResult")!=="true"; i++) await pause(800);
    const {rows,error} = JSON.parse(await run("JSON.stringify(window.motionResult)"));
    assert.ifError(error);
    return rows;
  } finally {
    await bear("close",tab);
  }
}
// Three tabs share the cuts. Each one still draws every frame of its own pairs.
const third = Math.ceil(looks.length/3);
const rows = (await Promise.all([0,1,2].map(i => share(looks.slice(i*third,(i+1)*third))))).flat();
{
  console.table(rows);
  assert.equal(new Set(rows.map(r=>r.style)).size,looks.length);
  for (const row of rows) {
    const fixed = fallback ? [0,1,6].includes(row.style) : ["bald","buzz","fade","crop","waves360"].includes(row.style);
    if (!fallback) assert.equal(row.rebuilds,0,row.style+" rebuilt while moving");
    // Cornrows lie flat, and from the front only a turn shows the ends move.
    for (const key of row.style==="cornrows" ? ["turn"] : ["turn","headBob","sway","bounce"])
      assert.ok(fixed ? row[key]===0 : row[key]>0, row.style+" "+key);
  }
  console.log("Turn, Head bob, Sway, Bounce and reduced motion passed for "+rows.length+(fallback?" fallback":" People")+" cuts");
}
