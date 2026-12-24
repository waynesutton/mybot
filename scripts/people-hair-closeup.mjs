// Node 24. Saves matched People hair close-ups from a local dev or preview
// server through a disposable BrowserBear tab.
//   node scripts/people-hair-closeup.mjs <port|url> <out dir> [--size=512] [view ...]
// --size is the canvas edge in CSS pixels. 1280 gives the pixel density of
// a phone at full zoom on a 2x display. --time also draws 40 frames of each
// view and waits for the GPU, to compare the cost of two builds.
// Every view fixes the portrait, camera, magnification and clock, so two
// builds can be compared frame for frame.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defaultPerson, portraits } from "../src/person-params.ts";

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 120000, maxBuffer: 64 * 1024 * 1024 }).trim();
const base = process.argv[2] || "5173";
const out = process.argv[3] || "hair-closeups";
const rest = process.argv.slice(4);
const only = rest.filter(arg => !arg.startsWith("--"));
const size = Number(rest.find(arg => arg.startsWith("--size="))?.slice(7)) || 512;
const timed = rest.includes("--time");
const url = new URL("/?style=person", /^\d+$/.test(base) ? "http://127.0.0.1:" + base : base);

const look = (name, extra) => ({ ...defaultPerson(), ...portraits[name], ...extra });
const hairline = (hair, edges=0) => look("Miles", { hair, hairColor:10, beard:0, highlight:0, hairVolume:50, curlSize:50, edges, lineUp:70, hat:0 });
// zoom is the manual magnification (16 is the closest the app allows).
// at is the point to centre, in the unmagnified frame: -1 to 1 from the
// left and bottom edges.
export const views = {
  "sienna-portrait": { person: look("Sienna"), yaw: 0, zoom: 1.55, at: [0, .17] },
  "sienna-curls": { person: look("Sienna"), yaw: -.22, zoom: 5, at: [.276, .18] },
  "sienna-glasses": { person: look("Sienna"), yaw: 0, zoom: 3.65, at: [0, .043] },
  "curly-ear": { person: hairline(7), yaw: -1.49, zoom: 7.45, at: [-.043, .059] },
  "picked-out-forehead": { person: hairline(24,77), yaw: -.73, zoom: 5.35, at: [-.025, .20] },
  "cropped-coils-nape": { person: hairline(30), yaw: 1.75, zoom: 5.15, at: [.119, -.071] },
  "buzz-nape": { person: hairline(1), yaw: 1.75, zoom: 6.2, at: [.12, -.066] },
  "low-fade-temple": { person: hairline(9), yaw: -1.45, zoom: 6, at: [.019, .084] },
  "bun-temple": { person: hairline(6), yaw: -1.45, zoom: 6, at: [.019, .084] },
  "fringe-ginger-temple-16x": { person: look("Hana", { hairColor: 5 }), yaw: 0, zoom: 16, at: [.225, .11] },
  "fringe-ginger-chest-16x": { person: look("Hana", { hairColor: 5 }), yaw: 0, zoom: 16, at: [-.3, -.5] },
  "fringe-ginger-shoulder-16x": { person: look("Hana", { hairColor: 5 }), yaw: 0, zoom: 16, at: [.23, -.4] },
  "fringe-ginger-crown-16x": { person: look("Hana", { hairColor: 5 }), yaw: 0, zoom: 16, at: [-.1, .36] },
  "fringe-ginger-6x": { person: look("Hana", { hairColor: 5 }), yaw: 0, zoom: 6, at: [-.25, -.2] },
  "fringe-black-chest-16x": { person: look("Hana"), yaw: 0, zoom: 16, at: [-.3, -.5] },
  "fringe-blonde-chest-16x": { person: look("Hana", { hairColor: 7 }), yaw: 0, zoom: 16, at: [-.3, -.5] },
  "long-brown-16x": { person: look("Hana", { hair: 4, hairColor: 2 }), yaw: 0, zoom: 16, at: [-.27, -.3] },
  "long-ginger-side-12x": { person: look("Hana", { hair: 4, hairColor: 5 }), yaw: 1.2, zoom: 12, at: [0, -.1] },
  "bob-auburn-16x": { person: look("Mina", { hairColor: 4 }), yaw: 0, zoom: 16, at: [-.24, -.02] },
  "bob-auburn-tips-16x": { person: look("Mina", { hairColor: 4 }), yaw: 0, zoom: 16, at: [-.25, -.26] },
  "cascade-highlight-16x": { person: look("Cora"), yaw: 0, zoom: 16, at: [-.27, -.3] },
  "waves-platinum-12x": { person: look("Hana", { hair: 8, hairColor: 8 }), yaw: -.4, zoom: 12, at: [.2, -.2] },
  "tucked-blonde-12x": { person: look("Vera"), yaw: .9, zoom: 12, at: [0, 0] },
  "ponytail-brown-10x": { person: look("Hana", { hair: 5, hairColor: 2 }), yaw: 1.3, zoom: 10, at: [-.1, .2] },
  "short-brown-10x": { person: look("Mina", { hair: 2, hairColor: 2 }), yaw: 0, zoom: 10, at: [0, .36] },
  "curly-black-10x": { person: look("Mina", { hair: 7, hairColor: 0 }), yaw: 0, zoom: 10, at: [0, .36] },
  "silver-pixie-10x": { person: look("Sylvie"), yaw: .6, zoom: 10, at: [0, .3] },
  "fringe-ginger-1x": { person: look("Hana", { hairColor: 5 }), yaw: 0, zoom: 1, at: [0, 0] },
  "fringe-ginger-3x": { person: look("Hana", { hairColor: 5 }), yaw: .7, zoom: 3, at: [0, 0] },
  "bob-auburn-1x": { person: look("Mina", { hairColor: 4 }), yaw: 0, zoom: 1, at: [0, 0] },
  "long-black-back-2x": { person: look("Hana", { hair: 4 }), yaw: 3.14, zoom: 2, at: [0, 0] },
};

