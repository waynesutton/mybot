// 1.22.6 (1.22.8: Demo added before About, iPhone is 4 + 4): top bar order Chat, Type, Clone, Copy face, Reset, Settings (gear), Demo, About; Listen renamed Chat, Emote renamed Type.
// Desktop + iPhone 13 emulation. usage: node scripts/v38-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v38-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const ORDER = ["earbtn", "emotebtn", "clonebtn", "cambtn", "resetbtn", "gear", "demobtn", "info"];
const WORDS = { earbtn: "Chat", emotebtn: "Type", clonebtn: "Clone", cambtn: "Copy face", resetbtn: "Reset", gear: "", demobtn: "Demo", info: "About" };

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  const bar = await page.evaluate(() => [...document.querySelectorAll("#topbtns button")].map((e) => { const r = e.getBoundingClientRect(); const l = e.querySelector(".tb-l"); return { id: e.id, word: l ? l.textContent.trim() : "", label: e.getAttribute("aria-label"), x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, clipped: !!l && l.scrollWidth > l.clientWidth + 1 }; }));
  ok(tag("order is Chat, Type, Clone, Copy face, Reset, Settings, Demo, About: " + bar.map((x) => x.word || (x.id === "gear" ? "(gear)" : "?")).join(", ")), bar.map((x) => x.id).join() === ORDER.join(), bar.map((x) => x.id).join());
  ok(tag("each button shows its word (Settings has none) and the aria-label matches"), bar.every((x) => x.word === WORDS[x.id] && x.label === (x.id === "gear" ? "Settings" : WORDS[x.id])) && bar.every((x) => !x.clipped), JSON.stringify(bar.map((x) => x.id + ":" + x.label)));
  const vw = await page.evaluate(() => innerWidth);
  ok(tag("all buttons stay inside the screen and do not overlap"), bar.every((x) => x.x >= 0 && x.r <= vw && x.h >= 44) && bar.every((x, i) => bar.every((y, j) => i === j || x.r <= y.x + 0.5 || y.r <= x.x + 0.5 || x.b <= y.y + 0.5 || y.b <= x.y + 0.5)), "vw " + vw);
  const gear = bar.find((x) => x.id === "gear");
  ok(tag("Settings is still the round icon-only gear"), Math.abs(gear.w - gear.h) < 1 && gear.word === "" && await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById("gear")).borderTopLeftRadius) >= 21));
  if (mobile) {
    const rows = [...new Set(bar.map((x) => Math.round(x.y)))];
    const first = bar.filter((x) => Math.round(x.y) === rows[0]).map((x) => x.word || "gear"), second = bar.filter((x) => Math.round(x.y) === rows[1]).map((x) => x.word || "gear");
    ok(tag("iPhone: two rows, 4 + 4 (" + first.join(", ") + " / " + second.join(", ") + ")"), rows.length === 2 && first.length === 4 && second.length === 4 && first.join() === "Chat,Type,Clone,Copy face" && second.join() === "Reset,gear,Demo,About");
    const cen = (row) => (Math.min(...bar.filter((x) => Math.round(x.y) === row).map((x) => x.x)) + Math.max(...bar.filter((x) => Math.round(x.y) === row).map((x) => x.r))) / 2;
    ok(tag("iPhone: rows are balanced and centred"), rows.length === 2 && Math.abs(cen(rows[0]) - cen(rows[1])) < 2 && Math.abs(cen(rows[0]) - vw / 2) < 2);
  } else {
    ok(tag("desktop: one row, left to right in order"), new Set(bar.map((x) => Math.round(x.y))).size === 1 && bar.every((x, i) => i === 0 || x.x > bar[i - 1].x));
  }
  await page.screenshot({ path: SH + "topbar-" + vp + ".png" });

  // names elsewhere
  const old = await page.evaluate(() => { const bad = []; for (const e of document.querySelectorAll("*")) { for (const a of ["aria-label", "title", "placeholder"]) { const v = e.getAttribute(a) || ""; if (/\b(Listen|Emote)\b/.test(v) && !/Emotes|emotes|Emote wheel/.test(v) && e.id !== "livestop") bad.push((e.id || e.tagName) + "[" + a + "]=" + v); } } const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = walk.nextNode())) { const t = n.textContent.trim(); if (/^(Listen|Emote|Emote with me)$/.test(t)) bad.push("text=" + t); } return bad; });
  ok(tag("no 'Listen' or 'Emote' name is left in labels, titles or visible text (the 'Emotes' wheel keeps its name)"), old.length === 0, JSON.stringify(old));
  await tap("#emotebtn"); await page.waitForTimeout(500);
  const em = await page.evaluate(() => ({ open: !document.getElementById("emote").hidden, title: document.querySelector("#emote .em-title")?.textContent.trim(), dlg: document.getElementById("emote").getAttribute("aria-label"), close: document.getElementById("em-close").getAttribute("aria-label"), pressed: document.getElementById("emotebtn").getAttribute("aria-pressed") }));
  ok(tag("Type opens the composer, titled Type, close label Exit Type"), em.open && em.title === "Type" && em.dlg === "Type" && /^Exit Type/.test(em.close) && em.pressed === "true", JSON.stringify(em));
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);

  if (!mobile) {
    const tips = {};
    for (const id of ["earbtn", "emotebtn", "cambtn", "gear"]) { await page.mouse.move(5, 500); await page.waitForTimeout(500); await page.hover("#" + id); await page.waitForFunction(() => !document.getElementById("tooltip").hidden, null, { timeout: 3000 }).catch(() => {}); tips[id] = await page.evaluate(() => document.getElementById("tooltip").textContent); }
    console.log("  tips: " + JSON.stringify(tips));
    ok(tag("Type tooltip mentions Chat, not Listen"), /Turns off Copy face and Chat\.$/.test(tips.emotebtn), tips.emotebtn);
    ok(tag("Chat and Copy face tooltips say 'Turns off Type'"), [tips.earbtn, tips.cambtn].every((t) => /Turns off Type\.$/.test(t)) && !/Emote|Listen/.test(Object.values(tips).join(" ")), JSON.stringify(tips));
    ok(tag("Settings tooltip still names Settings"), /^Settings/.test(tips.gear), tips.gear);
    await page.mouse.move(5, 500);
  }
  ok(tag("no page errors"), errs.length === 0, errs.slice(0, 2).join(" | "));
  await b.close();
}
console.log("\nv38: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
