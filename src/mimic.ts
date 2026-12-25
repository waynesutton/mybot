// 1.15.0 Camera mimic maths: neutral calibration, mouth opening, eye widening, glare vs smile, blended feelings.
// 1.25.13: One Euro filters (time-based) replace the per-frame EMA, and every useful blendshape is calibrated per user (neutral + learned peak)
// and retargeted straight onto the avatar's face weights (MimicOut.face).
// Pure code (no DOM, no MediaPipe) so the same maths runs in the page and in scripts/v21-sim.mjs against Riley's labelled take.

import { OneEuro } from "./oneeuro";
import type { Pt } from "./camhub";

export type MimicFeeling = "delighted" | "startled" | "angry" | "deflated";
export const MIMIC_FEELINGS: MimicFeeling[] = ["delighted", "startled", "angry", "deflated"];

/** One raw reading per video frame. Angles are radians in the camera's frame (not mirrored). Ratios are 0..1 (lip gap / mouth width, eyelid gap / eye width). */
export interface Sample {
  yaw: number; pitch: number; roll: number;
  jaw: number; lip: number; eye: number; eyeWide: number; squint: number;
  blinkL: number; blinkR: number; smile: number; browUp: number; browDown: number; frown: number;
}
// An absent measurement is distinct from a measured lip seal, including
// when the lips stayed completely closed throughout calibration.
export type CameraSample = Omit<Sample, "lip"> & { lip: number | undefined; aligned?: AlignedPoint[] };
export const ZERO_SAMPLE: Sample = { yaw: 0, pitch: 0, roll: 0, jaw: 0, lip: 0, eye: 0.3, eyeWide: 0, squint: 0, blinkL: 0, blinkR: 0, smile: 0, browUp: 0, browDown: 0, frown: 0 };

export interface Track { yaw: number; pitch: number; roll: number; blinkL: number; blinkR: number; jaw: number }
export interface MimicOut {
  track: Track;
  /** 0..1 strength of each feeling, already a weighted mix (sum <= 1). Empty when calibrating. */
  mix: Record<MimicFeeling, number>;
  dominant: MimicFeeling | null;
  calibrating: boolean;
  /** raw strengths before the mix is normalised, for tests */
  strength: Record<MimicFeeling, number>;
  mouth: number; wide: number;
  /** 1.25.13: calibrated 0..1 ARKit-style weights in the avatar's frame (mirrored: your left is her right). null while calibrating or without blendshapes. */
  face: Record<string, number> | null;
}

/** The MediaPipe blendshapes that drive the avatar directly (ARKit names, the same keys the engine's face weights use). */
export const RAW_KEYS = ["eyeBlinkLeft", "eyeBlinkRight", "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight", "browDownLeft", "browDownRight", "browInnerUp",
  "browOuterUpLeft", "browOuterUpRight", "cheekSquintLeft", "cheekSquintRight", "mouthSmileLeft", "mouthSmileRight", "mouthFrownLeft", "mouthFrownRight", "jawOpen",
  "mouthPucker", "noseSneerLeft", "noseSneerRight", "mouthPressLeft", "mouthPressRight", "mouthFunnel",
  "mouthLeft", "mouthRight", "jawLeft", "jawRight", "mouthShrugLower", "mouthRollLower"] as const;
// Calls send RAW_KEYS as a fixed-length array. Local signals stay out of that protocol.
export const CAMERA_KEYS = [...RAW_KEYS, "mouthRollUpper", "cheekPuff",
  "eyeLookInLeft", "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight",
  "eyeLookUpLeft", "eyeLookUpRight", "eyeLookDownLeft", "eyeLookDownRight", "tongueOut", "incisors"] as const;
/** The weight a typical face reaches at full strength, before the user's own peak is learned. */
const PEAK0: Record<string, number> = { eyeBlinkLeft: 0.75, eyeBlinkRight: 0.75, jawOpen: 0.5, mouthSmileLeft: 0.6, mouthSmileRight: 0.6, browInnerUp: 0.5, eyeWideLeft: 0.4, eyeWideRight: 0.4,
  mouthPucker: .42, mouthFunnel: .42, mouthLeft: .32, mouthRight: .32, jawLeft: .3, jawRight: .3, mouthShrugLower: .36, mouthRollLower: .42,
  cheekPuff: .45, noseSneerLeft: .32, noseSneerRight: .32, tongueOut: 1, incisors: .8 };
/** The most a relaxed face may count as neutral for each key (never learn a smile or an open mouth as normal). */
const NEUTRAL_MAX: Record<string, number> = { incisors: 1, jawOpen: 0.1, mouthPucker: .55, eyeBlinkLeft: 0.3, eyeBlinkRight: 0.3, eyeSquintLeft: 0.6, eyeSquintRight: 0.6, cheekSquintLeft: 0.4, cheekSquintRight: 0.4 };
const mirrorKey = (k: string): string => (k.endsWith("Left") ? k.slice(0, -4) + "Right" : k.endsWith("Right") ? k.slice(0, -5) + "Left" : k);
const DEAD = 0.04;

