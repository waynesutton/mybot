// Run after npm run build: node scripts/ring-cards.mjs [id ...]
// Render the homepage ring's cards from the live scene into public/ring.
// <id>.webp is the front view. <id>-turn.webp holds the other twelve head angles:
// the four closest to the front and the two beside it at full size, the rest at half.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { preview } from "vite";
import { clampPerson, defaultPerson, portraits } from "../src/person-params.ts";

const out = fileURLToPath(new URL("../public/ring/", import.meta.url));
mkdirSync(out, { recursive: true });
const person = (name, extra) => clampPerson({ ...defaultPerson(), ...portraits[name], ...extra });
// Zoom, then the top and sideways offset of a 480 x 640 view in CSS pixels.
const cards = {
  iris: { style: "person", crop: [1.45, 36, 0], person: person("Iris") },
  imani: { style: "person", crop: [1.27, 0, 0], person: person("Imani") },
  robin: { style: "person", crop: [1.45, 36, 0], person: person("Robin") },
  andre: { style: "person", crop: [1.45, 36, 0], person: person("Andre", { shirt: 2 }) },
  broski: { crop: [1.24, 40, 0] }, visi: { crop: [1.5, 84, 0], wait: 1500 }, lumi: { crop: [1.3, 62, 0] },
  orrivu: { crop: [1.085, 35, 0] }, feelings: { crop: [1.24, 40, 0] },
  // Sila paints her own room, so she keeps one opaque view. Catch her mid-sentence, when she is tallest.
  sila: { crop: [1, 0, 0], wait: 3600, room: true },
  visor: { crop: [1.24, 32, 0] }, baymax: { crop: [1.2, 98, 20], wait: 1500 },
  aumi: { crop: [1.20, 44, 0] },
  "2x": { crop: [1.24, 32, 0] },
};
// Where each angle sits in the sheet, in its own frame size. Keep this in step with SHEET in src/ring.ts.
const places = { 4: [0, 0], 5: [1, 0], 7: [2, 0], 8: [3, 0], 1: [0, 1], 11: [1, 1],
  0: [4, 2, 1], 2: [5, 2, 1], 3: [6, 2, 1], 9: [4, 3, 1], 10: [5, 3, 1], 12: [6, 3, 1] };
const wanted = process.argv.slice(2);
assert.ok(wanted.every(id => cards[id]), "Unknown card");
const list = Object.entries(cards).filter(([id]) => !wanted.length || wanted.includes(id)).map(([id, c]) => ({ id, style: id, ...c }));

async function render(list, places) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const frame = document.createElement("iframe");
  frame.width = 480; frame.height = 640; frame.style.border = 0; frame.src = "/?style=person";
  document.body.replaceChildren(frame);
  for (let i = 0; i < 300 && !frame.contentWindow.__personReal?.ready; i++) await wait(60);
  const win = frame.contentWindow, scene = win.broski;
  if (!win.__personReal?.ready) throw Error("People renderer unavailable");
  Object.defineProperty(win, "devicePixelRatio", { value: 3 });
  scene.blinkHold = true;
  const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").imageSmoothingQuality = "high"; return c; };
  const save = async (name, canvas) => {
    const blob = await new Promise(r => canvas.toBlob(r, "image/webp", .82));
    const res = await fetch("/ring-out/" + name, { method: "PUT", body: blob });
    if (!res.ok) throw Error("Could not save " + name);
  };
  for (const { id, style, crop: [zoom, top, side], person, room, wait: settle = 700 } of list) {
    scene.setStyle(style); scene.debugPose = null; scene.debugFreeze = false;
    scene.setCamera(0, .04, 5.2);
    scene.bgOn = scene.debugStill = !room;
    if (person) { scene.setPerson(person); await wait(1500); }
    if (room) scene.setAssist("speaking");
    await wait(settle);
    scene.debugFreeze = id === "baymax";
    const grab = (target, x, y, w, h) => new Promise((resolve, reject) => {
      const late = setTimeout(() => reject(Error("No frame for " + id)), 5000);
      scene.onClipFrame = () => {
        scene.onClipFrame = null; clearTimeout(late);
        const v = scene.canvas, r = v.getBoundingClientRect(), k = v.width / r.width, cw = 480 / zoom, ch = 640 / zoom;
        target.getContext("2d").drawImage(v, (240 - cw / 2 + side - r.left) * k, (top - r.top) * k, cw * k, ch * k, x, y, w, h);
        resolve();
      };
    });
    const front = sheet(648, 864), turn = sheet(2592, 1728);
    for (let i = 0; i < (room ? 1 : 13); i++) {
      const n = room ? 6 : i;
      if (!room) scene.debugPose = { yaw: (n - 6) / 10, pitch: 0, roll: 0 };
      await wait(120);
      if (n === 6) await grab(front, 0, 0, 648, 864);
      else {
        const [x, y, half] = places[n], w = half ? 324 : 648, h = half ? 432 : 864;
        await grab(turn, x * w, y * h, w, h);
      }
    }
    if (room) scene.setAssist(null);
    if (id === "aumi" || id === "orrivu") {
      const thumb = sheet(180, 180), ctx = thumb.getContext("2d");
      ctx.fillStyle = "#d6e5ed";
      ctx.fillRect(0, 0, 180, 180);
      ctx.drawImage(front, 73, 0, 502, 502, 0, 0, 180, 180);
      await save(id + "-pick.webp", thumb);
    }
    await save(id + ".webp", front);
    if (!room) await save(id + "-turn.webp", turn);
  }
  return "done";
}

const server = await preview({
  configFile: false, build: { outDir: process.env.DIST ?? "dist" }, preview: { host: "127.0.0.1", port: 0 },
  plugins: [{ name: "ring-out", configurePreviewServer(app) {
    app.middlewares.use((req, res, next) => {
      const name = req.url.match(/^\/ring-out\/([a-z0-9]+(?:-turn|-pick)?\.webp)$/)?.[1];
      if (!name || req.method !== "PUT") return next();
      const parts = [];
      req.on("data", part => parts.push(part)).on("end", () => {
        const data = Buffer.concat(parts);
        if (data.toString("ascii", 8, 12) !== "WEBP") { res.statusCode = 400; return res.end(); }
        writeFileSync(name.endsWith("-pick.webp") ? out + "../styles/" + name.replace("-pick", "") : out + name, data); console.log(name, data.length); res.end();
      });
    });
  } }],
});
const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { timeout: 60000 })).stdout.trim();
const tab = await bear("open", "http://127.0.0.1:" + server.httpServer.address().port + "/visi-license.txt", "--id");
try {
  // Poll, so a slow render never outlasts one browser command.
  await bear("eval", tab, `(${render})(${JSON.stringify(list)},${JSON.stringify(places)}).then(r=>window.ringDone=r,e=>window.ringDone="failed: "+e.message);1`);
  for (;;) {
    await new Promise(r => setTimeout(r, 2000));
    const state = (await bear("eval", tab, "window.ringDone||''")).replaceAll('"', "");
    if (state) { assert.equal(state, "done"); break; }
  }
} finally { await bear("close", tab); await server.close(); }
