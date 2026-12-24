// Duo view geometry. Run with: node scripts/duo-math-test.mjs (Node 22.18 or newer reads the TypeScript directly).
import assert from "node:assert/strict";
import { cameraMove, eyeFromIris, foldLine, place, project, stage, viewerLook } from "../src/duo-math.ts";

const near = (a, b, e, msg) => assert.ok(Math.abs(a - b) <= e, `${msg}: ${a} is not ${b}`);
const stands = [{ base: -1.72, height: 2.36, width: 2.1 }, { base: -1, height: 1.82, width: 1.8 }, { base: -6.69, height: 7.5, width: 5.6 }];
const region = { top: 60, bottom: 700, right: 0 };
let checks = 0;
for (const stand of stands) for (const angle of [45, 90, 105, 130, 180]) for (const x of [-.95, 0, .6]) for (const y of [-.8, 0, .8]) for (const z of [.55, 1, 1.7]) {
  const s = stage({ layout: "laptop", stand, width: 669, height: 902, fold: 451, angle, region, eye: { x, y, z } });
  const [wall, floor] = s.panes, D = s.distance, vp = p => project(p, s.eye, D * .01, D * 6).vp;
  const W = vp(wall), F = vp(floor);
  for (const pane of s.panes) {
    const m = vp(pane);
    for (const [corner, sx, sy] of [[pane.pa, 0, 1], [pane.pb, 1, 1], [pane.pc, 0, 0]]) {
      const at = place(pane, m, corner);
      near(at[0], pane.x + sx * pane.w, .02, "corner x"); near(at[1], pane.y + sy * pane.h, .02, "corner y");
    }
  }
  // A point on the fold is the same pixel in both halves, wherever the eye is.
  for (const t of [-.4, 0, .33]) {
    const p = [t * stand.width, stand.base, 0], a = place(wall, W, p), b = place(floor, F, p);
    near(a[0], b[0], .02, "fold x"); near(a[1], 451, .02, "fold on wall"); near(b[1], 451, .02, "fold on floor");
  }
  // Any point in space lands where the straight line from the eye meets the glass.
  const p = [.2, stand.base + stand.height * .7, .1], v = p.map((n, i) => n - s.eye[i]);
  const n = [0, -Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)];
  const dot = (a, b) => a.reduce((sum, q, i) => sum + q * b[i], 0);
  const hit = s.eye.map((e, i) => e + v[i] * dot(wall.pa.map((q, j) => q - s.eye[j]), n) / dot(v, n));
  const a = place(wall, W, p), b = place(wall, W, hit);
  near(a[0], b[0], .05, "sight line x"); near(a[1], b[1], .05, "sight line y");
  checks++;
}
// Window: the avatar's middle sits in the free space, beside an open panel and above the dock.
for (const right of [0, 424]) {
  const s = stage({ layout: "window", stand: stands[0], width: 1280, height: 800, fold: 400, angle: 105, region: { top: 60, bottom: 690, right }, eye: { x: 0, y: 0, z: 1 } });
  const at = place(s.panes[0], project(s.panes[0], s.eye, .1, 100).vp, [0, stands[0].base + stands[0].height / 2, s.spot[2]]);
  near(at[0], (1280 - right) / 2, 1, "window centre x"); near(at[1], 375, 2, "window centre y");
}
// Book: the same pixel on both pages all the way up the fold, sight lines through each page, and the avatar on its own page.
let books = 0;
for (const stand of stands) for (const angle of [45, 90, 105, 135, 180]) for (const x of [-.95, 0, .6]) for (const y of [-.8, .8]) for (const z of [.55, 1, 1.7]) for (const right of [0, -392]) {
  const s = stage({ layout: "book", stand, width: 951, height: 620, fold: 475.5, angle, region: { top: 16, bottom: 604, right }, eye: { x, y, z } }), D = s.distance;
  const [L, R] = s.panes, vps = s.panes.map(p => project(p, s.eye, D * .01, D * 6).vp);
  for (const t of [.05, .5, .95]) {
    const p = L.pb.map((v, i) => v + t * (i === 1 ? L.pc[1] - L.pa[1] : 0)), a = place(L, vps[0], p), b = place(R, vps[1], p);
    near(a[0], 475.5, .02, "fold on left"); near(b[0], 475.5, .02, "fold on right"); near(a[1], b[1], .02, "fold height");
  }
  for (const [pane, way] of [[L, 1], [R, -1]]) {
    const h = angle * Math.PI / 360, n = [way * Math.cos(h), 0, Math.sin(h)], dot = (a, b) => a.reduce((sum, q, i) => sum + q * b[i], 0);
    assert.ok(dot(s.eye.map((q, i) => q - L.pb[i]), n) >= .0999 * D, "the eye went behind a page");
  }
  assert.equal(s.home, right < 0 ? 1 : 0);
  const rest = stage({ layout: "book", stand, width: 951, height: 620, fold: 475.5, angle, region: { top: 16, bottom: 604, right }, eye: { x: 0, y: 0, z: 1 } }), page = rest.panes[rest.home];
  near(place(page, project(page, rest.eye, .1, 500).vp, [rest.spot[0], stand.base + stand.height / 2, rest.spot[2]])[0], right < 0 ? 713.25 : 237.75, .5, "page centre"); books++;
}
assert.equal(foldLine({ height: 902, screen: 902, offset: 0, full: true }), 451);
// Safari on the open iPhone Duo, with one tab and with a row of tabs. The real fold is 475.5 px from the bottom of the screen.
assert.equal(foldLine({ height: 867, screen: 951, offset: 84, full: false }), 391.5);
assert.equal(foldLine({ height: 819, screen: 951, offset: 132, full: false }), 343.5);
assert.equal(foldLine({ height: 760, screen: 902, offset: 59, full: false }), 392);
// 60 px between the eyes in a 640 px picture is 504 mm away, and a viewer to their right is on the left of the picture.
const eye = eyeFromIris({ x: .3, y: .5 }, { x: .3 + 60 / 640, y: .5 }, 640, 480);
near(eye.z, 504, .5, "distance"); assert.ok(eye.x > 0, "mirrored x"); near(eye.y, 0, 1e-9, "level");
assert.equal(eyeFromIris({ x: .5, y: .5 }, { x: .5, y: .5 }, 640, 480), null);
assert.deepEqual(cameraMove({ x: .1, y: .2, z: .3 }, "window", 105), { x: .1, y: .2, z: 1.3 });
assert.ok(viewerLook([3, 2, 5], [0, 0, 0], .5).every(v => v > 0 && v <= 1));
console.log(`duo maths: ${checks} laptop poses, ${books} book poses, window, fold line and eye distance passed`);