const cl01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const lipKey = (k: string): boolean => k.startsWith("mouth") || k === "jawLeft" || k === "jawRight";

export type AlignedPoint = { x: number; y: number; z: number };

// Undo head rotation, then use the eye centres to remove residual roll,
// translation and scale. Coordinates stay unmirrored until retargeting:
// +x is camera right, +y down, +z away, in units of eye-centre distance.
export function alignFace(points: Pt[], w: number, h: number, m?: ArrayLike<number>): AlignedPoint[] | undefined {
  const a = points[33], b = points[133], c = points[362], d = points[263];
  if (!a || !b || !c || !d || !(w > 0 && h > 0)) return undefined;
  const ox = (a.x + b.x + c.x + d.x) / 4;
  const oy = (a.y + b.y + c.y + d.y) / 4;
  const oz = ((a.z ?? 0) + (b.z ?? 0) + (c.z ?? 0) + (d.z ?? 0)) / 4;
  // MediaPipe's column-major rotation uses y-up and z toward the camera.
  // Its landmark depth is normalized by video width, including in portrait.
  const p: AlignedPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (!pt) continue;
    const x = (pt.x - ox) * w, y = (pt.y - oy) * h, z = ((pt.z ?? oz) - oz) * w;
    if (!Number.isFinite(x + y + z)) return undefined;
    p[i] = m ? {
      x: m[0] * x - m[1] * y - m[2] * z,
      y: -m[4] * x + m[5] * y + m[6] * z,
      z: -m[8] * x + m[9] * y + m[10] * z,
    } : { x, y, z };
  }
  const dx = p[362].x + p[263].x, dy = p[362].y + p[263].y;
  const span2 = dx * dx + dy * dy;
  if (!Number.isFinite(span2) || span2 < 4) return undefined;
  const u = dx / span2, v = dy / span2, scale = 1 / Math.sqrt(span2);
  for (const point of p) {
    if (!point) continue;
    const {x, y} = point;
    point.x = u * x + v * y;
    point.y = u * y - v * x;
    point.z *= scale;
  }
  return p;
}

// Project the inner lip gap perpendicular to the mouth. A turned or
// protruding lip can slide sideways in the image without actually opening.
export function lipGap(points: { x: number; y: number }[], w: number, h: number): number | undefined {
  const a = points[78], b = points[308], upper = points[13], lower = points[14];
  if (!a || !b || !upper || !lower) return undefined;
  const x = (b.x - a.x) * w, y = (b.y - a.y) * h;
  const width2 = x * x + y * y;
  if (width2 < 1) return undefined;
  const gap = Math.abs(x * (lower.y - upper.y) * h - y * (lower.x - upper.x) * w) / width2;
  return Number.isFinite(gap) ? gap : undefined;
}

function portraitJaw(face: Record<string, number>, gap: number): number {
  // The direct mesh has a much larger jaw range than the graphic mouth.
  // A gap near 18% of the width maps to the rig's .27 rounded vowel.
  // A smile exposes the incisors mainly by lifting the upper lip.
  // Release that correction for a full laugh.
  const opening = Math.max(0, gap - .0225);
  const smile = cl01((face.mouthSmileLeft + face.mouthSmileRight) / 1.4);
  return cl01(opening * 1.84 * (1 - .5 * smile * cl01((.36 - opening) / .2)));
}

function roundLips(face: Record<string, number>, m: Sample, c: Sample, measured: boolean): void {
  const pucker = face.mouthPucker, funnel = face.mouthFunnel;
  const round = Math.max(pucker, funnel);
  if (!round) return; // An open jaw alone never makes a round vowel.
  // Narrowed lips and an open O often trigger both scores. Preserve the
  // stronger rounding signal, dividing it by the measured opening.
  const gap = measured ? m.lip - c.lip : .76 * (m.jaw - c.jaw);
  const prior = funnel / (pucker + funnel);
  const t = cl01((gap - .022) / .138);
  const open = t * t * (3 - 2 * t);
  // With no landmark gap, keep the model's distinction unless the jaw opens.
  const share = measured ? .9 * open + .1 * prior : Math.max(open, prior);
  face.mouthPucker = round * (1 - share);
  face.mouthFunnel = round * share;
  // Reject weak, conflicting corner lifts without losing a real half-smile.
  for (const key of ["mouthSmileLeft", "mouthSmileRight"]) {
    face[key] *= 1 - round * cl01((.42 - face[key]) / .28);
  }
}

