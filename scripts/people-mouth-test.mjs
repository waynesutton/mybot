// node scripts/people-mouth-test.mjs [port|prod]
// Exercise the actual WebGL renderer through BrowserBear without a camera or API call.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { defaultPerson, encodePerson, portraits, SKIN } from "../src/person-params.ts";

async function checkMouth(tones) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; i < 100 && !window.__personReal?.ready; i++) await wait(50);
  if (!window.__personReal?.ready) throw Error("People renderer unavailable");
  const scene = window.broski;
  scene.focus("mouth");
  scene.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 1 });
  scene.setRawFace({ jawOpen: 1, mouthPucker: 0.8 });
  await wait(800);

  // The dark mouth interior must form one connected region. Before the fix,
  // two detached regions appeared in the cheeks on either side of it.
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 240;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const counts = [];
  for (let skin = 0; skin < tones; skin++) {
    const builds = scene.personStats().builds;
    scene.setPerson({ ...scene.getPerson(), skin });
    // Shape rebuilds are debounced. Never measure the previous shade twice.
    for (let i = 0; i < 40 && scene.personStats().builds === builds; i++) await wait(50);
    if (scene.personStats().builds === builds) throw Error("Skin tone did not update");
    await new Promise(resolve => {
      scene.onClipFrame = () => {
        const c = scene.canvas;
        const scale = 480 / c.height;
        ctx.drawImage(c, 240 - c.width * scale / 2, -180, c.width * scale, 480);
        scene.onClipFrame = null;
        resolve();
      };
    });
    if (window.__realExpr[0] < 0.99 || window.__realExpr[10] < 0.7) throw Error("Expected a wide rounded mouth");
    const pixels = ctx.getImageData(0, 0, 480, 240).data;
    const dark = new Uint8Array(480 * 240);
    for (let i = 0; i < dark.length; i++) {
      const j = i * 4;
      // Include the softly lit throat as well as the old (24, 7, 9) cavity colour.
      const r = pixels[j], g = pixels[j+1], b = pixels[j+2];
      if (r >= 20 && r <= 68 && g < 23 && b < 28 && r > 2.35*g && b >= g) dark[i] = 1;
    }
    const regions = [];
    for (let i = 0; i < dark.length; i++) {
      if (!dark[i]) continue;
      const queue = [i];
      dark[i] = 0;
      for (const p of queue) {
        for (const n of [p-480, p+480, p-1, p+1]) {
          if (Math.abs(n - p) === 1 && Math.floor(n / 480) !== Math.floor(p / 480)) continue;
          if (!dark[n]) continue;
          dark[n] = 0;
          queue.push(n);
        }
      }
      if (queue.length > 20) {
        const xs = queue.map(p => p % 480);
        regions.push({ size: queue.length, left: Math.min(...xs), right: Math.max(...xs) });
      }
    }
    // Shade beside the lower teeth is part of the mouth. Anything that reaches
    // past the sides of the throat is a hole in the cheek.
    const throat = regions.sort((a, b) => b.size - a.size)[0];
    counts.push(regions.filter(r => r === throat || r.left < throat.left || r.right > throat.right).length);
  }
  return counts;
}

