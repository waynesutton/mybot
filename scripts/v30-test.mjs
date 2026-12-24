// 1.21.0 (Cloud style checks removed in 1.22.0): Clouds background. Desktop + iPhone 13 emulation.
// usage: node scripts/v30-test.mjs [base]
import { chromium, devices } from "playwright-core"; import fs from "node:fs";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v30-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
// pixel stats of the avatar canvas from the engine's own capture (RGBA, bottom row first)
const statsFn = () => window.broski.capture().then(({ px, w, h }) => {
  const hb = window.broski.headBox(); const dpr = w / window.broski.canvas.clientWidth;
  const cx = Math.round(hb.x * dpr), cy = Math.round(hb.y * dpr), rx = Math.round(hb.rx * dpr * 1.2), ry = Math.round(hb.ry * dpr * 1.2);
  let white = 0, dark = 0, n = 0, sr = 0, sg = 0, sb = 0;
  for (let y = cy - ry; y < cy + ry; y++) for (let x = cx - rx; x < cx + rx; x++) {
    if (x < 0 || y < 0 || x >= w || y >= h) continue; const i = ((h - 1 - y) * w + x) * 4; const r = px[i], g = px[i + 1], b = px[i + 2];
    n++; sr += r; sg += g; sb += b; if (r > 215 && g > 220 && b > 225) white++; if (r < 90 && g < 100 && b < 130) dark++;
  }
  return { white: white / n, dark: dark / n, mr: sr / n, mg: sg / n, mb: sb / n };
});
// dark pixels inside a rectangle given in head-box units (x, y from the head centre, in head radii)
const darkIn = (rx0, rx1, ry0, ry1) => ([a, b, c, d]) => window.broski.capture().then(({ px, w, h }) => {
  const hb = window.broski.headBox(); const dpr = w / window.broski.canvas.clientWidth; let dark = 0, n = 0;
  for (let y = Math.round((hb.y + c * hb.ry) * dpr); y < Math.round((hb.y + d * hb.ry) * dpr); y++) for (let x = Math.round((hb.x + a * hb.rx) * dpr); x < Math.round((hb.x + b * hb.rx) * dpr); x++) {
    if (x < 0 || y < 0 || x >= w || y >= h) continue; const i = ((h - 1 - y) * w + x) * 4; n++; if (px[i] < 90 && px[i + 1] < 100 && px[i + 2] < 130) dark++;
  } return dark / Math.max(1, n);
});
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined, acceptDownloads: true } : { viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { const x = m.text(); if ((m.type() === "error" || m.type() === "warning") && !x.includes("INFO:") && !x.includes("TensorFlow Lite") && !x.includes("GPU stall") && !x.includes("GL Driver Message")) errs.push(m.type() + ": " + x.slice(0, 200)); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const go = async (q) => { await page.goto(base + q, { waitUntil: "networkidle" }); await page.waitForTimeout(900); };
  const raf = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  // ---------- rail, and the Cloud style is gone (1.22.0) ----------
  await go("?style=feelings");
  const rail = await page.evaluate(() => [...document.querySelectorAll("#styles button")].map((x) => x.dataset.style + ":" + x.textContent.trim()));
  ok(tag("rail order: Broski 3D, Blue glow, Clay, Feelings, Joystick, Orb (no Cloud)"), rail.join() === "broski:Broski 3D,glow:Blue glow,clay:Clay,feelings:Feelings,joystick:Joystick,orb:Orb", rail.join());
  await page.screenshot({ path: SH + "rail-" + vp + ".png" });
  await page.evaluate(() => localStorage.setItem("broski-style", "cloud"));
  await go(""); await page.waitForTimeout(500);
  const saved = await page.evaluate(() => window.broski.styleId);
  ok(tag("a saved Cloud style falls back to Feelings"), saved === "feelings", saved);
  await page.evaluate(() => localStorage.removeItem("broski-style"));

  // ---------- clouds background ----------
  await go("?style=feelings&bgq=1");
  const bgs = await page.evaluate(() => window.broskiBg.BGS.map((x) => x.id));
  ok(tag("13 backgrounds, Clouds and Chroma Key then Pink Dither last"), bgs.length === 13 && bgs[10] === "clouds" && bgs[11] === "chroma" && bgs[12] === "pinkdither", bgs.join());
  const sws = await page.evaluate(() => [...document.querySelectorAll("#bgpick .bgsw")].map((x) => x.dataset.bg).join());
  ok(tag("Clouds swatch is in the tray"), sws.includes("rain,clouds,chroma"), sws);
  await tap("#wheelbtn"); await page.waitForTimeout(500); await tap("#bgswitch"); await page.waitForTimeout(300);
  await tap('.bgsw[data-bg="clouds"]'); await page.waitForTimeout(500);
  await page.evaluate(() => { const l = window.broskiBg.layer; l.fixedTime = 7.3; l.forceE = 0.2; });
  let cb = await page.evaluate(() => ({ id: window.broskiBg.layer.def.id, mode: window.broskiBg.layer.mode, saved: localStorage.getItem("broski-bg"), px: window.broskiBg.layer.pixels(12, 8) }));
  const spread = (px) => { let lo = 1e9, hi = -1; for (let i = 0; i < px.length; i += 3) { const l = px[i] + px[i + 1] + px[i + 2]; lo = Math.min(lo, l); hi = Math.max(hi, l); } return hi - lo; };
  const bright = (px) => px.reduce((a, b) => a + b, 0) / px.length;
  ok(tag("Clouds background selected, saved, and shows sky and cloud (spread " + spread(cb.px) + ", mean " + bright(cb.px).toFixed(0) + ")"), cb.id === "clouds" && cb.mode === 10 && cb.saved === "clouds" && spread(cb.px) > 120 && bright(cb.px) > 100, JSON.stringify([cb.id, cb.mode, cb.saved]));
  await page.evaluate(() => window.broskiBg.setPanel(false)); await page.evaluate(() => document.getElementById("wheelbtn")?.click()); await page.waitForTimeout(400);
  await page.screenshot({ path: SH + "cloud-bg-" + vp + ".png" });
  // options
  await page.evaluate(() => window.broskiBg.setPanel(true)); await page.waitForTimeout(300);
  const ctl = await page.evaluate(() => [...document.querySelectorAll("#bgo-body .bgo-row")].map((r) => r.dataset.k + ":" + r.querySelectorAll(".bgo-seg button").length));
  ok(tag("options: Light (4 choices), Cover, Billow, Speed, Voice"), ctl.join() === "light:4,cover:0,billow:0,speed:0,react:0", ctl.join());
  await page.screenshot({ path: SH + "cloud-bg-options-" + vp + ".png" });
  const base0 = await page.evaluate(() => window.broskiBg.layer.pixels(12, 8));
  const diffs = [];
  for (const i of [1, 2, 3]) { await page.evaluate((i) => document.querySelectorAll('#bgo-body .bgo-row[data-k="light"] .bgo-seg button')[i].click(), i); await page.waitForTimeout(150); const px = await page.evaluate(() => window.broskiBg.layer.pixels(12, 8)); diffs.push(px.reduce((a, v, k) => a + Math.abs(v - base0[k]), 0) / px.length); await page.screenshot({ path: SH + "cloud-bg-light" + i + "-" + vp + ".png" }); }
  ok(tag("each Light changes the sky (mean pixel change " + diffs.map((d) => d.toFixed(0)).join("/") + ")"), diffs.every((d) => d > 8), diffs.join());
  await page.evaluate(() => { const r = document.querySelector('#bgo-body .bgo-row[data-k="light"] .bgo-seg button'); r.click(); });
  const lowCover = await page.evaluate(() => { const i = document.querySelector('#bgo-body .bgo-row[data-k="cover"] input'); i.value = "0.2"; i.dispatchEvent(new Event("input")); return window.broskiBg.layer.pixels(12, 8); });
  const hiCover = await page.evaluate(() => { const i = document.querySelector('#bgo-body .bgo-row[data-k="cover"] input'); i.value = "1"; i.dispatchEvent(new Event("input")); return window.broskiBg.layer.pixels(12, 8); });
  ok(tag("Cover slider: more cover is whiter (mean " + bright(lowCover).toFixed(0) + " to " + bright(hiCover).toFixed(0) + ")"), bright(hiCover) !== bright(lowCover) && Math.abs(bright(hiCover) - bright(lowCover)) > 3);
  await page.evaluate(() => { const i = document.querySelector('#bgo-body .bgo-row[data-k="cover"] input'); i.value = "0.6"; i.dispatchEvent(new Event("input")); window.broskiBg.setPanel(false); });
  // voice reaction: loudness changes the picture
  await page.evaluate(() => { window.broskiBg.layer.forceE = 0; }); await page.waitForTimeout(900); const e0 = await page.evaluate(() => window.broskiBg.layer.pixels(12, 8)); await page.evaluate(() => { window.broskiBg.layer.forceE = 1; }); await page.waitForTimeout(900); const e1 = await page.evaluate(() => window.broskiBg.layer.pixels(12, 8));
  ok(tag("Clouds react to loudness"), e0.reduce((a, v, k) => a + Math.abs(v - e1[k]), 0) / e0.length > 1.5);
  // seed and Chroma still work
  const sd = await page.evaluate(() => { window.broskiBg.layer.forceE = 0.2; const a = window.broskiBg.layer.pixels(12, 8); window.broskiBg.applySeed("comet-42", { animate: false, caption: false, url: false }); const b = window.broskiBg.layer.pixels(12, 8); window.broskiBg.applySeed("", { animate: false, caption: false, url: false }); return a.reduce((s, v, k) => s + Math.abs(v - b[k]), 0) / a.length; });
  ok(tag("a seed re-tints the Clouds background (change " + sd.toFixed(0) + ")"), sd > 4);
  await tap('.bgsw[data-bg="chroma"]').catch(() => page.evaluate(() => document.querySelector('.bgsw[data-bg="chroma"]').click())); await page.waitForTimeout(300);
  const chroma = await page.evaluate(() => { const l = window.broskiBg.layer; l.fixedTime = 1; return { id: l.def.id, mode: l.mode, px: l.pixels(4, 4).slice(0, 3) }; });
  ok(tag("Chroma Key still flat green (renumbered to mode 11)"), chroma.id === "chroma" && chroma.mode === 11 && chroma.px[0] === 0 && chroma.px[1] > 160 && chroma.px[1] < 195 && chroma.px[2] > 50 && chroma.px[2] < 80, JSON.stringify(chroma));
  const bench = await page.evaluate(() => { const l = window.broskiBg.layer; l.set(true, 10); l.pinQuality = true; const t0 = performance.now(); for (let i = 0; i < 6; i++) l.pixels(1, 1); return (performance.now() - t0) / 6; });
  console.log("  " + vp + " Clouds background draw: " + bench.toFixed(1) + " ms per frame at " + (await page.evaluate(() => document.getElementById("bgview").width + "x" + document.getElementById("bgview").height)) + " (software GL)");
  // URL param
  await go("?style=cloud&bg=clouds&bgq=1"); await page.waitForTimeout(800);
  ok(tag("?bg=clouds works, and ?style=cloud opens Feelings"), await page.evaluate(() => window.broskiBg.layer.on && window.broskiBg.layer.def.id === "clouds" && window.broski.styleId === "feelings"));
  await page.evaluate(() => { const l = window.broskiBg.layer; l.fixedTime = 7.3; l.forceE = 0.2; window.broski.debugPose = { yaw: 0, pitch: 0, roll: 0 }; }); await page.waitForTimeout(800);
  await page.screenshot({ path: SH + "cloud-style-on-clouds-" + vp + ".png" });
  await page.evaluate(() => window.broski.setFeeling("thinking")); await page.waitForTimeout(1200);
  await page.screenshot({ path: SH + "cloud-thinking-on-clouds-" + vp + ".png" }); await page.evaluate(() => window.broski.setFeeling("calm"));

  await page.evaluate(() => { localStorage.removeItem("broski-bg"); localStorage.removeItem("broski-style"); });
  await go("?style=feelings");
  await tap("#gear"); await page.waitForTimeout(500);

  // ---------- credits and sources toggles (every one starts closed, opens to real links) ----------
  const ids = ["srcs-gear", "srcs-guide", "srcs-footer"];
  const meta = await page.evaluate((ids) => ({ all: document.querySelectorAll("details.srcs").length, st: ids.map((id) => { const d = document.getElementById(id); return d && { id, tag: d.tagName, open: d.open, sum: d.querySelector(":scope > summary")?.textContent.trim() }; }), guideOpen: document.getElementById("guide").open }), ids);
  ok(tag("three credits toggles exist (gear, guide, footer) and each starts closed"), meta.all === 3 && meta.st.every((x) => x && x.tag === "DETAILS" && x.open === false && x.sum), JSON.stringify(meta.st));
  ok(tag("the Build your own guide also starts closed"), meta.guideOpen === false);
  const closedVis = await page.evaluate((ids) => ids.map((id) => [...document.getElementById(id).querySelectorAll("a")].filter((a) => a.getBoundingClientRect().width > 0 && a.checkVisibility && a.checkVisibility()).length), ids);
  ok(tag("closed toggles show no links"), closedVis.every((n) => n === 0), closedVis.join(","));
  const seen = new Map();
  for (const id of ids) {
    if (id === "srcs-guide" || id === "srcs-footer") { if (await page.evaluate(() => document.body.classList.contains("panel-open"))) { await tap("#panel .close"); await page.waitForTimeout(400); } }
    if (id === "srcs-guide") await tap("#guide > summary");
    await page.evaluate((id) => document.getElementById(id).scrollIntoView({ block: "center" }), id); await page.waitForTimeout(250);
    await tap("#" + id + " > summary"); await page.waitForTimeout(350);
    const info = await page.evaluate((id) => { const d = document.getElementById(id); const as = [...d.querySelectorAll("a")]; return { open: d.open, n: as.length, vis: as.filter((a) => a.checkVisibility()).length, links: as.map((a) => ({ href: a.getAttribute("href"), abs: a.href, target: a.target, rel: a.rel, text: a.textContent.trim() })) }; }, id);
    ok(tag(id + " opens and shows its links (" + info.vis + " of " + info.n + " visible)"), info.open && info.n >= 3 && info.vis === info.n);
    const bad = info.links.filter((l) => !(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(l.href)) || l.target !== "_blank" || !/noopener/.test(l.rel) || !l.text);
    ok(tag(id + ": every link has a valid href, target=_blank, rel=noopener and a label"), bad.length === 0, JSON.stringify(bad.slice(0, 3)));
    for (const l of info.links) seen.set(l.abs, l.text);
    if (id === "srcs-footer" || id === "srcs-gear") { await page.evaluate((id) => { document.getElementById(id).scrollIntoView({ block: "start" }); window.scrollBy(0, -12); }, id); await page.waitForTimeout(300); await page.screenshot({ path: SH + "credits-open-" + id.replace("srcs-", "") + "-" + vp + ".png" }); }
  }
  const urls = [...seen.keys()];
  const need = { "cloud-lab": /github\.com\/lovisdotio\/cloud-lab$/, MediaPipe: /ai\.google\.dev\/edge\/mediapipe/, ElevenLabs: /elevenlabs\.io\/?$/, Broski: /github\.com\/joeblau\/broski$/, Angelo: /call-me-sensei-app\/angelo/, Phosphor: /phosphoricons\.com/, asciicn: /github\.com\/opencoredev\/asciicn/, Convex: /convex\.dev\/?$/ };
  const missing = Object.entries(need).filter(([, re]) => !urls.some((u) => re.test(u))).map(([k]) => k);
  ok(tag("the credits list links cloud-lab, MediaPipe, ElevenLabs, Broski, Angelo, Phosphor, asciicn and Convex"), missing.length === 0, "missing: " + missing.join(", ") + " (" + urls.length + " links)");
  ok(tag("cloud-lab entry says no licence and own shaders"), await page.evaluate(() => /no licen[cs]e/i.test(document.getElementById("srcs-footer").textContent) && /our own shaders/i.test(document.getElementById("srcs-footer").textContent)));
  if (vp === "iphone") fs.writeFileSync("/workspace/broski-3d-site-test/v30-links.json", JSON.stringify([...seen.entries()], null, 1));
  ok(tag("no console or page errors"), errs.length === 0, errs.slice(0, 4).join(" | "));
  await b.close();
}
console.log("\n" + passes + "/" + (passes + fails) + " passed"); process.exit(fails ? 1 : 0);