async function capture(view, size, timed) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 300 && !window.__personReal?.builds; i++) await wait(50);
  const scene = window.broski;
  if (!scene?.realActive()) throw Error("Real People mesh unavailable");
  cancelAnimationFrame(scene.raf);
  scene.debugFreeze = scene.debugStill = scene.blinkHold = scene.bgOn = true;
  scene.debugScale = 1;
  scene.setFeeling(null);
  scene.focus("face");
  scene.setHeadRegion(null);
  scene.setSideInset(0, true);
  scene.camT.c = [...scene.camT.t];
  const canvas = scene.canvas;
  for (const axis of ["width", "height"]) canvas.style.setProperty(axis, size + "px", "important");
  const draw = () => {
    scene.fr = { s: 1, y: 0 };
    scene.pump();
    if (scene.gl.getError()) throw Error("WebGL error");
  };
  const before = scene.personStats()?.builds;
  const changed = JSON.stringify(scene.getPerson()) !== JSON.stringify(view.person);
  scene.setPerson(view.person);
  scene.setCamera(view.yaw, .06, 5.2);
  draw();
  if (changed) {
    for (let i = 0; i < 100 && scene.personStats().builds === before; i++) await wait(30);
  }
  // Settle the springs at a fixed step, then hold the clock.
  scene.debugAdvance(2);
  const lens = scene.magnify;
  lens.s = lens.ts = view.zoom;
  lens.x = lens.tx = -view.zoom * view.at[0]; lens.y = lens.ty = -view.zoom * view.at[1];
  draw(); draw();
  let ms = 0;
  if (timed) {
    // Reading a pixel back waits for the frame to finish on the GPU.
    const pixel = new Uint8Array(4), gl = scene.gl;
    for (let i = 0; i < 8; i++) { draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); }
    const start = performance.now();
    for (let i = 0; i < 40; i++) { draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); }
    ms = (performance.now() - start) / 40;
  }
  const frame = document.createElement("canvas");
  frame.width = canvas.width; frame.height = canvas.height;
  const ctx = frame.getContext("2d");
  draw();
  ctx.drawImage(canvas, 0, 0);
  // Mean colour of the covered pixels, to confirm a change keeps the tone.
  const data = ctx.getImageData(0, 0, frame.width, frame.height).data;
  const mean = [0, 0, 0];
  let covered = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 250) continue;
    covered++;
    for (let j = 0; j < 3; j++) mean[j] += data[i + j];
  }
  // Transfer only the generated PNG in short blocks. A single long base64
  // string can get changed in transit and leave an unreadable PNG.
  const image = frame.toDataURL("image/png").split(",")[1].match(/.{1,16}/g);
  return JSON.stringify({ image, cards: window.__cards, width: frame.width, ms,
    mean: mean.map(v => Math.round(v / Math.max(1, covered))), covered: covered / (data.length / 4) });
}

if (import.meta.url === new URL(process.argv[1], "file://").href) {
  mkdirSync(out, { recursive: true });
  const tab = bear("open", url.href, "--id");
  try {
    bear("show", tab);
    for (const [name, view] of Object.entries(views)) {
      if (only.length && !only.includes(name)) continue;
      const reply = JSON.parse(bear("eval", tab, `(${capture})(${JSON.stringify(view)},${size},${timed})`));
      writeFileSync(join(out, name + ".png"), Buffer.from(reply.image.join(""), "base64"));
      console.log(name, reply.width + "px", reply.cards.style, reply.cards.hairTris, "triangles",
        "mean", reply.mean.join(","), "covered", reply.covered.toFixed(3), timed ? reply.ms.toFixed(2) + " ms" : "");
    }
  } finally {
    bear("close", tab);
  }
}
