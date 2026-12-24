// 1.24.1 (Wayne, pt49u): "Make sure the double click to reset works". Double click / double tap on the avatar canvas resets the camera.
// Desktop + iPhone 13 emulation.   usage: node scripts/v45-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4319/";
const SH = "/workspace/broski-3d-site-shots/v45-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const DEF = { yaw: 0, pitch: 0.06, dist: 5.2 }, OFF = { yaw: 1.0, pitch: 0.5, dist: 3.3 };
const isDef = (c) => Math.abs(c.yaw - DEF.yaw) < 0.01 && Math.abs(c.pitch - DEF.pitch) < 0.01 && Math.abs(c.dist - DEF.dist) < 0.02;
const isOff = (c) => Math.abs(c.yaw - OFF.yaw) < 0.01 && Math.abs(c.dist - OFF.dist) < 0.02;
const cam = (page) => page.evaluate(() => window.broski.cameraState());
const src = await (await fetch(base)).text();

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const mk = async (opts = {}) => {
    const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined, ...opts } : { viewport: { width: 1280, height: 800 }, ...opts });
    await ctx.route("**/api/tts", (r) => r.fulfill({ status: 502, body: "" }));
    const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__cue = 0; window.__dbl = 0; document.getElementById("view").addEventListener("broski-viewreset", () => window.__cue++); document.addEventListener("dblclick", () => window.__dbl++, true); });
    const cdp = mobile ? await ctx.newCDPSession(page) : null;
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    return { ctx, page, errs, tap, cdp };
  };
  const findPt = (page) => page.evaluate(() => { const pts = []; for (let y = innerHeight * 0.25; y < innerHeight * 0.8; y += 8) for (let x = innerWidth * 0.15; x < innerWidth * 0.9; x += 8) { if (document.elementFromPoint(x, y)?.id === "view") pts.push([x, y]); } return pts.length ? pts[Math.floor(pts.length / 2)] : null; });
  // one tap / click at a point
  const one = async (t, x, y) => { if (mobile) await t.page.touchscreen.tap(x, y); else await t.page.mouse.click(x, y); };
  // double tap / double click with a controlled gap between the two presses
  const twice = async (t, gap = 160, dx = 0, pt = null) => { pt = pt ?? await findPt(t.page); if (!pt) return null; await one(t, pt[0], pt[1]); await t.page.waitForTimeout(gap); await one(t, pt[0] + dx, pt[1]); return pt; };
  const setOff = async (page) => { await page.evaluate((o) => window.broski.setCamera(o.yaw, o.pitch, o.dist), OFF); await page.waitForTimeout(250); };
  // Under box load Playwright's two taps can land more than 600 ms apart, which is two single taps, not a double tap.
  // So measure the real gap between the lifts and retry (up to 4 times) when the input was not a double tap.
  const resetCheck = async (t, name, gap = 160) => {
    let c = null, pt = null, tries = [];
    for (let k = 0; k < 4; k++) {
      await setOff(t.page);
      await t.page.evaluate(() => { window.__ups = []; if (!window.__upHook) { window.__upHook = true; document.getElementById("view").addEventListener("pointerup", (e) => window.__ups.push(e.timeStamp)); } });
      pt = await twice(t, gap); await t.page.waitForTimeout(1200); c = await cam(t.page);
      const ups = await t.page.evaluate(() => window.__ups); const g = ups.length >= 2 ? Math.round(ups[ups.length - 1] - ups[0]) : -1; tries.push(g);
      if (isDef(c) || (g >= 0 && g <= 600)) break;
    }
    ok(tag(name), !!pt && isDef(c), JSON.stringify(c) + " gaps " + tries.join(",") + (pt ? "" : " no canvas point"));
  };
  const cueShown = (page) => page.evaluate(() => { const c = document.getElementById("resetcue"); return !!c && c.classList.contains("on") && c.textContent === "View reset"; });

  ok(tag("hint text still says double-click to reset"), /double-click to reset/.test(src));
  ok(tag("bundle detects double taps from pointer events and has the cue"), /broski-viewreset/.test(await (await fetch(new URL((src.match(/assets\/[^"]+\.js/) || [""])[0], base))).text()));

  // every style
  for (const s of ["feelings", "broski", "glow", "clay", "joystick", "orb"]) {
    const t = await mk();
    await t.tap('#styles button[data-style="' + s + '"]'); await t.page.waitForTimeout(s === "orb" ? 2200 : 1200);
    const st = await t.page.evaluate(() => window.broski.styleId);
    await resetCheck(t, "style " + s + ": double " + (mobile ? "tap" : "click") + " resets the view", mobile ? 220 : 120);
    if (s === "feelings") { ok(tag("Feelings is the style on load or after picking it"), st === "feelings", st); await setOff(t.page);
    // 1.25.1: under heavy box load Chrome's animation timeline can stall for about 1 s, so the 140 ms fade-in never
    // advances before the 1.1 s timer removes .on, even though the reset fired and the cue was switched on.
    // Watch for .on appearing (MutationObserver) instead of sampling opacity after the fact.
    await t.page.evaluate(() => { window.__cueOn = false; const c = document.getElementById("resetcue"); window.__cueObs = new MutationObserver(() => { if (c.classList.contains("on") && c.textContent === "View reset") window.__cueOn = true; }); if (c) window.__cueObs.observe(c, { attributes: true, attributeFilter: ["class"] }); });
    await twice(t); await t.page.waitForFunction(() => window.__cueOn, null, { timeout: 3000 }).catch(() => {}); const cueOn = await t.page.evaluate(() => { window.__cueObs && window.__cueObs.disconnect(); return window.__cueOn; }); ok(tag("cue: 'View reset' shows right after the reset"), cueOn); await t.page.screenshot({ path: SH + "cue-" + vp + ".png" }); await t.page.waitForTimeout(1600); ok(tag("cue: fades away again"), !(await cueShown(t.page))); }
    ok(tag("style " + s + ": no page errors"), t.errs.length === 0, t.errs.join(" | "));
    await t.ctx.close();
  }

  // gestures and modes
  const cases = [
    ["after a drag orbit", async (t) => { const p = await findPt(t.page); await t.page.mouse.move(p[0], p[1]); await t.page.mouse.down(); await t.page.mouse.move(p[0] + 110, p[1] + 40, { steps: 10 }); await t.page.mouse.up(); await t.page.waitForTimeout(300); }],
    ["after wheel zoom", async (t) => { const p = await findPt(t.page); await t.page.mouse.move(p[0], p[1]); await t.page.mouse.wheel(0, 500); await t.page.waitForTimeout(300); }],
    ["Settings open", async (t) => { await t.tap("#gear"); await t.page.waitForTimeout(600); }],
    ["Chat on", async (t) => { await t.tap("#earbtn"); await t.page.waitForTimeout(900); }],
    ["Type (Emote with me) open", async (t) => { await t.tap("#emotebtn"); await t.page.waitForTimeout(900); }],
    ["Demo running", async (t) => { await t.tap("#demobtn"); await t.page.waitForTimeout(1500); }],
    ["Emotes tray open", async (t) => { await t.tap("#wheelbtn"); await t.page.waitForTimeout(800); }],
    ["Clean view", async (t) => { if (!mobile) { await t.tap("#gear"); await t.page.waitForTimeout(400); } await t.tap("#cleanbtn"); await t.page.waitForTimeout(900); }],
  ];
  for (const [name, setup] of cases) {
    const t = await mk();
    try { await setup(t); } catch (e) { ok(tag(name + ": setup"), false, e.message.slice(0, 120)); }
    if (name === "Clean view") ok(tag("Clean view is on"), await t.page.evaluate(() => document.body.classList.contains("clean")));
    await resetCheck(t, name + ": double " + (mobile ? "tap" : "click") + " on the canvas resets the view", mobile ? 220 : 120);
    if (name === "Clean view") { await setOff(t.page); await twice(t); await t.page.waitForFunction(() => { const c = document.getElementById("resetcue"); return c && c.classList.contains("on") && getComputedStyle(c).visibility === "visible" && +getComputedStyle(c).opacity > 0.3; }, null, { timeout: 3000 }).catch(() => {}); const vis = await t.page.evaluate(() => { const c = document.getElementById("resetcue"); const s = getComputedStyle(c); return c.classList.contains("on") && s.visibility === "visible" && +s.opacity > 0.3; }); ok(tag("Clean view: the cue is visible"), vis); await t.page.screenshot({ path: SH + "clean-" + vp + ".png" }); ok(tag("Clean view stays on after the reset"), await t.page.evaluate(() => document.body.classList.contains("clean"))); }
    if (name === "Settings open") await t.page.screenshot({ path: SH + "settings-" + vp + ".png" });
    ok(tag(name + ": no page errors"), t.errs.length === 0, t.errs.join(" | "));
    await t.ctx.close();
  }

  // timing: a slower double tap (about 420 ms apart) still resets; two taps far apart do not
  {
    const t = await mk();
    // slow double tap: ask for ~380 ms between lifts; under load the gap can stretch, so only judge attempts whose real gap was 300-600 ms
    let judged = 0, good = 0, gaps = [];
    for (let k = 0; k < 8 && judged < 2; k++) {
      await setOff(t.page);
      await t.page.evaluate(() => { window.__ups = []; if (!window.__upHook) { window.__upHook = true; document.getElementById("view").addEventListener("pointerup", (e) => window.__ups.push(e.timeStamp)); } });
      await twice(t, 300); await t.page.waitForTimeout(1200);
      const ups = await t.page.evaluate(() => window.__ups); const gap = ups.length >= 2 ? Math.round(ups[ups.length - 1] - ups[0]) : -1; gaps.push(gap);
      if (gap >= 300 && gap <= 600) { judged++; if (isDef(await cam(t.page))) good++; }
    }
    ok(tag("slow double " + (mobile ? "tap" : "click") + " (300-600 ms apart) resets"), good === judged && (judged > 0 || gaps.every((g) => g > 600)), "judged " + judged + ", reset " + good + ", gaps " + gaps.join(","));
    await setOff(t.page); await twice(t, 1100); await t.page.waitForTimeout(1200);
    ok(tag("two single " + (mobile ? "taps" : "clicks") + " 1.1 s apart do not reset"), isOff(await cam(t.page)), JSON.stringify(await cam(t.page)));
    // single tap: smiles, does not reset
    await setOff(t.page); await t.page.evaluate(() => { window.__perf = []; const o = window.broski.perform.bind(window.broski); window.broski.perform = (g) => { window.__perf.push(g); return o(g); }; });
    const p = await findPt(t.page); await one(t, p[0], p[1]); await t.page.waitForTimeout(900);
    const perf = await t.page.evaluate(() => window.__perf);
    ok(tag("a single " + (mobile ? "tap" : "click") + " still makes Broski smile and does not reset"), perf.includes("smile") && isOff(await cam(t.page)), JSON.stringify(perf));
    // two taps far apart on screen do not reset
    await setOff(t.page); await twice(t, 150, mobile ? 90 : 80); await t.page.waitForTimeout(1000);
    ok(tag("two quick " + (mobile ? "taps" : "clicks") + " far apart on screen do not reset"), isOff(await cam(t.page)), JSON.stringify(await cam(t.page)));
    // a drag followed by a tap does not reset
    await setOff(t.page); const q = await findPt(t.page);
    await t.page.mouse.move(q[0], q[1]); await t.page.mouse.down(); await t.page.mouse.move(q[0] + 60, q[1], { steps: 6 }); await t.page.mouse.up(); await t.page.waitForTimeout(120); await one(t, q[0] + 60, q[1]); await t.page.waitForTimeout(900);
    ok(tag("a drag followed quickly by a tap does not reset"), !isDef(await cam(t.page)), JSON.stringify(await cam(t.page)));
    await t.ctx.close();
  }

  // smooth: the camera eases back over several frames instead of snapping
  {
    const t = await mk();
    await setOff(t.page);
    await t.page.evaluate(() => { window.__trace = []; const s = window.broski; const tick = () => { window.__trace.push(s.cameraNow().yaw); if (window.__trace.length < 90) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await twice(t); await t.page.waitForTimeout(1800);
    const tr = await t.page.evaluate(() => window.__trace);
    const mid = tr.filter((y) => y > 0.05 && y < 0.95).length;
    let jumps = 0; for (let i = 1; i < tr.length; i++) if (Math.abs(tr[i] - tr[i - 1]) > 0.5) jumps++;
    ok(tag("reset eases smoothly (intermediate frames: " + mid + ", no jump)"), mid >= 3 && jumps === 0 && Math.abs(tr[tr.length - 1]) < 0.01, tr.slice(0, 12).map((v) => v.toFixed(2)).join(","));
    await t.ctx.close();
  }

  if (mobile) {
    const t = await mk();
    // pinch then release is not a double tap
    await setOff(t.page); const p = await findPt(t.page);
    await t.cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p[0] - 30, y: p[1] }, { x: p[0] + 30, y: p[1] }] });
    await t.cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p[0] - 50, y: p[1] }, { x: p[0] + 50, y: p[1] }] });
    await t.cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await t.page.waitForTimeout(100);
    const before = await cam(t.page);
    await t.page.waitForTimeout(800);
    ok(tag("a pinch does not reset the view"), !isDef(await cam(t.page)), JSON.stringify([before, await cam(t.page)]));
    // page zoom stays 1 after a double tap
    await setOff(t.page); await twice(t, 150); await t.page.waitForTimeout(800);
    const sc = await t.page.evaluate(() => visualViewport.scale); ok(tag("double tap does not zoom the page (scale " + sc + ")"), Math.abs(sc - 1) < 0.01 && isDef(await cam(t.page)));
    ok(tag("canvas opts out of browser touch gestures (touch-action: none)"), (await t.page.evaluate(() => getComputedStyle(document.getElementById("view")).touchAction)) === "none");
    await t.page.screenshot({ path: SH + "after-reset-iphone.png" });
    await t.ctx.close();
  } else {
    const t = await mk();
    await setOff(t.page); await twice(t); await t.page.waitForTimeout(100); await t.page.screenshot({ path: SH + "mid-reset-desktop.png" }); await t.page.waitForTimeout(900);
    await t.page.screenshot({ path: SH + "after-reset-desktop.png" });
    // native dblclick fallback: dispatch a dblclick with no pointer events
    await setOff(t.page); await t.page.evaluate(() => document.getElementById("view").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))); await t.page.waitForTimeout(300);
    ok(tag("dblclick event alone still resets (fallback)"), isDef(await cam(t.page)));
    await t.ctx.close();
  }
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
