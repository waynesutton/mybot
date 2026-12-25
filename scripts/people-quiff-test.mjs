// node scripts/people-quiff-test.mjs <port>
// Check the Quiff on hard-to-fit heads and under every hat, then the four
// earring styles and their control at three widths.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as P from "../src/person-params.ts";
import { EARRING_FLOATS, earringMesh } from "../src/person-earrings.ts";

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 90000, maxBuffer: 1e7 })).stdout.trim();
const url = "http://127.0.0.1:" + Number(process.argv[2] || 5391) + "/?style=person";
const quiff = P.HAIR_KEYS.indexOf("quiff");
const romy = { ...P.defaultPerson(), ...P.portraits.Romy };

// Keep the original position even when later settings are appended.
assert.equal(P.P_KEYS.indexOf("earrings"), 112);
assert.equal(P.EARRINGS.length, P.pMax("earrings") + 1);
const code = Buffer.from(P.encodePerson(romy), "base64url");
const older = P.decodePerson(code.subarray(0, 1 + P.P_KEYS.indexOf("earrings")).toString("base64url"));
assert.deepEqual(older, { ...romy, earrings: 0 }, "A link from before earrings should open without them");
assert.deepEqual(P.decodePerson(P.encodePerson(romy)), romy);
for (let style = 1; style < P.EARRINGS.length; style++) {
  const { data, index } = earringMesh(style), points = data.length / EARRING_FLOATS;
  assert.ok(data.every(Number.isFinite) && index.every(i => i < points), P.EARRINGS[style]);
  for (let i = 0; i < points; i++) assert.ok(Math.hypot(data[i * EARRING_FLOATS], data[i * EARRING_FLOATS + 1], data[i * EARRING_FLOATS + 2]) < .03, P.EARRINGS[style] + " is too big");
}

async function draw(looks) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 200 && !window.__personReal?.builds; i++) await wait(50);
  const b = window.broski, out = {};
  b.debugFreeze = b.debugStill = b.blinkHold = b.bgOn = true;
  b.debugScale = 1;
  b.setCamera(0, .02, 6.4);
  await wait(900);
  for (const [name, look] of Object.entries(looks)) {
    const builds = b.personStats().builds;
    b.setPerson(look);
    for (let i = 0; i < 100 && b.personStats().builds === builds; i++) await wait(25);
    await wait(60);
    const { px, w } = await b.capture();
    // Hair is dyed bright green, which nothing else in the picture is. Rows count up from the bottom.
    let hair = 0, gold = 0, highest = 0, row = 0;
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, bl, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
      if (a < 128) continue;
      if (g > 40 && g > r * 1.5 && g > bl * 1.5) { hair++; row = Math.floor(i / 4 / w); highest = Math.max(highest, row); }
      if (r > 120 && g > r * .55 && bl < r * .55) gold++;
    }
    out[name] = { hair, gold, highest, height: px.length / 4 / w, error: b.gl.getError(), hash: px.reduce((h, v) => Math.imul(h ^ v, 16777619) >>> 0, 2166136261) };
  }
  return JSON.stringify(out);
}
const green = { hair: quiff, hairColor: P.CUSTOM_HAIR, hairRed: 0, hairGreen: 220, hairBlue: 0, highlight: 0, hairRoots: 0, earrings: 0, shirt: 0, eyeColor: 0 };
const look = extra => ({ ...romy, ...green, ...extra });
const looks = {
  low: look({ hairVolume: 0 }), high: look({ hairVolume: 100 }), wide: look({ width: 100, length: 0 }), long: look({ width: 0, length: 100 }),
  ...Object.fromEntries(["cap", "beanie", "flight", "sun"].map((name, i) => [name, look({ hat: i + 1, hatColor: 1 })])),
  ...Object.fromEntries(P.EARRINGS.map((name, i) => [name, look({ earrings: i })])),
  "cap and hoops": look({ hat: 1, hatColor: 1, earrings: 2 }), "flight and hoops": look({ hat: 3, hatColor: 1, earrings: 2 }),
};

async function useControl(width) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const frame = document.createElement("iframe");
  frame.width = width; frame.height = 844;
  frame.src = "/?style=person";
  // The editor saves the last look. Leave this browser as it was.
  const saved = ["broski-person", "broski-style"].map(k => [k, localStorage.getItem(k)]);
  document.body.replaceChildren(frame);
  for (let i = 0; i < 300 && !frame.contentWindow.__personReal?.builds; i++) await wait(50);
  const w = frame.contentWindow, d = w.document;
  w.broskiPerson.open(); await wait(200);
  const row = () => d.querySelector('#person .pc-row[data-key="earrings"]');
  const pick = async (key, value) => { d.querySelector(`#person .pc-row[data-key="${key}"] [data-v="${value}"]`).click(); await wait(250); };
  w.broskiPerson.tab("glasses"); await wait(150);
  await pick("earrings", 2);
  const picked = w.broskiPerson.get().earrings, on = row().querySelector("[aria-checked=true]")?.textContent;
  const fits = [...row().querySelectorAll("button")].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= width && r.width > 40; });
  w.broskiPerson.tab("hat"); await wait(150);
  await pick("hat", 3);
  w.broskiPerson.tab("glasses"); await wait(150);
  const result = JSON.stringify({ picked, on, fits, note: row().textContent, locked: [...row().querySelectorAll("button")].every(b => b.disabled) });
  await wait(300);
  frame.remove();
  for (const [k, v] of saved) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  return result;
}
async function control(width) {
  const tab = await bear("open", url, "--id");
  try { return JSON.parse(await bear("eval", tab, `(${useControl})(${width})`)); } finally { await bear("close", tab); }
}

async function drawn() {
  const tab = await bear("open", url, "--id");
  try { return JSON.parse(await bear("eval", tab, `(${draw})(${JSON.stringify(looks)})`)); } finally { await bear("close", tab); }
}
const [r, controls] = await Promise.all([drawn(), (async () => { const list = []; for (const width of [320, 390, 1280]) list.push(await control(width)); return list; })()]);
if (process.env.SHOW) console.log(r, controls);
for (const [name, v] of Object.entries(r)) assert.equal(v.error, 0, name);
assert.ok(r.high.highest > r.low.highest + .02 * r.low.height, "Volume should raise the quiff");
for (const name of ["low", "high", "wide", "long"]) assert.ok(r[name].hair > 2000, name + " lost its hair");
// The top is tucked away, so a hat hides most of it and nothing shows above the crown.
for (const hat of ["cap", "beanie", "flight", "sun"]) assert.ok(r[hat].hair < .45 * r.low.hair, hat + " leaves " + r[hat].hair + " of " + r.low.hair);
const styles = P.EARRINGS.map(name => r[name].hash);
assert.equal(new Set(styles).size, styles.length, "Two earring styles look the same");
assert.ok(r["Gold hoops"].gold > r.None.gold + 40, "Hoops should show on both ears");
assert.notEqual(r["cap and hoops"].hash, r.cap.hash, "A cap leaves the earrings showing");
assert.equal(r["flight and hoops"].hash, r.flight.hash, "The flight cap covers the earrings");
for (const c of controls) assert.ok(c.picked === 2 && c.on === "Gold hoops" && c.fits && c.locked && c.note.includes("flight cap"), JSON.stringify(c));
console.log("Quiff fit, four hats, four earring styles, older links and the Earrings control at 320, 390 and 1280 px passed");
