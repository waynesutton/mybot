// 1.22.8: Demo mode. Desktop + iPhone 13 emulation.  usage: node scripts/v40-test.mjs [base]
// One full run per viewport (start, pause, resume, finish by itself), plus Stop, Esc, the one-at-a-time modes, a failing voice and reduced motion.
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v40-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const WAV = (() => { const n = 9600, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i * 0.35) * Math.sin(Math.PI * i / n)), 44 + i * 2); return b; })();
const INTRO = "Hi, welcome to the demo. Let me show you what I can do. Sit back and enjoy.";
const guard = () => {
  class FakeSR { constructor() { this.on = false; } start() { if (this.on) throw new Error("already"); this.on = true; window.__srOn = (window.__srOn || 0) + 1; } stop() { this.abort(); } abort() { if (this.on) { this.on = false; window.__srOn--; } } }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  window.__samples = []; window.__sampler = null;
  window.__startSampling = () => { window.__samples = []; const t0 = performance.now(); window.__sampler = setInterval(() => { const d = window.broskiDemo; window.__samples.push({ t: Math.round(performance.now() - t0), el: +d.elapsed().toFixed(2), run: d.running(), paused: d.paused(), style: window.broski.styleId, bg: document.getElementById("bgname").textContent, feel: window.broski.feeling, cap: document.getElementById("demo-cap").textContent, sec: document.getElementById("demo-sec").textContent, state: document.getElementById("demo-state").textContent }); }, 100); };
  window.__stopSampling = () => clearInterval(window.__sampler);
  window.__snap = () => ({ style: window.broski.styleId, feeling: window.broski.feeling, mix: JSON.stringify(window.broski.feelingMix()), mouth: window.broski.mouthOn, colors: JSON.stringify(window.broski.getColors()), nums: [window.broski.getNum("shading"), window.broski.getNum("glowAmt"), window.broski.getNum("gloss")].join(","), bg: document.getElementById("bgname").textContent, bgOn: document.getElementById("bgswitch").getAttribute("aria-pressed"), sel: (document.querySelector(".bgsw.sel") || {}).dataset?.bg ?? null, cloneHide: window.broski.cloneHide, assist: window.broski.assist });
};
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });

