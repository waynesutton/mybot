// Node 24. Saves matched People eye close-ups from a local dev or preview
// server through a disposable BrowserBear tab.
//   node scripts/people-eye-closeup.mjs <port|url> <out dir> [--size=700] [--time] [view ...]
// --time also draws 40 frames of each view and waits for the GPU. Run it on
// its own, because another capture at the same time skews the numbers.
// Every view fixes the portrait, camera, magnification, lids and clock, so
// two builds can be compared frame for frame.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CUSTOM_EYE, defaultPerson, portraits } from "../src/person-params.ts";

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 120000, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();
const base = process.argv[2] || "5173";
const out = process.argv[3] || "eye-closeups";
const rest = process.argv.slice(4);
const only = rest.filter(arg => !arg.startsWith("--"));
const size = Number(rest.find(arg => arg.startsWith("--size="))?.slice(7)) || 700;
const timed = rest.includes("--time");
const url = new URL("/?style=person", /^\d+$/.test(base) ? "http://127.0.0.1:" + base : base);

const look = (name, extra) => ({ ...defaultPerson(), ...portraits[name], ...extra });
const ginger = look("Hana", { hairColor: 5, eyeColor: 2, skin: 4, iris: 50, eyeSize: 50 });
// zoom is the magnification. The eye is centred by projecting its real
// position, so a wider face or a turn never moves it out of the frame.
export const views = {
  "ginger-open": { person: ginger, zoom: 14 },
  ...Object.fromEntries(["ff2da0", "18d0c0", "e02020", "7a3cff", "f2c200", "101010", "ffffff"].map(hex => ["mix-" + hex, { zoom: 12,
    person: look("Mara", { eyeColor: CUSTOM_EYE, ...Object.fromEntries(["eyeRed", "eyeGreen", "eyeBlue"].map((k, i) => [k, parseInt(hex.slice(2 * i, 2 * i + 2), 16)])) }) }])),
  "ginger-half": { person: ginger, zoom: 14, weights: { eyeBlinkLeft: .5, eyeBlinkRight: .5 } },
  "ginger-shut": { person: ginger, zoom: 14, weights: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } },
  "ginger-other-eye": { person: ginger, zoom: 14, eye: -1 },
  "ginger-side": { person: ginger, zoom: 12, yaw: .75 },
  "ginger-face": { person: ginger, zoom: 3, eye: 0 },
  "mei-open": { person: look("Mei"), zoom: 14 },
  "zuri-open": { person: look("Zuri"), zoom: 14 },
  "zuri-shut": { person: look("Zuri"), zoom: 14, weights: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } },
  "sam-open": { person: look("Sam", { glasses: 0, eyeColor: 6 }), zoom: 14 },
  "iris-open": { person: look("Iris"), zoom: 14 },
  "large-shut": { person: look("Hana", { hair: 0, eyeSize: 100, eyeShape: 0 }), zoom: 14, weights: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } },
  "small-shut": { person: look("Mara", { hair: 0, eyeSize: 0 }), zoom: 14, weights: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } },
  "squint-shut": { person: look("Mei", { hair: 0 }), zoom: 14, weights: { eyeBlinkLeft: 1, eyeBlinkRight: 1, eyeSquintLeft: 1, eyeSquintRight: 1 } },
  "squint": { person: look("Mei", { hair: 0 }), zoom: 14, weights: { eyeSquintLeft: 1, eyeSquintRight: 1 } },
  "wide": { person: look("Mei", { hair: 0 }), zoom: 14, weights: { eyeWideLeft: 1, eyeWideRight: 1 } },
  "angry": { person: look("Mei", { hair: 0 }), zoom: 5, eye: 0, weights: { browDownLeft: 1, browDownRight: 1 } },
  "wink": { person: look("Mei", { hair: 0 }), zoom: 5, eye: 0, weights: { eyeBlinkLeft: 1 } },
  "look-side": { person: look("Mei", { hair: 0 }), zoom: 5, eye: 0, weights: { eyeLookX: 1 } },
  "look-down": { person: look("Mei", { hair: 0 }), zoom: 5, eye: 0, weights: { eyeLookY: -1 } },
  "crying": { person: look("Mei", { hair: 0 }), zoom: 8, cry: 3.4 },
  "low-sliders": { person: look("Mei", { hair: 0, liner: 0, lashLength: 0, lashVolume: 0, lashCurl: 0, mascara: 0, pupil: 0, eyeWhite: 0, eyeShine: 0 }), zoom: 14 },
  "high-sliders": { person: look("Mei", { hair: 0, liner: 100, lashLength: 100, lashVolume: 100, lashCurl: 100, mascara: 100, pupil: 100, eyeWhite: 100, eyeShine: 100 }), zoom: 14 },
  "glasses": { person: look("Mei", { hair: 0, glasses: 1, tint: 0, lashLength: 100, mascara: 100 }), zoom: 5, eye: 0 },
  "glasses-side": { person: look("Mei", { hair: 0, glasses: 1, tint: 0, lashLength: 100, mascara: 100 }), zoom: 8, yaw: 1.2 },
  "profile": { person: look("Mei", { hair: 0 }), zoom: 12, yaw: 1.45 },
  "alloy-open": { alloy: true, zoom: 6, eye: 0 },
  "alloy-shut": { alloy: true, zoom: 6, eye: 0, weights: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } },
  "mei-face": { person: look("Mei"), zoom: 2.4, eye: 0 },
  "mei-portrait": { person: look("Mei"), zoom: 1, eye: 0 },
};

