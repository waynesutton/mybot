// node scripts/lip-motion-test.mjs. Exercise Copy face without opening a camera.
import assert from "node:assert/strict";
import { build } from "esbuild";

const bundle = await build({ entryPoints: ["src/mimic.ts"], bundle: true, format: "esm", write: false });
const { Mimic, ZERO_SAMPLE, alignFace, lipGap } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

// Known landmarks in eye-span units, projected onto the phone sensor using
// the same column-major pose convention as the face detector.
function frame({ yaw = 0, pitch = 0, roll = 0, shift = 0, jaw = 0, forward = 0, lift = 0,
  width = .7, gap = 0, tilt = 0, w = 720, h = 1280, scale = 160 } = {}) {
  const [sx, sy, sz] = [pitch, yaw, roll].map(Math.sin);
  const [cx, cy, cz] = [pitch, yaw, roll].map(Math.cos);
  const m = [cz * cy, sz * cy, -sy, 0, cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx, 0,
    cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx, 0, 0, 0, 0, 1];
  const points = [];
  function put(i, x, y = 0, z = 0) {
    const u = m[0] * x - m[4] * y - m[8] * z;
    const v = -m[1] * x + m[5] * y + m[9] * z;
    const depth = -m[2] * x + m[6] * y + m[10] * z;
    points[i] = { x: .48 + u * scale / w, y: .52 + v * scale / h, z: depth * scale / w };
  }
  put(33, -.7); put(133, -.3); put(362, .3); put(263, .7);
  put(2, 0, .65, -.14);
  const x = .023 + shift; // Calibrate a slight resting asymmetry.
  put(78, x - width / 2, .9, -.05); put(308, x + width / 2, .9, -.05);
  put(13, x, .9 - lift / 2, -.12); put(14, x, .9 - lift / 2 + gap, -.12);
  put(81, x-.13, .9, -.12); put(311, x+.13, .9, -.12);
  put(178, x-.13, .9+gap+tilt, -.12); put(402, x+.13, .9+gap-tilt, -.12);
  put(0, x, .8, -.12); put(17, x, 1.04 - lift, -.1 - forward);
  put(152, jaw, 1.5, -.03);
  const aligned = alignFace(points, w, h, m);
  for (const [actual, expected] of [[aligned[13].x, x], [aligned[17].y, 1.04 - lift], [aligned[17].z, -.1 - forward]]) {
    assert.ok(Math.abs(actual - expected) < 1e-6, "Incorrect camera pose or aspect correction");
  }
  return { ...ZERO_SAMPLE, aligned, yaw, pitch, roll, lip: lipGap(points, w, h) };
}

