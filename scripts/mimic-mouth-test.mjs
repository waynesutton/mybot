// node scripts/mimic-mouth-test.mjs. Replay the same projected mouth at
// several frame rates without requesting a camera or running MediaPipe.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";

const bundle = await build({ entryPoints: ["src/mimic.ts"], bundle: true, format: "esm", write: false });
const { Mimic, ZERO_SAMPLE, lipGap } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

// Rotate normalized 3D lip points and project onto the real camera axes.
// Feed the same landmark reader used by Copy face, including phone aspect.
function landmarks(gap, yaw, pitch, roll, slide, w, h) {
  const points = [];
  function landmark(x, y) {
    const u = x * Math.cos(yaw) + y * Math.sin(yaw) * Math.sin(pitch), v = y * Math.cos(pitch);
    return {
      x: .48 + 95 * (u * Math.cos(roll) - v * Math.sin(roll)) / w,
      y: .56 - 95 * (u * Math.sin(roll) + v * Math.cos(roll)) / h,
    };
  }
  points[78] = landmark(-.5, 0); points[308] = landmark(.5, 0);
  points[13] = landmark(0, gap / 2); points[14] = landmark(slide, -gap / 2);
  return points;
}
function projectedGap(gap, yaw, pitch, roll, slide = 0, w = 720, h = 1280) {
  return lipGap(landmarks(gap, yaw, pitch, roll, slide, w, h), w, h);
}

const angle = [.18, .6, -.3, .4, .06];
assert.ok(Math.abs(projectedGap(...angle) - projectedGap(...angle, 1280, 720)) < 1e-6,
  "Phone and landscape cameras should agree on the same projected frame");
assert.equal(lipGap([], 720, 1280), undefined);
assert.equal(lipGap(Array(478).fill({ x: .5, y: .5 }), 720, 1280), undefined);