export async function capture(view, size, timed) {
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
  const real = scene.realR;
  // Hold the lids after the engine has set its own pose, and keep the
  // matrices of the frame so the eye can be centred.
  const original = Object.getPrototypeOf(real).draw;
  let frame;
  real.draw = F => {
    frame = { ...F, contact: 0, cryTime: view.cry ?? 0, w: { ...F.w, eyeLookX: 0, eyeLookY: 0, ...view.weights } };
    return original.call(real, frame);
  };
  const draw = () => {
    scene.fr = { s: 1, y: 0 };
    scene.pump();
    const error = scene.gl.getError();
    if (error) throw Error("WebGL error " + error);
  };
  if (view.alloy && scene.styleId !== "alloy") scene.setStyle("alloy");
  if (!view.alloy && scene.styleId !== "person") scene.setStyle("person");
  const before = scene.personStats()?.builds;
  const changed = view.alloy || JSON.stringify(scene.getPerson()) !== JSON.stringify(view.person);
  if (view.person) scene.setPerson(view.person);
  scene.setCamera(view.yaw ?? 0, view.pitch ?? .06, 5.2);
  draw();
  if (changed) for (let i = 0; i < 100 && scene.personStats().builds === before; i++) await wait(30);
  // The skin photo arrives after the first build that asks for it.
  await wait(250);
  // A mood shows the pose the app itself makes, eased all the way in.
  if (view.mood) { scene.debugStill = false; scene.setFeeling(view.mood); scene.debugAdvance(4); scene.debugStill = true; }
  scene.debugAdvance(2);
  // An action is held at a moment in seconds.
  if (view.gesture) { scene.perform(view.gesture); scene.debugAdvance(view.at); }
  const lens = scene.magnify;
  const zoom = (s, x, y) => { lens.s = lens.ts = s; lens.x = lens.tx = x; lens.y = lens.ty = y; };
  zoom(1, 0, 0);
  draw(); draw();
  const mul = (m, v) => [0, 1, 2, 3].map(r => m[r]*v[0] + m[4+r]*v[1] + m[8+r]*v[2] + m[12+r]*v[3]);
  const eye = real.impl.eyeL(), side = view.eye ?? 1;
  // `mouth` centres that many millimeters below the eyes, on the face's midline.
  const head = view.mouth ? [0, (eye[1] - view.mouth / 1000) * 5.2 - .176, (eye[2] + eye[3]) * 5.2, 1]
    : [eye[0] * side * 5.2, eye[1] * 5.2 - .176, (eye[2] + eye[3]) * 5.2, 1];
  const clip = mul(frame.vp, mul(real.headMatrix(frame.model), head));
  zoom(view.zoom, -view.zoom * clip[0] / clip[3], -view.zoom * clip[1] / clip[3]);
  draw(); draw();
  let ms = 0;
  if (timed) {
    // Reading a pixel back waits for the frame to finish on the GPU.
    const pixel = new Uint8Array(4), gl = scene.gl, start = performance.now();
    for (let i = 0; i < 40; i++) { draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); }
    ms = (performance.now() - start) / 40;
  }
  const copy = document.createElement("canvas");
  copy.width = canvas.width; copy.height = canvas.height;
  draw();
  copy.getContext("2d").drawImage(canvas, 0, 0);
  delete real.draw;
  // BrowserBear blanks text that looks like an API key, and base64 pixels
  // can match by chance. Hex never does.
  const blob = await new Promise(r => copy.toBlob(r, "image/webp", .96));
  const image = Array.from(new Uint8Array(await blob.arrayBuffer()), v => v.toString(16).padStart(2, "0")).join("");
  return JSON.stringify({ image, width: copy.width, ms: +ms.toFixed(2) });
}

/** Save every view, sharing them between three tabs. Timing needs the GPU to itself. */
export async function captureAll(url, out, views, size, timed = false) {
  mkdirSync(out, { recursive: true });
  const queue = Object.entries(views);
  const worker = async () => {
    const tab = await bear("open", url.href, "--id");
    try {
      for (let next; (next = queue.shift());) {
        const [name, view] = next;
        const { image, ...info } = JSON.parse(await bear("eval", tab, `(${capture})(${JSON.stringify(view)},${size},${timed})`));
        writeFileSync(join(out, name + ".webp"), Buffer.from(image, "hex"));
        console.log(name, JSON.stringify(info));
      }
    } finally {
      await bear("close", tab);
    }
  };
  const results = await Promise.allSettled(Array.from({ length: timed ? 1 : Math.min(3, queue.length) }, worker));
  for (const r of results) if (r.status === "rejected") { console.error(r.reason); process.exitCode = 1; }
}

if (import.meta.url === new URL(process.argv[1], "file://").href) {
  await captureAll(url, out, Object.fromEntries(Object.entries(views).filter(([name]) => !only.length || only.includes(name))), size, timed);
}