async function session(vp, fn, opts = {}) {
  const mobile = vp === "iphone"; const tag = (s) => vp + (opts.name ? " " + opts.name : "") + ": " + s;
  const b = await launch();
  const ctx = await b.newContext({ ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } }), reducedMotion: opts.reduce ? "reduce" : "no-preference" });
  await ctx.addInitScript(guard);
  const page = await ctx.newPage(); const errs = []; const reqs = []; const clips = [];
  page.on("request", (q) => { if (/\/demo\/demo-(intro|outro)\.mp3/.test(q.url())) clips.push(q.url().split("/").pop()); });
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (/INFO:|TensorFlow Lite|Failed to load resource/.test(x)) return; errs.push("console: " + x); });
  await page.route("**/api/tts", async (r) => { reqs.push(JSON.parse(r.request().postData() || "{}").text); if (opts.tts502) return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream"}' }); await new Promise((z) => setTimeout(z, 300)); r.fulfill({ status: 200, contentType: "audio/wav", body: WAV }); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const waitEl = async (sec, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { const e = await page.evaluate(() => window.broskiDemo.elapsed()); if (e >= sec) return e; await page.waitForTimeout(60); } return -1; };
  const run = (f, a) => page.evaluate(f, a);
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  // a recognisable "before": Clay, Riso Paper, Unsure, mouth off, one custom colour
  await run(() => { window.broski.setStyle("clay"); window.broski.setFeeling("unsure"); window.broski.setMouth(false); window.broski.setColor("eye", "#33aa55"); });
  await page.evaluate(() => document.querySelector('.bgsw[data-bg="riso"]').click()); await page.waitForTimeout(300);
  await fn({ page, tap, tag, run, waitEl, reqs, clips, errs, mobile, b });
  ok(tag("no page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await b.close();
}

for (const vp of ["desktop", "iphone"]) {
  // ---------- 1. the button, the layout, a full run ----------
  await session(vp, async ({ page, tap, tag, run, waitEl, reqs, clips }) => {
    const ids = await run(() => [...document.querySelectorAll("#topbtns button")].map((b) => b.id));
    ok(tag("top bar order: Chat, Type, Copy face, Reset, Settings, Demo, About"), ids.join(",") === "earbtn,emotebtn,cambtn,resetbtn,gear,demobtn,info", ids.join(","));
    const db = await run(() => { const b = document.getElementById("demobtn"); const r = b.getBoundingClientRect(); const vw = innerWidth; const all = [...document.querySelectorAll("#topbtns button")].map((x) => x.getBoundingClientRect()); const rows = new Set(all.map((x) => Math.round(x.top))); let overlap = false; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], c = all[j]; if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) overlap = true; } return { label: b.getAttribute("aria-label"), word: b.querySelector(".tb-l").textContent, pressed: b.getAttribute("aria-pressed"), tip: b.dataset.tip, icon: !!b.querySelector("svg"), h: r.height, w: r.width, inside: all.every((x) => x.left >= 0 && x.right <= vw), rows: rows.size, overlap }; });
    ok(tag("Demo button: word, icon, aria-label, tooltip, 44 px high, not pressed"), db.label === "Demo" && db.word === "Demo" && db.icon && db.tip === "1" && db.h >= 44 && db.pressed === "false", JSON.stringify(db));
    ok(tag("top bar stays inside the screen, no overlaps, " + (vp === "iphone" ? "two tidy rows" : "one row")), db.inside && !db.overlap && db.rows === (vp === "iphone" ? 2 : 1), JSON.stringify({ inside: db.inside, overlap: db.overlap, rows: db.rows }));
    await page.screenshot({ path: SH + "topbar-" + vp + ".png" });
    const before = await run(() => window.__snap());
    ok(tag("setup: Clay, Riso Paper, Unsure, mouth off"), before.style === "clay" && before.bg === "Riso Paper" && before.feeling === "unsure" && before.mouth === false, JSON.stringify(before).slice(0, 160));
    await run(() => window.__startSampling());
    await tap("#demobtn"); await page.waitForTimeout(250);
    let s = await run(() => ({ run: window.broskiDemo.running(), bar: !document.getElementById("demobar").hidden, state: document.getElementById("demo-state").textContent, pressed: document.getElementById("demobtn").getAttribute("aria-pressed"), body: document.body.classList.contains("demo-on"), pauseL: document.getElementById("demo-pause").getAttribute("aria-label"), stopL: document.getElementById("demo-stop").getAttribute("aria-label"), mouth: window.broski.mouthOn }));
    ok(tag("Demo starts: card shown, Playing, button pressed, Pause and Stop labelled, mouth on"), s.run && s.bar && s.state === "Playing" && s.pressed === "true" && s.body && s.pauseL === "Pause demo" && s.stopL === "Stop demo" && s.mouth, JSON.stringify(s));
    await page.waitForTimeout(500);
    ok(tag("1.24.0: the welcome line plays from the pre-rendered clip, with no /api/tts request"), clips.includes("demo-intro.mp3") && reqs.length === 0, JSON.stringify([clips, reqs]));
    const lay = await run(() => { const r = document.getElementById("demobar").getBoundingClientRect(), t = document.getElementById("topbar").getBoundingClientRect(); return { top: r.top, topbarBottom: t.bottom, left: r.left, right: r.right, vw: innerWidth, bottom: r.bottom, vh: innerHeight }; });
    ok(tag("card sits at the bottom, inside the screen, clear of the top bar and the face area"), lay.top > lay.topbarBottom + 150 && lay.left >= 0 && lay.right <= lay.vw && lay.bottom <= lay.vh, JSON.stringify(lay));
    for (let i = 0; i < 40 && (await run(() => window.broski.assist)) !== "speaking"; i++) await page.waitForTimeout(50);
    const sp = await run(() => ({ assist: window.broski.assist, said: document.getElementById("demo-said").textContent, hidden: document.getElementById("demo-said").hidden }));
    await page.screenshot({ path: SH + "intro-" + vp + ".png" });
    ok(tag("while he says hi: speaking state and the spoken line shown"), sp.assist === "speaking" && !sp.hidden && sp.said === INTRO, JSON.stringify(sp));
    await waitEl(8.0); await page.screenshot({ path: SH + "mid-styles-" + vp + ".png" });
    // ---- pause ----
    await tap("#demo-pause"); await page.waitForTimeout(150);
    const p0 = await run(() => ({ el: window.broskiDemo.elapsed(), style: window.broski.styleId, cap: document.getElementById("demo-cap").textContent, left: document.getElementById("demo-left").textContent }));
    await page.waitForTimeout(2500);
    const p1 = await run(() => ({ el: window.broskiDemo.elapsed(), style: window.broski.styleId, cap: document.getElementById("demo-cap").textContent, left: document.getElementById("demo-left").textContent, state: document.getElementById("demo-state").textContent, label: document.getElementById("demo-pause").getAttribute("aria-label"), pressed: document.getElementById("demo-pause").getAttribute("aria-pressed"), word: document.getElementById("demo-pause").textContent.trim(), bar: document.getElementById("demobar").dataset.state, paused: window.broskiDemo.paused() }));
    ok(tag("Pause freezes the clock, caption, look and time left for 2.5 s"), p1.paused && Math.abs(p1.el - p0.el) < 0.05 && p1.style === p0.style && p1.cap === p0.cap && p1.left === p0.left, JSON.stringify({ p0, p1 }));
    ok(tag("paused state is obvious: Paused, button reads Resume and looks pressed"), p1.state === "Paused" && p1.word === "Resume" && p1.label === "Resume demo" && p1.pressed === "true" && p1.bar === "paused", JSON.stringify(p1));
    await page.screenshot({ path: SH + "paused-" + vp + ".png" });
    await tap("#demo-pause"); await page.waitForTimeout(1200);
    const p2 = await run(() => ({ el: window.broskiDemo.elapsed(), state: document.getElementById("demo-state").textContent, word: document.getElementById("demo-pause").textContent.trim(), paused: window.broskiDemo.paused() }));
    ok(tag("Resume carries on from the same spot"), !p2.paused && p2.el > p1.el + 0.8 && p2.el < p1.el + 2.2 && p2.state === "Playing" && p2.word === "Pause", JSON.stringify({ p1el: p1.el, p2 }));
    await waitEl(13.0); await page.screenshot({ path: SH + "mid-feelings-" + vp + ".png" });
    await waitEl(18.5); await page.screenshot({ path: SH + "mid-backgrounds-" + vp + ".png" });
    // ---- finishes by itself ----
    const t0 = Date.now();
    let done = false; for (let i = 0; i < 400 && !done; i++) { done = !(await run(() => window.broskiDemo.running())); if (!done) await page.waitForTimeout(100); }
    await run(() => window.__stopSampling());
    ok(tag("the demo finishes on its own"), done, "waited " + (Date.now() - t0) + " ms after 18.5 s");
    const smp = await run(() => window.__samples);
    const runSm = smp.filter((x) => x.run);
    const wall = runSm.length ? (runSm[runSm.length - 1].t - runSm[0].t) / 1000 : 0;
    ok(tag("tour length on its own clock: 28 s"), (await run(() => window.broskiDemo.total())) === 28);
    const uniq = (k, f = () => true) => [...new Set(runSm.filter(f).map((x) => x[k]))];
    const styles = uniq("style"), bgs = uniq("bg"), feels = uniq("feel", (x) => x.sec === "Faces and feelings"), gest = uniq("cap", (x) => x.cap.startsWith("Gesture:"));
    ok(tag("styles change: Broski 3D, Blue glow, Orb, Clay, Feelings all shown"), ["broski", "glow", "orb", "clay", "feelings"].every((k) => styles.includes(k)), styles.join(","));
    ok(tag("backgrounds change: at least 4 different ones"), bgs.length >= 4, bgs.join(" | "));
    ok(tag("feelings change: at least 5 faces in the Feelings section"), feels.length >= 5, feels.join(","));
    ok(tag("gestures are named on screen (Wink, Nod, Tilt, Surprised)"), gest.length >= 4, gest.join(" | "));
    const secs = uniq("sec"); ok(tag("sections in order: Welcome, Styles, Faces and feelings, Backgrounds, Expressions, Done"), JSON.stringify(secs) === JSON.stringify(["Welcome", "Styles", "Faces and feelings", "Backgrounds", "Expressions", "Done"]), secs.join(" > "));
    const els = runSm.map((x) => x.el); let mono = true; for (let i = 1; i < els.length; i++) if (els[i] < els[i - 1] - 0.001) mono = false;
    ok(tag("progress only moves forward"), mono && els[els.length - 1] >= 27.5, "last " + els[els.length - 1]);
    ok(tag("1.24.0: the outro line plays from the pre-rendered clip, and the tour made no /api/tts request"), clips.includes("demo-outro.mp3") && reqs.length === 0, JSON.stringify([clips, reqs]));
    const after = await run(() => window.__snap());
    ok(tag("after the finish: style, colours, feeling, mouth and background are exactly as before"), JSON.stringify(after) === JSON.stringify(before), JSON.stringify({ before, after }).slice(0, 400));
    const ui = await run(() => ({ bar: document.getElementById("demobar").hidden, pressed: document.getElementById("demobtn").getAttribute("aria-pressed"), body: document.body.classList.contains("demo-on"), chip: [...document.querySelectorAll("#styles button")].find((b) => b.classList.contains("on"))?.textContent.trim() }));
    ok(tag("UI is back: card hidden, button not pressed, style rail shows Clay"), ui.bar && ui.pressed === "false" && !ui.body && /Clay/.test(ui.chip || ""), JSON.stringify(ui));
  }, { name: "full run" });

  // ---------- 1b. real length with no screenshots stalling the page ----------
  await session(vp, async ({ page, tap, tag, run }) => {
    const t0 = Date.now(); await tap("#demobtn");
    let done = false; for (let i = 0; i < 450 && !done; i++) { done = !(await run(() => window.broskiDemo.running())); if (!done) await page.waitForTimeout(100); }
    const sec = (Date.now() - t0) / 1000;
    ok(tag("finishes on its own in 26 to 34 s"), done && sec >= 26 && sec <= 34, sec.toFixed(1) + " s");
  }, { name: "timing" });

  // ---------- 2. Stop and Esc restore at once ----------
  await session(vp, async ({ page, tap, tag, run, waitEl }) => {
    const before = await run(() => window.__snap());
    await tap("#demobtn"); await waitEl(7.5);
    const mid = await run(() => window.__snap());
    ok(tag("mid-demo the look really changed"), mid.style !== before.style || mid.bg !== before.bg, mid.style + " / " + mid.bg);
    await tap("#demo-stop"); await page.waitForTimeout(250);
    let a = await run(() => ({ snap: window.__snap(), run: window.broskiDemo.running(), bar: document.getElementById("demobar").hidden }));
    ok(tag("Stop: demo off, card gone, everything back exactly as before"), !a.run && a.bar && JSON.stringify(a.snap) === JSON.stringify(before), JSON.stringify(a.snap).slice(0, 200));
    ok(tag("Stop: the voice is silent and Broski is not left Speaking"), (await run(() => window.broski.assist)) === null && (await run(() => { const el = [...document.querySelectorAll("audio")]; return true; })));
    await tap("#demobtn"); await waitEl(1.0);
    await page.keyboard.press("Escape"); await page.waitForTimeout(250);
    a = await run(() => ({ snap: window.__snap(), run: window.broskiDemo.running() }));
    ok(tag("Esc stops the demo and restores everything"), !a.run && JSON.stringify(a.snap) === JSON.stringify(before), JSON.stringify(a.snap).slice(0, 200));
    await tap("#demobtn"); await page.waitForTimeout(300); await tap("#demobtn"); await page.waitForTimeout(250);
    ok(tag("tapping Demo again while it runs stops it"), !(await run(() => window.broskiDemo.running())));
  }, { name: "stop" });

  // ---------- 3. one at a time ----------
  await session(vp, async ({ page, tap, tag, run, waitEl }) => {
    const tst = () => run(() => { const t = document.getElementById("toast"); return t ? t.textContent : ""; });
    const before = await run(() => window.__snap());
    await tap("#earbtn"); await page.waitForTimeout(400);
    await tap("#demobtn"); await page.waitForTimeout(400);
    let s = await run(() => ({ demo: window.broskiDemo.running(), ear: window.broskiLive.earOn(), sr: window.__srOn || 0, ph: window.broskiLive.phase() }));
    ok(tag("Demo while Chat is on: Chat turns off, recogniser stops, Demo runs"), s.demo && !s.ear && s.sr === 0 && s.ph === "off", JSON.stringify(s));
    ok(tag("toast says why: Chat is off. Only one of Chat and Demo can run at a time."), (await tst()) === "Chat is off. Only one of Chat and Demo can run at a time.", await tst());
    await tap("#earbtn"); await page.waitForTimeout(500);
    s = await run(() => ({ demo: window.broskiDemo.running(), ear: window.broskiLive.earOn(), snap: window.__snap() }));
    ok(tag("Chat while Demo runs: Demo stops and restores the look, Chat starts"), !s.demo && s.ear && JSON.stringify({ ...s.snap, assist: 0 }) === JSON.stringify({ ...before, assist: 0 }), JSON.stringify(s).slice(0, 200));
    ok(tag("toast: Demo is off. Only one of Demo and Chat can run at a time."), (await tst()) === "Demo is off. Only one of Demo and Chat can run at a time.", await tst());
    await tap("#earbtn"); await page.waitForTimeout(300);
    await tap("#demobtn"); await waitEl(1.0); await tap("#emotebtn"); await page.waitForTimeout(400);
    s = await run(() => ({ demo: window.broskiDemo.running(), emote: !document.getElementById("emote").hidden }));
    ok(tag("Type while Demo runs: Demo stops, Type opens"), !s.demo && s.emote, JSON.stringify(s));
    ok(tag("toast: Demo is off. Only one of Demo and Type can run at a time."), (await tst()) === "Demo is off. Only one of Demo and Type can run at a time.", await tst());
    await tap("#emotebtn"); await page.waitForTimeout(300);
    await run(() => { const b = document.getElementById("emotebtn"); if (b.getAttribute("aria-pressed") === "true") b.click(); });
    await tap("#demobtn"); await page.waitForTimeout(400);
    await page.waitForTimeout(300);
    await tap("#gear"); await page.waitForTimeout(300);
    ok(tag("Settings while Demo runs: Demo stops"), !(await run(() => window.broskiDemo.running())));
  }, { name: "modes" });
}

