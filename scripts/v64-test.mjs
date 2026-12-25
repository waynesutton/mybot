// Sila, its place in the Look tray, and Alloy's move to the Look panel.
// npm run build && npx vite preview --port 4641
// node scripts/v64-test.mjs [http://localhost:4641/] [desktop|iphone]   (both run side by side by default)
// OLD=http://localhost:4631/ also compares every other style with an earlier build, pixel for pixel.
import { chromium, devices } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const base = process.argv[2] ?? "http://localhost:4641/", only = process.argv[3], old = process.env.OLD;
const out = resolve(process.env.SHOTS ?? "../broski-3d-site-shots/2026-12-19-sila");
await mkdir(out, { recursive: true });
const TRAY = ["Gloss", "Visi", "Lumi", "People", "Clay", "Feelings", "Sila", "Visor", "Baymax"];
const STATES = ["Idle", "Loading", "Searching", "Thinking", "Enter", "Listening", "Speaking", "Typing", "Reading", "Done", "Error", "Waiting", "Offline"];
const MOODS = ["calm", "warm", "listening", "curious", "thinking", "unsure", "delighted", "startled", "angry", "deflated", "stern", "furious", "scream", "skeptical", "afraid", "bashful", "flirty", "smitten", "cry", "softSmile", "smirk", "amazed", "indignant", "confused", "sleepy", "excited", "bored", "laughing", "proud", "relieved", "worried", "disgusted", "unimpressed"];
const views = { desktop: { viewport: { width: 1280, height: 800 } }, iphone: { ...devices["iPhone 13"], defaultBrowserType: undefined } };
let failed = 0, passed = 0;

// Runs in the page. Holds the clock so two renders differ only where the avatar does.
function helpers() {
  window.held = async (style, change, seconds = 2) => {
    const b = window.broski;
    if (style) b.setStyle(style);
    for (let i = 0; i < 300 && b.isPortrait && !b.realActive(); i++) await new Promise(r => setTimeout(r, 50));
    b.debugFreeze = b.debugStill = b.blinkHold = true; b.debugScale = 1; b.clips = []; b.nextSaccade = 1e9;
    b.setAssist(null); b.setFeeling(null); b.setTracking(null); b.setRawFace(null); b.setVoiceLevel(null); b.stopSpeechPreview();
    b.debugAdvance(4);
    b.time = 20;
    change?.(b);
    b.debugAdvance(seconds);
    const prev = b.last;
    let now = prev;
    for (let i = 0; i < 50; i++) b.frame(now += 50);
    const c = b.canvas, g = new OffscreenCanvas(240, Math.round(240 * c.height / c.width)).getContext("2d", { willReadFrequently: true });
    g.drawImage(c, 0, 0, g.canvas.width, g.canvas.height);
    // Restore b.last to the pre-loop timestamp so the next rAF callback never sees a negative dt on older builds without the clamp.
    b.last = prev;
    return g.getImageData(0, 0, g.canvas.width, g.canvas.height).data;
  };
  // Pixels that changed clearly, out of every thousand.
  window.diff = (a, b) => {
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
    return n * 4000 / a.length;
  };
  window.release = () => { const b = window.broski; b.debugFreeze = b.debugStill = b.blinkHold = false; b.debugScale = null; b.nextSaccade = 0; b.setAssist(null); b.setTracking(null); b.setVoiceLevel(null); b.setRawFace(null); };
}