// The base of the nose is close to the lips in both depth and height.
// Referencing it removes the apparent slip left over after a head turn.
type LipMotion = { width: number; centre: number; chin: number; depth: number; height: number; pad: number; rim: number; tilt: number; corners: number };
function lipMotion(p: AlignedPoint[] | undefined): LipMotion | undefined {
  if (!p || !p[78] || !p[308] || !p[13] || !p[14]) return;
  const width = p[308].x - p[78].x;
  if (!(width > .19 && width < 1.5)) return;
  const origin = p[2]?.x ?? 0;
  const centre = .4 * (p[13].x + p[14].x) + .1 * (p[78].x + p[308].x) - origin;
  const chin = p[152] ? p[152].x - origin : 0;
  const upper = p[0], lower = p[17];
  const depth = upper && lower ? upper.z - lower.z : 0;
  const height = upper && lower ? lower.y - upper.y : 0;
  const pad = upper ? p[14].y - upper.y : 0;
  const rim = lower ? lower.y - .5 * (p[78].y + p[308].y) : 0;
  const corners = .5 * (p[78].y + p[308].y - p[13].y - p[14].y);
  // Compare the two inner openings, independent of the head's roll.
  const tilt = p[81] && p[178] && p[311] && p[402]
    ? (p[178].y - p[81].y - p[402].y + p[311].y) / width : 0;
  const motion = { width, centre, chin, depth, height, pad, rim, tilt, corners };
  if (Object.values(motion).every(Number.isFinite)) return motion;
}

const motionKeys = ["width", "centre", "chin", "depth", "height", "pad", "rim", "tilt", "corners"] as const;
const signed = (x: number, dead: number, range: number): number => Math.sign(x) * cl01((Math.abs(x) - dead) / range);

