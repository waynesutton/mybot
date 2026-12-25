// node scripts/visor-test.mjs http://127.0.0.1:47433/
// Test the real renderer in an isolated origin. No camera, mic or provider calls.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:47433/");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname), "Use a local dev server or preview");
const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { timeout: 45000 })).stdout.trim();
const out = process.env.SHOTS;
if (out) await mkdir(out, { recursive: true });

// The ephemeral origin keeps these saved choices separate from regular visits.
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, base);
    if (url.origin !== base.origin || url.pathname.startsWith("/api/") || req.method !== "GET") return res.writeHead(403).end();
    if (url.pathname === "/suite") return res.writeHead(200, { "content-type": "text/html" }).end(
      '<body style="margin:0;overflow:hidden"><iframe id="app" style="display:block;border:0;transform-origin:top left"></iframe>');
    const response = await fetch(url, { headers: { accept: req.headers.accept ?? "*/*" } });
    res.writeHead(response.status, { "content-type": response.headers.get("content-type") ?? "application/octet-stream" });
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) { res.writeHead(500).end(String(err)); }
});

// Freeze idle motion and sample pixels after WebGL resolves each frame. State
// flags alone cannot show whether a new material actually consumes the inputs.
async function sampleVisor() {
  const scene = window.broski, canvas = scene.canvas;
  scene.debugStill = scene.debugFreeze = scene.blinkHold = true;
  scene.debugScale = 1;
  scene.bgOn = true; // isolate the head and body against transparent pixels
  scene.setMouth(true);
  scene.setFeeling("calm");
  const h = 420, w = Math.round(h * canvas.width / canvas.height);
  const ctx = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
  function frame(dt = .25) {
    scene.debugAdvance(dt);
    return new Promise(resolve => {
      scene.onClipFrame = () => {
        scene.onClipFrame = null;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(canvas, 0, 0, w, h);
        resolve(ctx.getImageData(0, 0, w, h).data);
      };
    });
  }
  function changed(a, b) {
    let count = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i]-b[i]) + Math.abs(a[i+1]-b[i+1]) + Math.abs(a[i+2]-b[i+2]) > 60) count++;
    }
    return count;
  }
  const rest = await frame(2);
  let dark = 0, bright = 0;
  for (let i = 0; i < rest.length; i += 4) {
    if (rest[i+3] < 250) continue;
    if (Math.max(rest[i], rest[i+1], rest[i+2]) < 65) dark++;
    if (Math.min(rest[i], rest[i+1], rest[i+2]) > 170) bright++;
  }
  scene.setEyesClosed(true);
  const blink = changed(rest, await frame());
  scene.setEyesClosed(false);
  const open = await frame();
  // The head moves with a voice too. Hold it so these three samples only see the meter.
  const still = scene.still;
  scene.still = true;
  scene.setVoiceSource(() => .95);
  const voice = changed(open, await frame());
  const mouth = document.getElementById("mouthtoggle");
  mouth.click();
  const muted = changed(open, await frame(1));
  mouth.click();
  scene.setVoiceSource(null);
  const quiet = await frame(1);
  scene.still = false;
  scene.setVoiceSource(() => .95);
  const nods = changed(quiet, await frame(1));
  scene.setVoiceSource(null);
  const settled = changed(quiet, await frame(3));
  scene.still = still;
  document.querySelector("#feelbtns [data-feeling=angry]").click();
  const angry = await frame(1);
  scene.joystick(.95, .1);
  const turn = changed(angry, await frame(1));
  scene.joystickRelease();
  scene.setFeeling("calm");
  await frame(2);
  const colors = new Set();
  let first, light = 0;
  for (const button of document.querySelectorAll("#visor-light button[data-light]")) {
    button.click();
    colors.add(scene.getColors().eye);
    const image = await frame();
    first ??= image;
    light = Math.max(light, changed(first, image));
  }
  const slider = document.getElementById("visor-polish");
  const polish = value => {
    slider.value = value;
    slider.dispatchEvent(new Event("input", { bubbles:true }));
    return frame();
  };
  const gloss = changed(await polish(slider.min), await polish(slider.max));
  const gl = canvas.getContext("webgl2");
  return { dark, bright, blink, voice, muted, quiet:changed(open, quiet), nods, settled, mood:changed(quiet, angry),
    turn, light, gloss, colors:colors.size, gl:gl.getError(), lost:gl.isContextLost() };
}

