// Exercise the real scene in a local browser frame with synthetic readings only.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:47464/");
assert.ok(["localhost","127.0.0.1"].includes(origin.hostname), "Use a local preview");
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding:"utf8", timeout:45000 }).trim();

async function test() {
  const b = window.broski, find = id => document.getElementById(id);
  const button = find("tiltbtn"), full = document.querySelector("#person [data-focus=full]");
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const pressed = () => button.getAttribute("aria-pressed") === "true";
  let checks = 0, requests = 0, hidden = false, angle = 0;
  const check = (name, value) => { if (!value) throw Error(name); checks++; };
  const sensor = requestPermission => Object.defineProperty(window, "DeviceOrientationEvent", {
    configurable: true, value: requestPermission === null ? undefined : { requestPermission }
  });
  const emit = (alpha, beta, gamma) => {
    dispatchEvent(Object.assign(new Event("deviceorientation"), { alpha, beta, gamma }));
    b.debugAdvance(1.2);
    return b.poseState();
  };
  const centered = p => Math.abs(p.yaw) < .03 && Math.abs(p.pitch) < .03;
  async function tap() {
    find("morebtn").click();
    check("Tilt visible under More", button.offsetHeight >= 44 && button.closest("#moremenu"));
    button.click();
    await wait(20);
  }
  Object.defineProperty(document, "hidden", { configurable:true, get:() => hidden });
  Object.defineProperty(screen.orientation, "angle", { configurable:true, get:() => angle });
  b.debugFreeze = true;
  b.blinkHold = true;
  b.setFeeling("calm");
  check("Off by default", !pressed() && !b.canRecenter);
  sensor(null);
  await tap();
  check("Unsupported", !pressed() && find("toast").textContent.includes("sensor"));
  sensor(async () => { requests++; return "denied"; });
  await tap();
  check("Denied", requests===1 && !pressed() && find("toast").textContent.includes("Allow motion"));
  let grant;
  sensor(() => new Promise(resolve => { grant=resolve; }));
  await tap();
  check("Tilt can be cancelled during permission",pressed());
  await tap();
  grant("granted");
  await wait(20);
  check("Late grant stays off", !pressed() && !b.canRecenter);
  sensor(async () => { throw Error("Permission unavailable"); });
  await tap();
  check("Error", !pressed() && find("toast").textContent.includes("browser"));
  sensor(async () => { requests++; return "granted"; });
  await tap();
  check("Granted", requests===2 && pressed() && find("moremenu").hidden);
  emit(null,null,null);
  check("No pose from null readings", !b.canRecenter);
  check("Calibrate upright", centered(emit(359,90,0)) && b.canRecenter);
  check("Wrap around north", centered(emit(0,90,0)));
  check("Portrait right", emit(20,90,0).yaw > .35);
  check("Portrait up", emit(359,70,0).pitch > .22);
  full.click();
  check("Full recenters while still enabled", pressed() && centered(emit(359,70,0)));
  check("New center", emit(359,90,0).pitch < -.22);
  b.joystick(-1,0);
  check("Manual override", emit(20,70,0).yaw < -.4);
  b.joystickRelease();
  check("Resume on release", emit(20,70,0).yaw > .32);
  b.setTracking({ yaw:-.4, pitch:0, roll:0, blinkL:0, blinkR:0, jaw:0 });
  check("Copy face takes priority", emit(20,70,0).yaw < -.35);
  b.setTracking(null);
  check("Resume after Copy face", emit(20,70,0).yaw > .32);
  hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  emit(30,70,0);
  check("Background paused", !b.canRecenter && pressed());
  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  check("Recenter on return, no prompt", centered(emit(0,0,0)) && requests===2);
  check("Wrist twist", emit(330,0,0).yaw > .3);
  frameElement.width = 844;
  frameElement.height = 390;
  angle = 90;
  await wait(300);
  check("Landscape center", centered(emit(null,0,0)) && pressed());
  check("Landscape right", emit(null,20,0).yaw > .35);
  check("Landscape up", emit(null,0,20).pitch > .22);
  angle = 270;
  check("Reverse landscape", centered(emit(0,0,0)) && emit(0,-20,0).yaw > .35);
  frameElement.width = 932;
  frameElement.height = 430;
  await wait(250);
  check("Large phone rotation keeps Tilt", pressed() && emit(0,-20,0).yaw > .35 && requests===2);
  angle = 0;
  frameElement.width = 390;
  frameElement.height = 844;
  await wait(300);
  emit(0,0,0);
  for (const style of [...find("styles").children].map(el => el.dataset.style)) {
    b.setStyle(style);
    check(style+" responds", emit(0,0,21).yaw > .35 && emit(0,0,-21).yaw < -.35);
  }
  await tap();
  emit(0,0,19);
  check("Off discards motion", !pressed() && !b.canRecenter && requests===2);
  sensor(undefined);
  await tap();
  emit(null,null,null);
  await wait(5250);
  check("No sensor readings", !pressed() && find("toast").textContent.includes("No motion"));
  frameElement.width = 1400;
  frameElement.height = 900;
  await wait(250);
  find("gear").click();
  find("tab-settings").click();
  check("Hidden for desktop pointer", !button.offsetHeight && !find("pane-settings").hidden);
  check("No WebGL errors", b.gl.getError()===0);
  return checks;
}

const id = bear("open", new URL("/visi-license.txt",origin).href, "--id");
try {
  const ready = bear("eval", id, `(async()=>{
    const f=document.createElement("iframe");
    f.id="app"; f.width=390; f.height=844; f.src="/?style=person";
    document.body.replaceChildren(f);
    for(let i=0;i<160;i++){
      if(f.contentWindow.broski && f.contentWindow.__personReal?.ready) return true;
      await new Promise(r=>setTimeout(r,80));
    }
    return false;
  })()`);
  assert.equal(ready,"true","People is unavailable");
  const count = bear("eval",id,"app.contentWindow.eval("+JSON.stringify("("+test+")()")+")");
  assert.ok(Number(count)>=30,count);
  console.log(count, "simulated phone tilt checks passed");
} finally {
  bear("close",id);
}
