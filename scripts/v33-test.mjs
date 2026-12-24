// 1.22.1 tooltips on the top bar buttons (1.22.2: buttons carry a word, tooltip is the description only). Desktop (mouse) + iPhone 13 emulation (touch long press).
// usage: node scripts/v33-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v33-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const IDS = ["resetbtn", "gear", "clonebtn", "cambtn", "earbtn", "demobtn", "info"];   // 1.22.8: Demo added
const tipState = () => { const t = document.getElementById("tooltip"); const r = t.getBoundingClientRect(); return { hidden: t.hidden, text: t.querySelector("span")?.textContent, sub: t.querySelector("strong")?.textContent, x: r.left, y: r.top, r: r.right, b: r.bottom, vw: document.documentElement.clientWidth, vh: innerHeight, role: t.getAttribute("role") }; };

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  const meta = await page.evaluate((ids) => ids.map((id) => { const e = document.getElementById(id); return { id, ok: !!e, label: e?.getAttribute("aria-label"), title: e?.hasAttribute("title"), top: !!e?.closest("#topbar"), text: e?.textContent.trim() }; }), IDS);
  const icons = await page.evaluate(() => [...document.querySelectorAll("#topbtns button.iconbtn")].map((e) => e.id));
  ok(tag("every top-bar icon button (" + icons.join(",") + ") has a tooltip"), icons.length === IDS.length && icons.every((id) => IDS.includes(id)) && meta.every((m) => m.ok && m.top), JSON.stringify(icons));
  ok(tag("tooltip is only the description: one line, no repeat of the button word"), await page.evaluate(() => { const t = document.getElementById("tooltip"); return t.querySelectorAll("span").length === 1; }));
  ok(tag("each has an aria-label and no native title"), meta.every((m) => m.label && !m.title), JSON.stringify(meta.map((m) => m.id + ":" + m.label)));
  ok(tag("tooltip element has role=tooltip and starts hidden"), await page.evaluate(() => { const t = document.getElementById("tooltip"); return t.getAttribute("role") === "tooltip" && t.hidden; }));

  if (!mobile) {
    // first hover: delayed
    await page.mouse.move(5, 400);
    await page.hover("#gear"); const t0 = Date.now();
    await page.waitForTimeout(150);
    ok(tag("first hover waits a short delay before showing"), (await page.evaluate(tipState)).hidden);
    await page.waitForFunction(() => !document.getElementById("tooltip").hidden, null, { timeout: 3000 }).catch(() => {});
    const dt = Date.now() - t0;
    let s = await page.evaluate(tipState);
    ok(tag("hover shows the tooltip (" + dt + " ms after hover, includes the 150 ms check)"), !s.hidden && s.text === "Colors, background, camera, voice and clone", s.text);
    ok(tag("hovered button gets aria-describedby=tooltip"), await page.evaluate(() => document.getElementById("gear").getAttribute("aria-describedby") === "tooltip"));
    ok(tag("tooltip sits inside the viewport"), s.x >= 0 && s.y >= 0 && s.r <= s.vw && s.b <= s.vh, JSON.stringify([s.x, s.y, s.r, s.b]));
    await page.screenshot({ path: SH + "tooltip-settings-desktop.png" });
    // moving to adjacent button: no delay
    await page.hover("#info"); await page.waitForTimeout(60);   // 1.22.4: About is the button next to Settings
    s = await page.evaluate(tipState);
    ok(tag("moving to the next button shows its tooltip at once"), !s.hidden && s.text === "Guide, credits and sources", s.text);
    const seen = {};
    for (const id of IDS) { await page.hover("#" + id); await page.waitForTimeout(80); seen[id] = (await page.evaluate(tipState)).text; }
    console.log("  desktop labels: " + JSON.stringify(seen));
    ok(tag("every top-bar icon button shows its own label"), Object.values(seen).every((v) => v && v.length > 1) && new Set(Object.values(seen)).size === IDS.length, JSON.stringify(seen));
    await page.mouse.move(5, 500); await page.waitForTimeout(150);
    ok(tag("leaving the button hides the tooltip"), (await page.evaluate(tipState)).hidden && await page.evaluate(() => !document.querySelector("[aria-describedby=tooltip]")));
    // keyboard focus
    await page.evaluate(() => document.getElementById("resetbtn").focus());
    await page.keyboard.press("Tab"); await page.waitForTimeout(100);
    s = await page.evaluate(() => ({ ...(({ hidden, text }) => ({ hidden, text }))(document.getElementById("tooltip") && { hidden: document.getElementById("tooltip").hidden, text: document.getElementById("tooltip").querySelector("span").textContent }), active: document.activeElement.id }));
    ok(tag("keyboard focus shows the tooltip for the focused button"), !s.hidden && !!s.text, JSON.stringify(s));
    await page.keyboard.press("Escape"); await page.waitForTimeout(100);
    ok(tag("Escape hides the tooltip"), (await page.evaluate(tipState)).hidden);
    await page.screenshot({ path: SH + "tooltip-focus-desktop.png" });
  } else {
    const cdp = await ctx.newCDPSession(page);
    const box = await page.locator("#gear").boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const expanded = () => page.evaluate(() => document.getElementById("gear").getAttribute("aria-expanded"));
    const before = await expanded();
    // long press
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await page.waitForTimeout(700);
    let s = await page.evaluate(tipState);
    ok(tag("long press shows the tooltip on touch"), !s.hidden && s.text === "Colors, background, camera, voice and clone", s.text);
    ok(tag("long-press tooltip stays inside the iPhone viewport"), s.x >= 0 && s.y >= 0 && s.r <= s.vw && s.b <= s.vh, JSON.stringify([Math.round(s.x), Math.round(s.y), Math.round(s.r), Math.round(s.b), s.vw, s.vh]));
    await page.screenshot({ path: SH + "tooltip-longpress-iphone.png" });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(500);
    ok(tag("releasing a long press does not fire the button"), (await expanded()) === before, before + " -> " + (await expanded()));
    // normal tap still works, once
    await page.waitForTimeout(1900);
    await page.tap("#gear"); await page.waitForTimeout(500);
    const after = await expanded();
    ok(tag("a normal tap still opens settings once and shows no tooltip"), after !== before && (await page.evaluate(tipState)).hidden, before + " -> " + after);
    await page.tap("#panel .close"); await page.waitForTimeout(400);
    // tap on each icon: tooltip stays hidden
    const s2 = await page.evaluate(tipState);
    ok(tag("no stuck tooltip after touch"), s2.hidden);
    for (const id of ["resetbtn", "info"]) {
      const bx = await page.locator("#" + id).boundingBox();
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 }] });
      await page.waitForTimeout(650);
      const st = await page.evaluate(tipState);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await page.waitForTimeout(300);
      ok(tag("long press on " + id + " shows '" + st.text + "'"), !st.hidden && !!st.text && st.x >= 0 && st.r <= st.vw, JSON.stringify([st.text, Math.round(st.x), Math.round(st.r)]));
      await page.waitForTimeout(1900);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  ok(tag("no page errors"), errs.length === 0, errs.join(" | "));
  await b.close();
}
console.log("\n" + passes + "/" + (passes + fails) + " passed"); process.exit(fails ? 1 : 0);
