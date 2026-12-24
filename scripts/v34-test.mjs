// 1.22.2: Emote rename, labeled top bar. Desktop + iPhone 13 emulation, Chrome fake camera (still portrait).
// usage: node scripts/v34-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v34-"; const T = "/workspace/broski-3d-site-test/";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const guard = () => {
  const log = (window.__g = { video: 0, audio: 0 });
  const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = (c) => { if (c && c.video) log.video++; if (c && c.audio) log.audio++; return g(c); };
};
const WORDS = { emotebtn: "Type", resetbtn: "Reset", clonebtn: "Clone", cambtn: "Copy face", earbtn: "Chat", demobtn: "Demo", info: "About" };   // 1.22.6: Listen is Chat, Emote is Type   // 1.22.4: Settings is an icon-only gear before About
const ORDER = ["earbtn", "emotebtn", "clonebtn", "cambtn", "resetbtn", "gear", "demobtn", "info"];   // 1.22.8: Demo before About. 1.22.6: Chat, Type, Clone, Copy face, Reset, Settings, About
const sleep = (p, ms) => p.waitForTimeout(ms);

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const ctxOpts = mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } };
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + T + "clone-face.y4m"] });
  const ctx = await b.newContext(ctxOpts); await ctx.grantPermissions(["camera", "microphone"]); await ctx.addInitScript(guard);
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/TensorFlow|INFO:|GPU stall/.test(m.text())) errs.push(m.text()); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const waitFor = (fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);
  await page.goto(base, { waitUntil: "networkidle" }); await sleep(page, 900);

  // ---------- labeled top bar ----------
  const bar = await page.evaluate((W) => {
    const out = { btns: [], ids: [] };
    for (const e of document.querySelectorAll("#topbtns button")) {
      const l = e.querySelector(".tb-l"), r = e.getBoundingClientRect(), lr = l ? l.getBoundingClientRect() : null, sv = e.querySelector("svg");
      out.btns.push({ id: e.id, word: l?.textContent.trim(), vis: !!l && lr.width > 6 && lr.height > 6 && getComputedStyle(l).visibility !== "hidden", clipped: !!l && l.scrollWidth > l.clientWidth + 1, icon: !!sv && sv.getBoundingClientRect().width > 10, label: e.getAttribute("aria-label"), x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, emoji: /\p{Extended_Pictographic}/u.test(e.textContent) });
    }
    const bb = document.getElementById("topbar").getBoundingClientRect();
    out.bar = { b: bb.bottom, r: bb.right, l: bb.left, sw: document.documentElement.scrollWidth, vw: innerWidth };
    const hb = window.broski.headBox(); out.hb = hb; return out;
  }, WORDS);
  ok(tag("top bar order is Chat, Type, Clone, Copy face, Reset, Settings, Demo, About; labeled ones have their word: " + bar.btns.map((x) => x.word).join(", ")), bar.btns.length === 9 && bar.btns.map((x) => x.id).join() === ORDER.join() && bar.btns.filter((x) => x.id !== "gear").every((x) => x.word === WORDS[x.id]), JSON.stringify(bar.btns.map((x) => x.id + ":" + x.word)));
  ok(tag("every top-bar button shows an icon and a visible, unclipped word"), bar.btns.every((x) => x.icon && (x.id === "gear" ? !x.word : x.vis && !x.clipped)));
  ok(tag("aria-label matches the visible word"), bar.btns.every((x) => x.label === (x.id === "gear" ? "Settings" : x.word)), JSON.stringify(bar.btns.map((x) => x.label)));
  ok(tag("no emoji in the top bar"), bar.btns.every((x) => !x.emoji));
  ok(tag("top bar buttons stay inside the screen, no horizontal scroll"), bar.btns.every((x) => x.x >= 0 && x.r <= bar.bar.vw) && bar.bar.sw <= bar.bar.vw, JSON.stringify({ sw: bar.bar.sw, vw: bar.bar.vw, maxR: Math.max(...bar.btns.map((x) => x.r)) }));
  ok(tag("buttons are at least 44 px tall and do not overlap each other"), bar.btns.every((x) => x.h >= 44) && bar.btns.every((x, i) => bar.btns.every((y, j) => i === j || x.r <= y.x + 0.5 || y.r <= x.x + 0.5 || x.b <= y.y + 0.5 || y.b <= x.y + 0.5)));
  const lowest = Math.max(...bar.btns.map((x) => x.b));
  ok(tag("top bar ends above Broski eyes, with the cheek room (bar bottom " + Math.round(lowest) + " vs eyes y " + Math.round(bar.hb.y) + ")"), lowest < bar.hb.y - bar.hb.ry * 0.5, JSON.stringify(bar.hb));
  if (mobile) { const rows = new Set(bar.btns.map((x) => Math.round(x.y))); ok(tag("iPhone: bar wraps into 2 tidy rows (" + rows.size + ")"), rows.size === 2); }
  await page.screenshot({ path: SH + "topbar-" + vp + ".png" });
  const gear = bar.btns.find((x) => x.id === "gear"), about = bar.btns.find((x) => x.id === "info");
  const gs = await page.evaluate(() => { const e = document.getElementById("gear"), c = getComputedStyle(e), r = e.getBoundingClientRect(); return { radius: c.borderTopLeftRadius, w: r.width, h: r.height, text: e.textContent.trim(), label: e.getAttribute("aria-label") }; });
  ok(tag("Settings is a round icon-only gear with no word, aria-label Settings"), !gear.word && gs.text === "" && gs.label === "Settings" && Math.abs(gs.w - gs.h) < 1 && parseFloat(gs.radius) >= gs.w / 2 - 0.5, JSON.stringify(gs));
  const demo = bar.btns.find((x) => x.id === "demobtn");
  ok(tag("Settings, then Demo, then About, side by side in the same row"), Math.abs(gear.y - about.y) < 1 && Math.abs(demo.y - about.y) < 1 && gear.r <= demo.x + 0.5 && demo.r <= about.x + 0.5 && !bar.btns.some((x) => !["gear", "demobtn", "info"].includes(x.id) && Math.abs(x.y - about.y) < 1 && x.x > gear.x), JSON.stringify([gear.x, gear.r, demo.x, demo.r, about.x]));
  if (mobile) {
    const rows = [bar.btns.slice(0, 5), bar.btns.slice(5)];
    const cen = (row) => (Math.min(...row.map((x) => x.x)) + Math.max(...row.map((x) => x.r))) / 2;
    ok(tag("iPhone: 5 + 4 buttons, both rows centred (centres " + Math.round(cen(rows[0])) + " and " + Math.round(cen(rows[1])) + ", screen centre " + bar.bar.vw / 2 + ")"), rows[0].length === 5 && rows[1].length === 4 && Math.abs(cen(rows[0]) - cen(rows[1])) < 2 && Math.abs(cen(rows[1]) - bar.bar.vw / 2) < 2, JSON.stringify(rows[1].map((x) => [x.id, Math.round(x.x), Math.round(x.r)])));
  }
  await tap("#gear"); await sleep(page, 400);
  const gp = await page.evaluate(() => { const e = document.getElementById("gear"); return { exp: e.getAttribute("aria-expanded"), open: document.body.classList.contains("panel-open"), bg: getComputedStyle(e).backgroundColor }; });
  ok(tag("Settings looks pressed in while the panel is open"), gp.exp === "true" && gp.open, JSON.stringify(gp));
  if (!mobile) {
    await page.mouse.move(5, 500); await sleep(page, 500); await page.hover("#gear");
    await page.waitForFunction(() => !document.getElementById("tooltip").hidden, null, { timeout: 3000 }).catch(() => {});
    const tt = await page.evaluate(() => { const t = document.getElementById("tooltip"); return { st: t.querySelector("strong")?.textContent, sub: t.querySelector("span")?.textContent, hidden: t.hidden }; });
    ok(tag("Settings tooltip shows Settings plus its description"), !tt.hidden && tt.st === "Settings" && /Colors/.test(tt.sub), JSON.stringify(tt));
    await page.mouse.move(5, 500); await sleep(page, 200);
  }
  await page.keyboard.press("Escape"); await tap("#gear"); await sleep(page, 400);
  if (await page.evaluate(() => document.body.classList.contains("panel-open"))) { await tap("#panel .close"); await sleep(page, 400); }
  ok(tag("Settings is not pressed after the panel closes"), await page.evaluate(() => document.getElementById("gear").getAttribute("aria-expanded") === "false" && !document.body.classList.contains("panel-open")));


  const oldNames = await page.evaluate(() => { const bad = []; for (const e of document.querySelectorAll("button, [aria-label], [title]")) { const t = (e.textContent || "").trim(); for (const a of ["aria-label", "title"]) { const v = e.getAttribute(a) || ""; if (/\\b(Listen|Emote)\\b/.test(v) && !/Emotes|emotes/.test(v)) bad.push(e.id + "[" + a + "]=" + v); } if (/^(Listen|Emote)$/.test(t)) bad.push(e.id + "=" + t); } return bad; });
  ok(tag("no visible 'Listen' or 'Emote' name is left on any button"), oldNames.length === 0, JSON.stringify(oldNames));
  // ---------- Emote rename ----------
  const names = await page.evaluate(() => { const bad = []; for (const e of document.querySelectorAll("*")) for (const a of ["aria-label", "title", "placeholder", "alt"]) { const v = e.getAttribute(a); if (v && /emote with me/i.test(v)) bad.push(e.id + "[" + a + "]"); } if (/emote with me/i.test(document.body.textContent)) bad.push("textContent"); return bad; });
  ok(tag("'Emote with me' appears nowhere in the UI text or labels"), names.length === 0, JSON.stringify(names));
  await tap("#emotebtn"); await sleep(page, 500);
  const em = await page.evaluate(() => ({ title: document.querySelector("#emote .em-title")?.textContent.trim(), dlg: document.getElementById("emote").getAttribute("aria-label"), close: document.getElementById("em-close").getAttribute("aria-label"), open: !document.getElementById("emote").hidden }));
  ok(tag("Type opens and its dialog says Type"), em.open && em.title === "Type" && em.dlg === "Type" && /^Exit Type/.test(em.close), JSON.stringify(em));
  await page.keyboard.press("Escape"); await sleep(page, 500);
  if (await page.evaluate(() => !document.getElementById("emote").hidden)) await tap("#em-close");
  await sleep(page, 300);

  // ---------- with a clone on ----------
  await tap("#clonebtn"); await sleep(page, 300); await tap("#cl-take");
  await waitFor(() => window.broskiClone.state().phase === "review" && !document.getElementById("cl-use").hidden && document.getElementById("cl-use").disabled === false, null, 45000);
  await tap("#cl-use"); await sleep(page, 800);
  let c = await page.evaluate(() => ({ active: window.broskiClone.state().active, word: document.querySelector("#clonebtn .tb-l").textContent, label: document.getElementById("clonebtn").getAttribute("aria-label") }));
  ok(tag("clone on: the button says Clear"), c.active && c.word === "Clear" && c.label === "Clear", JSON.stringify(c));
  await tap("#clonebtn"); await sleep(page, 500);
  c = await page.evaluate(() => ({ active: window.broskiClone.state().active, word: document.querySelector("#clonebtn .tb-l").textContent }));
  ok(tag("tapping Clear removes the clone and the word goes back to Clone"), !c.active && c.word === "Clone", JSON.stringify(c));
  ok(tag("no page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await b.close();
}
console.log("\nv34: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
