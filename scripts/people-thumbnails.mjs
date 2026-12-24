// node scripts/people-thumbnails.mjs http://127.0.0.1:47467/
// Render the People editor's starting looks in their display order.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { defaultPerson, portraits } from "../src/person-params.ts";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:47467/");
assert.ok(["127.0.0.1", "localhost"].includes(origin.hostname), "Use a local preview");
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], {
  encoding: "utf8", maxBuffer: 1e6, timeout: 90000,
}).trim();
const looks = Object.entries(portraits).map(([name,params]) => ({name,params:{...defaultPerson(),...params}}));

async function render(looks) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = document.createElement("iframe");
  frame.width = frame.height = 440;
  frame.src = "/?style=person";
  document.body.replaceChildren(frame);
  const win = frame.contentWindow;
  for (let i=0; i<200 && !win.__personReal?.ready; i++) await wait(60);
  if (!win.__personReal?.ready) throw Error("People renderer unavailable");
  const scene = win.broski;
  scene.debugStill = scene.debugFreeze = scene.blinkHold = true;
  scene.debugPose = {yaw:0, pitch:0, roll:0};
  scene.bgOn = true;
  scene.setCamera(0,.03,5.6);

  const size = 192;
  const sheet = document.createElement("canvas");
  sheet.width = 4*size;
  sheet.height = Math.ceil(looks.length/4)*size;
  const ctx = sheet.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#efeee7";
  ctx.fillRect(0,0,sheet.width,sheet.height);
  for (const [i,{name,params}] of looks.entries()) {
    // Show Sienna's closed resting lips even in the small picker.
    scene.setFeeling(name === "Sienna" ? "calm" : "warm");
    // The real mesh and hair rebuild together after the editor debounce.
    const builds = scene.personStats().builds;
    const changed = JSON.stringify(scene.getPerson())!==JSON.stringify(params);
    scene.setPerson(params);
    if (changed) {
      for (let k=0; k<80 && scene.personStats().builds===builds; k++) await wait(35);
      if (scene.personStats().builds===builds) throw Error("No mesh update for "+name);
    }
    scene.debugPose = null;
    scene.debugAdvance(1.8);
    scene.debugPose = {yaw:0, pitch:0, roll:0};
    await new Promise(resolve => {
      scene.onClipFrame = () => {
        scene.onClipFrame = null;
        const view = scene.canvas;
        const edge = view.width*.59;
        ctx.drawImage(view,(view.width-edge)/2,view.height*.067,edge,edge,i%4*size,Math.floor(i/4)*size,size,size);
        resolve();
      };
    });
    if (scene.canvas.getContext("webgl2").getError()) throw Error("Could not draw "+name);
  }
  window.portraitData = sheet.toDataURL("image/webp",.9).split(",")[1];
  return window.portraitData.length;
}

const id = bear("open", new URL("/visi-license.txt",origin).href, "--id");
try {
  const run = expr => bear("eval",id,expr);
  // The whole sheet can take longer than BrowserBear's 20-second command limit.
  run("window.sheetReady=("+render+")("+JSON.stringify(looks)+"); true");
  let length = 0;
  for (let i=0; i<18 && !length; i++)
    length = Number(run("Promise.race([sheetReady,new Promise(resolve=>setTimeout(()=>resolve(0),5000))])"));
  assert.ok(length>0, "Missing portrait data");
  let data = "";
  for (let pos=0; pos<length; pos+=70000)
    data += run("portraitData.slice("+pos+","+(pos+70000)+")").replaceAll('"',"");
  assert.equal(data.length,length);
  const webp = Buffer.from(data,"base64");
  assert.equal(webp.toString("ascii",8,12),"WEBP");
  writeFileSync(new URL("../public/person-real/portraits.webp",import.meta.url),webp);
  console.log(looks.length+" portraits, "+webp.length+" bytes");
} finally {
  bear("close",id);
}