function moveLips(face: Record<string, number>, tracked: LipMotion | undefined, rest: LipMotion | undefined, yaw: number, pitch: number, direct: boolean): void {
  let shift = face.mouthRight - face.mouthLeft;
  let jaw = face.jawRight - face.jawLeft;
  let pout = face.mouthShrugLower;
  if (tracked && rest) {
    const w = rest.width;
    const turn = Math.hypot(yaw, pitch);
    const weight = 1 - cl01(Math.max((yaw - .43) / .42, (pitch - .35) / .42));
    const dx = (tracked.centre - rest.centre) / w;
    const chin = (tracked.chin - rest.chin) / w;
    const close = 1 - tracked.width / w;
    // Reject abrupt tracking collapses. A narrowed mouth is often a better
    // indicator of a kiss than the model score, even for a modest pucker.
    if (Math.abs(dx) < .35 && Math.abs(chin) < .4 && Math.abs(close) < .65) {
      const wide = Math.max(face.mouthSmileLeft, face.mouthSmileRight);
      // A downturned mouth often scores weakly when the lower lip is
      // lifted. Only reinforce a detected frown if the corners also drop.
      const fall = cl01(((tracked.corners - rest.corners) / w - .024 - .12 * turn) / .058);
      const hint = Math.min(face.mouthFrownLeft, face.mouthFrownRight);
      const droop = weight * fall * cl01(hint / .09) * (1 - wide) * (1 - cl01(face.jawOpen * 5));
      face.mouthFrownLeft = Math.max(face.mouthFrownLeft, droop);
      face.mouthFrownRight = Math.max(face.mouthFrownRight, droop);
      const frown = Math.max(face.mouthFrownLeft, face.mouthFrownRight);
      const side = signed(dx, .016 + .18 * yaw + .06 * pitch, .074);
      const narrow = cl01((close - .046 - .22 * turn) / .18) * (1 - wide);
      const centred = cl01((close + .02) / .095);
      const turnBias = cl01((yaw - .06) / .2);
      // A turned face, or moving a straight mouth sideways, can look like
      // a pucker to the classifier. Check for narrowing before adding it.
      const conflict = Math.max(wide, cl01(frown * 3), cl01(Math.abs(side) * 1.6), Math.abs(shift), turnBias);
      const rawRound = face.mouthPucker * (1 - weight * (1 - centred) * conflict);
      face.mouthPucker = Math.max(rawRound, weight * narrow);

      // The camera frame is still unmirrored. A positive x motion drives
      // the avatar's right side, just like a mirrored mouthLeft score.
      // Lip motion pulls the estimated chin slightly in the same direction.
      const coupled = dx * chin > 0 ? .4 * Math.abs(dx) * cl01((Math.abs(dx) - .025) / .04) : 0;
      const slide = signed(chin, .022 + coupled + .36 * yaw + .10 * pitch, .078);
      // Head turns also cause phantom lateral blendshapes. Require
      // agreement with the aligned geometry when looking away.
      const merge = (raw: number, measured: number): number => {
        const prior = raw * (1 - turnBias * (1 - Math.abs(measured)));
        if (!measured) return prior;
        const strength = direct ? .77 : .53;
        const target = Math.abs(measured) > Math.abs(prior) ? measured : prior;
        return weight * ((1 - strength) * target + strength * measured) + (1 - weight) * prior;
      };
      shift = merge(shift, side);
      jaw = merge(jaw, slide);

      // A pout lifts the lower rim towards both the corners and upper lip.
      // Checking both references rejects a smile or bob of the whole head.
      if (rest.height > 0 && tracked.height > 0) {
        const rise = Math.min(rest.height - tracked.height, 2 * (rest.pad - tracked.pad)) / w;
        const rim = (rest.rim - tracked.rim) / w;
        const lift = Math.min(rim, .7 * rise + .3 * rim);
        const forward = (tracked.depth - rest.depth) / w;
        const lifted = cl01((lift - .006 - .1 * turn) / .016) * cl01((forward + .018) / .012);
        const pushed = cl01((forward - .015 - .085 * turn) / .055);
        // A thinning lower rim that recedes can confirm a weak roll.
        const thinner = ((rest.height - rest.pad) - (tracked.height - tracked.pad)) / w;
        const inset = cl01((-forward - .025 - .14 * turn) / .058);
        const tuck = weight * inset * cl01((thinner - .022) / .055) * (1 - face.mouthPucker);
        face.mouthRollLower = Math.max(face.mouthRollLower, tuck);
        const relaxed = 1 - Math.max(wide, .28 * frown, .45 * face.browDownLeft, .45 * face.browDownRight, cl01(Math.abs(shift) * 1.6), cl01(face.mouthPucker * 2));
        // A front camera sees only a small change in the lower rim even
        // at full extension. Increase mid-range travel after the noise
        // floor, before attenuating for head turns or competing gestures.
        const intent = (v: number) => v + (1-v) * .85 * cl01((v-.04)/.44);
        pout = Math.max(pout, weight * Math.max(intent(pushed), intent(lifted) * relaxed));
      }
    }
  }
  face.mouthLeft = Math.max(0, -shift);
  face.mouthRight = Math.max(0, shift);
  face.jawLeft = Math.max(0, -jaw);
  face.jawRight = Math.max(0, jaw);
  // Rolling the lower lip inward or opening the jaw is not a protrusion.
  face.mouthPoutLower = pout * (1 - face.mouthRollLower) * (1 - cl01((face.jawOpen - .08) / .29));
}
// A tip can move without a sneer. Measure it relative to the bridge,
// and compare cheek width with the upper face to reject scale changes.
function midface(p?: AlignedPoint[]) {
  if (!p?.[1] || !p[168] || !p[98] || !p[327] || !p[132] || !p[361] || !p[234] || !p[454]) return;
  const span = p[454].x - p[234].x;
  if (!(span > 1 && span < 3.5)) return;
  const values = {
    tipX: p[1].x - p[168].x, tipY: p[1].y - p[168].y,
    pads: p[425] && p[205] ? p[425].x - p[205].x : 0,
    flare: p[327].x - p[98].x, cheeks: (p[361].x - p[132].x) / span,
  };
  if (Object.values(values).every(Number.isFinite)) return values;
}
type Midface = NonNullable<ReturnType<typeof midface>>;
const midKeys = ["tipX", "tipY", "flare", "cheeks", "pads"] as const;

function copyDetails(face: Record<string, number>, delta: Midface | undefined, turn: number): void {
  const front = 1 - cl01((turn - .12) / .32);
  if (delta && front && Math.max(Math.abs(delta.tipX), Math.abs(delta.tipY), Math.abs(delta.flare)) < .16) {
    // Split signed directions to keep every camera weight in [0, 1].
    const x = front * signed(delta.tipX, .008 + .08 * turn, .035);
    // A wide jaw pulls the estimated tip up even on a rigid reference.
    const y = front * signed(delta.tipY, .009 + .06 * turn, .03) * (1 - .94 * cl01(face.jawOpen * 2));
    face.noseLeft = Math.max(0, x); face.noseRight = Math.max(0, -x);
    face.noseUp = Math.max(0, -y); face.noseDown = Math.max(0, y);
    face.noseFlare = front * cl01((delta.flare - .013 - .08 * turn) / .047);
  }
  const smile = Math.max(face.mouthSmileLeft, face.mouthSmileRight);
  const closed = 1 - cl01((face.jawOpen - .025) / .12);
  // In a rendered puff the model reported almost no cheekPuff. Even
  // a small increase in outline width counted when both cheek pads spread.
  const pads = delta ? cl01((delta.pads - .01 - .1 * turn) / .024) : 0;
  const expanded = delta && delta.cheeks < .14 ? front * Math.max(
    cl01((delta.cheeks - .024 - .1 * turn) / .048),
    pads * cl01((delta.cheeks - .008 - .05 * turn) / .012)) : 0;
  face.cheekPuff = Math.max(face.cheekPuff, expanded) * closed * (1 - smile) * (1 - face.mouthPucker);
  // A lower-only roll is a visual proxy for a bite. A pressed pair of
  // lips, an open vowel or a puff must not also tuck the lower lip.
  const roll = cl01((face.mouthRollLower - face.mouthRollUpper - .21) / .63);
  face.lowerLipBite = roll * closed * (1 - Math.max(face.cheekPuff, face.mouthPucker, smile));
}

