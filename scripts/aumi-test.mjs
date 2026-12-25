// After npm run build, run node scripts/aumi-test.mjs. Each size has its own origin and storage.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { setTimeout as wait } from "node:timers/promises";
import { preview } from "vite";
import { MOODS } from "../shared/moves.ts";
import { parseVoiceCommands } from "../src/voicecmd.ts";

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { timeout: 45000 })).stdout.trim();
for (const [name, style] of [["Aumi","aumi"], ["yellow robot","aumi"], ["Lumi","lumi"]]) {
  assert.equal(parseVoiceCommands("switch to " + name).cmds[0]?.id, style);
}

async function suite(width, height, moodCount) {
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const failures = [];
  let checks = 0;
  function check(label, ok) { checks++; if (!ok) failures.push(label); }
  const frame = document.createElement("iframe");
  frame.width = width; frame.height = height;
  frame.src = "/?style=aumi";
  document.body.replaceChildren(frame);
  await new Promise(resolve => frame.onload = resolve);
  const win = frame.contentWindow, doc = win.document, scene = win.broski;
  const el = sel => doc.querySelector(sel);
  const all = sel => [...doc.querySelectorAll(sel)].filter(b => b.offsetWidth > 0);
  scene.debugStill = scene.debugFreeze = scene.blinkHold = true;
  scene.debugScale = 1;
  const canvas = new OffscreenCanvas(240,300);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  // Sample before WebGL discards the frame, using the same crop for every pose.
  function sample(seconds) {
    scene.debugAdvance(seconds);
    return new Promise(resolve => {
      scene.onClipFrame = () => {
        scene.onClipFrame = null;
        const c = scene.canvas, w = Math.min(c.width,c.height*.8);
        ctx.drawImage(c,(c.width-w)/2,0,w,c.height,0,0,240,300);
        resolve(ctx.getImageData(0,0,240,300).data);
      };
    });
  }
  function changed(a,b) {
    let n = 0;
    for (let i=0; i<a.length; i+=4) if (Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]) > 34) n++;
    return n;
  }
  await pause(550);
  check("Open Aumi directly", scene.styleId === "aumi" && !scene.mouthOn && el("#mouthtoggle").disabled);
  check("Explain the lights", el("#mouthnote").textContent.includes("Aumi"));
  const box = scene.headBox();
  check("Room to turn", box.x-box.rx > 10 && box.x+box.rx < width-10);
  el("#wheelbtn").click(); await pause(650);
  const moods = all("#wheelstrip [data-feeling]");
  check("All moods", moods.length === moodCount);
  scene.setFeeling(null);
  const neutral = await sample(2);
  for (const b of moods) {
    b.click();
    const mood = b.dataset.feeling, pixels = await sample(2);
    check(mood, scene.selectedMood === mood && b.getAttribute("aria-pressed") === "true" && (mood === "calm" || changed(neutral,pixels)>25));
    b.click(); check("Clear " + mood, scene.selectedMood === null);
  }
  el("#actbtn").click(); await pause(650);
  const actions = all("#acttray [data-gesture]"), breaths = all("#acttray [data-breath]");
  check("Every shared action", actions.length === 18 && breaths.length === 3);
  for (const b of actions) {
    const id = b.dataset.gesture;
    scene.clearPreview(true); scene.setFeeling("calm");
    const before = await sample(3);
    b.click();
    const active = scene.activeGestures(false).includes(id);
    const seconds = ({ blink:.1, doubleBlink:.1, winkRight:.25, nod:.2, shake:.2, sleep:1.3 })[id] ?? .55;
    const count = changed(before,await sample(seconds));
    check(id + " (" + count + " pixels)", active && count>20 && scene.selectedMood === "calm");
    if (scene.activeGestures(false).includes(id)) b.click();
    check("Stop " + id, !scene.activeGestures(false).includes(id));
  }
  for (const b of breaths) {
    const before = await sample(3);
    b.click();
    check(b.dataset.breath + " breath", scene.breath === b.dataset.breath && changed(before,await sample(.9))>10);
    b.click();
  }
  el("#actclose").click(); await pause(650);
  scene.debugPose = {yaw:.3,pitch:.08,roll:0};
  // The camera eases in rendered frames even when the gesture clock is frozen.
  let quiet = await sample(3);
  for (let i=0; i<90; i++) {
    const previous = quiet;
    quiet = await sample(.05);
    if (changed(previous,quiet) === 0) break;
  }
  scene.setVoiceSource(() => .9);
  const voice = await sample(.5);
  scene.setVoiceSource(null);
  const lit = changed(quiet,voice), rest = changed(quiet,await sample(2));
  check("Lights follow speech (" + lit + ") and settle (" + rest + ")", lit>100 && rest<10);
  scene.debugPose = null;
  scene.setTracking({yaw:.38,pitch:-.1,roll:.15,blinkL:1,blinkR:0,jaw:.46});
  await sample(2);
  check("Follow Copy face", Math.abs(scene.poseState().yaw-.38)<.01 && scene.fw.eyeBlinkLeft>.95 && scene.fw.eyeBlinkRight<.4);
  scene.setTracking(null);
  check("No WebGL error", scene.gl.getError() === 0);
  el("#lookbtn").click(); await pause(400);
  const tile = el("#looktray [data-style=aumi]");
  check("Pick marks Aumi", tile.getAttribute("aria-checked")==="true" && !el("#surface-controls").offsetWidth);
  el("#lookcards").click(); await pause(900);
  check("Cards opens on Aumi", el("#ring-name").textContent === "Aumi");
  el("#ring-name").click(); await pause(450);
  check("Card opens the live avatar", scene.styleId === "aumi" && el("#ring").hidden && !scene.covered);
  let url;
  Object.defineProperty(win.navigator,"clipboard",{value:{writeText:async text => { url=new URL(text); }}});
  el("#copy-look").click(); await pause(100);
  check("Copy look link", url?.searchParams.get("style") === "aumi");
  return {width, checks, failures};
}

for (const [w,h] of [[390,844],[1280,800]]) {
  const server = await preview({ configFile:false, build:{outDir:process.argv[2] ?? "dist"}, preview:{host:"127.0.0.1",port:0} });
  let tab;
  try {
    tab = await bear("open","http://127.0.0.1:" + server.httpServer.address().port + "/visi-license.txt","--id");
    await bear("eval",tab,`(${suite})(${w},${h},${MOODS.length}).then(r=>window.done=r,e=>window.done={failures:[e.stack]});1`);
    let finished = false;
    for (let i = 0; i < 90; i++) {
      await wait(1000);
      const result = JSON.parse(await bear("eval",tab,"window.done ?? null"));
      if (!result) continue;
      finished = true;
      console.log(result);
      if (result.failures.length) process.exitCode = 1;
      break;
    }
    assert.ok(finished, "Aumi timed out at " + w);
  } finally {
    if (tab) await bear("close",tab);
    await server.close();
  }
}
