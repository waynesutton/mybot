// node scripts/people-timeline-test.mjs <local preview port>
// Compare the same still pose within one browser run. No reference photos needed.
import { execFileSync } from "node:child_process";
import { defaultPerson, portraits } from "../src/person-params.ts";

async function timeline(name, look) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; i < 160 && !window.__personReal?.builds; i++) await wait(50);
  const scene = window.broski;
  if (!scene?.realActive()) throw Error("People renderer unavailable");
  // Hold breathing, gaze and camera movement so the round trip only measures age.
  cancelAnimationFrame(scene.raf);
  scene.debugFreeze = scene.debugStill = scene.blinkHold = true;
  scene.debugScale = .4;
  scene.debugPose = { yaw: 0, roll: 0, pitch: 0 };
  scene.setSideInset(0, true);
  scene.setHeadRegion(null);
  scene.focus("face");
  scene.camT.c = [...scene.camT.t];
  scene.setFeeling(null);
  scene.setCamera(0, 0, 4.2);
  scene.debugAdvance(3);

  async function capture(settings) {
    const builds = scene.personStats().builds;
    const p = { ...look, ...settings };
    scene.setPerson(p);
    scene.pump();
    for (let i = 0; i < 100 && scene.personStats().builds === builds; i++) await wait(25);
    if (scene.personStats().builds === builds) throw Error(name + " did not update");
    scene.fr = { s: 1, y: 0 };
    scene.pump();
    const pending = scene.capture();
    scene.pump();
    const image = await pending;
    if (scene.gl.getError() || window.__personReal.error) throw Error("WebGL error on " + name);
    const current = scene.getPerson();
    for (const key of Object.keys(p)) if (current[key] !== p[key]) throw Error(name + " changed " + key);
    return image.px.slice();
  }

  function diff(a, b) {
    if (a.length !== b.length) throw Error("Camera size changed");
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i]-b[i]) + Math.abs(a[i+1]-b[i+1]) + Math.abs(a[i+2]-b[i+2]) > 8) changed++;
    }
    return changed;
  }

  await capture({ age: 44 });
  await wait(950);
  const start = await capture({ age: 21 });
  let prior = start;
  for (const age of [35, 50, 65, 80, 100]) {
    const next = await capture({ age });
    if (diff(prior, next) < 50) throw Error(name + " barely changed at " + age);
    prior = next;
  }
  const soft = await capture({ age: 65, ageLines: 20 });
  const lines = await capture({ age: 65, ageLines: 80 });
  const silver = await capture({ age: 65, ageLines: 80, greyHair: 90 });
  const end = await capture({ age: 21 });
  if (diff(soft, lines) < 40 || diff(lines, silver) < 40) throw Error(name + " missing detail at 65");
  const drift = diff(start, end);
  if (drift > 5) throw Error(name + " changed by " + drift + " pixels on return to 21");
  return name + " passed six ages and both controls, " + drift + " pixels changed on return";
}

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 30000 }).trim();
const tab = bear("open", "http://127.0.0.1:" + Number(process.argv[2] ?? 5173) + "/?style=person", "--id");
try {
  for (const name of ["John", "Darius", "Mei", "Imani", "Dev", "Iris"]) {
    const look = { ...defaultPerson(), ...portraits[name] };
    bear("eval", tab, "window.timeline = (" + timeline + ")(" + JSON.stringify(name) + "," + JSON.stringify(look) + "); true");
    let result = "";
    for (let i = 0; i < 15 && !result; i++) {
      result = bear("eval", tab, 'Promise.race([timeline,new Promise(r=>setTimeout(()=>r("waiting"),4000))])');
      if (result.includes("waiting")) result = "";
    }
    if (!result.includes("passed six ages")) throw Error(name + " timeline failed. " + result);
    console.log(result);
  }
} finally { bear("close", tab); }
