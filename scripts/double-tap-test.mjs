// node scripts/double-tap-test.mjs <port or site URL>
// One tap smiles. A double tap nods, never smiles, and resets the view.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const address = process.argv[2] || "5391";
const base = /^\d+$/.test(address) ? "http://127.0.0.1:" + address : new URL(address).origin;
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 90000 }).trim();

async function taps(width, height, pointerType, styles) {
  const frame = document.createElement("iframe");
  frame.style.border = 0; frame.width = width; frame.height = height;
  document.body.replaceChildren(frame);
  await new Promise(resolve => { frame.onload = resolve; frame.src = "/?style=feelings"; });
  const w = frame.contentWindow;
  for (let i = 0; i < 200 && !w.broski; i++) await new Promise(r => setTimeout(r, 50));
  const b = w.broski, c = b.canvas, out = {};
  b.debugFreeze = b.debugStill = b.blinkHold = true;
  c.setPointerCapture = () => {};
  // Drive the clock by hand so a background tab or a slow frame can't stretch a tap.
  let now = 1000, timers = [], id = 0;
  w.setTimeout = (run, ms = 0) => { timers.push({ id: ++id, run, at: now + ms }); return id; };
  w.clearTimeout = which => { timers = timers.filter(t => t.id !== which); };
  Object.defineProperty(w.performance, "now", { value: () => now });
  let smiled = 0, low = 0, high = 0;
  const pass = ms => {
    for (let left = ms; left > 0; left -= 50) {
      now += Math.min(50, left);
      const due = timers.filter(t => t.at <= now); timers = timers.filter(t => t.at > now);
      due.forEach(t => t.run());
      b.debugAdvance(.05);
      const active = b.activeGestures();
      if (active.includes("smile")) smiled++;
      low = Math.min(low, b.pose.pitch); high = Math.max(high, b.pose.pitch);
    }
  };
  const send = (type, x, y) => {
    const e = new w.PointerEvent(type, { pointerId: 1, pointerType, clientX: x, clientY: y, bubbles: true });
    Object.defineProperty(e, "timeStamp", { value: now });
    c.dispatchEvent(e);
  };
  const tap = (x, y) => { send("pointerdown", x, y); now += 40; send("pointerup", x, y); };
  const fresh = () => { b.setFeeling("calm"); pass(4000); b.recenterView(); pass(1500); b.pump(); smiled = low = high = 0; };
  const turn = () => { b.orbit(80, 0); return Math.abs(b.cameraState().yaw) > .1; };
  const result = () => ({ active: b.activeGestures(), smiled, swing: high - low, reset: Math.abs(b.cameraState().yaw) < .01 });
  for (const style of styles) {
    b.setStyle(style); fresh();
    const r = out[style] = {}, box = c.getBoundingClientRect();
    let head = b.headBox();
    const hx = () => (head = b.headBox(), box.left + head.x), hy = () => box.top + head.y;
    r.placed = head.x > 50 && head.y > 50 && head.rx > 20;
    // Lumi's head spins, so tap beside it for the shared behavior.
    const x = () => style === "lumi" ? box.left + 12 : hx(), y = () => style === "lumi" ? box.top + 12 : hy();

    r.turned = turn(); tap(x(), y()); pass(250); r.waiting = result(); pass(150); r.single = result();
    fresh(); turn(); tap(x(), y()); pass(140); tap(x(), y()); pass(150); r.quickStart = result(); pass(1000); r.quick = result();
    fresh(); turn(); tap(x(), y()); pass(450); const begun = b.activeGestures(); smiled = 0; tap(x(), y()); pass(300); r.slow = { begun, ...result() };
    fresh(); turn(); tap(x(), y()); pass(140); tap(x() + 90, y()); pass(400); r.apart = result();
    fresh(); send("pointerdown", x(), y()); send("pointermove", x() + 60, y()); send("pointerup", x() + 60, y()); pass(500); r.drag = result();
    fresh(); turn(); c.dispatchEvent(new w.MouseEvent("dblclick", { clientX: x(), clientY: y(), bubbles: true })); pass(150); r.fallback = result();
    fresh(); b.perform("sleep"); pass(1000); tap(x(), y()); r.awake = !b.isAsleep(); pass(1500);
    if (style === "lumi") { fresh(); turn(); tap(hx(), hy()); pass(140); tap(hx(), hy()); pass(150); r.head = result(); }
    r.error = b.gl.getError();
  }
  return JSON.stringify(out);
}

const groups = [["feelings", "broski", "clay", "joystick"], ["person", "alloy", "visor", "visi"], ["baymax", "lumi", "sila", "orb", "2x", "aumi"]];
let checks = 0;
for (const [width, height, pointer] of [[390, 844, "touch"], [1280, 800, "mouse"]]) for (const styles of groups) {
  const tab = bear("open", base + "/visi-license.txt", "--id");
  let all;
  try { all = JSON.parse(bear("eval", tab, `(${taps})(${width},${height},"${pointer}",${JSON.stringify(styles)})`)); }
  finally { bear("close", tab); }
  for (const [style, r] of Object.entries(all)) {
    const check = (ok, name) => { checks++; assert.ok(ok, `${width}px ${style}: ${name} ${JSON.stringify(r)}`); };
    const nods = r => r.active.includes("nod") && !r.active.includes("smile");
    check(r.placed, "the head is on screen");
    check(r.turned && !r.waiting.smiled, "a single tap waits for a second");
    check(r.single.active.includes("smile") && !r.single.active.includes("nod") && !r.single.reset, "a single tap smiles and keeps the view");
    check(nods(r.quickStart) && r.quickStart.reset, "a double tap nods and resets the view");
    check(r.quick.smiled === 0, "a double tap never smiles");
    check(r.quick.swing > .05, "the head moves");
    check(r.slow.begun.includes("smile") && nods(r.slow) && r.slow.smiled === 0, "a slow double tap swaps the smile for a nod");
    check(!r.apart.active.includes("nod") && !r.apart.reset, "taps in two places don't nod");
    check(!r.drag.active.length, "a drag does nothing");
    check(nods(r.fallback) && r.fallback.reset, "a double click alone nods");
    check(r.awake, "a tap wakes a sleeping avatar at once");
    if (style === "lumi") check(r.head.active.includes("spin") && !r.head.active.includes("nod") && r.head.smiled === 0, "Lumi's head still spins");
    check(r.error === 0, "WebGL");
  }
}
console.log(checks + " tap checks passed on " + groups.flat().length + " styles at phone and desktop sizes");