const KEYS = Object.keys(ZERO_SAMPLE) as (keyof Sample)[];
// 1.25.13 One Euro settings per reading: [minCutoff Hz, beta]. Head angles are radians, ratios are small numbers (higher beta), blinks are fast.
const FILT: Record<keyof Sample, [number, number]> = { yaw: [1.2, 0.9], pitch: [1.2, 0.9], roll: [1.2, 0.9], jaw: [2.2, 2.5], lip: [2.2, 25], eye: [1.6, 25], eyeWide: [1.4, 1.5],
  squint: [1.2, 1.5], blinkL: [4, 4], blinkR: [4, 4], smile: [1.2, 1.5], browUp: [1.2, 1.5], browDown: [1.2, 1.5], frown: [1.2, 1.5] };
const FACE_FILT = (k: string): [number, number] => (k.startsWith("eyeBlink") ? [4, 4] : k === "jawOpen" ? [2.2, 2.5] : [1.4, 1.8]);

export const CAL_SECONDS = 1.5;
const CAL_TRIES = 3;

export class Mimic {
  directFit = false;
  smoothing = 43;
  sm: Sample = { ...ZERO_SAMPLE };
  cal: Sample = { ...ZERO_SAMPLE };
  calibrating = false; calProgress = 0; calibrated = false;
  private buf: Sample[] = []; private calTime = 0; private calTries = 0; private seeded = false;
  private last = -1; private smileGuard = 0;
  private cur: MimicFeeling | null = null; private cand: MimicFeeling | null = null; private since = 0;
  private filt = Object.fromEntries(KEYS.map((k) => [k, new OneEuro(FILT[k][0], FILT[k][1])])) as Record<keyof Sample, OneEuro>;
  private faceFilt = new Map<string, OneEuro>();
  /** Per-user neutral and learned peak for each camera blendshape (test hooks). */
  neutral: Record<string, number> = {}; peak: Record<string, number> = {};
  private rawBuf: Record<string, number>[] = [];
  private lipNoise: Record<string, number> = {};
  private lipRest?: LipMotion;
  private lipBuf: LipMotion[] = [];
  private midRest?: Midface;
  private midBuf: Midface[] = [];
  private tongueTime = 0;
  private tongueStrength = 0;
  private biteTime = 0;
  private biteStrength = 0;

  private resetWindow(): void {
    this.buf = []; this.rawBuf = []; this.lipBuf = []; this.lipRest = undefined;
    this.midBuf = []; this.midRest = undefined; this.tongueTime = this.tongueStrength = this.biteTime = this.biteStrength = 0;
    for (const k of midKeys) this.faceFilt.delete(k);
    for (const k of motionKeys) this.faceFilt.delete(k);
    this.calTime = 0; this.calProgress = 0;
  }
  /** Begin sampling the relaxed face. The caller shows "Hold still, calibrating". */
  startCalibration(): void { this.resetWindow(); this.calibrating = true; this.calibrated = false; this.calTries = 0; }
  /** Forget everything when the camera stops or the face is lost for a long time. */
  reset(): void { this.seeded = false; this.last = -1; this.smileGuard = 0; this.cur = null; this.cand = null; this.calibrating = false; this.calibrated = false; this.cal = { ...ZERO_SAMPLE };
    for (const f of Object.values(this.filt)) f.reset(); this.faceFilt.clear(); this.neutral = {}; this.peak = {}; this.lipNoise = {}; this.resetWindow(); }

