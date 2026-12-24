// node scripts/zoom-test.mjs <port or site URL>
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";

const address = process.argv[2] || "48465";
const base = /^\d+$/.test(address) ? "http://127.0.0.1:" + address : new URL(address).origin;
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 90000 }).trim();

async function verify(width, height, looks) {
  const frame = document.createElement("iframe");
  frame.width = width;
  frame.height = height;
  document.body.replaceChildren(frame);
  await new Promise(resolve => { frame.onload = resolve; frame.src = "/?style=feelings"; });
  const w = frame.contentWindow, b = w.broski, c = b.canvas;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  // The camera eases by at most 50 ms per drawn frame, so a slow People
  // frame leaves it moving well past any fixed delay. Wait until the lens
  // has reached its target and the head has stopped moving on screen.
  async function settle(stage) {
    const deadline = performance.now() + 8000;
    let prev = b.headBox(), stable = 0;
    while (performance.now() < deadline) {
      // A hidden tab draws no frames. The timer keeps the deadline working.
      await Promise.race([new Promise(resolve => w.requestAnimationFrame(resolve)), wait(500)]);
      const box = b.headBox();
      const still = Math.hypot(box.x-prev.x, box.y-prev.y, box.rx-prev.rx) < .035;
      const focused = Math.abs(b.cameraNow().dist / b.cameraState().dist - 1) < .001;
      stable = still && focused && box.rx > 0 ? stable+1 : 0;
      if (stable >= 3) return box;
      prev = box;
    }
    throw Error(width + " / " + b.styleId + " / camera did not settle after " + stage);
  }
  b.debugStill = b.debugFreeze = b.blinkHold = true;
  b.debugScale = .55;
  let count = 0;
  function check(ok, name) {
    if (!ok) throw Error(width + " / " + b.styleId + " / " + name);
    count++;
  }
  for (const look of looks) {
    b.setStyle(look);
    b.debugAdvance(3);
    const ready = () => b.isPortrait ? b.realActive() : look !== "visi" || b.visi;
    for (const deadline = performance.now() + 10000; !ready() && performance.now() < deadline;) await wait(50);
    check(ready(), "renderer ready");
    const start = await settle("style change"), rect = c.getBoundingClientRect();
    const initial = b.cameraState().dist;
    const x = rect.left + start.x, y = rect.top + start.y;
    const touch = (type, id, dx) => c.dispatchEvent(new w.PointerEvent("pointer"+type,
      {pointerType:"touch", pointerId:id, clientX:x+dx, clientY:y, bubbles:true}));
    c.setPointerCapture = () => {};
    try {
      touch("down",1,-15); touch("down",2,15);
      touch("move",1,-60); touch("move",2,60);
      touch("up",1,-60); touch("move",2,70); touch("up",2,70);
    } finally { delete c.setPointerCapture; }
    // The input sets its target at once. The drawn frame follows it.
    check(Math.abs(initial/b.cameraState().dist-4)<.001, "4x pinch target");
    const pinched = await settle("pinch");
    check(Math.abs(pinched.rx/start.rx-4)<.08 && b.cameraState().yaw===0, "4x pinch without orbit");
    check(Math.hypot(pinched.x-start.x,pinched.y-start.y)<5, "pinch midpoint");
    c.dispatchEvent(new w.WheelEvent("wheel",{clientX:x,clientY:y,deltaY:-2400,cancelable:true}));
    check(Math.abs(initial/b.cameraState().dist-16)<.001, "16x wheel target");
    const close = await settle("wheel");
    check(Math.abs(close.rx/start.rx-16)<.2 && b.canRecenter, "16x wheel zoom");
    check(Math.hypot(close.x-start.x,close.y-start.y)<9, "wheel focus");
    check(b.gl.getError()===0, "WebGL");
    c.dispatchEvent(new w.MouseEvent("dblclick",{bubbles:true}));
    check(Math.abs(b.cameraState().dist-initial)<.001, "reset target");
    const reset = await settle("reset");
    check(!b.canRecenter && Math.abs(reset.rx/start.rx-1)<.05, "double click restores size");
  }
  return count;
}

for (const [width,height] of [[390,844],[1280,800]]) {
  const tab = bear("open",base+"/visi-license.txt","--id");
  try {
    let result = 0;
    for (const looks of [["feelings","broski","clay"],["joystick","person","alloy"],["visor","visi","baymax","lumi","2x","aumi"]]) {
      // One browser call ends after 20 s. Start the run, then ask for the result.
      const run = js => bear("eval",tab,js);
      run(`window.zoomResult=null; void (${verify})(${width},${height},${JSON.stringify(looks)})
        .then(count => window.zoomResult={count}, error => window.zoomResult={error:String(error.message || error)})`);
      const deadline = Date.now()+180000;
      while (run("!!window.zoomResult") !== "true") {
        if (Date.now() > deadline) throw Error("Zoom timed out for "+width+" / "+looks.join(", "));
        await pause(500);
      }
      const {count,error} = JSON.parse(run("JSON.stringify(window.zoomResult)"));
      if (error) throw Error(error);
      result += count;
    }
    assert.equal(result,120);
    console.log(width, result, "zoom checks passed");
  } finally { bear("close",tab); }
}
