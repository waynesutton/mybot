// node scripts/twox-test.mjs http://127.0.0.1:5173/
// Checks 2x with the real renderer: colors, face, ear rings, moods, speech, saved choices and links. No camera, mic or provider calls.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:5173/");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname), "Use a local dev server or preview");
const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { timeout: 45000 })).stdout.trim();

// A throwaway origin per size keeps these saved choices apart from regular visits and from each other.
const fixture = () => createServer(async (req, res) => {
  try {
    const url = new URL(req.url, base);
    if (url.origin !== base.origin || url.pathname.startsWith("/api/") || req.method !== "GET") return res.writeHead(403).end();
    if (url.pathname === "/suite") return res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><body style=margin:0>");
    const response = await fetch(url, { headers: { accept: req.headers.accept ?? "*/*" } });
    res.writeHead(response.status, { "content-type": response.headers.get("content-type") ?? "application/octet-stream" });
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) { res.writeHead(500).end(String(err)); }
});

async function suite(w, h) {
  const wait = ms => new Promise(r => setTimeout(r, ms)), passed = [], failed = [];
  const ok = (name, value, more = "") => (value ? passed : failed).push(name + (value ? "" : " " + JSON.stringify(more)));
  let win, doc, scene;
  async function visit(path) {
    const frame = document.createElement("iframe");
    frame.width = w; frame.height = h; frame.style.border = 0; frame.src = path;
    document.body.replaceChildren(frame);
    for (let i = 0; i < 900 && !(frame.contentWindow.broskiCall && frame.contentDocument.readyState === "complete"); i++) await wait(50);
    if (!frame.contentWindow.broskiCall) throw Error("Did not load " + path);
    win = frame.contentWindow; doc = win.document; scene = win.broski;
  }
  const W = 210, H = 260, ctx = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
  /** Hold everything still and read one settled frame around the head. */
  function look(seconds = 1.5) {
    scene.debugAdvance(seconds);
    return new Promise(done => {
      scene.onClipFrame = () => {
        scene.onClipFrame = null;
        const c = scene.canvas, k = c.width / c.clientWidth, b = scene.headBox(), tall = b.ry * 2.6 * k, wide = tall * W / H;
        ctx.clearRect(0, 0, W, H);
        ctx.drawImage(c, b.x * k - wide / 2, b.y * k - tall / 2, wide, tall, 0, 0, W, H);
        done(ctx.getImageData(0, 0, W, H).data);
      };
    });
  }
  const changed = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 45) n++; return n; };
  const freeze = () => { scene.bgOn = scene.debugStill = scene.debugFreeze = scene.blinkHold = true; scene.debugScale = 1; };
  const press = selector => doc.querySelector("#twox-options " + selector).click();

  localStorage.clear();
  await visit("/?style=clay");
  const tile = doc.querySelector('#looktray [data-style="2x"], #styles [data-style="2x"]');
  ok("2x is in Pick", !!tile && tile.getAttribute("aria-label") === "2x");
  tile.click(); await wait(300);
  ok("picking it changes the bot", scene.styleId === "2x" && win.localStorage.getItem("broski-style") === "2x", scene.styleId);
  ok("its options show and the generic colors hide", !doc.getElementById("twox-options").hidden && doc.getElementById("surface-controls").hidden);
  ok("the mouth switch is off and says why", doc.getElementById("mouthtoggle").disabled && /ear rings/.test(doc.getElementById("mouthnote").textContent) && !scene.mouthOn);
  freeze();
  scene.setFeeling("calm");

  const seen = new Map();
  for (const b of doc.querySelectorAll("#twox-knits button")) {
    b.click();
    const px = await look(), at = (Math.floor(H * .62) * W + W / 2) * 4;
    seen.set(b.dataset.knit, [px[at], px[at + 1], px[at + 2]]);
    ok(b.dataset.knit + " is pressed alone", b.getAttribute("aria-pressed") === "true" && doc.querySelectorAll('#twox-knits [aria-pressed="true"]').length === 1);
  }
  const colors = [...seen];
  ok("eight knits, all different", colors.length === 8 && colors.every(([, a], i) => colors.every(([, b], j) => i === j || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 14)), colors);

  press("[data-knit=camel]");
  const knit = await look(); press("[data-front=glass]");
  const glass = await look(); ok("black glass covers the face", changed(knit, glass) > 5000, changed(knit, glass));
  press("[data-front=knit]");
  scene.debugPose = { yaw: -.6, pitch: 0, roll: 0 };
  const warm = await look(); press("[data-ears=cool]");
  const cool = await look(); ok("ear rings change color", changed(warm, cool) > 60, changed(warm, cool));
  scene.setVoiceSource(() => .95);
  const voice = await look(.6); ok("ear rings and eyes light with the voice", changed(cool, voice) > 250, changed(cool, voice));
  scene.setVoiceSource(null);
  const quiet = await look(2); ok("and settle after it", changed(cool, quiet) < 25, changed(cool, quiet));
  scene.setAssist("error"); const error = await look(); ok("errors turn the rings red", changed(cool, error) > 60, changed(cool, error));
  scene.setAssist(null); scene.debugPose = null;

  const calm = await look(3);
  scene.setEyesClosed(true); const shut = await look(); ok("eyes close", changed(calm, shut) > 250, changed(calm, shut)); scene.setEyesClosed(false);
  for (const mood of ["delighted", "angry", "startled", "cry", "smirk"]) { scene.setFeeling(mood); const n = changed(calm, await look(2.5)); ok(mood + " reads on the face", n > 200, n); }
  scene.setFeeling("calm");
  scene.debugMask = true; const mask = await look(1); scene.debugMask = false;
  let mixed = 0; for (let i = 0; i < mask.length; i += 4) if (mask[i + 3] > 250 && mask[i] < 200 && mask[i + 1] < 200) mixed++;
  ok("no hole between head and collar", mixed < W * 2, mixed);
  scene.setCamera(Math.PI, .05, 5.2); const rear = await look(1);
  let cover = 0; for (let i = 3; i < rear.length; i += 4) if (rear[i] > 250) cover++;
  ok("solid from behind", cover > W * H * .3, cover); scene.setCamera(0, .06, 5.2);
  ok("no WebGL errors", scene.gl.getError() === 0);

  press("[data-knit=moss]"); press("[data-front=glass]"); press("[data-ears=mood]");
  let link = "";
  Object.defineProperty(win.navigator, "clipboard", { configurable: true, value: { writeText: async t => { link = t; } } });
  doc.getElementById("copy-look").click(); await wait(80);
  const url = new URL(link);
  ok("the link carries the look", ["style=2x", "knit=moss", "front=glass", "ears=mood"].every(p => url.search.includes(p)), url.search);
  await visit("/");
  ok("choices survive a reload", scene.styleId === "2x" && JSON.stringify(scene.twoxOptions) === '{"knit":"moss","front":"glass","ears":"mood"}', scene.twoxOptions);
  localStorage.clear();
  await visit(url.pathname + url.search);
  ok("a shared link opens the same look", scene.styleId === "2x" && scene.twoxOptions.knit === "moss" && scene.twoxOptions.front === "glass" && scene.twoxOptions.ears === "mood", scene.twoxOptions);
  await visit("/?style=2x&knit=%3Cb%3E&front=no&ears=9");
  ok("unknown values fall back", JSON.stringify(scene.twoxOptions) === '{"knit":"graphite","front":"knit","ears":"warm"}', scene.twoxOptions);

  // Every bot has to fit in Pick, with a usable target.
  doc.getElementById("lookbtn").click(); await wait(500);
  const tray = doc.getElementById("looktray").getBoundingClientRect(), bots = [...doc.querySelectorAll("#looktray [data-style]")].filter(b => b.offsetWidth).map(b => b.getBoundingClientRect());
  ok("Pick fits every bot", bots.length === 11 && bots.every(b => b.width >= 40 && b.height >= 44 && b.left >= tray.left - 1 && b.right <= tray.right + 1) && tray.left >= 0 && tray.right <= w && tray.top >= 0, [bots.length, tray.left, tray.right, tray.top]);
  localStorage.clear();
  return { passed: passed.length, failed };
}

const sizes = [[1280, 800], [390, 664]].filter(([w]) => !process.argv[3] || w === Number(process.argv[3]));
{
  const results = await Promise.all(sizes.map(async ([w, h]) => {
    const server = fixture().listen(0, "127.0.0.1");
    await new Promise(r => server.once("listening", r));
    const origin = "http://127.0.0.1:" + server.address().port;
    const tab = await bear("open", origin + "/suite?" + w, "--id");
    try {
      await bear("eval", tab, `(${suite})(${w},${h}).then(r=>window.done=JSON.stringify(r),e=>window.done=JSON.stringify({passed:0,failed:[e.stack]}));1`);
      for (let i = 0; i < 180; i++) {
        await sleep(1000);
        const raw = await bear("eval", tab, "window.done||''");
        if (raw && raw !== '""') { let r = JSON.parse(raw); if (typeof r === "string") r = JSON.parse(r); return [w, r]; }
      }
      throw Error("Timed out at " + w);
    } finally { await bear("close", tab); server.close(); }
  }));
  for (const [w, r] of results) console.log(w, r.passed + " passed", r.failed.length ? r.failed : "");
  assert.ok(results.every(([, r]) => !r.failed.length));
}