  private finishCalibration(): void {
    const c = {} as Sample;
    for (const k of KEYS) c[k] = median(this.buf.map((b) => b[k]));
    // A baseline must look like a relaxed face: never learn a smile, an open mouth or a frown as "normal".
    c.smile = Math.min(c.smile, 0.3); c.browDown = Math.min(c.browDown, 0.35); c.browUp = Math.min(c.browUp, 0.3); c.frown = Math.min(c.frown, 0.2);
    c.jaw = Math.min(c.jaw, 0.1); c.lip = Math.min(c.lip, 0.045); c.eyeWide = Math.min(c.eyeWide, 0.3); c.squint = Math.min(c.squint, 0.6);
    c.blinkL = Math.min(c.blinkL, 0.3); c.blinkR = Math.min(c.blinkR, 0.3);
    this.cal = c; this.calibrating = false; this.calibrated = true; this.calProgress = 1; this.buf = [];
    // 1.25.13: neutral for every direct blendshape, and a fresh peak (learned upward from a typical face's range as the user makes faces)
    for (const k of CAMERA_KEYS) {
      const vals = this.rawBuf.map((b) => b[k] ?? 0);
      const n = vals.length ? Math.min(median(vals), NEUTRAL_MAX[k] ?? 0.35) : 0;
      // A few noisy calibration frames should not teach a permanent grimace.
      if (lipKey(k)) this.lipNoise[k] = vals.length ? Math.min(.065, 2 * median(vals.map(v => Math.abs(v - n)))) : 0;
      this.neutral[k] = n; this.peak[k] = Math.max(n + 0.2, Math.min(0.95, n + (PEAK0[k] ?? 0.5)));
    }
    if (this.lipBuf.length >= 8) {
      const rest = { ...this.lipBuf[0] };
      for (const k of motionKeys) rest[k] = median(this.lipBuf.map(m => m[k]));
      this.lipRest = rest;
    }
    if (this.midBuf.length >= 8) {
      const rest = { ...this.midBuf[0] };
      for (const k of midKeys) rest[k] = median(this.midBuf.map(m => m[k]));
      this.midRest = rest;
    }
    this.midBuf = []; this.lipBuf = []; this.rawBuf = [];
  }

