// 1.25.13 One emotion space for the camera, typed text and the chat model: PAD (pleasure, arousal, dominance, each -1..1).
// Model: Mehrabian and Russell's PAD emotional state model (https://en.wikipedia.org/wiki/PAD_emotional_state_model).
// Inspired by visi (https://github.com/joshkim456/visi, MIT), which gives agents feelings as PAD points. For Emily’s original styles,
// the points, the face mapping and the Gaussian blend below are our own.
import { FEELINGS, type FeelingId } from "./engine";

export interface Pad { p: number; a: number; d: number }
export type EmotionSource = "camera" | "text" | "llm";
export interface Emotion { source: EmotionSource; feeling: FeelingId; pad: Pad; label: string; confidence: number; at: number }

/** Where each of Emily's feelings sits. Hand-placed for her faces (not copied from any table). */
export const FEELING_PAD: Record<FeelingId, Pad> = {
  calm: { p: 0.45, a: -0.6, d: 0.2 },
  warm: { p: 0.7, a: 0.05, d: 0.1 },
  listening: { p: 0.2, a: -0.05, d: -0.25 },
  curious: { p: 0.4, a: 0.45, d: -0.1 },
  thinking: { p: 0.0, a: 0.15, d: 0.25 },
  unsure: { p: -0.3, a: 0.1, d: -0.5 },
  delighted: { p: 0.9, a: 0.65, d: 0.4 },
  startled: { p: -0.1, a: 0.9, d: -0.5 },
  angry: { p: -0.7, a: 0.7, d: 0.6 },
  deflated: { p: -0.6, a: -0.5, d: -0.5 },
  stern: { p: -0.35, a: -0.53, d: 0.88 },
  furious: { p: -1, a: 0.95, d: 0.97 },
  scream: { p: -0.9, a: 1, d: 0.04 },
  skeptical: { p: -0.28, a: -0.05, d: 0.12 },
  afraid: { p: -0.75, a: 0.77, d: -0.82 },
  cry: { p: -.94, a: .34, d: -.85 },
  bashful: { p: .58, a: .16, d: -.45 }, flirty: { p: .75, a: .42, d: .58 }, smitten: { p: .96, a: .36, d: -.08 },
  softSmile: { p: .62, a: -.12, d: .06 }, smirk: { p: .4, a: .1, d: .52 },
  amazed: { p: .72, a: .82, d: -.2 }, indignant: { p: -.55, a: .62, d: .35 },
  confused: { p: -.24, a: .36, d: -.4 }, sleepy: { p: .12, a: -.91, d: -.32 },
  excited: { p: .9, a: .95, d: .53 }, bored: { p: -.3, a: -.8, d: .05 },
  laughing: { p: .98, a: .82, d: .23 }, proud: { p: .79, a: .31, d: .87 },
  realHappy: { p: .97, a: .58, d: .18 }, happyPlus: { p: 1, a: .93, d: .31 },
  relieved: { p: .62, a: -.44, d: -.14 }, worried: { p: -.51, a: .52, d: -.61 },
  disgusted: { p: -.86, a: .35, d: .34 }, unimpressed: { p: -.36, a: -.42, d: .48 },
};
const IDS = FEELINGS.filter(f => !f.manualOnly).map(f => f.id);
const c1 = (v: number): number => (v < -1 ? -1 : v > 1 ? 1 : v);
export const clampPad = (x: Pad): Pad => ({ p: c1(x.p), a: c1(x.a), d: c1(x.d) });
const dist2 = (x: Pad, y: Pad): number => (x.p - y.p) ** 2 + (x.a - y.a) ** 2 + (x.d - y.d) ** 2;