assert.equal(alignFace([], 720, 1280), undefined);
assert.equal(alignFace(Array(478).fill({ x: .5, y: .5 }), 720, 1280), undefined);
const corrupt = frame().aligned;
corrupt[14].x = NaN;
assert.equal(alignFace(corrupt, 720, 1280), undefined);
const kiss = { width: .54 };
const turn = { yaw: .39, pitch: -.21, roll: .35, w: 1280, h: 720, scale: 112 };
for (const fps of [15, 30, 60]) for (const direct of [false, true]) {
  const mimic = new Mimic();
  mimic.directFit = direct;
  let time = 0;
  function hold(pose, raw = {}, seconds = .8) {
    const s = pose === null ? ZERO_SAMPLE : frame(pose);
    let out;
    for (let i = 0; i < Math.ceil(fps * seconds); i++) {
      out = mimic.step(s, time += 1000 / fps, { mouthPucker: .27, ...raw });
      if (out.face) assert.ok(Object.values(out.face).every(n => n >= 0 && n <= 1));
    }
    return out.face;
  }

  mimic.startCalibration();
  hold({ ...kiss, shift: .08 }, { mouthPucker: .75 }, .15);
  const neutral = hold({}, {}, 1.8);
  assert.equal(mimic.neutral.mouthPucker, .27);
  assert.equal(neutral.mouthRight + neutral.mouthPucker + neutral.mouthPoutLower, 0);
  const turned = hold(turn, { mouthLeft: .35, jawRight: .25 });
  assert.equal(turned.mouthRight + turned.jawLeft + turned.mouthPoutLower, 0);
  const weak = hold(kiss, { mouthPucker: .24 });
  assert.ok(weak.mouthPucker > .8 && weak.jawOpen === 0);
  for (const sign of [-1, 1]) {
    const side = sign === 1 ? "Right" : "Left";
    assert.ok(hold({shift:.04 * sign, yaw:.09})["mouth" + side] > .29);
    assert.ok(hold({jaw:.045 * sign})["jaw" + side] > .48);
    const slide = hold({ ...kiss, shift: .076 * sign });
    assert.ok(slide.mouthPucker > .8 && slide["mouth" + side] > .75 && slide["jaw" + side] === 0);
    const chin = hold({ jaw: .09 * sign });
    assert.ok(chin["jaw" + side] > .7 && chin["mouth" + side] === 0);
  }
  const oo = hold({ ...kiss, gap: .1 });
  assert.ok(oo.mouthFunnel > .8 && oo.mouthPucker < .15 && oo.jawOpen > .18);
  assert.equal(hold({ forward: .004 }).mouthPoutLower, 0);
  assert.ok(hold({ forward: .022 }).mouthPoutLower > .45, "A small forward movement reads clearly from the front");
  assert.ok(hold({forward:.019}).mouthPoutLower > .33);
  const bite = hold({ forward: -.08, lift: .12 });
  assert.ok(bite.lowerLipBite > .7 && bite.mouthPoutLower < .05, "Thinner, tucked lower rim");
  hold({});
  assert.ok(hold({ forward: -.018, lift: .044 }).lowerLipBite > .85, "Receding rim without visible teeth");
  assert.equal(hold({ lift: .044 }).lowerLipBite, 0, "Rim lift alone");
  for (const tilt of [-.009,.009]) {
    const sideBite = { gap: .113, forward: -.045, tilt };
    assert.ok(hold(sideBite, { incisors: .5 }).lowerLipBite > .8, "Uneven gap");
    assert.equal(hold({ ...sideBite, tilt: 0 }, { incisors: .5 }).lowerLipBite, 0, "Level gap");
  }
  const sad = hold({ lift: .105 }, { mouthFrownLeft: .1, mouthFrownRight: .1 });
  assert.ok(sad.mouthFrownLeft > .5 && sad.mouthPoutLower > .4, "Sad protruding lip");
  const pout = hold({ forward: .062 });
  assert.ok(pout.mouthPoutLower > .85 && pout.mouthPucker === 0 && pout.jawOpen === 0);
  assert.ok(hold({ lift: .016 }).mouthPoutLower > .55);
  assert.ok(hold({ lift: .016 }, { mouthRollLower: .65 }).mouthPoutLower < .05);
  assert.ok(hold({ gap: .19 }, { mouthShrugLower: .4 }).mouthPoutLower < .05);
  const raw = hold(null, { mouthPucker: .65, mouthLeft: .28, jawRight: .25, mouthShrugLower: .35 });
  assert.ok(raw.mouthPucker > .75 && raw.mouthRight > .65 && raw.jawLeft > .65 && raw.mouthPoutLower > .75);
  const release = hold({});
  assert.equal(release.mouthPucker + release.mouthRight + release.jawLeft + release.mouthPoutLower, 0);
  // A fresh neutral can have different width and asymmetry.
  mimic.startCalibration();
  const changed = hold({ shift: -.07, width: .55 }, {}, 1.8);
  assert.equal(changed.mouthPucker + changed.mouthLeft + changed.mouthRight, 0);
}
function onset(smoothing) {
  const mimic = new Mimic();
  mimic.smoothing = smoothing;
  mimic.startCalibration();
  for (let i = 0; i <= 50; i++) {
    const out = mimic.step(frame(), i * 1000 / 30, {});
    if (i < 45) assert.ok(out.calibrating);
  }
  assert.ok(mimic.calibrated);
  return mimic.step(frame(kiss), 1700, {}).face.mouthPucker;
}
assert.ok(onset(10) > onset(90), "Smoothing softens the first frame without changing calibration time");
console.log("Copy face lip motion passed at 15, 30 and 60 fps in both tracking modes");