  /** Map one filtered blendshape to 0..1 for this user: above their neutral, scaled by the strongest they have shown (learned peak). */
  private scaled(k: string, v: number, pose: number): number {
    const n = this.neutral[k] ?? 0; let pk = this.peak[k] ?? n + (PEAK0[k] ?? 0.5);
    if (v > pk) { pk = Math.min(1, v); this.peak[k] = pk; }
    const dead = lipKey(k) ? DEAD + (this.lipNoise[k] ?? 0) + pose : DEAD;
    return cl01((v - n - dead) / Math.max(0.15, pk - n - dead));
  }
  step(input: CameraSample, now: number, raw?: Record<string, number> | null): MimicOut {
    // Undo foreshortening before smoothing. The perpendicular projection
    // already removed roll and the sideways component of pitch.
    const lip = (input.lip ?? 0) * Math.max(.55, Math.cos(input.yaw)) / Math.max(.7, Math.cos(input.pitch));
    const {aligned, ...readings} = input;
    const s = { ...readings, lip };
    const motion = lipMotion(aligned);
    const mid = midface(aligned);
    const dt = this.last < 0 ? 0 : Math.min(0.1, (now - this.last) / 1000); this.last = now;
    // Change only the filter response, preserving real calibration time.
    const filterDt = dt * 2 ** ((43 - this.smoothing) / 25);
    // 1.25.13: One Euro per reading (time-based, so 15 fps and 60 fps feel the same). The first frame seeds the filters.
    if (!this.seeded) { this.sm = { ...s }; this.seeded = true; for (const k of KEYS) this.filt[k].step(s[k], 0); } else for (const k of KEYS) this.sm[k] = this.filt[k].step(s[k], filterDt);
    let fRaw: Record<string, number> | null = null;
    if (raw) {
      fRaw = {};
      for (const k of CAMERA_KEYS) { let f = this.faceFilt.get(k); if (!f) { const [mc, b] = FACE_FILT(k); f = new OneEuro(mc, b); this.faceFilt.set(k, f); } fRaw[k] = f.step(raw[k] ?? 0, filterDt); }
    }
    if (this.calibrating) {
      if (Math.max(s.blinkL, s.blinkR) < 0.4) {
        this.buf.push(s); if (raw) this.rawBuf.push({ ...raw }); if (motion) this.lipBuf.push(motion);
        if (mid) this.midBuf.push(mid);
        this.calTime += dt;
      }
      this.calProgress = cl01(this.calTime / CAL_SECONDS);
      if (this.calTime >= CAL_SECONDS && this.buf.length >= 8) {
        const spread = (k: keyof Sample): number => { const v = this.buf.map((b) => b[k]).sort((x, y) => x - y); return v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)]; };
        const still = spread("yaw") < 0.17 && spread("pitch") < 0.17 && spread("jaw") < 0.25;
        if (still || ++this.calTries >= CAL_TRIES) this.finishCalibration();
        else this.resetWindow();
      }
    }
    const c = this.cal, m = this.sm;
    const blink = (v: number, base: number): number => cl01((v - Math.min(base, 0.3) - 0.25) / 0.4);
    // At oblique angles one corner can disappear. Raise the floor for
    // small mouth scores while keeping full-scale expressions reachable.
    const turn = Math.hypot(m.yaw - c.yaw, m.pitch - c.pitch, .4 * (m.roll - c.roll));
    const pose = .14 * cl01((turn - .07) / .55);
    const smileDelta = m.smile - c.smile;
    const smileRel = Math.max(0, smileDelta - pose * cl01((.55 - smileDelta) / .32));
    // 1) mouth: lip gap (inner-lip landmarks) or jawOpen, whichever says "open" more. A toothy smile shows a lip gap but is not an open mouth.
    const jawM = cl01((m.jaw - c.jaw - 0.02) / 0.2), lipM = cl01((m.lip - c.lip - 0.0225) / 0.16);
    const mouth = Math.max(jawM, lipM * (1 - 0.7 * cl01(smileRel * 1.2)));
    // 3) wide eyes: eyelid gap vs neutral, eyeWide blendshapes, or raised brows.
    const wide = Math.max(cl01((m.eye - c.eye - 0.034) / 0.056), cl01((m.eyeWide - c.eyeWide - 0.12) / 0.3), cl01((m.browUp - c.browUp - 0.25) / 0.4));
    this.smileGuard = Math.max(smileRel, this.smileGuard - dt / 0.8);
    const guard = 1 - cl01((this.smileGuard - 0.12) / 0.2);
    const bdRel = m.browDown - c.browDown, sqRel = m.squint - c.squint, chin = (m.pitch - c.pitch) * 57.2958;
    const strength: Record<MimicFeeling, number> = {
      delighted: cl01((smileRel - 0.2) / 0.4),
      startled: wide * (0.5 + 0.5 * mouth) * (1 - cl01(smileRel * 1.2)) * (1 - 0.9 * cl01(sqRel / 0.1)),   // squinting (a glare) is not surprise
      // 4) a glare needs the brows down AND no smile (or a smile that just faded). Squint and a lowered chin make it stronger.
      angry: cl01((bdRel - 0.1) / 0.22) * guard * (0.75 + 0.15 * cl01((sqRel + 0.02) / 0.08) + 0.1 * cl01(chin / 20)),
      deflated: cl01((m.frown - c.frown - 0.12) / 0.3) * (1 - cl01(smileRel * 2)),
    };
    // 5) blend: every feeling contributes by its strength; if they add up to more than 1 they share the face in proportion.
    const mix = { delighted: 0, startled: 0, angry: 0, deflated: 0 } as Record<MimicFeeling, number>;
    let sum = 0;
    for (const f of MIMIC_FEELINGS) { mix[f] = this.calibrating ? 0 : cl01((strength[f] - 0.1) / 0.9); sum += mix[f]; }
    if (sum > 1) for (const f of MIMIC_FEELINGS) mix[f] /= sum;
    // dominant feeling for the caption: enters above 0.45, stays above 0.2, switches only if another is clearly stronger and holds 250 ms
    if (this.cur && strength[this.cur] < 0.2) { this.cur = null; this.cand = null; }   // leaving a feeling is immediate; entering one waits 250 ms
    let best: MimicFeeling | null = null, bv = 0;
    for (const f of MIMIC_FEELINGS) if (strength[f] > bv) { bv = strength[f]; best = f; }
    let want: MimicFeeling | null = this.cur && strength[this.cur] >= 0.2 && !(best && best !== this.cur && strength[best] > strength[this.cur] + 0.15) ? this.cur : bv >= 0.45 ? best : null;
    if (this.calibrating) want = null;
    if (want !== this.cand) { this.cand = want; this.since = now; }
    else if (want !== this.cur && now - this.since > 250) this.cur = want;
    const track: Track = this.calibrating
      ? { yaw: 0, pitch: 0, roll: 0, blinkL: blink(m.blinkR, c.blinkR), blinkR: blink(m.blinkL, c.blinkL), jaw: 0 }
      // Broski is a mirror: yaw and roll flip, and your left eye is the one on the right of a mirror.
      : { yaw: -(m.yaw - c.yaw), pitch: -(m.pitch - c.pitch), roll: -(m.roll - c.roll), blinkL: blink(m.blinkR, c.blinkR), blinkR: blink(m.blinkL, c.blinkL), jaw: mouth };
    let face: Record<string, number> | null = null;
    if (fRaw && !this.calibrating) {
      face = {};
      for (const k of CAMERA_KEYS) {
        if (k.startsWith("eyeLook") && raw?.[k] === undefined) continue;
        face[mirrorKey(k)] = this.scaled(k, fRaw[k], pose);
      }
      face.jawOpen = input.lip === undefined ? Math.max(face.jawOpen, mouth) : portraitJaw(face, m.lip - c.lip);
      if (motion) {
        for (const k of motionKeys) {
          let f = this.faceFilt.get(k);
          if (!f) { f = new OneEuro(2.2, 12); this.faceFilt.set(k, f); }
          motion[k] = f.step(motion[k], filterDt);
        }
      }
      moveLips(face, motion, this.lipRest, Math.abs(m.yaw - c.yaw), Math.abs(m.pitch - c.pitch), this.directFit);
      roundLips(face, m, c, input.lip !== undefined);
      const delta = mid && this.midRest ? { ...mid } : undefined;
      if (delta && this.midRest) for (const k of midKeys) {
        let f = this.faceFilt.get(k);
        if (!f) { f = new OneEuro(1.7, 10); this.faceFilt.set(k, f); }
        delta[k] = f.step(delta[k] - this.midRest[k], filterDt);
      }
      copyDetails(face, delta, turn);
      // A visible incisor often scores near zero for mouthRollLower.
      // Use a held, narrow opening or a lower-only roll, never teeth alone.
      const roll = fRaw.mouthRollLower - (this.neutral.mouthRollLower ?? 0);
      const lowerOnly = roll - Math.max(0, fRaw.mouthRollUpper - (this.neutral.mouthRollUpper ?? 0));
      const gap = m.lip - c.lip;
      // Check the rim itself against this person's relaxed lip. When the
      // teeth disappear the lower pad can still get thinner and move back.
      const rest = this.lipRest;
      let tucked = false, uneven = false;
      if (motion && rest && rest.height > rest.pad && motion.height > motion.pad) {
        const thin = (rest.height - rest.pad - motion.height + motion.pad) / rest.width;
        const back = (rest.depth - motion.depth) / rest.width;
        const raised = (rest.rim - motion.rim) / rest.width;
        uneven = Math.abs(motion.tilt - rest.tilt) > .014 + .06 * turn && back > .028;
        tucked = thin > .023 + .06 * turn && back > .014 + .10 * turn &&
          (raised > .013 || lowerOnly > .024) && Math.abs(motion.width / rest.width - 1) < .16;
      }
      // With a sealed lip the model often reports a small roll and
      // a small lift together, both below the normal expression threshold.
      const lift = fRaw.mouthShrugLower - (this.neutral.mouthShrugLower ?? 0);
      const sealed = lowerOnly > .017 && lift > .052 && gap < .04 && turn < .18 &&
        face.mouthPucker < .2 && Math.max(face.mouthSmileLeft, face.mouthSmileRight) < .32 &&
        Math.max(face.mouthFrownLeft, face.mouthFrownRight) < .25;
      const edge = face.incisors > .18 && (raw?.incisors ?? 0) >= .25 &&
        (gap > .008 || lowerOnly > .016 || tucked);
      const curled = lowerOnly > .043 && (face.mouthShrugLower > .16 || lowerOnly > .10);
      const quiet = turn < .36 && gap < .18 && m.jaw - c.jaw < .16 &&
        Math.max(face.mouthSmileLeft, face.mouthSmileRight) < .68 &&
        face.mouthPucker < .46 && face.mouthFunnel < .35 && face.cheekPuff < .25 && face.tongueOut < .18;
      const candidate = quiet && ((edge && (gap < .125 || uneven || (m.jaw < .09 && face.incisors > .8))) ||
        ((curled || tucked || sealed) && face.jawOpen < .11));
      // A single blurred frame shouldn't restart a held bite. Competing
      // expressions release immediately. Short flashes never reach onset.
      if (candidate) {
        this.biteTime = Math.min(.36, this.biteTime + dt);
        this.biteStrength = edge ? .86 + .14 * face.incisors : .95;
      } else {
        this.biteTime = quiet && face.jawOpen < .32 ? Math.max(0, this.biteTime - 1.2 * dt) : 0;
      }
      const held = this.biteStrength * cl01((this.biteTime - .14) / .095);
      face.lowerLipBite = Math.max(face.lowerLipBite, held);
      face.mouthPoutLower *= 1 - face.lowerLipBite;
      delete face.incisors;
      // The tip can cover the opening and make the jaw look shut.
      // Use the actual gap and sustained color before trusting a small gap.
      const open = input.lip !== undefined && input.lip > .035 && turn < .44 && face.mouthFunnel < .72;
      const signal = open && (raw?.tongueOut ?? 0) > .32 && face.tongueOut > .32;
      this.tongueTime = signal ? Math.min(.25, this.tongueTime + dt)
        : open ? Math.max(0, this.tongueTime - dt) : 0;
      if (signal) this.tongueStrength = cl01(face.tongueOut * 1.4);
      if (this.tongueTime < .13) face.tongueOut = 0;
      else {
        face.tongueOut = this.tongueStrength;
        face.lowerLipBite *= 1 - face.tongueOut;
      }
    }
    return { track, mix, dominant: this.cur, calibrating: this.calibrating, strength, mouth, wide, face };
  }
}