export function padOf(f: FeelingId, strength = 1): Pad { const q = FEELING_PAD[f] ?? FEELING_PAD.calm; return { p: q.p * strength, a: q.a * strength, d: q.d * strength }; }
/** The feeling whose point is closest. */
export function nearestFeeling(x: Pad): FeelingId { let best: FeelingId = "calm", bd = Infinity; for (const f of IDS) { const d = dist2(x, FEELING_PAD[f]); if (d < bd) { bd = d; best = f; } } return best; }
/** A blend of feelings for any point: Gaussian weights (sigma 0.35), normalised, tiny shares dropped. */
export function mixAt(x: Pad): Partial<Record<FeelingId, number>> {
  const w: Partial<Record<FeelingId, number>> = {}; let sum = 0;
  for (const f of IDS) { const v = Math.exp(-dist2(x, FEELING_PAD[f]) / (2 * 0.35 * 0.35)); w[f] = v; sum += v; }
  const out: Partial<Record<FeelingId, number>> = {};
  for (const f of IDS) { const v = (w[f] ?? 0) / (sum || 1); if (v >= 0.05) out[f] = Math.round(v * 1000) / 1000; }
  return out;
}
/** The point for a weighted mix of feelings. Whatever is left of 1 sits at the centre (neutral). */
export function padOfMix(mix: Partial<Record<string, number>>): Pad {
  const o = { p: 0, a: 0, d: 0 };
  for (const [f, v] of Object.entries(mix)) { const q = FEELING_PAD[f as FeelingId]; if (!q || !v) continue; o.p += q.p * v; o.a += q.a * v; o.d += q.d * v; }
  return clampPad(o);
}
/** The point for a face from calibrated ARKit-style weights (0..1). Our own weights: smiles add pleasure, wide eyes and an open jaw add arousal, lowered brows add dominance. */
export function padFromFace(w: Record<string, number>): Pad {
  const g = (k: string): number => w[k] ?? 0;
  const avg = (k: string): number => (g(k + "Left") + g(k + "Right")) / 2;
  const smile = avg("mouthSmile"), frown = avg("mouthFrown"), down = avg("browDown"), inner = g("browInnerUp"), outer = avg("browOuterUp");
  const wide = avg("eyeWide"), jaw = g("jawOpen"), squint = avg("eyeSquint"), sneer = avg("noseSneer");
  return clampPad({
    p: 0.95 * smile - 0.6 * frown - 0.45 * down - 0.35 * sneer - 0.25 * inner * (1 - smile),
    a: 0.75 * wide + 0.45 * jaw + 0.35 * outer + 0.3 * down + 0.2 * smile - 0.15,
    d: 0.6 * down + 0.25 * squint + 0.15 * smile - 0.5 * inner - 0.35 * wide,
  });
}
/** A few plain words for a face, for captions, the HUD and the chat model. Never a claim about how someone really feels. */
export function faceLabel(w: Record<string, number>): string {
  const g = (k: string): number => w[k] ?? 0;
  const sL = g("mouthSmileLeft"), sR = g("mouthSmileRight"), cues: string[] = [];
  const smile = (sL + sR) / 2;
  if (smile > 0.35) cues.push(Math.abs(sL - sR) > 0.3 ? "half smile" : smile > 0.7 ? "big smile" : "smiling");
  else if (Math.abs(sL - sR) > 0.3 && Math.max(sL, sR) > 0.3) cues.push("half smile");
  if ((g("mouthFrownLeft") + g("mouthFrownRight")) / 2 > 0.35) cues.push("frowning");
  const down = (g("browDownLeft") + g("browDownRight")) / 2, up = Math.max(g("browInnerUp"), (g("browOuterUpLeft") + g("browOuterUpRight")) / 2);
  if (down > 0.35) cues.push("brows lowered"); else if (up > 0.4) cues.push(Math.abs(g("browOuterUpLeft") - g("browOuterUpRight")) > 0.35 ? "one brow raised" : "brows raised");
  if ((g("eyeWideLeft") + g("eyeWideRight")) / 2 > 0.4) cues.push("eyes wide");
  else if ((g("eyeSquintLeft") + g("eyeSquintRight")) / 2 > 0.45) cues.push("squinting");
  if (g("jawOpen") > 0.4) cues.push("mouth open");
  if (g("mouthPucker") > 0.45) cues.push("lips pursed");
  if ((g("noseSneerLeft") + g("noseSneerRight")) / 2 > 0.4) cues.push("nose wrinkled");
  return cues.length ? cues.slice(0, 3).join(", ") : "neutral";
}
const fmt = (v: number): string => (v >= 0 ? "+" : "") + v.toFixed(2);
export const padText = (x: Pad): string => "P " + fmt(x.p) + "  A " + fmt(x.a) + "  D " + fmt(x.d);

let last: Emotion | null = null;
/** The newest emotion from any source. */
export const lastEmotion = (): Emotion | null => (last ? { ...last, pad: { ...last.pad } } : null);
/** Publish an emotion on window as "broski:emotion" (detail: Emotion). Labels and numbers only, never video or landmarks. */
export function emitEmotion(e: Omit<Emotion, "at">): Emotion {
  const out: Emotion = { ...e, pad: clampPad(e.pad), confidence: Math.max(0, Math.min(1, e.confidence)), at: Date.now() };
  last = out;
  try { window.dispatchEvent(new CustomEvent("broski:emotion", { detail: out })); } catch { /* not in a page */ }
  return out;
}