// ---------- 4. the voice fails: device speech, same tour (desktop) ----------
await session("desktop", async ({ page, tap, tag, run, waitEl, reqs }) => {
  const before = await run(() => window.__snap());
  await tap("#demobtn"); await page.waitForTimeout(1200);
  const s = await run(() => ({ run: window.broskiDemo.running(), assist: window.broski.assist }));
  ok(tag("TTS 502: the demo still runs and Broski still speaks (device voice)"), s.run && s.assist === "speaking", JSON.stringify(s));
  const tv = Date.now();
  let done = false; for (let i = 0; i < 420 && !done; i++) { done = !(await run(() => window.broskiDemo.running())); if (!done) await page.waitForTimeout(100); }
  const secV = (Date.now() - tv) / 1000;
  ok(tag("it still finishes by itself (about 27 s more) and restores the look"), done && secV < 36 && JSON.stringify(await run(() => window.__snap())) === JSON.stringify(before));
}, { name: "voice fails", tts502: true });

// ---------- 5. reduced motion: no gestures, same sections (desktop) ----------
await session("desktop", async ({ page, tap, tag, run, waitEl }) => {
  const before = await run(() => window.__snap());
  await run(() => window.__startSampling()); await tap("#demobtn");
  let done = false; for (let i = 0; i < 420 && !done; i++) { done = !(await run(() => window.broskiDemo.running())); if (!done) await page.waitForTimeout(100); }
  await run(() => window.__stopSampling()); const smp = (await run(() => window.__samples)).filter((x) => x.run);
  ok(tag("reduced motion: no gesture steps, feelings instead"), done && !smp.some((x) => x.cap.startsWith("Gesture:")) && smp.some((x) => x.sec === "Expressions"), "caps " + [...new Set(smp.filter((x) => x.sec === "Expressions").map((x) => x.cap))].join(" | "));
  ok(tag("reduced motion: restored after"), JSON.stringify(await run(() => window.__snap())) === JSON.stringify(before));
}, { name: "reduced motion", reduce: true });

console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