const rest = { mouthSmileLeft: .08, mouthSmileRight: .06, mouthPucker: .12, mouthFunnel: .04, jawOpen: .03 };
const round = { mouthPucker: .65, mouthFunnel: .54 };
for (const fps of [15, 30, 60]) {
  const mimic = new Mimic();
  let time = 0;
  function sample(scores = {}, gap = .012, yaw = 0, pitch = 0, roll = 0, slide = 0) {
    const raw = { ...rest, ...scores };
    const lip = gap === null ? undefined : projectedGap(gap, yaw, pitch, roll, slide);
    const s = { ...ZERO_SAMPLE, yaw, pitch, roll, lip, jaw: raw.jawOpen, smile: (raw.mouthSmileLeft + raw.mouthSmileRight) / 2 };
    const out = mimic.step(s, time, raw);
    time += 1000 / fps;
    if (out.face) assert.ok(Object.values(out.face).every(v => v >= 0 && v <= 1));
    return out;
  }
  function hold(seconds, ...args) {
    let out;
    for (let i = 0; i < Math.ceil(fps * seconds); i++) out = sample(...args);
    return out;
  }

  mimic.startCalibration();
  // A discarded take must not contaminate the next neutral calibration.
  for (let i = 0; i < 1.8 * fps; i++) sample({ mouthPucker: .38 }, .02, .32 * Math.sin(i));
  assert.ok(mimic.calibrating);
  const neutral = hold(1.9);
  assert.equal(mimic.neutral.mouthPucker, rest.mouthPucker);
  assert.equal(neutral.face.mouthPucker, 0);
  assert.equal(neutral.face.mouthSmileLeft, 0);

  let drift = 0;
  for (let i = 0; i < 3 * fps; i++) {
    const yaw = .72 * Math.sin(i * 4 / fps);
    const bias = .21 * Math.abs(yaw);
    const out = sample({ mouthSmileLeft: .08 + bias, mouthPucker: .12 + bias, mouthFunnel: .04 + bias }, .012, yaw, -.2, .2);
    drift = Math.max(drift, out.face.mouthSmileRight, out.face.mouthPucker, out.face.mouthFunnel);
    assert.equal(out.dominant, null);
    assert.equal(out.track.jaw, 0);
  }
  assert.ok(drift < .04, "Head turns should not trigger lip motion: " + drift);
  const half = hold(.6, { mouthSmileLeft: .6 }, .012, .54).face;
  assert.ok(half.mouthSmileRight > .75 && half.mouthSmileLeft === 0, "Mirror a deliberate half smile");
  const closed = hold(.6, { ...round, jawOpen: .12 }).face;
  assert.ok(closed.mouthPucker > .84 && closed.mouthFunnel < .1, "Sealed lips should pucker");
  assert.equal(closed.jawOpen, 0, "A jaw score cannot pull apart a measured kiss");
  const open = hold(.2, round, .18).face;
  assert.ok(open.mouthFunnel > .84 && open.mouthPucker < .1, "Open lips should funnel within 200 ms");
  assert.ok(open.jawOpen > .24 && open.jawOpen < .29, "Tracked oo should match the rendered speech preview");
  for (let i = 0; i < fps * 2; i++) {
    const yaw = .74 * Math.sin(5 * i / fps);
    const face = sample({ ...round, jawOpen: .17 }, .18, yaw, -.38, .3, yaw * .1).face;
    assert.ok(Math.abs(face.jawOpen - open.jawOpen) < .01, "Turning should not pump the jaw");
  }
  const kiss = hold(.2, { ...round, jawOpen: .14 }, .012, -.7, -.3, .4, -.06).face;
  assert.equal(kiss.jawOpen, 0, "Close the jaw within 200 ms even as the lips slide sideways on a turn");
  assert.ok(kiss.mouthPucker > .8 && kiss.mouthFunnel < .1);
  const smile = { mouthSmileLeft: .56, mouthSmileRight: .56, jawOpen: .11 };
  const grin = hold(.6, smile, .18).face;
  assert.ok(grin.jawOpen > .11 && grin.jawOpen < .16, "A normal toothy smile keeps the jaw nearly closed");
  assert.equal(hold(.3, smile).face.jawOpen, 0, "A closed smile should not expose teeth");
  assert.ok(hold(.4, smile, .56).face.jawOpen > .9, "Still allow a broad laugh");
  const front = hold(.6, round, .1);
  const turned = hold(.6, round, .1, .74, -.38, .3);
  assert.ok(Math.abs(turned.face.mouthFunnel - front.face.mouthFunnel) < .04);
  assert.ok(Math.abs(turned.track.jaw - front.track.jaw) < .01);
  const plain = hold(.7, { jawOpen: .3 }, .18);
  assert.equal(plain.face.mouthFunnel + plain.face.mouthPucker, 0, "An open jaw alone is not a rounded vowel");
  assert.ok(plain.track.jaw > .9);
  mimic.reset();
  mimic.startCalibration();
  hold(2, {}, null);
  const fallback = hold(.5, { mouthPucker: .8 }, null);
  assert.ok(fallback.face.mouthPucker > .95, "Still support a blendshape-only source");
  assert.ok(hold(.5, { mouthFunnel: .8 }, null).face.mouthFunnel > .95);
  const firstSeal = hold(.5, { ...round, jawOpen: .15 }, 0).face;
  assert.ok(firstSeal.jawOpen === 0 && firstSeal.mouthPucker > .6, "Zero is a real closure before the first open frame");
  hold(.5, round, .18);
  const sealed = hold(1, round, 0).face;
  assert.ok(sealed.mouthPucker > .6 && sealed.mouthFunnel < .1, "Sealed lips remain sealed after a measured gap");
  assert.equal(mimic.step(ZERO_SAMPLE, time).face, null);
  mimic.reset();
  mimic.startCalibration();
  for (let i = 0; i < 2 * fps; i++) sample({ mouthPucker: .12 + .045 * Math.sin(1.7 * i) });
  const noisy = hold(.6, { mouthPucker: .19 });
  assert.equal(noisy.face.mouthPucker, 0, "Suppress the observed resting variation");
  console.log(fps + " fps", { drift, pucker: closed.mouthPucker, funnel: open.mouthFunnel,
    halfSmile: half.mouthSmileRight, kissJaw: kiss.jawOpen, roundJaw: open.jawOpen, grinJaw: grin.jawOpen });
}

