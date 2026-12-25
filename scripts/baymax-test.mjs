// node scripts/baymax-test.mjs [local preview port|prod]
// Sample the built WebGL canvas. Camera and voice inputs are synthetic.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const target = process.argv[2] || "47532";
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
  const key = "broski-style", saved = localStorage.getItem(key);
  let checks = 0;
  function check(test, label) {
    if (!test) throw Error(width + " / " + label);
    checks++;
  }
  async function open(query) {
    await new Promise(resolve => { frame.onload = resolve; frame.src = "/" + query; });
    for (let i = 0; i < 120 && !w.broskiLive; i++) await wait(50);
    const b = w.broski;
    b.debugStill = b.debugFreeze = b.blinkHold = true;
    b.debugScale = .65;
    b.bgOn = false;
    return b;
  }
  try {
    let b = await open("?style=clay");
    const row = "#acttray .baymax-actions";
    check(get(row).hidden, "arm controls hidden on Clay");
    click("#lookbtn");
    await wait(300);
    const tile = get("#looktray [data-style=baymax]");
    const rect = tile.getBoundingClientRect();
    check(rect.left >= 0 && rect.right <= width && rect.height >= 44 && tile.scrollWidth <= tile.clientWidth+1, "Look tile fits");
    tile.click();
    check(b.styleId === "baymax" && localStorage.getItem(key) === "baymax", "Look saves Baymax");
    check(b.activeGestures().includes("wave") !== w.matchMedia("(prefers-reduced-motion: reduce)").matches, "entry wave respects reduced motion");
    check(!b.mouthOn && get("#mouthtoggle").disabled && get("#surface-controls").hidden, "mouthless controls");
    click("#actbtn");
    b.debugAdvance(1.2);
    await wait(550);
    b.pump();
    const tray = get("#acttray").getBoundingClientRect(), head = b.headBox();
    check(tray.width > 0 && tray.left >= 0 && tray.right <= width + 1 && tray.bottom <= height, "Act fits");
    check(head.y-head.ry > 0 && (head.y+head.ry < tray.top || head.x+head.rx < tray.left), "Act leaves room for the face");
    for (const button of get(row).children) {
      const r = button.getBoundingClientRect();
      check(r.height >= 44 && r.top >= tray.top && r.bottom <= tray.bottom && button.scrollWidth <= button.clientWidth+1, button.textContent + " fits");
    }
    click(row + " button:last-child");
    check(!b.activeGestures(false).includes("wave"), "entry wave is independent of pressed controls");
    check(b.showingBody && w.document.querySelectorAll('.baymax-actions [aria-pressed=true]').length === 3, "Full body stays in sync");
    click("#actbtn");
    b.debugAdvance(5);
    await wait(600);

    // Read pixels immediately after drawing. The WebGL canvas discards its back buffer on presentation.
    const h = 400, cols = Math.round(h*width/height);
    const ctx = new OffscreenCanvas(cols,h).getContext("2d", { willReadFrequently: true });
    function render(seconds = 1.6) {
      b.debugAdvance(seconds);
      b.pump();
      ctx.drawImage(b.canvas,0,0,cols,h);
      const rgba = ctx.getImageData(0,0,cols,h).data;
      let hash = 0, shell = 0, blue = 0, clipped = false;
      for (let i = 0; i < rgba.length; i += 4) {
        hash = Math.imul(hash,31) + rgba[i];
        if (rgba[i+1] <= 90 || rgba[i+3] < 150) continue;
        if (rgba[i+2]-rgba[i] > 54) blue++;
        const x = (i/4) % cols, y = Math.floor(i/4/cols);
        if (!x || x === cols-1 || !y || y === h-1) clipped = true;
        shell++;
      }
      check(b.gl.getError() === 0 && shell > 400, "visible WebGL figure");
      return { hash, shell, blue, clipped };
    }
    const angles = new Set();
    for (const yaw of [0,.55,-1.57,3.14]) {
      b.setCamera(yaw,.06,5.2);
      const view = render();
      check(!view.clipped, "full silhouette at " + yaw);
      angles.add(view.hash);
    }
    check(angles.size === 4, "four distinct views");
    b.setCamera(0,.06,11);
    check(!render().clipped, "wide zoom stays inside the camera range");
    b.setCamera(0,.06,5.2);
    const rest = render();
    const action = name => click(row + " [data-gesture=" + name + "]");
    action("wave");
    const wave = render(1.2);
    check(b.activeGestures().includes("wave") && wave.hash !== rest.hash && !wave.clipped, "wave");
    action("fistBump");
    const fist = render(1.2), fan = render(.9);
    check(!b.activeGestures().includes("wave") && b.activeGestures().includes("fistBump") && fist.hash !== fan.hash, "fist interrupts wave then opens");
    action("hug");
    const hug = render(1.7);
    check(b.activeGestures().includes("hug") && !hug.clipped && new Set([wave.hash,fist.hash,fan.hash,hug.hash]).size === 4, "distinct gestures");
    render(5);
    check(!b.activeGestures().length, "gesture releases");
    b.resetView();
    render();
    await wait(500);
    check(!b.showingBody && get(row + " button:last-child").ariaPressed === "false", "reset returns to portrait");
    const moods = new Set();
    const moodButtons = [...w.document.querySelectorAll("#feelbtns [data-feeling]")];
    for (const button of moodButtons) {
      b.setFeeling(button.dataset.feeling);
      moods.add(render().hash);
    }
    check(moodButtons.length >= 23 && moods.size === moodButtons.length, "every mood renders differently: " + moods.size + " of " + moodButtons.length);
    b.setFeeling(null);
    const quiet = render();
    b.setVoiceLevel(.93);
    check(render().blue > quiet.blue + 4 && b.mouthState().vis < .01, "speech lights the chest without adding a mouth");
    b.setVoiceLevel(null);
    check(render().blue === quiet.blue, "lamp fades on silence");
    b.setTracking({ yaw:.48,pitch:.18,roll:.12,blinkL:1,blinkR:0,jaw:.8 });
    const tracked = render();
    check(b.poseState().yaw > .4 && b.faceWeights().eyeBlinkLeft > .85 && tracked.hash !== quiet.hash && tracked.blue > quiet.blue, "Copy face turn, blink and jaw");
    b.setTracking(null);
    b.setMouth(true);
    b.showBody(true);
    b.perform("hug");
    click("#styles [data-style=broski]"); click("[data-finish=clay]");
    check(b.mouthOn && !b.showingBody && !b.activeGestures().includes("hug") && get(row).hidden, "leaving restores mouth and clears arms and framing");
    b.perform("wave");
    check(!b.activeGestures().includes("wave"), "other looks ignore arm actions");
    b.reducedMotion = { matches:true };
    const keys = [...get("#styles").children].map(tile => tile.dataset.style);
    b.setStyle(keys[keys.indexOf("baymax") - 1]);
    get("#styles").dispatchEvent(new w.KeyboardEvent("keydown",{ key:"ArrowRight", bubbles:true }));
    check(b.styleId === "baymax" && !b.activeGestures().includes("wave"), "keyboard selection without auto motion");
    b = await open("");
    check(b.styleId === "baymax" && !b.showingBody, "saved selection");
    b = await open("?style=baymax&view=full");
    check(b.styleId === "baymax" && b.showingBody, "full body deep link");
    return checks;
  } finally {
    frame.remove();
    if (saved === null) localStorage.removeItem(key);
    else localStorage.setItem(key,saved);
  }
}

const tab = bear("open", base + "/visi-license.txt", "--id");
try {
  for (const [width,height] of [[390,844],[320,568],[844,390],[1280,800]]) {
    const result = bear("eval",tab,"(" + verify + ")(" + width + "," + height + ")");
    assert.ok(Number(result) > 40, result);
    console.log(width + "×" + height + " passed " + result + " Baymax checks");
  }
} finally { bear("close",tab); }
