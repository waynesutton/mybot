// 1.22.3: one-at-a-time modes. Emote conflicts with Copy face and Chat (both directions); the rest combine.
// Desktop + iPhone 13 emulation, Chrome fake camera and mic, fake SpeechRecognition.  usage: node scripts/v35-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v35-"; const T = "/workspace/broski-3d-site-test/";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const guard = () => {
  window.__streams = [];
  const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { const s = await g(c); window.__streams.push(s); return s; };
  window.__tl = []; { let was = false, t0 = 0; setInterval(() => { const t = document.getElementById("toast"); const on = !!t && t.classList.contains("on"); if (on && !was) t0 = performance.now(); if (!on && was) window.__tl.push(Math.round(performance.now() - t0)); was = on; }, 15); }
  window.__sr = { running: 0, starts: 0 };
  class FakeSR { constructor() { this.on = false; } start() { if (this.on) throw new Error("already"); this.on = true; window.__sr.running++; window.__sr.starts++; } stop() { this.abort(); } abort() { if (this.on) { this.on = false; window.__sr.running--; } } }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
};
const sleep = (p, ms) => p.waitForTimeout(ms);
const MSG = (a, b) => a + " is off. Only one of " + a + " and " + b + " can run at a time.";
const IDS = ["emotebtn", "cambtn", "earbtn", "clonebtn"];

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const ctxOpts = mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } };
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + T + "clone-face.y4m"] });
  const ctx = await b.newContext(ctxOpts); await ctx.grantPermissions(["camera", "microphone"]); await ctx.addInitScript(guard);
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/TensorFlow|INFO:|GPU stall/.test(m.text())) errs.push(m.text()); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const waitFor = (fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);
  // pressed map + live resources
  const st = () => page.evaluate((ids) => {
    const pr = {}; for (const id of ids) pr[id] = document.getElementById(id).getAttribute("aria-pressed") === "true";
    const live = window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live");
    const t = document.getElementById("toast");
    return { pr, v: live.filter((t) => t.kind === "video").length, a: live.filter((t) => t.kind === "audio").length, sr: window.__sr.running, toast: t ? t.textContent : null, toastOn: !!t && t.classList.contains("on"), emote: !document.getElementById("emote").hidden, cam: window.broskiLive.mimicState(), ear: window.broskiLive.earOn(), mouth: window.broski.mouthOn };
  }, IDS);
  const onSet = (s) => Object.entries(s.pr).filter(([, v]) => v).map(([k]) => k.replace("btn", "")).sort().join("+") || "none";
  const reset = async () => { // everything off between cases
    await page.evaluate(() => { if (window.broskiLive.mimicState() !== "off") document.getElementById("cambtn").click(); if (window.broskiLive.earOn()) document.getElementById("earbtn").click(); if (!document.getElementById("emote").hidden) document.getElementById("em-close").click(); });
    await sleep(page, 500); await waitFor(() => !document.getElementById("toast").classList.contains("on"), null, 4000);
  };
  const camOn = async () => { await tap("#cambtn"); await waitFor(() => window.broskiLive.mimicState() === "on", null, 30000); };
  await page.goto(base, { waitUntil: "networkidle" }); await sleep(page, 900);
  const eyesY = await page.evaluate(() => window.broski.headBox().y);

  // ---------- Emote -> others ----------
  await tap("#emotebtn"); await sleep(page, 400);
  let s = await st(); ok(tag("Emote on: only Emote pressed, no camera or mic running"), onSet(s) === "emote" && s.emote && s.v === 0 && s.a === 0 && s.toast === "", JSON.stringify({ on: onSet(s), v: s.v, a: s.a }));
  await tap("#cambtn"); s = await st();
  ok(tag("Emote -> Copy face: Emote exits at once, only Copy face pressed"), onSet(s) === "cam" && !s.emote, onSet(s));
  ok(tag("toast says: " + MSG("Type", "Copy face")), s.toast === MSG("Type", "Copy face") && s.toastOn, s.toast);
  const tb = await page.evaluate(() => { const t = document.getElementById("toast"), r = t.getBoundingClientRect(), bar = document.getElementById("topbar").getBoundingClientRect(); const cs = getComputedStyle(t); return { role: t.getAttribute("role"), live: t.getAttribute("aria-live"), pe: cs.pointerEvents, top: r.top, bottom: r.bottom, l: r.left, r: r.right, barB: bar.bottom, vw: innerWidth, op: cs.opacity }; });
  ok(tag("toast is a polite live region (role=status), does not block taps"), tb.role === "status" && tb.live === "polite" && tb.pe === "none", JSON.stringify(tb));
  ok(tag("toast sits just under the top bar, inside the screen, above Broski's eyes"), tb.top >= tb.barB && tb.l >= 0 && tb.r <= tb.vw && tb.bottom < eyesY, JSON.stringify({ top: tb.top, bottom: tb.bottom, barB: tb.barB, eyesY }));
  await waitFor(() => window.broskiLive.mimicState() === "on", null, 30000); s = await st();
  ok(tag("Copy face camera is running: 1 video track, 0 audio"), s.v === 1 && s.a === 0, JSON.stringify({ v: s.v, a: s.a }));
  await reset();

  await camOn(); await tap("#emotebtn"); await sleep(page, 400); s = await st();
  ok(tag("Copy face -> Emote: camera stops, only Emote pressed"), onSet(s) === "emote" && s.emote && s.cam === "off" && s.v === 0 && s.a === 0, JSON.stringify({ on: onSet(s), v: s.v }));
  ok(tag("toast says: " + MSG("Copy face", "Type")), s.toast === MSG("Copy face", "Type"), s.toast);
  await reset();

  await tap("#earbtn"); await sleep(page, 400); s = await st();
  ok(tag("Listen on: only Listen pressed, one recognizer running, no camera"), onSet(s) === "ear" && s.ear && s.sr === 1 && s.v === 0 && s.toast === "", JSON.stringify({ on: onSet(s), sr: s.sr }));
  const tl0 = await page.evaluate(() => window.__tl.length);
  await tap("#emotebtn"); await sleep(page, 400); s = await st();
  ok(tag("Listen -> Emote: Listen stops (no recognizer left), only Emote pressed"), onSet(s) === "emote" && !s.ear && s.sr === 0 && s.emote, JSON.stringify({ on: onSet(s), sr: s.sr }));
  ok(tag("toast says: " + MSG("Chat", "Type")), s.toast === MSG("Chat", "Type"), s.toast);
  await page.screenshot({ path: SH + "toast-" + vp + ".png" });
  await waitFor((n) => window.__tl.length > n, tl0, 8000); const life = await page.evaluate(() => window.__tl[window.__tl.length - 1]);
  ok(tag("toast stays about 2.5 s, then dismisses itself (" + life + " ms, measured with no camera running)"), life >= 2300 && life <= 3300, String(life));
  await waitFor(() => document.getElementById("toast").textContent === "", null, 2000); s = await st(); ok(tag("after it dismisses the live region is empty"), !s.toastOn && s.toast === "", JSON.stringify({ on: s.toastOn, t: s.toast }));
  await tap("#earbtn"); await sleep(page, 400); s = await st();
  ok(tag("Emote -> Listen: Emote exits, only Listen pressed, one recognizer"), onSet(s) === "ear" && !s.emote && s.ear && s.sr === 1, JSON.stringify({ on: onSet(s), sr: s.sr }));
  ok(tag("toast says: " + MSG("Type", "Chat")), s.toast === MSG("Type", "Chat"), s.toast);
  await reset();

  // several at once
  await camOn(); await tap("#earbtn"); await sleep(page, 300);
  s = await st(); ok(tag("Copy face + Listen run together with no toast (designed to)"), onSet(s) === "cam+ear" && s.toast === "" && s.v === 1 && s.sr === 1, JSON.stringify({ on: onSet(s), toast: s.toast }));
  await tap("#emotebtn"); await sleep(page, 500); s = await st();
  ok(tag("Emote with Copy face + Listen on: both stop, one toast, only Emote pressed"), onSet(s) === "emote" && s.v === 0 && s.sr === 0 && s.cam === "off" && !s.ear, JSON.stringify({ on: onSet(s), v: s.v, sr: s.sr }));
  ok(tag("toast says: Copy face and Listen are off. Emote can't run with them."), s.toast === "Copy face and Chat are off. Type can't run with them.", s.toast);
  await reset();

  // ---------- combinations that must still work ----------
  // clone stays with everything
  await tap("#clonebtn"); await sleep(page, 300); await tap("#cl-take");
  await waitFor(() => window.broskiClone.state().phase === "review" && !document.getElementById("cl-use").hidden && document.getElementById("cl-use").disabled === false, null, 45000);
  await tap("#cl-use"); await sleep(page, 800);
  s = await st(); ok(tag("Clone on: pressed, no camera left running, no toast"), s.pr.clonebtn && s.v === 0 && s.toast === "", JSON.stringify({ on: onSet(s), v: s.v }));
  await tap("#emotebtn"); await sleep(page, 400); s = await st();
  ok(tag("Clone + Emote: clone stays on, no toast"), s.pr.clonebtn && s.emote && s.toast === "" && await page.evaluate(() => window.broskiClone.state().active), onSet(s));
  await tap("#cambtn"); await sleep(page, 700); s = await st();
  ok(tag("Clone + Copy face: only Emote is switched off; clone stays on"), s.pr.clonebtn && s.pr.cambtn && !s.pr.emotebtn && s.toast === MSG("Type", "Copy face") && await page.evaluate(() => window.broskiClone.state().active), onSet(s) + " / " + s.toast);
  await tap("#emotebtn"); await sleep(page, 700); s = await st();
  ok(tag("Emote over Clone + Copy face: camera stops, clone stays, only Emote and Clone pressed"), onSet(s) === "clone+emote" && s.v === 0 && s.a === 0 && await page.evaluate(() => window.broskiClone.state().active), JSON.stringify({ on: onSet(s), v: s.v, a: s.a }));
  await reset();

  // ---------- pressed states are instant, tooltips say what they turn off ----------
  const tr = await page.evaluate(() => ["emotebtn", "cambtn", "earbtn"].map((id) => { const c = getComputedStyle(document.getElementById(id)); return [id, c.transitionProperty, c.transitionDuration]; }));
  ok(tag("pressed look is not animated (only the tap press scale transitions)"), tr.every(([, p]) => !/background|box-shadow|all|color/.test(p)), JSON.stringify(tr));
  if (!mobile) {
    const tips = {};
    for (const id of ["emotebtn", "cambtn", "earbtn", "clonebtn"]) { await page.mouse.move(5, 500); await sleep(page, 150); await page.hover("#" + id); await page.waitForFunction(() => !document.getElementById("tooltip").hidden, null, { timeout: 3000 }).catch(() => {}); tips[id] = await page.evaluate(() => document.getElementById("tooltip").textContent); }
    console.log("  tips: " + JSON.stringify(tips));
    ok(tag("Emote tooltip: Turns off Copy face and Chat."), /Turns off Copy face and Chat\.$/.test(tips.emotebtn), tips.emotebtn);
    ok(tag("Copy face and Chat tooltips each end with Turns off Emote."), ["cambtn", "earbtn"].every((id) => /Turns off Type\.$/.test(tips[id])), JSON.stringify(tips));
    ok(tag("Clone tooltip has no Turns off line"), !/Turns off/.test(tips.clonebtn), tips.clonebtn);
    await page.mouse.move(5, 500);
  }
  ok(tag("no page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await b.close();
}
console.log("\nv35: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