// Optional: node scripts/mimic-mouth-test.mjs <Vite dev port>. Replay the
// detector callback, mood and WebGL paths together, with all capture stubbed.
// Add --detector to run MediaPipe against the WebGL canvas, with no webcam.
async function replay(points, rest, round, detect) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; i < 180 && !window.__personReal?.ready; i++) await wait(50);
  const scene = window.broski, live = window.broskiLive, hub = live.hub;
  const { ShoulderTracker } = await import("/src/shoulders.ts");
  ShoulderTracker.prototype.sample = () => null;
  scene.debugFreeze = scene.debugStill = scene.blinkHold = true;
  // Optional full detector round trip. Capture only our rendered portrait.
  const detected = {};
  if (detect) {
    const { defaultPerson, portraits } = await import("/src/person-params.ts");
    const model = await hub.loadLandmarker();
    const c = document.createElement("canvas");
    c.width = c.height = 640;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    scene.setPerson({ ...defaultPerson(), ...portraits.Nola });
    scene.setFeeling(null); scene.focus("face"); scene.setCamera(0, 0, 4.4);
    await wait(350);
    let time = performance.now();
    for (const [name, scores] of Object.entries({ neutral: {}, kissL: { mouthPucker: 1, mouthLeft: 1 },
      kissR: { mouthPucker: 1, mouthRight: 1 }, pout: { mouthPoutLower: 1 }, jawL: { jawLeft: 1 } })) {
      scene.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 });
      scene.setRawFace({ jawOpen: 0, ...scores }); scene.debugAdvance(2);
      await new Promise(resolve => { scene.onClipFrame = () => {
        scene.onClipFrame = null;
        const { width, height } = scene.canvas, side = Math.min(width, height);
        ctx.drawImage(scene.canvas, (width - side) / 2, (height - side) / 2, side, side, 0, 0, 640, 640);
        resolve();
      }; });
      for (let i = 0; i < 10; i++) detected[name] = model.detectForVideo(c, time += 1000 / 30);
      if (!detected[name].faceLandmarks?.[0]) throw Error("No landmarks for rendered " + name);
    }
    scene.setTracking(null); scene.setRawFace(null);
    model.close();
  }
  let emit;
  hub.acquire = async () => null;
  hub.loadLandmarker = async () => null;
  hub.subscribe = (_, callback) => { emit = callback; };
  live.setMimic(true);
  for (let i = 0; i < 20 && !emit; i++) await wait(20);
  const frames = {}, controls = {};
  const freeze = document.getElementById("camfreeze"), direct = document.getElementById("camdirect");
  const pressed = button => button.getAttribute("aria-pressed") === "true";
  const blend = document.getElementById("camblend");
  const wasDirect = pressed(direct);
  if (wasDirect) blend.click();
  let t = performance.now();
  async function send(label, frame, count = 30) {
    for (let i = 0; i < count; i++) emit(frame, t += 1000 / 30);
    scene.debugAdvance(.35);
    await new Promise(resolve => { scene.onClipFrame = () => { scene.onClipFrame = null; resolve(); }; });
    frames[label] = { fit: live.metrics().fit, weights: scene.faceWeights(), expr: [...window.__realExpr], side: [...window.__realSide] };
  }
  async function pose(label, scores, gap = .012, shift = 0, jaw = 0) {
    const lm = Object.assign(Array(478).fill({ x: .5, y: .5 }), points(gap, 0, 0, 0, 0, 640, 480));
    for (const [key, x] of [[33, .35], [133, .415], [362, .585], [263, .65]]) lm[key] = { x, y: .4 };
    lm[61] = { x: .40 + shift, y: .56 }; lm[291] = { x: .56 + shift, y: .56 };
    for (const k of [13, 14, 78, 308]) lm[k].x += shift;
    lm[152] = { x: .48 + jaw, y: .72 };
    const categories = Object.entries({ ...rest, ...scores }).map(([categoryName, score]) => ({ categoryName, score }));
    const matrix = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
    const frame = { facialTransformationMatrixes: [{ data: matrix }], faceBlendshapes: [{ categories }], faceLandmarks: [lm] };
    await send(label, frame, label === "rest" ? 65 : 30);
  }
  await pose("rest", {});
  await pose("sideways", { eyeLookOutLeft: .8, eyeLookInRight: .8 });
  await pose("up", { eyeLookUpLeft: .8, eyeLookUpRight: .8 });
  await pose("down", { eyeLookDownLeft: .8, eyeLookDownRight: .8 });
  await pose("sadPout", { mouthFrownLeft: .6, mouthFrownRight: .6, mouthShrugLower: .4 });
  await pose("bite", { mouthRollLower: .55 });
  await pose("air", { cheekPuff: .8 });
  await pose("sneer", { noseSneerLeft: .55 });
  await pose("open", {}, .27);
  await pose("tongue", { tongueOut: .94 }, .27);
  await pose("wink", { eyeBlinkLeft: .94 });
  await pose("blink", { eyeBlinkLeft: .92, eyeBlinkRight: .92 });
  await pose("brow", { browOuterUpLeft: .9 });
  await pose("raise", { browInnerUp: .9 });
  await pose("wide", { eyeWideLeft: .88, eyeWideRight: .88 });
  await pose("closed", { mouthSmileLeft: .56, mouthSmileRight: .56 });
  await pose("downLeft", { browDownLeft: .85 });
  await pose("downRight", { browDownRight: .85 });
  await pose("frown", { mouthFrownLeft: .8 });
  await pose("cheek", { cheekSquintLeft: .82 });
  await pose("smile", { mouthSmileLeft: .56, mouthSmileRight: .56 }, .18);
  await pose("oo", round, .18);
  await pose("kiss", { ...round, jawOpen: .14 });
  await pose("kissL", { ...round, mouthLeft: .38 }, .012, .016);
  freeze.click();
  controls.frozen = pressed(freeze) && live.metrics().frozen;
  await pose("frozen", { mouthShrugLower: .4 });
  freeze.click();
  controls.resumed = !pressed(freeze) && !live.metrics().frozen;
  await pose("kissR", { ...round, mouthRight: .38 }, .012, -.016);
  await pose("shrug", { mouthShrugLower: .4 });
  await pose("jawL", { jawLeft: .35 }, .012, 0, .019);
  direct.click();
  await pose("direct", { ...round, mouthLeft: .34 }, .012, .016);
  controls.direct = pressed(direct) && live.metrics().calibrated;
  controls.fit = live.metrics().fit;
  if (detect) {
    Object.defineProperties(document.getElementById("camvideo"), { videoWidth: { value: 640 }, videoHeight: { value: 640 } });
    document.getElementById("camrecal").click();
    for (const [name, frame] of Object.entries(detected)) await send("tracked-" + name, frame, name === "neutral" ? 65 : 35);
    controls.realFit = live.metrics().fit;
  }
  blend.click();
  if (detect) await send("released", detected.neutral);
  else await pose("released", {});
  controls.off = pressed(blend) && !pressed(direct) && !live.metrics().fit && live.metrics().calibrated && live.mimicState() === "on";
  if (wasDirect) direct.click();
  freeze.click();
  emit(null, t + 950);
  controls.lost = !live.metrics().frozen && !scene.isTracking() && scene.rawFace() === null;
  live.setMimic(false);
  return { frames, controls, error: scene.canvas.getContext("webgl2").getError() };
}

