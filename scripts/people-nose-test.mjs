// node scripts/people-nose-test.mjs <port>
// Measure every nose slider on the real mesh, then use the Nose tab at three widths.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { decodePerson, defaultPerson, encodePerson, portraits, P_KEYS } from "../src/person-params.ts";

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 90000 }).trim();
const base = "http://127.0.0.1:" + Number(process.argv[2] || 5391);
const added = ["bridgeWidth", "noseProfile", "tipSize", "tipAngle", "tipDepth", "nostrils", "noseWings"];
const all = ["noseWidth", "noseSize", "bridge", ...added];

// Links from before these sliders open with neutral values and keep the rest.
const old = Buffer.from(encodePerson({ ...defaultPerson(), ...portraits.Zuri }), "base64url").subarray(0, 1 + P_KEYS.indexOf("bridgeWidth"));
const read = decodePerson(old.toString("base64url"));
for (const key of added) assert.equal(read[key], 50);
assert.equal(read.noseWidth, portraits.Zuri.noseWidth);
const shapes = Object.values(portraits).map(p => all.map(k => p[k]));
for (const [i, a] of shapes.entries()) for (const b of shapes.slice(0, i))
  assert.ok(Math.hypot(...a.map((v, k) => v - b[k])) > 15, "Two portraits share a nose: " + a);

async function measure(keys) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 200 && !window.__personReal?.builds; i++) await wait(50);
  const scene = window.broski, look = scene.getPerson(), impl = scene.realR.impl;
  const flat = { ...look, hair: 0, ...Object.fromEntries(keys.map(k => [k, 50])) };
  const take = change => { impl.rebuild({ ...flat, ...change }, false); return impl.rig.position.slice(); };
  const rest = take({}), out = {};
  const cases = { ...Object.fromEntries(keys.flatMap(k => [[k + " 0", { [k]: 0 }], [k + " 100", { [k]: 100 }]])),
    least: Object.fromEntries(keys.map(k => [k, 0])), most: Object.fromEntries(keys.map(k => [k, 100])) };
  for (const [name, change] of Object.entries(cases)) {
    const p = take(change);
    let nose = 0, away = 0, crossed = 0, finite = true, left = 0, right = 0;
    for (let i = 0; i < p.length; i += 3) {
      const x = rest[i], y = rest[i+1], z = rest[i+2], d = 1000 * Math.hypot(p[i]-x, p[i+1]-y, p[i+2]-z);
      finite &&= Number.isFinite(d);
      // Mouth, chin, eyes and everything out to the ears.
      if (y < -.030 || Math.abs(x) > .030 || z < .06 || y > .062) away = Math.max(away, d); else nose = Math.max(nose, d);
      if (Math.abs(x) > .002 && z > .08 && p[i] * x < 0) crossed++;
      if (x > 0) left = Math.max(left, d); else if (x < 0) right = Math.max(right, d);
    }
    out[name] = { nose, away, crossed, finite, skew: Math.abs(left - right) };
  }
  impl.rebuild(look, false);
  return JSON.stringify(out);
}

async function controls(width, keys) {
  const frame = document.createElement("iframe");
  frame.width = width; frame.height = 844;
  document.body.replaceChildren(frame);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const saved = ["broski-person", "broski-style"].map(k => [k, localStorage.getItem(k)]);
  try {
    await new Promise(r => { frame.onload = r; frame.src = "/?style=person"; });
    const w = frame.contentWindow;
    for (let i = 0; i < 150 && !w.__personReal?.builds; i++) await wait(60);
    const ui = w.broskiPerson, rows = {}, views = {};
    ui.open(); ui.tab("nose");
    await wait(400);
    for (const key of keys) {
      const row = w.document.querySelector('[data-key="' + key + '"]'), input = row.querySelector("input"), builds = w.__personReal.builds;
      row.scrollIntoView({ block: "center" });
      input.value = 83; input.dispatchEvent(new w.Event("input")); input.dispatchEvent(new w.Event("change"));
      const r = input.getBoundingClientRect(), lab = row.querySelector(".pc-lab");
      for (let i = 0; i < 40 && w.__personReal.builds === builds; i++) await wait(30);
      rows[key] = { inside: r.left >= 0 && r.right <= width && r.width > 80, label: lab.scrollWidth <= lab.clientWidth + 1, value: ui.get()[key], rebuilt: w.__personReal.builds > builds };
    }
    for (const b of w.document.querySelectorAll('[aria-label="Nose view"] button')) {
      if (b.getAttribute("aria-pressed") !== "true") b.click();
      views[b.dataset.angle] = b.getAttribute("aria-pressed") === "true" && w.broski.focusId === "nose" && b.offsetHeight >= 44;
    }
    return JSON.stringify({ rows, views, error: w.broski.gl.getError() });
  } finally {
    frame.remove();
    for (const [k, v] of saved) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  }
}

const tab = bear("open", base + "/?style=person", "--id");
try {
  const moved = JSON.parse(bear("eval", tab, `(${measure})(${JSON.stringify(all)})`));
  for (const [name, m] of Object.entries(moved)) {
    const note = name + " " + JSON.stringify(m);
    assert.ok(m.finite && !m.crossed && m.skew < .35, note);
    assert.ok(m.nose > .7, "No visible change: " + note);
    // The scanned width and length shapes ease into the cheeks by themselves.
    assert.ok(m.away < (added.includes(name.split(" ")[0]) ? .3 : 2), "Moves the rest of the face: " + note);
  }
  console.log(Object.entries(moved).map(([k, m]) => k + " " + m.nose.toFixed(1) + " mm").join(", "));
  for (const width of [320, 390, 1280]) {
    const { rows, views, error } = JSON.parse(bear("eval", tab, `(${controls})(${width},${JSON.stringify(all)})`));
    for (const [key, r] of Object.entries(rows)) assert.ok(r.inside && r.label && r.rebuilt && r.value === 83, width + " " + key + " " + JSON.stringify(r));
    assert.deepEqual(views, { front: true, left: true, right: true, below: true });
    assert.equal(error, 0);
  }
  console.log("Ten sliders and four views passed at 320, 390 and 1280 px");
} finally { bear("close", tab); }