// The red lip makes a good contrast target. A row of inner lip vertices
// used to hang below the visible lip and cast a dark bar across both incisors.
async function checkSmile(look) {
  const scene = window.broski;
  scene.setTracking(null);
  scene.setRawFace(null);
  scene.setFeeling(null);
  scene.debugFreeze = scene.debugStill = scene.blinkHold = true;
  const strip = document.createElement("canvas");
  strip.width = 160;
  strip.height = 200;
  const ctx = strip.getContext("2d", { willReadFrequently: true });
  const result = [];
  scene.focus("mouth");
  scene.setCamera(0, -.015, 2.5);
  scene.zoom(.3);
  // Projection easing happens on render frames even with a frozen pose.
  for (let i = 0; i < 150 && Math.abs(scene.cameraNow().dist - scene.cameraState().dist) > .001; i++) {
    await new Promise(requestAnimationFrame);
  }
  for (const smile of [0, 1, 2]) {
    scene.setPerson({ ...look, smile });
    await new Promise(r => setTimeout(r, 250));
    scene.debugAdvance(2);
    scene.perform("smile");
    scene.debugAdvance(.82);
    await new Promise(resolve => {
      scene.onClipFrame = () => {
        scene.onClipFrame = null;
        const c = scene.canvas, width = 350 * c.width / c.height;
        ctx.drawImage(c, 80 - width / 2, 0, width, 350);
        resolve();
      };
    });
    const data = ctx.getImageData(0, 0, strip.width, strip.height).data;
    const edgeAt = x => {
      let dark = 0, enamel = 0, top = 0, bottom = 0, peak = 0;
      for (let y = 60; y < 200; y++) {
        const i = 4 * (y * strip.width + 80 + x);
        // Isolated white glints on the skin or lip aren't enamel.
        if (data[i+1] > 92 && Math.abs(data[i] - data[i+1]) < 22) {
          if (++enamel === 6) top = dark;
          peak = Math.max(peak, data[i+1]);
          bottom = y;
        } else {
          if (enamel >= 6) break;
          if (enamel) dark = 0;
          enamel = 0;
          peak = 0;
          dark = data[i] < 85 ? dark + 1 : 0;
        }
      }
      return enamel >= 6 ? {top, bottom, peak} : null;
    };
    const edges = [-20,-16,-12,-8,8,12,16,20].map(edgeAt).filter(Boolean).map(e => e.top);
    // Average the left and right tips to cancel the roll of the head.
    const tips = [-48,-16,16,48].map(edgeAt);
    const arc = tips.every(Boolean)
      ? (tips[1].bottom + tips[2].bottom - tips[0].bottom - tips[3].bottom) / 2 : 0;
    const peaks = Array.from({length:41}, (_, i) => edgeAt(i-20)?.peak ?? 0);
    const seam = Math.min(...peaks) / Math.max(1, ...peaks);
    result.push({edges, arc, seam, squint:window.__realExpr[5]});
  }
  return result;
}

const browser = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 30000 }).trim();
const look = encodePerson({ ...defaultPerson(), ...portraits.Mina, hair: 0 });
const host = process.argv[2] === "prod" ? "https://secret-bass-765.convex.site" : `http://localhost:${Number(process.argv[2] ?? 5173)}`;
const tab = browser("open", `${host}/?style=person#p=${look}`, "--id");
try {
  const counts = JSON.parse(browser("eval", tab, `(${checkMouth})(${SKIN.length})`));
  assert.deepEqual(counts, SKIN.map(() => 1), "Expected one connected mouth interior per skin tone");
  console.log(`People mouth passed on all ${counts.length} skin tones`);
  const nola = { ...defaultPerson(), ...portraits.Nola };
  const results = JSON.parse(browser("eval", tab, `(${checkSmile})(${JSON.stringify(nola)})`));
  const [closed, natural, broad] = results.map(r => r.edges);
  console.log("Closed, Natural and Broad smiles", results);
  assert.equal(closed.length, 0, "Closed smile exposed teeth");
  for (const edges of [natural, broad]) {
    assert.equal(edges.length, 8, "Front teeth missing");
    // At the fixed 350px scale the lip itself shades 3–4px at its edge.
    // The protruding inner rim extended that shadow to 9–11px.
    assert.ok(edges.every(n => n <= 5), "Dark band across the front teeth");
  }
  for (const {seam, squint} of results.slice(1)) {
    assert.ok(seam > .72, "Dark vertical stripe between the central incisors");
    // Large, round eyes raise the lower lid further, or a smile looks startled.
    assert.ok(squint > .26 && squint < .7, "Expected the lower lids to lift");
  }
  assert.ok(results[2].arc >= 5, "Broad smile has a flat row of teeth");
} finally {
  browser("close", tab);
}
