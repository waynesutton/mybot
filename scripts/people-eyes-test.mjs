// node scripts/people-eyes-test.mjs <port>
// Measure the real lid geometry on a local People build, then check that the
// lash and eye sliders stay out of the hair and reach the page at both widths.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { decodePerson, defaultPerson, encodePerson, portraits, P_KEYS } from "../src/person-params.ts";
import { growLashes, LASH_FLOATS, LOWER_RIM, UPPER_RIM } from "../src/person-lashes.ts";

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 90000 }).trim();
const base = "http://127.0.0.1:" + Number(process.argv[2] || 5391);

// Links from before these sliders keep neutral values.
const old = Buffer.from(encodePerson({ ...defaultPerson(), ...portraits.Mei }), "base64url").subarray(0, 1 + P_KEYS.indexOf("lashLength"));
const read = decodePerson(old.toString("base64url"));
assert.deepEqual(["lashLength", "lashVolume", "lashCurl", "mascara", "pupil", "eyeWhite", "eyeShine"].map(k => read[k]), [50, 50, 50, 0, 50, 50, 50]);
assert.equal(read.lipCoverage, portraits.Mei.lipCoverage);

async function measure(upper, lower) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 200 && !window.__personReal?.builds; i++) await wait(50);
  const scene = window.broski, look = scene.getPerson(), impl = scene.realR.impl;
  const results = [];
  for (const eyeShape of [0, 1, 2]) for (const eyeSize of [0, 50, 100]) for (const age of [20, 90]) {
    impl.rebuild({ ...look, eyeShape, eyeSize, age, hair: 0 }, false);
    const p = impl.rig.position, blink = impl.rig.shapes[1];
    const lowAt = x => {
      let i = 0;
      while (i < lower.length - 2 && p[lower[i+1]*3] < x) i++;
      const a = lower[i]*3, b = lower[i+1]*3, t = Math.min(1, Math.max(0, (x - p[a]) / (p[b] - p[a])));
      return p[a+1] * (1 - t) + p[b+1] * t;
    };
    // Skip the corners, where the lids are already joined.
    const gaps = upper.slice(2, -3).map(v => 1000 * (p[v*3+1] + blink[v*3+1] - lowAt(p[v*3])));
    results.push({ eyeShape, eyeSize, age, low: Math.min(...gaps), high: Math.max(...gaps) });
  }
  impl.rebuild(look, false);
  return JSON.stringify(results);
}

async function controls(width) {
  const frame = document.createElement("iframe");
  frame.width = width; frame.height = 844;
  document.body.replaceChildren(frame);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const saved = ["broski-person", "broski-style"].map(k => [k, localStorage.getItem(k)]);
  try {
    await new Promise(r => { frame.onload = r; frame.src = "/?style=person"; });
    const w = frame.contentWindow;
    for (let i = 0; i < 150 && !w.__personReal?.builds; i++) await wait(60);
    const ui = w.broskiPerson, builds = () => w.__cards;
    ui.open(); ui.tab("eyes");
    // The desktop panel slides in from the right. A slow frame can still be moving it when a fixed wait ends.
    await wait(400);
    await Promise.all(w.document.getElementById("panel").getAnimations().map(a => a.finished));
    const cards = builds(), rows = {};
    for (const key of ["pupil", "eyeWhite", "eyeShine", "lashLength", "lashVolume", "lashCurl", "mascara"]) {
      const row = w.document.querySelector('[data-key="' + key + '"]'), input = row.querySelector("input");
      row.scrollIntoView({ block: "center" });
      input.value = 83; input.dispatchEvent(new w.Event("input")); input.dispatchEvent(new w.Event("change"));
      const r = input.getBoundingClientRect(), lab = row.querySelector(".pc-lab");
      rows[key] = { inside: r.left >= 0 && r.right <= width && r.width > 80, label: lab.scrollWidth <= lab.clientWidth + 1, value: ui.get()[key] };
    }
    await wait(400);
    return JSON.stringify({ rows, hairKept: builds() === cards, error: w.broski.gl.getError() });
  } finally {
    frame.remove();
    for (const [k, v] of saved) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  }
}

const tab = bear("open", base + "/?style=person", "--id");
try {
  const gaps = JSON.parse(bear("eval", tab, `(${measure})(${JSON.stringify(UPPER_RIM)},${JSON.stringify(LOWER_RIM)})`));
  for (const g of gaps) assert.ok(g.low > -.8 && g.high < .1, "Lids do not meet: " + JSON.stringify(g));
  console.log("Lids meet on", gaps.length, "eye shapes, sizes and ages. Overlap up to", Math.max(...gaps.map(g => -g.low)).toFixed(2), "mm");
  for (const width of [320, 390, 1280]) {
    const { rows, hairKept, error } = JSON.parse(bear("eval", tab, `(${controls})(${width})`));
    for (const [key, r] of Object.entries(rows)) assert.ok(r.inside && r.label && r.value === 83, width + " " + key + " " + JSON.stringify(r));
    assert.ok(hairKept, "Lash sliders rebuilt the hair");
    assert.equal(error, 0);
  }
  console.log("Seven sliders passed at 320, 390 and 1280 px without rebuilding the hair");
} finally { bear("close", tab); }

// A flat test lid is enough to check counts and finite output at both ends of each slider.
const pos = new Float32Array(3 * 3000);
for (const [rim, y] of [[UPPER_RIM, .033], [LOWER_RIM, .024]]) rim.forEach((v, i) => pos.set([.018 + .026*i/(rim.length-1), y, .085], v*3));
const zero = new Float32Array(pos.length), counts = [];
for (const v of [0, 100]) {
  const p = { ...defaultPerson(), lashLength: v, lashVolume: v, lashCurl: v, mascara: v };
  const { vertices, indices } = growLashes({ pos, blink: zero, squint: zero, wide: zero, eyes: [{ center: [.031, .028, .07], upper: UPPER_RIM, lower: LOWER_RIM }] }, p);
  assert.ok(vertices.every(Number.isFinite) && Math.max(...indices) < vertices.length / LASH_FLOATS);
  counts.push(indices.length / 3);
}
assert.ok(counts[1] > counts[0] * 1.5);
console.log("Lash triangles per eye, sparse to full:", counts.join(" to "));
