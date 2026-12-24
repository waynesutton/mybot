// 1.23.0 (Wayne): Liquid Glass on the nav, rail, joystick and pop-ups; Clean view hides every control, a glass pill brings them back, Chat and the Demo keep running.
// 1.25.2: Chat captions stay visible in Clean view; only the status chip and the input hide.
// Desktop + iPhone 13 emulation.   usage: node scripts/v43-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v43-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const WAV = (() => { const n = 9600, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 2200), 44 + i * 2); return b; })();
const guard = () => {
  const S = (window.__S = { inst: [] });
  class FakeSR {
    constructor() { this.st = "idle"; S.inst.push(this); }
    start() { if (this.st !== "idle") throw new DOMException("already started", "InvalidStateError"); this.st = "running"; setTimeout(() => { if (this.st === "running") { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); } }, 30); }
    abort() { if (this.st !== "running") return; this.st = "ending"; setTimeout(() => { this.st = "idle"; this.onend && this.onend(); }, 120); }
    stop() { this.abort(); }
    _emit(text, fin) { const r = { 0: { transcript: text }, length: 1, isFinal: fin }; this.onresult && this.onresult({ resultIndex: 0, results: { 0: r, length: 1 } }); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  window.__alive = () => S.inst.some((i) => i.st === "running");
  window.__say = (text) => new Promise((res) => {
    const inst = S.inst.find((i) => i.st === "running"); if (!inst) return res(false);
    inst.onspeechstart && inst.onspeechstart();
    const w = text.split(" "); let k = 0;
    const step = () => { if (inst.st !== "running") return res(false); k++; inst._emit(w.slice(0, k).join(" "), false); if (k < w.length) return setTimeout(step, 70); setTimeout(() => { if (inst.st === "running") inst._emit(text, true); res(true); }, 200); };
    setTimeout(step, 50);
  });
};
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const HIDE = ["#hud", "#railwrap", "#bgopts", "#panel", "#liverow", "#saybox", "#demobar", "#statecap"];

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const mk = async (opts = {}) => {
    const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined, ...opts } : { viewport: { width: 1280, height: 800 }, ...opts });
    await ctx.addInitScript(guard);
    const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (/INFO:|TensorFlow Lite|Failed to load resource/.test(x)) return; errs.push("console: " + x); });
    await page.route("**/api/tts", (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: WAV }));
    await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    return { ctx, page, errs, tap };
  };
  const css = (page, sel, prop, pseudo) => page.evaluate(([s, p, ps]) => getComputedStyle(document.querySelector(s), ps || null).getPropertyValue(p), [sel, prop, pseudo]);
  const lum = (r, g, bl) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
  async function contrast(page, sel, textSel) {
    const box = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: r.width, height: r.height }; }, sel);
    const png = (await page.screenshot({ clip: box })).toString("base64");
    return page.evaluate(async ([png, textSel]) => {
      const img = new Image(); img.src = "data:image/png;base64," + png; await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; const L = [];
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      let mr = 0, mg = 0, mb = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { L.push(0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2])); mr += d[i]; mg += d[i + 1]; mb += d[i + 2]; n++; }
      L.sort((a, b) => a - b); const bgL = L[Math.floor(L.length * 0.5)];
      const m = getComputedStyle(document.querySelector(textSel)).color.match(/[\d.]+/g).map(Number);
      const a = m.length > 3 ? m[3] : 1, bgc = [mr / n, mg / n, mb / n];
      const tr = [0, 1, 2].map((i) => m[i] * a + bgc[i] * (1 - a));
      const tl = 0.2126 * f(tr[0]) + 0.7152 * f(tr[1]) + 0.0722 * f(tr[2]);
      return (Math.max(bgL, tl) + 0.05) / (Math.min(bgL, tl) + 0.05);
    }, [png, textSel]);
  }
  const hidden = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); const c = getComputedStyle(e); return c.visibility === "hidden" || c.display === "none" || c.opacity === "0"; }, sel);
  const waitHidden = async (page, ms = 15000) => { try { await page.waitForFunction(() => getComputedStyle(document.getElementById("hud")).opacity === "0" && getComputedStyle(document.getElementById("railwrap")).opacity === "0", null, { timeout: ms }); return true; } catch { return false; } };
  const waitShown = async (page, ms = 15000) => { try { await page.waitForFunction(() => getComputedStyle(document.getElementById("hud")).opacity === "1" && getComputedStyle(document.getElementById("railwrap")).opacity === "1", null, { timeout: ms }); return true; } catch { return false; } };

  // ================= Liquid Glass =================
  let t = await mk(); let { page, tap } = t;
  const bf = async (sel) => (await css(page, sel, "backdrop-filter")) || (await css(page, sel, "-webkit-backdrop-filter"));
  for (const sel of ["#topbar h1", "#earbtn", "#styles", "#railtab", "#cleanbtn", "#joy", ".act", "#cleanpill"]) {
    const v = await bf(sel);
    ok(tag("glass: " + sel + " has a blurred, saturated backdrop"), /blur\(/.test(v) && /saturate\(/.test(v), v);
  }
  for (const sel of ["#topbar h1", "#earbtn", "#joy", ".act", "#styles"]) {
    const el = sel === "#styles" ? null : sel;
    if (el) { const c = await css(page, el, "content", "::before"); const sh = await css(page, el, "box-shadow", "::before"); ok(tag("glass: " + sel + " has a specular edge and inner glow layer"), /"/.test(c) && /inset/.test(sh) && /rgba\(255, 255, 255/.test(sh), sh.slice(0, 80)); }
    else { const sh = await css(page, "#styles", "box-shadow"); ok(tag("glass: rail has a specular edge and drop shadow"), /inset/.test(sh) && /rgba\(255, 255, 255/.test(sh), sh.slice(0, 80)); }
  }
  const knob = await css(page, "#knob", "background-image"); ok(tag("glass: joystick knob is a glossy bead"), /radial-gradient/.test(knob) && /linear-gradient/.test(knob));
  // pressed in: holding a button changes its glass layer to an inner shadow and scales it down
  const hold = async (sel) => {
    const r = await page.evaluate((s) => { const e = document.querySelector(s).getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]; }, sel);
    const before = await css(page, sel, "box-shadow", "::before");
    await page.mouse.move(r[0], r[1]); await page.mouse.down();
    let during = before; for (let i = 0; i < 40 && during === before; i++) { await page.waitForTimeout(100); during = await css(page, sel, "box-shadow", "::before"); } await page.waitForTimeout(1500); during = await css(page, sel, "box-shadow", "::before");
    const tf = await css(page, sel, "transform");
    await page.mouse.up(); return { before, during, tf };
  };
  if (!mobile) {
    const hs = await hold(".act[data-gesture=\"nod\"]"); ok(tag("pressed: a diamond button looks pressed in (inner shadow, scaled down)"), hs.before !== hs.during && /rgba\(18, 14, 30/.test(hs.during) && hs.tf !== "none" && hs.tf !== "matrix(1, 0, 0, 1, 0, 0)", hs.during.slice(0, 50) + " tf=" + hs.tf + " same=" + (hs.before === hs.during));
    const hn = await hold("#resetbtn"); ok(tag("pressed: a nav button looks pressed in"), hn.before !== hn.during && /rgba\(18, 14, 30/.test(hn.during), hn.during.slice(0, 50) + " tf=" + hn.tf + " same=" + (hn.before === hn.during));
  }
  // selected states stay obvious
  const idleBg = await css(page, "#cambtn", "background-color");
  await tap("#earbtn"); await page.waitForTimeout(500);
  const onBg = await css(page, "#earbtn", "background-color"); const onC = await css(page, "#earbtn", "color");
  const cl = (s) => s.match(/[\d.]+/g).map(Number);
  ok(tag("selected: Chat button is dark with light text while on"), lum(...cl(onBg).slice(0, 3)) < 0.25 && lum(...cl(onC).slice(0, 3)) > 0.6, onBg + " / " + onC);
  await tap("#earbtn"); await page.waitForTimeout(400);
  // popups
  await tap("#wheelbtn"); await page.waitForTimeout(700);
  for (const sel of ["#tray"]) { const v = await bf(sel); const sh = await css(page, sel, "box-shadow"); ok(tag("glass: Emotes pop-up has a blurred backdrop and specular edge"), /blur\(/.test(v) && /inset/.test(sh), v + " | " + sh.slice(0, 60)); }
  const wi = await page.evaluate(() => { const e = document.querySelector("#actrow .wi"); return e ? getComputedStyle(e).backdropFilter || getComputedStyle(e).webkitBackdropFilter : ""; }); ok(tag("glass: pop-up chips are frosted"), /blur/.test(wi), wi);
  await page.screenshot({ path: SH + "glass-tray-" + vp + ".png" });
  await tap("#trayclose"); await page.waitForTimeout(300);
  // stylesheet fallbacks exist
  const fb = await page.evaluate(() => { let sup = false, rt = false, rm = false, ct = false; const walk = (rules) => { for (const r of rules) { if (r.type === 12 && /not/.test(r.conditionText) && /backdrop-filter/.test(r.conditionText)) sup = true; if (r.type === 4) { const m = r.conditionText || r.media.mediaText; if (/prefers-reduced-transparency/.test(m)) rt = true; if (/prefers-contrast/.test(m)) ct = true; if (/prefers-reduced-motion/.test(m) && /clean|cleanpill/.test(r.cssText)) rm = true; } if (r.cssRules) walk(r.cssRules); } }; for (const s of document.styleSheets) { try { walk(s.cssRules); } catch { /* cross-origin */ } } return { sup, rt, rm, ct }; });
  ok(tag("fallbacks: no-backdrop-filter, reduced-transparency, more-contrast and reduced-motion rules exist"), fb.sup && fb.rt && fb.ct && fb.rm, JSON.stringify(fb));
  // readable over every background
  const BGS = [["feelings", "", "white field"], ["glow", "", "black field"], ["clay", "", "beige field"], ["orb", "", "Pink Dither"]];
  for (const [id, , label] of BGS) {
    await tap('#styles button[data-style="' + id + '"]'); await page.waitForTimeout(id === "orb" ? 2200 : 900);
    const cNav = await contrast(page, "#earbtn", "#earbtn"); const cRail = await contrast(page, "#styles", "#styles button .rlab"); const cAct = await contrast(page, ".act[data-gesture=\"nod\"]", ".act[data-gesture=\"nod\"] .lbl");
    ok(tag("readable on " + label + ": nav label " + cNav.toFixed(1) + ":1, rail label " + cRail.toFixed(1) + ":1, diamond label " + cAct.toFixed(1) + ":1"), cNav >= 4.5 && cRail >= 4.5 && cAct >= 4.5);
    if (id === "orb") await page.screenshot({ path: SH + "glass-pink-" + vp + ".png" });
    if (id === "glow") await page.screenshot({ path: SH + "glass-black-" + vp + ".png" });
    if (id === "feelings") await page.screenshot({ path: SH + "glass-white-" + vp + ".png" });
  }
  ok(tag("no page errors (glass)"), t.errs.length === 0, t.errs.slice(0, 3).join(" | "));
  await t.ctx.close();
  // OS dark scheme keeps the HUD readable
  t = await mk({ colorScheme: "dark" }); page = t.page;
  const dc = await css(page, "#topbar h1", "color"); ok(tag("OS dark: nav text is light"), lum(...cl(dc).slice(0, 3)) > 0.5, dc);
  await t.ctx.close();
  // reduced motion: no press or fade transitions on the clean controls
  t = await mk({ reducedMotion: "reduce" }); page = t.page;
  const tdur = await css(page, "#cleanbtn", "transition-duration"); ok(tag("reduced motion: no transition on the Clean tab"), /^0s(, 0s)*$/.test(tdur), tdur);
  await t.ctx.close();

  // ================= Clean view =================
  t = await mk(); page = t.page; tap = t.tap;
  ok(tag("Clean tab is in the left sidebar, next to the hide tab"), await page.evaluate(() => { const a = document.getElementById("railtab").getBoundingClientRect(), c = document.getElementById("cleanbtn").getBoundingClientRect(); return !!document.getElementById("railwrap").contains(document.getElementById("cleanbtn")) && Math.abs(a.left - c.left) < 2 && c.top >= a.bottom - 1; }));
  ok(tag("Clean tab has a name and starts off"), (await page.getAttribute("#cleanbtn", "aria-label")) === "Clean view: hide all controls" && (await page.getAttribute("#cleanbtn", "aria-pressed")) === "false");
  if (!mobile) await tap("#gear"); await page.waitForTimeout(500);   // on the phone the Settings sheet covers the rail, so the user closes it first
  ok(tag("setup: Settings panel open"), mobile || await page.evaluate(() => document.body.classList.contains("panel-open")));
  await tap("#cleanbtn");
  ok(tag("Clean view: every control, the rail, the panel and the pop-ups fade out"), await waitHidden(page));
  const hs = []; for (const s of HIDE) hs.push(await hidden(page, s));
  ok(tag("Clean view: " + HIDE.join(", ") + " are all hidden"), hs.every(Boolean), JSON.stringify(hs));
  const pill = await page.evaluate(() => { const p = document.getElementById("cleanpill"); const r = p.getBoundingClientRect(); const c = getComputedStyle(p); return { hidden: p.hidden, vis: c.visibility, op: +c.opacity, x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, text: p.textContent.trim().replace(/\s+/g, " "), body: document.body.classList.contains("clean") }; });
  ok(tag("Clean view: one small glass pill is left, inside the screen and near the bottom: " + pill.text), pill.body && !pill.hidden && pill.vis === "visible" && pill.w < 260 && pill.h < 64 && pill.x >= 0 && pill.x + pill.w <= pill.vw && pill.y + pill.h <= pill.vh - 8 && pill.y > pill.vh * 0.7, JSON.stringify(pill));
  const pbf = await css(page, "#cleanpill", "backdrop-filter") || await css(page, "#cleanpill", "-webkit-backdrop-filter"); ok(tag("the pill is glass"), /blur\(/.test(pbf));
  ok(tag("the avatar canvas still fills the screen"), await page.evaluate(() => { const r = document.getElementById("view").getBoundingClientRect(); return r.width >= innerWidth - 2 && r.height >= innerHeight - 2; }));
  await page.waitForTimeout(300); await page.screenshot({ path: SH + "clean-" + vp + ".png" });
  // minimise to a dot and back
  await tap("#cleanmin"); await page.waitForTimeout(400);
  const dot = await page.evaluate(() => { const r = document.getElementById("cleanpill").getBoundingClientRect(); return { w: r.width, h: r.height, min: document.getElementById("cleanpill").classList.contains("min"), clean: document.body.classList.contains("clean") }; });
  ok(tag("minimise: the pill shrinks to a small dot and Clean view stays on"), dot.min && dot.clean && dot.w < 60 && dot.h < 60, JSON.stringify(dot));
  await page.screenshot({ path: SH + "clean-min-" + vp + ".png" });
  // drag it out of the way (desktop mouse; on the phone a touch drag is emulated with pointer events)
  const before = await page.evaluate(() => { const r = document.getElementById("cleanpill").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.move(before[0], before[1]); await page.mouse.down(); await page.mouse.move(before[0] - 40, before[1] - 120, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(250);
  const after = await page.evaluate(() => { const r = document.getElementById("cleanpill").getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, clean: document.body.classList.contains("clean"), inside: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  ok(tag("drag: the pill moves, stays on screen, and a drag does not restore the controls"), after.clean && after.inside && Math.abs(after.cx - before[0]) > 20 && Math.abs(after.cy - before[1]) > 60, JSON.stringify([before, after]));
  // restore from the dot
  await tap("#cleanshow");
  ok(tag("tapping the dot brings every control back"), await waitShown(page) && !(await page.evaluate(() => document.body.classList.contains("clean"))));
  ok(tag("restored: Settings panel is open again exactly as it was"), mobile || await page.evaluate(() => document.body.classList.contains("panel-open") && getComputedStyle(document.getElementById("panel")).display !== "none"));
  ok(tag("restored: pill is gone"), await page.evaluate(() => document.getElementById("cleanpill").hidden));
  // restore from the full pill, and with Esc
  if (!mobile) await tap("#gear"); await page.waitForTimeout(300);
  await tap("#cleanbtn"); await waitHidden(page);
  await page.evaluate(() => { document.getElementById("cleanpill").classList.remove("min"); });
  await tap("#cleanshow"); ok(tag("the pill's Show controls button restores"), await waitShown(page));
  await tap("#cleanbtn"); await waitHidden(page);
  await page.keyboard.press("Escape");
  ok(tag("Esc restores the controls"), await waitShown(page));
  ok(tag("Esc restores in one press (not a second one)"), !(await page.evaluate(() => document.body.classList.contains("clean"))));
  // session only
  await tap("#cleanbtn"); await waitHidden(page);
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(1200);
  ok(tag("session memory: after a reload in the same tab Clean view is still on"), await page.evaluate(() => document.body.classList.contains("clean") && !document.getElementById("cleanpill").hidden));
  await page.keyboard.press("Escape"); await waitShown(page);
  const t2 = await mk(); ok(tag("session memory: a new tab starts with the controls showing"), !(await t2.page.evaluate(() => document.body.classList.contains("clean"))) && (await t2.page.evaluate(() => sessionStorage.getItem("broski-clean"))) === null);
  await t2.ctx.close();
  ok(tag("no page errors (clean)"), t.errs.length === 0, t.errs.slice(0, 3).join(" | "));
  await t.ctx.close();

  // ================= Chat keeps running in Clean view =================
  t = await mk(); page = t.page; tap = t.tap;
  const listening = async (ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const r = await page.evaluate(() => [window.broskiLive.phase(), window.__alive()]); if (r[0] === "listening" && r[1]) return true; await page.waitForTimeout(60); } return false; };
  await tap("#earbtn"); await page.waitForTimeout(500);
  ok(tag("Chat: on and listening before Clean view"), await listening());
  const s0 = await page.evaluate(() => window.broskiLive.recStats());
  await tap("#cleanbtn"); await waitHidden(page);
  let pst = await page.evaluate(() => document.getElementById("cleanpill").textContent.trim().replace(/\s+/g, " "));
  ok(tag("Chat: the pill shows the Chat status (\"" + pst + "\")"), /Listening|Chat/.test(pst), pst);
  await page.evaluate(() => { window.__perf = []; const o = window.broski.perform.bind(window.broski); window.broski.perform = (g) => { window.__perf.push(g); return o(g); }; });
  const ph = []; await page.evaluate(() => { window.__ph = []; let last = ""; setInterval(() => { const p = window.broskiLive.phase(); if (p !== last) { last = p; window.__ph.push(p); } }, 20); });
  await page.evaluate(() => window.__say("hello there"));
  const th = await page.waitForFunction(() => window.__ph.includes("thinking") && window.__ph.includes("speaking"), null, { timeout: 12000 }).then(() => true, () => false);
  ok(tag("Chat: in Clean view a spoken turn still goes Thinking, Speaking"), th, JSON.stringify(await page.evaluate(() => window.__ph)));
  const spk = await page.evaluate(() => window.broskiLive.lastReply());
  ok(tag("Chat: he answered (\"" + spk.slice(0, 40) + "\")"), spk.length > 0);
  ok(tag("Chat: back to Listening with a live recogniser, still in Clean view"), (await listening()) && (await page.evaluate(() => document.body.classList.contains("clean"))));
  const s1 = await page.evaluate(() => window.broskiLive.recStats());
  ok(tag("Chat: recStats shows fresh recognisers kept being made (" + s0.made + " -> " + s1.made + "), none stuck"), s1.made > s0.made && s1.unstuck === 0 && s1.running, JSON.stringify([s0, s1]));
  await page.evaluate(() => window.__say("can you look up"));
  const cmd = await page.waitForFunction(() => { const h = window.broski.getLookHold(); return h && h[1] > 0.5; }, null, { timeout: 8000 }).then(() => true, () => false);
  ok(tag("Chat: a voice command works in Clean view (look up)"), cmd);
  ok(tag("Chat: listening again after the command"), await listening());
  await page.evaluate(() => window.__say("be happy"));
  ok(tag("Chat: another command in Clean view (be happy)"), await page.waitForFunction(() => window.broski.feeling === "delighted", null, { timeout: 8000 }).then(() => true, () => false));
  await listening();
  await page.screenshot({ path: SH + "clean-chat-" + vp + ".png" });
  await page.keyboard.press("Escape"); await waitShown(page);
  ok(tag("Chat: after restoring the controls Chat is still on"), await page.evaluate(() => window.broskiLive.earOn() && document.getElementById("earbtn").getAttribute("aria-pressed") === "true"));
  ok(tag("no page errors (chat)"), t.errs.length === 0, t.errs.slice(0, 3).join(" | "));
  await t.ctx.close();

  // ================= Demo keeps running in Clean view =================
  t = await mk(); page = t.page; tap = t.tap;
  await tap("#demobtn"); await page.waitForTimeout(800);
  const d0 = await page.evaluate(() => ({ r: window.broskiDemo.running(), e: window.broskiDemo.elapsed(), s: window.broski.styleId }));
  ok(tag("Demo: running before Clean view"), d0.r);
  await tap("#cleanbtn");
  ok(tag("Demo: the Clean tab still works while the demo locks the rail"), await waitHidden(page) && await page.evaluate(() => document.body.classList.contains("clean")));
  const dp = await page.evaluate(() => document.getElementById("cleanpill").textContent.trim().replace(/\s+/g, " ")); ok(tag("Demo: the pill shows the demo (\"" + dp + "\")"), /Demo/.test(dp), dp);
  ok(tag("Demo: its card is hidden"), await hidden(page, "#demobar"));
  await page.waitForTimeout(2500);
  const d1 = await page.evaluate(() => ({ r: window.broskiDemo.running(), e: window.broskiDemo.elapsed(), p: window.broskiDemo.paused() }));
  ok(tag("Demo: the clock keeps moving in Clean view (" + d0.e.toFixed(1) + " -> " + d1.e.toFixed(1) + " s)"), d1.r && !d1.p && d1.e > d0.e + 1);
  await page.screenshot({ path: SH + "clean-demo-" + vp + ".png" });
  const changed = await page.waitForFunction((s) => window.broski.styleId !== s, d0.s, { timeout: 20000 }).then(() => true, () => false);
  ok(tag("Demo: it keeps changing the look underneath (style " + d0.s + " -> new)"), changed);
  await page.keyboard.press("Escape"); await waitShown(page);
  ok(tag("Demo: one Esc brings the controls back and the demo is still running"), await page.evaluate(() => window.broskiDemo.running() && !document.body.classList.contains("clean") && !document.getElementById("demobar").hidden));
  ok(tag("no page errors (demo)"), t.errs.length === 0, t.errs.slice(0, 3).join(" | "));
  await t.ctx.close();
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
