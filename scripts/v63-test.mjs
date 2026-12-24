// Lumi, the Gloss finishes and the style order.
// npm run build && npx vite preview --port 4632
// node scripts/v63-test.mjs [http://localhost:4632/] [desktop|iphone]   (both run side by side by default)
// OLD=http://localhost:4631/ also compares every other style with an earlier build, pixel for pixel.
import { chromium, devices } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const base = process.argv[2] ?? "http://localhost:4632/", only = process.argv[3], old = process.env.OLD;
const out = resolve(process.env.SHOTS ?? "../broski-3d-site-shots/2026-12-19-lumi");
await mkdir(out, { recursive: true });
const ORDER = ["Gloss", "Visi", "Lumi", "People", "Clay", "Feelings", "Sila", "Visor", "Baymax"];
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
  const shot = (page, label) => page.screenshot({ path: `${out}/v63-${name}-${label}.png` });
  const names = (page, root) => page.locator(root + " [data-style]").evaluateAll(list => list.filter(b => getComputedStyle(b).display !== "none").map(b => b.getAttribute("aria-label")));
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

  // A first visit opens the bot cards, after the film in builds that have it. Until they close, Pick turns the cards instead of switching the bot.
  async function closeCards(page) {
    if (await page.locator("#intro[open]").count()) await tap(page, "#intro-skip");
    await page.waitForFunction(() => document.body.classList.contains("ring-on"), null, { timeout: 5000 });
    await tap(page, "#ring-close");
    await page.waitForFunction(() => document.querySelector("#ring").hidden, null, { timeout: 5000 });
  }

  async function choices() {
    const page = await open("");
    await closeCards(page);
    ok("Feelings on a fresh visit", await page.evaluate(() => broski.styleId) === "feelings");
    await tap(page, "#lookbtn");
    ok("tray order", String(await names(page, "#looktray")) === String(ORDER));
    await page.waitForTimeout(300);
    ok("nothing in the tray is cut off", await page.locator("#looktray button").evaluateAll(list => list.filter(b => b.offsetParent).every(b => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height >= 44)));
    await shot(page, "tray");
    await page.evaluate(() => { window.enterLow = 1; const id = setInterval(() => { if (broski.styleId === "lumi") window.enterLow = Math.min(window.enterLow, broski.lumiState().enter); }, 4); window.enterStop = () => clearInterval(id); });
    await tap(page, "#looktray [data-style=lumi]");
    ok("entrance plays on the switch", await page.evaluate(() => { window.enterStop(); return broski.styleId === "lumi" && Math.min(window.enterLow, broski.lumiState().enter) < .98; }));
    ok("entrance settles", await page.waitForFunction(() => Math.abs(broski.lumiState().enter - 1) < .002, null, { timeout: 5000 }).then(() => true, () => false));
    await shot(page, "lumi");

    // A real tap on the head.
    const head = await page.evaluate(() => { const r = broski.canvas.getBoundingClientRect(), h = broski.headBox(); return { x: r.x + h.x, y: r.y + h.y, r: h.ry }; });
    ok("the whole head is on screen", head.x - head.r > 0 && head.y - head.r > 0 && head.x + head.r < views[name].viewport.width);
    await page.evaluate(() => { window.peak = 0; const id = setInterval(() => { peak = Math.max(peak, broski.lumiState().spin); if (peak && !broski.lumiState().spinning) clearInterval(id); }, 8); });
    if (phone) await page.touchscreen.tap(head.x, head.y + head.r * .4); else await page.mouse.click(head.x, head.y + head.r * .4);
    ok("tap starts a spin", await page.evaluate(() => broski.lumiState().spinning));
    await page.waitForTimeout(260);
    await shot(page, "spin");
    await page.waitForFunction(() => !broski.lumiState().spinning, null, { timeout: 5000 });
    ok("the spin makes one turn and overshoots a little before it settles", await page.evaluate(() => peak > 6.3 && peak < 7.2 && broski.lumiState().spin === 0));

    await tap(page, "#actbtn");
    await tap(page, "#quickacts .lumi-act");
    ok("Act has a Spin button that looks pressed", await page.evaluate(() => broski.lumiState().spinning) && await page.locator("#quickacts .lumi-act").getAttribute("aria-pressed") === "true");
    await tap(page, "#actbtn");
    await page.waitForFunction(() => !broski.lumiState().spinning);
    await page.evaluate(() => broski.spin());
    ok("code can trigger a spin", await page.evaluate(() => broski.lumiState().spinning));

    await panel(page, "look");
    ok("panel order", String(await names(page, "#panel #styles")) === String([...ORDER, "Alloy"]));
    ok("only Lumi options show", await page.evaluate(() => !document.querySelector("#lumi-options").hidden && document.querySelector("#surface-controls").hidden));
    for (const [pick, key, value] of [["[data-shape=square]", "shape", "square"], ["[data-colour=coral]", "colour", "coral"], ["#lumi-glow", "glow", false]]) {
      await tap(page, "#lumi-options " + pick);
      ok(key + " changes", await page.evaluate(k => broski.lumiOptions[k], key) === value);
    }
    ok("the chosen buttons look pressed in", await page.locator("#lumi-options [data-shape=square]").evaluate(b => b.ariaPressed === "true" && getComputedStyle(b).boxShadow.includes("inset")));
    ok("every option has a name and a 44px target", await page.locator("#lumi-options button").evaluateAll(list => list.length === 8 && list.every(b => b.textContent.trim() && b.offsetHeight >= 44)));
    await page.locator("#lumi-options").scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shot(page, "options");
    await page.reload();
    await page.waitForFunction(() => window.broskiLive);
    ok("options and style survive a reload", await page.evaluate(() => broski.styleId + JSON.stringify(broski.lumiOptions)) === 'lumi{"shape":"square","colour":"coral","glow":false}');

    // Every state from the panel, with the word the user sees.
    await panel(page, "state");
    for (const label of STATES) {
      await page.locator(`#pane-state [data-state=${label.toLowerCase()}]`).evaluate(b => b.click());
      const word = await page.waitForFunction(want => document.querySelector("#statusword").textContent === want, label, { timeout: 1500 }).then(() => true, () => false);
      ok(label + " status word", word);
    }
    await page.evaluate(() => document.querySelector("#pane-state [data-state=idle]").click());

    // Keyboard: next in the list, and round to the start.
    await page.evaluate(() => { const press = key => document.querySelector("#styles").dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); press("Home"); window.walk = [broski.styleId]; for (let i = 0; i < 10; i++) { press("ArrowRight"); walk.push(broski.styleId); } });
    ok("keyboard cycles in order", await page.evaluate(() => walk.join()) === "broski,visi,lumi,person,clay,feelings,sila,visor,baymax,alloy,broski");
    await page.context().close();
  }

  async function finishes() {
    const page = await open("?style=joystick");
    const state = () => page.evaluate(() => [broski.styleId, broski.flatOn, broski.getNum("gloss"), broski.getNum("shading"), broski.getColors().bg, localStorage.getItem("broski-style")].join());
    ok("?style=joystick opens Gloss with Flat", (await state()).startsWith("broski,true,0,0,#ffffff"));
    await panel(page, "look");
    ok("Finish offers Glossy and Flat", await page.locator("#gloss-finish").isVisible() && await page.locator("#gloss-finish [aria-pressed=true]").textContent() === "Flat");
    await page.locator("#gloss-finish").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, "flat");
    await tap(page, "#gloss-finish [data-finish=glossy]");
    ok("Glossy", await state() === "broski,false,0.35,0.5,#fbfaf8,broski");
    await tap(page, "#gloss-finish [data-finish=flat]");
    ok("Flat is saved under its original name", await state() === "broski,true,0,0,#ffffff,joystick");
    await page.goto(base);
    await page.waitForFunction(() => window.broskiLive);
    ok("a saved joystick opens Flat", (await state()).startsWith("broski,true"));
    await page.goto(base + "?style=gloss");
    await page.waitForFunction(() => window.broskiLive);
    ok("a Gloss link stays glossy", (await state()).startsWith("broski,false"));
    await page.context().close();
  }

  async function renders() {
    const page = await open("?style=lumi");
    const result = await page.evaluate(async ({ states, moods }) => {
      const r = {}, reset = b => b.setLumi({ shape: "circle", colour: "blue", glow: true }), rest = await held("lumi", reset);
      r.same = diff(rest, await held("lumi", reset));
      r.look = {};
      for (const [name, o] of Object.entries({ square: { shape: "square" }, violet: { colour: "violet" }, coral: { colour: "coral" }, mood: { colour: "mood" }, plain: { glow: false } }))
        r.look[name] = diff(rest, await held(null, b => { reset(b); b.setLumi(o); }));
      r.backdrops = {};
      for (const bg of ["#ffffff", "#0b0d14", "#f3f5fb"]) {
        const on = await held(null, b => { reset(b); b.setColor("bg", bg); }), off = await held(null, b => b.setLumi({ glow: false }));
        r.backdrops[bg] = diff(on, off);
      }
      // The mask paints only the head, so a body or neck would show as another colour.
      const mask = await held(null, b => { reset(b); b.debugMask = true; });
      const w = 240, h = mask.length / 4 / w; let red = 0, other = 0, bottom = 0;
      for (let i = 0; i < mask.length; i += 4) { if (mask[i + 3] < 128) continue; if (mask[i] > 200 && mask[i + 1] < 40) { red++; bottom = Math.floor(i / 4 / w) / h; } else other++; }
      r.mask = { red, other, bottom };
      broski.debugMask = false;
      const base = await held(null, reset), calm = await held(null, b => b.setFeeling("calm"));
      r.states = {}; r.moods = {}; const seen = [];
      for (const s of states) {
        const px = await held(null, b => b.setAssist(s), 1.35);
        r.states[s] = diff(base, px); seen.push(px);
      }
      r.closest = Math.min(...seen.flatMap((a, i) => seen.slice(i + 1).map(b => diff(a, b))));
      // Blue on purpose: the faces have to differ without help from the mood tint.
      const faces = [];
      for (const m of moods) { const px = await held(null, b => b.setFeeling(m)); if (m !== "calm") r.moods[m] = diff(calm, px); faces.push(px); }
      r.closestMood = Math.min(...faces.flatMap((a, i) => faces.slice(i + 1).map(b => diff(a, b))));
      r.gestures = {};
      for (const g of ["blink", "winkLeft", "winkRight", "smile", "tilt", "nod", "shake", "lookAround", "surprised", "squint", "think", "listen", "angry"])
        r.gestures[g] = diff(base, await held(null, b => b.perform(g), g === "blink" ? .1 : g === "nod" || g === "shake" ? .15 : .55));
      broski.releaseAngry();
      const voice = async v => { const px = await held(null, b => b.setVoiceLevel(v), 1); return { px, open: broski.mouthState().open }; };
      const shut = await voice(0), wide = await voice(.95);
      r.voice = { diff: diff(shut.px, wide.px), shut: shut.open, wide: wide.open };
      const face = { yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 };
      const copy = async (t, raw) => held(null, b => { b.setTracking({ ...face, ...t }); b.setRawFace(raw ?? { jawOpen: t.jaw ?? 0 }); });
      const front = await copy({}); r.copy = {};
      for (const [name, t, raw] of [["turn", { yaw: .5 }], ["nod", { pitch: .3 }], ["tilt", { roll: .35 }], ["blink", { blinkL: 1, blinkR: 1 }], ["wink", { blinkL: 1 }], ["jaw", { jaw: .8 }], ["smile", {}, { jawOpen: 0, mouthSmileLeft: 1, mouthSmileRight: 1 }], ["gaze", {}, { jawOpen: 0, eyeLookX: 0 }]]) {
        if (name === "gaze") { const px = await held(null, b => { b.setTracking(face); b.holdLook(.9, .4, 60); }); r.copy.gaze = diff(front, px); broski.holdLook(null); }
        else r.copy[name] = diff(front, await copy(t, raw));
      }
      r.gl = broski.gl.getError();
      return r;
    }, { states: STATES.slice(1).map(s => s.toLowerCase()), moods: MOODS });
    const min = o => Math.min(...Object.values(o)), list = o => Object.entries(o).map(([k, v]) => k + " " + v.toFixed(1)).join(", ");
    ok("a held render repeats exactly", result.same === 0);
    ok("shape, colour and glow change the render", min(result.look) > 3, list(result.look));
    ok("edge glow shows on light, dark and Lumi's backdrop", min(result.backdrops) > 8, list(result.backdrops));
    ok("head only", result.mask.red > 300 && result.mask.other < result.mask.red * .06 && result.mask.bottom < .9, JSON.stringify(result.mask));
    ok("12 states differ from Idle", min(result.states) > 1.5, list(result.states));
    ok("every state differs from the others", result.closest > 1, result.closest.toFixed(1));
    ok("every mood differs from Calm", min(result.moods) > .5, list(result.moods));
    ok("every mood differs from the others", result.closestMood > .3, result.closestMood.toFixed(1));
    ok("gestures move the face", min(result.gestures) > .3, list(result.gestures));
    ok("the voice opens the mouth", result.voice.wide - result.voice.shut > .6 && result.voice.diff > .5, result.voice.diff.toFixed(1));
    ok("Copy face turns, blinks, winks, looks, talks and smiles", min(result.copy) > .1, list(result.copy));
    ok("no WebGL errors", result.gl === 0);

    ok("a frame stamped before the last one leaves the framing alone", await page.evaluate(() => {
      const b = broski;
      b.setCamera(0, .06, 5.2); b.cam.tDist = 5; b.frame(b.last - 900);
      const held = b.cam.dist; b.setCamera(0, .06, 5.2);
      return held > 4.9 && held < 5.3;
    }));

    // Sheets for a person to look at.
    for (const [file, code, items] of [["states", "state", STATES], ["moods", "mood", MOODS]]) {
      const url = await page.evaluate(async ({ code, items }) => {
        const size = 260, cols = 6, sheet = new OffscreenCanvas(size * cols, (size + 24) * Math.ceil(items.length / cols)), g = sheet.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, sheet.width, sheet.height); g.fillStyle = "#1b1c18"; g.font = "15px system-ui";
        for (const [i, item] of items.entries()) {
          await held(null, b => { b.setLumi({ shape: "circle", colour: code === "mood" ? "mood" : "blue", glow: true }); if (code === "mood") b.setFeeling(item); else if (item !== "Idle") b.setAssist(item.toLowerCase()); }, 1.35);
          broski.pump();
          const c = broski.canvas, s = Math.min(c.width, c.height), dpr = c.width / c.clientWidth, h = broski.headBox(), x = i % cols * size, y = Math.floor(i / cols) * (size + 24);
          g.drawImage(c, h.x * dpr - s * .48, h.y * dpr - s * .48, s * .96, s * .96, x, y + 24, size, size); g.fillText(item, x + 8, y + 17);
        }
        const bytes = new Uint8Array(await (await sheet.convertToBlob()).arrayBuffer()); let text = ""; for (const v of bytes) text += String.fromCharCode(v);
        return btoa(text);
      }, { code, items });
      await writeFile(`${out}/v63-${name}-${file}.png`, Buffer.from(url, "base64"));
    }
    await page.context().close();
  }

  async function modes() {
    const page = await open("?style=lumi");
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    await page.evaluate(() => broski.setLumi({ shape: "square", colour: "violet", glow: true }));
    await page.evaluate(() => broski.joystick(1, 0));
    ok("Move turns the head", await page.waitForFunction(() => broski.poseState().yaw > .3, null, { timeout: 3000 }).then(() => true, () => false));
    await page.evaluate(() => broski.joystickRelease());
    await panel(page, "look");
    await tap(page, "#bgswitch");
    ok("backgrounds turn on", await page.evaluate(() => broski.bgOn));
    await page.evaluate(() => document.querySelector("#panelclose").click());
    await page.waitForTimeout(900);
    await shot(page, "background");
    await page.evaluate(() => document.querySelector("#cleanbtn").click());
    await page.waitForTimeout(350);
    ok("clean view", await page.evaluate(() => document.body.classList.contains("clean") && broski.styleId === "lumi"));
    await page.evaluate(() => document.querySelector("#cleanshow").click());
    ok("picture in picture is offered or the browser lacks it", await page.evaluate(() => !!document.querySelector("#pipbtn")));
    await page.evaluate(() => { document.querySelector("#share-output").value = ""; navigator.clipboard.writeText = async text => { window.copied = text; }; document.querySelector("#copy-embed").click(); });
    await page.waitForFunction(() => window.copied);
    const src = await page.evaluate(() => new DOMParser().parseFromString(copied, "text/html").querySelector("iframe").src);
    ok("share look carries Lumi's options", /style=lumi/.test(src) && /shape=square/.test(src) && /colour=violet/.test(src) && /edge=on/.test(src));
    const embed = await page.context().newPage();
    embed.on("pageerror", e => errors.push("embed: " + e.message));
    await embed.goto(src); await embed.waitForTimeout(1200);
    ok("the embed renders", await embed.evaluate(() => document.querySelector("#embed-error").hidden));
    await embed.screenshot({ path: `${out}/v63-${name}-embed.png` });
    ok("a demo starts and puts Lumi back", await page.evaluate(() => { broskiDemo.start(); const during = broski.styleId; broskiDemo.stop(); return during !== "lumi" && broski.styleId === "lumi" && broski.lumiOptions.shape === "square"; }));
    await page.context().close();

    const calm = await open("?style=lumi", { reducedMotion: "reduce" });
    ok("reduced motion skips the entrance and the turn", await calm.evaluate(() => { const rest = broski.lumiState().enter; broski.spin(); return rest === 1 && !broski.lumiState().spinning; }));
    await calm.context().close();
  }

  async function unchanged() {
    if (!old) return;
    const read = async root => {
      const page = await open(root + "?style=clay&mood=none");
      const data = await page.evaluate(async () => {
        const all = {};
        for (const [style, id] of [["gloss", "broski"], ["flat", "joystick"], ["clay", "clay"], ["feelings", "feelings"], ["visor", "visor"], ["baymax", "baymax"], ["alloy", "alloy"], ["people", "person"], ["visi", "visi"]]) {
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
  // Timed checks go first on their own: five pages drawing at once starve the spin of frames.
  await run(choices);
  await Promise.all([finishes, renders, modes, unchanged].map(run));
  const real = errors.filter(e => !/\/api\/|Failed to load resource/.test(e));
  ok("no console errors", !real.length, real.slice(0, 3).join(" | "));
}

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] }).catch(() => chromium.launch({ channel: "chrome" }));
await Promise.all(Object.keys(views).filter(v => !only || v === only).map(v => verify(browser, v)));
await browser.close();
console.log(`${passed} passed, ${failed} failed. Screenshots: ${out}`);
process.exit(failed ? 1 : 0);