if (process.argv[2]) {
  const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 30000 }).trim();
  const tab = bear("open", "http://127.0.0.1:" + Number(process.argv[2]) + "/?style=person", "--id");
  try {
    const detect = process.argv.includes("--detector");
    const call = "(" + replay + ")(" + landmarks + "," + JSON.stringify(rest) + "," + JSON.stringify(round) + "," + detect + ")";
    // GPU startup and the optional detector download can outlast one BrowserBear command.
    bear("eval", tab, "void (" + call + ").then(value=>window.replayResult=value, e=>window.replayResult={failure:String(e)})");
    let result;
    for (let i = 0; i < 100 && !result; i++) {
      await new Promise(resolve => setTimeout(resolve, 750));
      result = JSON.parse(bear("eval", tab, "window.replayResult ?? null") || "null");
    }
    assert.ok(result && !result.failure, result?.failure ?? "No replay result");
    const { frames: f, controls, error } = result;
    assert.equal(error, 0);
    assert.ok(f.sideways.weights.eyeLookX < -.8 && f.up.weights.eyeLookY > .8 && f.down.weights.eyeLookY < -.8);
    assert.ok(f.sadPout.weights.mouthFrownLeft > .8 && f.sadPout.weights.mouthPoutLower > .8);
    assert.ok(f.bite.weights.lowerLipBite > .8 && f.bite.weights.mouthPoutLower < .05);
    assert.ok(f.air.weights.puffLeft > .8 && f.air.weights.puffRight > .8 && f.air.weights.eyeWideLeft < .01);
    assert.ok(f.sneer.weights.noseSneerRight > .8 && f.sneer.weights.noseSneerLeft < .01);
    assert.ok(!f.open.weights.tongueOut && f.tongue.weights.tongueOut > .8 && !f.released.weights.tongueOut);
    for (const [label, frame] of Object.entries(f)) {
      if (!["smile", "oo", "open", "tongue"].includes(label)) assert.ok(frame.expr[0] < .01, label + " opened a closed mouth");
    }
    assert.ok(f.wink.expr[2] > .95 && f.wink.expr[1] < .3 && Math.min(...f.blink.expr.slice(1, 3)) > .95);
    assert.ok(f.brow.weights.browOuterUpRight > .65 && f.brow.weights.browOuterUpLeft < .1);
    assert.ok(f.raise.expr[4] > .8 && f.wide.expr[6] > .8 && f.wide.expr[7] > .8);
    assert.ok(f.closed.expr[3] > .5 && f.closed.expr[10] < .01);
    assert.ok(f.downLeft.side[4] < .1 && f.downLeft.side[5] > .9);
    assert.ok(f.downRight.side[5] < .1 && f.downRight.side[4] > .9);
    assert.ok(f.frown.side[3] > .9 && f.frown.side[2] < .3 && f.frown.expr[9] > .6);
    assert.ok(f.cheek.side[7] > .9 && f.cheek.side[6] < .1 && f.cheek.expr[5] > .15);
    assert.ok(f.smile.expr[0] > .1 && f.smile.expr[0] < .2 && f.smile.expr[3] > .5);
    assert.ok(f.oo.expr[0] > .23 && f.oo.expr[0] < .35 && f.oo.weights.mouthFunnel > .8);
    assert.ok(f.kiss.weights.mouthPucker > .8);
    assert.ok(f.kissL.weights.mouthPucker > .75 && f.kissL.weights.mouthRight > .8);
    assert.ok(f.kissR.weights.mouthPucker > .75 && f.kissR.weights.mouthLeft > .8);
    assert.ok(f.shrug.weights.mouthPoutLower > .8 && f.shrug.weights.mouthPucker < .05);
    assert.ok(f.jawL.weights.jawRight > .8 && f.jawL.weights.mouthRight < .05);
    assert.ok(controls.frozen && controls.resumed && f.frozen.weights.mouthRight > .8 && f.frozen.weights.mouthPoutLower < .05);
    assert.ok(controls.direct && controls.off && controls.lost && f.direct.weights.mouthRight > .5);
    assert.ok(f.released.weights.mouthPucker < .05 && f.released.weights.mouthPoutLower < .05);
    assert.ok(controls.fit && Object.values(controls.fit.error).every(Number.isFinite));
    if (detect) {
      assert.ok(controls.realFit && Object.values(controls.realFit.error).every(Number.isFinite));
      const left = f["tracked-kissL"].weights, right = f["tracked-kissR"].weights;
      const pout = f["tracked-pout"].weights, jaw = f["tracked-jawL"].weights;
      assert.ok(Math.min(left.mouthPucker, right.mouthPucker, left.mouthRight, right.mouthLeft) > .4);
      assert.ok(pout.mouthPoutLower > .1 && pout.mouthPucker < .05 && pout.jawOpen < .05);
      assert.ok(jaw.jawRight > .1 && jaw.jawLeft < .05);
      for (const name of ["kissL","kissR","pout","jawL"]) console.log("Fit", name, f["tracked-"+name].fit);
      console.log("MediaPipe round trip", { kissLeft: left.mouthRight, kissRight: right.mouthLeft, pout: pout.mouthPoutLower, jawLeft: jaw.jawRight });
    }
    console.log(Object.keys(f).length + " simulated camera poses passed through Copy face and the People renderer");
  } finally { bear("close", tab); }
}