async function suite(name, width, height) {
  const id = await bear("open", "http://127.0.0.1:" + server.address().port + "/suite", "--id");
  const outer = js => bear("eval", id, js);
  const app = js => outer("app.contentWindow.eval(" + JSON.stringify(js) + ")");
  const click = async selector => { await bear("click", id, "--css", selector); await sleep(380); };
  const check = async (label, test) => assert.equal(await app("!!(" + test + ")"), "true", name + " " + label);
  const load = async (query, style) => {
    await outer("app.src='/" + query + "'");
    for (let i = 0; i < 70; i++) {
      if (await app("location.search==='" + query + "' && window.broski?.styleId==='" + style + "' && !!window.broskiLive") === "true") return;
      await sleep(100);
    }
    throw Error(name + " expected " + style + " on /" + query);
  };
  try {
    const size = await outer(`(()=>{const w=${width},h=${height},scale=Math.min(1,innerWidth/w,innerHeight/h);
      app.width=w; app.height=h; app.style.transform="scale("+scale+")";
      return [w,h].map(n=>Math.round(n*scale*devicePixelRatio)).join("x")})()`);
    const shot = async label => {
      if (!out) return;
      const path = resolve(out, name + "-visor-" + label + ".png");
      await bear("shot", id, path);
      await run("magick", [path, "-crop", size+"+0+0", "+repage", path]);
    };
    await outer("localStorage.clear()");
    await load("?fresh", "feelings");
    await click("#lookbtn");
    await shot("picker");
    const clipped = await app(`[...document.querySelectorAll('#looktray button:not([data-style=alloy])')].filter(b=>{
      const r=b.getBoundingClientRect();
      return r.width<44 || r.height<44 || r.left<0 || r.right>innerWidth || r.top<0 || r.bottom>innerHeight ||
        !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(b=>[b.textContent,b.getBoundingClientRect().toJSON()])`);
    assert.deepEqual(JSON.parse(clipped), [], name+" quick picker fits");
    // Alloy is offered in the editor only.
    await check("Alloy stays out of the quick picker", "!document.querySelector('#looktray [data-style=alloy]').offsetWidth");
    await click("#looktray [data-style=visor]");
    await check("select and save", "looktray.hidden && broski.styleId==='visor' && localStorage.getItem('broski-style')==='visor'");
    await load("?returning", "visor");
    await sleep(700);
    await shot("rest");
    await click("#lookbtn");
    await click("#lookedit");
    await check("Visor panel", `document.querySelector('#pane-look [data-style=visor][aria-checked=true]') &&
      document.getElementById('visor-options').offsetWidth && !mouthtoggle.disabled && !materials.hidden && document.getElementById("portrait-light").hidden &&
      document.getElementById('surface-controls').hidden && document.body.scrollWidth<=innerWidth`);
    await shot("panel");
    await check("styles start folded", "document.getElementById('style-list').hidden");
    await click("#style-toggle");
    await check("active Visor fits inside the style rail", `(()=>{
      const rail = document.querySelector('#pane-look #styles');
      const bounds = rail.getBoundingClientRect();
      const chip = rail.querySelector('[data-style=visor]').getBoundingClientRect();
      return chip.width > 0 && chip.left >= bounds.left - 1 && chip.right <= bounds.right + 1;
    })()`);
    await click("#pane-look [data-style=broski]");
    await check("switch away", "broski.styleId==='broski' && document.getElementById('visor-options').hidden && !document.getElementById('surface-controls').hidden");
    // A pick folds the styles away again.
    await click("#style-toggle");
    await click("#pane-look [data-style=visor]");
    await check("panel selection", "broski.styleId==='visor' && !document.getElementById('visor-options').hidden");
    await click("#style-toggle");
    await click("#pane-look [data-style=broski]"); await click("[data-finish=clay]");
    await load("?style=visor", "visor");
    await sleep(700);
    const result = JSON.parse(await app("("+sampleVisor+")()"));
    console.log(name, result);
    assert.equal(result.gl, 0);
    assert.equal(result.lost, false);
    assert.equal(result.colors, 4);
    assert.ok(result.dark > 1200 && result.bright > 50, "Expected a dark shell and bright highlights");
    for (const part of ["blink", "voice", "mood", "turn", "light", "gloss"])
      assert.ok(result[part] > 15, name + " no visible change for " + part);
    assert.ok(result.muted < result.voice / 2, name + " mouth toggle did not hide the meter");
    assert.ok(result.quiet < result.voice / 2, name + " display did not settle after speech");
    assert.ok(result.nods > result.voice * 3, name + " head did not move with the voice");
    assert.ok(result.settled < 15, name + " head did not return to rest after speech");
  } finally { await bear("close", id); }
}
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
try {
  await suite("desktop", 1440, 900);
  await suite("iphone", 390, 844);
  console.log("Visor picker, panel, storage, link, materials and motion passed");
} finally { server.close(); }