async function verify(browser, name) {
  const ok = (label, test, info = "") => { test ? passed++ : failed++; if (!test || info) console.log((test ? "PASS " : "FAIL ") + name + ": " + label + (info !== "" ? "  " + info : "")); };
  const errors = [], phone = name === "iphone";
  async function open(path, options = {}) {
    const context = await browser.newContext({ ...views[name], ...options });
    await context.addInitScript(helpers);
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(path.startsWith("http") ? path : base + path);
    await page.waitForFunction(() => window.broskiLive && window.broskiDemo);
    return page;
  }
  const shot = (page, label) => page.screenshot({ path: `${out}/v64-${name}-${label}.png` });
  const names = (page, root) => page.locator(root + " [data-style]").evaluateAll(list => list.map(b => b.getAttribute("aria-label")));
  const tap = (page, selector) => phone ? page.locator(selector).tap() : page.locator(selector).click();
  const panel = async (page, tab) => {
    if (!await page.evaluate(() => document.body.classList.contains("panel-open"))) {
      await tap(page, phone ? "#morebtn" : "#gear");
      if (phone) await tap(page, "#moremenu #gear");
    }
    if (phone && await page.locator("#panel").getAttribute("data-snap") === "0") await tap(page, "#peek");
    await page.waitForTimeout(350);
    await tap(page, "#tab-" + tab);
  };

  const DEFAULTS = { chamber: "vault", palette: "silaBlue", waves: true, mirror: true, spikes: "classic" };
  const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

  // A first visit opens the bot cards, after the film in builds that have it. Until they close, Pick turns the cards instead of switching the bot.
  async function closeCards(page) {
    if (await page.locator("#intro[open]").count()) await tap(page, "#intro-skip");
    await page.waitForFunction(() => document.body.classList.contains("ring-on"), null, { timeout: 5000 });
    await tap(page, "#ring-close");
    await page.waitForFunction(() => document.querySelector("#ring").hidden, null, { timeout: 5000 });
  }

  async function choices() {
    const page = await open(""), options = () => page.evaluate(() => broski.silaOptions);
    await closeCards(page);
    ok("Feelings on a fresh visit", await page.evaluate(() => broski.styleId) === "feelings");
    ok("page text, title and address never use the show's name", await page.evaluate(() => !/\bsilo\b/i.test(document.documentElement.outerHTML + location.href)));
    await tap(page, "#lookbtn");
    const shown = await page.locator("#looktray [data-style]").evaluateAll(list => list.filter(b => b.offsetParent).map(b => b.getAttribute("aria-label")));
    ok("Sila takes Alloy's place in the tray", String(shown) === String(TRAY), String(shown) === String(TRAY) ? "" : shown.join());
    await page.waitForTimeout(300);
    ok("nothing in the tray is cut off", await page.locator("#looktray button").evaluateAll(list => list.filter(b => b.offsetParent).every(b => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height >= 44)));
    ok("the tile has a picture", await page.evaluate(async () => { const url = getComputedStyle(document.querySelector("#looktray .sw-sila")).backgroundImage.match(/"(.+)"/)[1], i = new Image(); i.src = url; return i.decode().then(() => i.naturalWidth === 180, () => false); }));
    await page.evaluate(() => document.addEventListener("click", () => { window.low = broski.silaState().enter; }, { once: true }));
    await tap(page, "#looktray [data-style=sila]");
    ok("entrance plays on the switch", await page.evaluate(() => broski.styleId === "sila" && low < .2));
    ok("entrance settles", await page.waitForFunction(() => Math.abs(broski.silaState().enter - 1) < .01, null, { timeout: 5000 }).then(() => true, () => false));
    await page.waitForTimeout(400);
    await shot(page, "tray");
    await tap(page, "#lookbtn");
    await page.waitForTimeout(400);
    await shot(page, "sila");

    await panel(page, "look");
    const inPanel = await names(page, "#panel #styles");
    ok("the panel lists Alloy as well", inPanel.length === 10 && TRAY.every(n => inPanel.includes(n)) && inPanel.includes("Alloy"), inPanel.join());
    ok("only Sila options show", await page.evaluate(() => !document.querySelector("#sila-options").hidden && document.querySelector("#lumi-options").hidden && document.querySelector("#surface-controls").hidden));
    for (const [pick, key, value] of [["[data-chamber=minimal]", "chamber", "minimal"], ["[data-palette=amber]", "palette", "amber"], ["[data-waves='0']", "waves", false], ["[data-mirror='0']", "mirror", false], ["[data-spikes=dense]", "spikes", "dense"]]) {
      await tap(page, "#sila-options " + pick);
      ok(key + " changes and its button looks pressed in", (await options())[key] === value && await page.locator("#sila-options " + pick).evaluate(b => b.ariaPressed === "true" && getComputedStyle(b).boxShadow.includes("inset")));
    }
    ok("every option has a name and a 44px target", await page.locator("#sila-options button").evaluateAll(list => list.length === 14 && list.every(b => b.textContent.trim() && b.offsetHeight >= 44)));
    await page.locator("#sila-options").scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shot(page, "options");
    const changed = await options();
    await page.reload();
    await page.waitForFunction(() => window.broskiLive);
    ok("style and options survive a reload", await page.evaluate(() => broski.styleId) === "sila" && same(await options(), changed), JSON.stringify(await options()));
    ok("300 spikes in Dense", await page.evaluate(() => broski.silaState().count) === 300);

    await panel(page, "look");
    await tap(page, "#style-toggle");
    await page.locator("#styles [data-style=alloy]").scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    ok("Alloy is in plain sight in the panel", await page.locator("#panel #styles [data-style=alloy]").isVisible());
    await shot(page, "panel-styles");
    await tap(page, "#panel #styles [data-style=alloy]");
    ok("Alloy opens from the panel and is saved", await page.evaluate(() => broski.styleId + localStorage.getItem("broski-style")) === "alloyalloy");
    ok("Alloy's tray tile stays hidden", await page.locator("#looktray [data-style=alloy]").evaluateAll(list => list.every(b => !b.offsetParent)));
    await page.goto(base);
    await page.waitForFunction(() => window.broskiLive);
    ok("a saved Alloy look reopens", await page.evaluate(() => broski.styleId) === "alloy");
    await page.goto(base + "?style=alloy");
    await page.waitForFunction(() => window.broskiLive);
    ok("?style=alloy opens Alloy", await page.evaluate(() => broski.styleId) === "alloy");
    await page.goto(base + "?style=sila&chamber=off&palette=ice&waves=0&mirror=1&spikes=calm");
    await page.waitForFunction(() => window.broskiLive);
    ok("a Sila link sets every option", same(await options(), { chamber: "off", palette: "ice", waves: false, mirror: true, spikes: "calm" }), JSON.stringify(await options()));
    await page.goto(base + "?style=sila&chamber=%3Cb%3E&palette=nope&spikes=9");
    await page.waitForFunction(() => window.broskiLive);
    ok("a damaged link is ignored", await page.evaluate(() => ["vault", "minimal", "off"].includes(broski.silaOptions.chamber) && !!broski.gl && !broski.gl.getError()));

    await page.evaluate(() => broski.setSila({ chamber: "vault", palette: "silaBlue", waves: true, mirror: true, spikes: "classic" }));
    await panel(page, "state");
    for (const label of STATES) {
      await page.locator(`#pane-state [data-state=${label.toLowerCase()}]`).evaluate(b => b.click());
      ok(label + " status word", await page.waitForFunction(want => document.querySelector("#statusword").textContent === want, label, { timeout: 1500 }).then(() => true, () => false));
    }
    await page.evaluate(() => document.querySelector("#pane-state [data-state=idle]").click());
    const walk = await page.evaluate(() => { const seen = [], press = key => document.querySelector("#styles").dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); press("Home"); for (let i = 0; i < 10; i++) { seen.push(broski.styleId); press("ArrowRight"); } return [...seen, broski.styleId]; });
    ok("the keyboard reaches all ten in the panel and wraps", new Set(walk).size === 10 && walk[10] === walk[0], walk.join());
    await page.context().close();
  }

  async function renders() {
    const page = await open("?style=sila");
    const result = await page.evaluate(async ({ states, moods, DEFAULTS }) => {
      const r = {}, reset = b => b.setSila(DEFAULTS), show = (change, seconds) => held("sila", b => { reset(b); change?.(b); }, seconds);
      await show();   // the first switch plays the entrance
      const rest = await show();
      r.same = diff(rest, await show());
      const talk = b => { b.setAssist("speaking"); b.setVoiceLevel(.9); };
      const speaking = await show(talk), quiet = await show(b => { b.setAssist("speaking"); b.setVoiceLevel(0); });
      r.voice = { "loud against silent": diff(speaking, quiet), "speaking against idle": diff(speaking, rest) };
      r.look = {};
      for (const [name, o] of Object.entries({ minimal: { chamber: "minimal" }, off: { chamber: "off" }, ice: { palette: "ice" }, amber: { palette: "amber" }, mood: { palette: "mood" }, "no waves": { waves: false }, "no mirror": { mirror: false }, dense: { spikes: "dense" }, calm: { spikes: "calm" } }))
        r.look[name] = diff(speaking, await show(b => { talk(b); b.setFeeling(name === "mood" ? "delighted" : null); b.setSila(o); }));
      r.counts = ["calm", "classic", "dense"].map(spikes => { broski.setSila({ spikes }); broski.debugAdvance(.1); return broski.silaState().count; });
      const at = [["idle", rest]];
      for (const s of states) at.push([s, await show(b => { b.setAssist(s); if (s === "speaking") b.setVoiceLevel(.9); }, 1.35)]);
      r.states = Object.fromEntries(at.slice(1).map(([s, px]) => [s, diff(rest, px)]));
      let least = 1e9; at.forEach(([a, p], i) => at.slice(i + 1).forEach(([b, q]) => { const d = diff(p, q); if (d < least) { least = d; r.closest = a + " and " + b + " " + d.toFixed(1); } })); r.least = least;
      const error = at.find(([s]) => s === "error")[1]; let red = 0; for (let i = 0; i < error.length; i += 4) if (error[i] > 110 && error[i] > error[i + 2] * 1.5) red++; r.red = red;
      const faces = [];
      for (const m of moods) faces.push([m, await show(b => b.setFeeling(m))]);
      least = 1e9; faces.forEach(([a, p], i) => faces.slice(i + 1).forEach(([b, q]) => { const d = diff(p, q); if (d < least) { least = d; r.closestMood = a + " and " + b + " " + d.toFixed(1); } })); r.leastMood = least;
      const face = { yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 }, copy = (t, raw) => show(b => { b.setTracking({ ...face, ...t }); b.setRawFace(raw ?? { jawOpen: t.jaw ?? 0 }); }), front = await copy({});
      r.copy = {};
      for (const [name, t, raw] of [["turn", { yaw: .5 }], ["nod", { pitch: .3 }], ["tilt", { roll: .35 }], ["blink", { blinkL: 1, blinkR: 1 }], ["jaw", { jaw: .8 }], ["smile", {}, { jawOpen: 0, mouthSmileLeft: 1, mouthSmileRight: 1 }]]) r.copy[name] = diff(front, await copy(t, raw));
      // The three dances in the Act tray, frozen part-way through a beat.
      const loops = [...document.querySelectorAll("#acttray .party-actions [data-gesture]:not([data-gesture=sleep])")].map(b => b.dataset.gesture);
      r.loops = loops.length; r.party = 0; r.still = [];
      for (const id of loops) { const d = diff(rest, await show(b => b.perform(id), 1.1)); if (d > 1) r.party++; else r.still.push(id + " " + d.toFixed(1)); }
      // How long the spikes take to cover 90% of a jump in the voice, in 5 ms steps.
      await show(b => { b.setAssist("speaking"); b.setVoiceLevel(0); });
      broski.debugStill = false; const step = level => { broski.setVoiceLevel(level); const from = broski.silaState().loud; let ms = 0; for (; ms < 600; ms += 5) { broski.stepEngine(.005); if (Math.abs(broski.silaState().loud - from) >= (1 - 1e-6) * .9 * Math.abs(level - from)) break; } return ms + 5; };
      r.attack = step(1); broski.debugAdvance(.5); r.release = step(0);
      // Draw calls for one frame, against the limit of five.
      const gl = broski.gl, kept = [gl.drawArrays, gl.drawArraysInstanced, gl.drawElements]; let calls = 0;
      for (const n of ["drawArrays", "drawArraysInstanced", "drawElements"]) { const real = gl[n].bind(gl); gl[n] = (...a) => { calls++; real(...a); }; }
      broski.setAssist("thinking"); broski.debugAdvance(1); broski.pump(); r.calls = calls; for (const n of ["drawArrays", "drawArraysInstanced", "drawElements"]) delete gl[n];
      // Visi has never danced, here or in the live build, so it sits out.
      r.dances = 0;
      for (const style of ["broski", "lumi", "person", "clay", "feelings", "alloy", "visor", "baymax", "sila"]) { const calm = await held(style); for (const id of loops) if (diff(calm, await held(style, b => b.perform(id), 1.1)) > .3) r.dances++; }
      r.gl = gl.getError();
      return r;
    }, { states: STATES.slice(1).map(s => s.toLowerCase()), moods: MOODS, DEFAULTS });
    const min = o => Math.min(...Object.values(o)), list = o => Object.entries(o).map(([k, v]) => k + " " + v.toFixed(1)).join(", ");
    ok("a held render repeats exactly", result.same === 0);
    ok("the voice raises the spikes", min(result.voice) > 15, list(result.voice));
    ok("the spikes rise within about 20 ms and fall within about 90", result.attack <= 25 && result.release >= 75 && result.release <= 100, `up ${result.attack} ms, down ${result.release} ms`);
    ok("145, 210 and 300 spikes", String(result.counts) === "145,210,300", result.counts.join());
    ok("every Look option changes the render", min(result.look) > 3, list(result.look));
    ok("12 states differ from Idle", min(result.states) > 3, list(result.states));
    ok("every state differs from the others", result.least > 2, "closest: " + result.closest);
    ok("Error turns red", result.red > 60, result.red + " pixels");
    ok("all 33 moods differ from each other in Sila Blue", result.leastMood > .5, "closest: " + result.closestMood);
    ok("Copy face moves the chamber and the light", min(result.copy) > 1, list(result.copy));
    ok("all three Party loops move Sila", result.loops === 3 && result.party === 3, `${result.party} of ${result.loops} ${result.still.join(", ")}`);
    ok("Party moves every style that danced before, and Sila", result.dances === 27, result.dances + " of 27");
    ok("five draw calls or fewer for the avatar", result.calls <= 5, result.calls + " calls");
    ok("no WebGL errors", result.gl === 0);

    for (const [file, code, items] of [["states", "state", STATES], ["moods", "mood", MOODS]]) {
      const url = await page.evaluate(async ({ code, items, DEFAULTS }) => {
        const size = 260, cols = 5, sheet = new OffscreenCanvas(size * cols, (size + 24) * Math.ceil(items.length / cols)), g = sheet.getContext("2d");
        g.fillStyle = "#222"; g.fillRect(0, 0, sheet.width, sheet.height); g.fillStyle = "#fff"; g.font = "15px system-ui";
        for (const [i, item] of items.entries()) {
          await held("sila", b => { b.setSila(DEFAULTS); if (code === "mood") b.setFeeling(item); else if (item !== "Idle") b.setAssist(item.toLowerCase()); if (item === "Speaking") b.setVoiceLevel(.9); }, 1.35);
          broski.pump();
          const c = broski.canvas, s = Math.min(c.width, c.height), dpr = c.width / c.clientWidth, h = broski.headBox(), x = i % cols * size, y = Math.floor(i / cols) * (size + 24);
          g.drawImage(c, h.x * dpr - s / 2, h.y * dpr - s / 2, s, s, x, y + 24, size, size); g.fillText(item, x + 8, y + 17);
        }
        const bytes = new Uint8Array(await (await sheet.convertToBlob()).arrayBuffer()); let text = ""; for (const v of bytes) text += String.fromCharCode(v);
        return btoa(text);
      }, { code, items, DEFAULTS });
      await writeFile(`${out}/v64-${name}-${file}.png`, Buffer.from(url, "base64"));
    }
    await page.context().close();
  }

  async function modes() {
    const page = await open("?style=sila");
    await page.evaluate(() => broski.setSila({ chamber: "minimal", palette: "ice", waves: false, mirror: true, spikes: "dense" }));
    await page.evaluate(() => { navigator.clipboard.writeText = async text => { window.copied = text; }; document.querySelector("#copy-embed").click(); });
    await page.waitForFunction(() => window.copied);
    const src = await page.evaluate(() => new DOMParser().parseFromString(copied, "text/html").querySelector("iframe").src), q = new URL(src).searchParams;
    ok("Share look carries every option", ["style=sila", "chamber=minimal", "palette=ice", "waves=0", "mirror=1", "spikes=dense"].every(p => { const [k, v] = p.split("="); return q.get(k) === v; }), src.split("?")[1]);
    const embed = await page.context().newPage();
    embed.on("pageerror", e => errors.push("embed: " + e.message));
    await embed.goto(src); await embed.waitForTimeout(1200);
    ok("the embed renders", await embed.evaluate(() => document.querySelector("#embed-error").hidden));
    await embed.screenshot({ path: `${out}/v64-${name}-embed.png` });
    await embed.close();
    ok("a demo starts and puts Sila back", await page.evaluate(() => { broskiDemo.start(); const during = broski.styleId; broskiDemo.stop(); return during !== "sila" && broski.styleId === "sila" && broski.silaOptions.spikes === "dense"; }));

    await page.evaluate(() => { broski.setSila({ chamber: "vault", palette: "silaBlue", waves: true, mirror: true, spikes: "classic" }); broski.setAssist("speaking"); broski.setVoiceLevel(.9);
      const bar = document.querySelector("#livebar"); bar.hidden = false; bar.classList.add("in"); bar.dataset.kind = "bot"; document.querySelector("#livetext").textContent = "I can hear you. Every word lifts the light a little higher."; });
    await page.waitForTimeout(700);
    const cap = await page.evaluate(() => { const e = document.querySelector("#livetext"), s = getComputedStyle(e), r = e.getBoundingClientRect(), d = document.querySelector("#dock")?.getBoundingClientRect(); return { bg: s.backgroundColor, radius: parseFloat(s.borderRadius), bottom: r.bottom, left: r.left, right: r.right, h: r.height, dock: d?.top ?? null }; });
    ok("captions are a dark, rounded, see-through pill on screen", /rgba\(5, 9, 17, 0\.74\)/.test(cap.bg) && cap.radius >= 20 && cap.h > 20 && cap.left >= 0 && cap.right <= views[name].viewport.width, JSON.stringify(cap));
    await shot(page, "speaking-caption");
    await page.evaluate(() => { document.querySelector("#livebar").hidden = true; broski.setVoiceLevel(null); });
    for (const state of ["thinking", "error", "listening"]) { await page.evaluate(s => broski.setAssist(s), state); await page.waitForTimeout(1300); await shot(page, state); }
    await page.evaluate(() => broski.setAssist(null));

    await panel(page, "look");
    await tap(page, "#bgswitch");
    ok("a background replaces the walls, and the panel says so", await page.evaluate(() => broski.bgOn && !document.querySelector("#sila-note").hidden));
    ok("entering Sila turns off the previous background", await page.evaluate(() => {
      const select = id => document.querySelector('[data-style="' + id + '"]').click();
      select("clay");
      if (!broski.bgOn) return false;
      select("sila");
      return !broski.bgOn && document.querySelector("#sila-note").hidden &&
        document.querySelector("#bgswitch").getAttribute("aria-pressed") === "false";
    }));
    await page.context().close();

    const calm = await open("?style=sila", { reducedMotion: "reduce" });
    ok("reduced motion skips the entrance", await calm.evaluate(() => broski.silaState().enter) === 1);
    await calm.context().close();
  }

  async function duo() {
    const page = await open("?style=sila&duo=preview");
    await page.waitForTimeout(900);
    const bright = () => page.evaluate(async () => {
      const { px, w, h } = await broski.capture(), fold = h - Math.round(broskiDuo.state().fold / broski.canvas.clientHeight * h); let wall = 0, floor = 0, seam = 0;
      for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) { const i = (y * w + x) * 4; if (px[i] + px[i + 1] + px[i + 2] > 200) y >= fold ? wall++ : floor++; }
      for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) seam += Math.abs(px[(fold * w + x) * 4 + c] - px[((fold - 1) * w + x) * 4 + c]);
      return { wall, floor, seam: seam / w / 3, gl: broski.gl.getError(), layout: broskiDuo.state().layout };
    });
    const idle = await bright();
    ok("half-folded draws light on both screens with no step at the fold", idle.layout === "laptop" && idle.wall > 150 && idle.floor > 30 && idle.seam < 9 && !idle.gl, JSON.stringify(idle));
    await page.evaluate(() => { broski.setAssist("speaking"); broski.setVoiceLevel(.9); });
    await page.waitForTimeout(800);
    const loud = await bright();
    ok("the voice rises up the upper screen", loud.wall > idle.wall * 1.2, `${idle.wall} to ${loud.wall}`);
    await shot(page, "duo");
    await page.context().close();

    const live = await open("?style=sila", phone ? {} : { viewport: { width: 669, height: 902 } });
    await live.evaluate(() => localStorage.setItem("broski-duo", '{"posture":"folded"}'));
    await live.goto(base + "?style=sila&duo=1");
    await live.waitForFunction(() => window.broskiDuo);
    await live.waitForTimeout(700);
    const gap = await live.evaluate(() => { const r = document.querySelector("#livemic").getBoundingClientRect(), d = broskiDuo.state(); return { above: r.top - d.fold, below: innerHeight - r.bottom, layout: d.layout }; });
    ok("the talk button sits on the lower screen, clear of the fold", gap.layout === "laptop" && gap.above >= 19 && gap.below >= 0, JSON.stringify(gap));
    await shot(live, "duo-talk");
    await live.context().close();
  }

  async function unchanged() {
    if (!old) return;
    const read = async root => {
      const page = await open(root + "?style=clay&mood=none");
      const data = await page.evaluate(async () => {
        const all = {};
        for (const [style, id] of [["gloss", "broski"], ["flat", "joystick"], ["clay", "clay"], ["feelings", "feelings"], ["visor", "visor"], ["baymax", "baymax"], ["lumi", "lumi"], ["alloy", "alloy"], ["people", "person"], ["visi", "visi"]]) {
          // Glossy first, so the finish is set the same way in both builds.
          // The first portrait frame can beat its textures, so settle once and compare the second.
          const pose = b => { b.setCamera(0, .06, 5.2); b.debugPose = { yaw: .2, pitch: .05, roll: 0 }; };
          await held(id, pose); await new Promise(r => setTimeout(r, 600));
          const px = await held(id, pose);
          all[style] = btoa(Array.from(px, v => String.fromCharCode(v)).join(""));
        }
        return all;
      });
      await page.context().close();
      return data;
    };
    const [before, after] = await Promise.all([read(old), read(base)]);
    // Visi runs on its own clock: two renders of one build differ by 0.96 levels on average. The rest repeat to within one level of rounding.
    for (const style of Object.keys(before)) {
      const a = Buffer.from(before[style], "base64"), b = Buffer.from(after[style], "base64");
      let most = 0, sum = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); most = Math.max(most, d); sum += d; }
      const mean = sum / a.length;
      ok(style + " matches the live build", a.length === b.length && (style === "visi" ? mean < 1.5 : most <= 1), `largest difference ${most}, average ${mean.toFixed(3)} of 255`);
    }
  }

  const run = check => check().catch(e => ok(check.name + " finished", false, e.message));
  // Timed checks go first on their own: four pages drawing at once starve the entrance of frames.
  await run(choices);
  await Promise.all([renders, modes, duo, unchanged].map(run));
  const real = errors.filter(e => !/\/api\/|Failed to load resource/.test(e));
  ok("no console errors", !real.length, real.slice(0, 3).join(" | "));
}

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] }).catch(() => chromium.launch({ channel: "chrome" }));
await Promise.all(Object.keys(views).filter(v => !only || v === only).map(v => verify(browser, v)));
await browser.close();
console.log(`${passed} passed, ${failed} failed. Screenshots: ${out}`);
process.exit(failed ? 1 : 0);
