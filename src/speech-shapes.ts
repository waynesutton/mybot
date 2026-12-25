import type { TalkPose } from "./talk-face";

// ElevenLabs returns letters and times. These English sound groups approximate lip poses.
export interface Cue { start: number; end: number; sound: string }
export interface LipPose { jaw: number; round: number; stretch: number; press: number; bite: number; tongue: number;
  /** The upper lip lifts off the teeth and the lower lip drops from them, apart from the jaw. */
  upper: number; lower: number }
export type VoiceSampler = (() => number) & { lips?: LipPose;
  /** Loudness from low to high: 150-400, 400-1200, 1200-2400 and 2400-4000 Hz, each 0..1. */
  bands?: ArrayLike<number>;
  /** Brows, blinks and glances planned from the words, at the same audio time as the lips. */
  face?: TalkPose };

const pairs = new Set(["oh", "oo", "ee", "sh", "ch", "th", "ph", "ou"]);
const joinGap = .04;

export function timedCues(input: unknown): Cue[] {
  if (!input || typeof input !== "object") return [];
  const data = input as Record<string, unknown>;
  const chars = data.characters, starts = data.character_start_times_seconds, ends = data.character_end_times_seconds;
  if (!Array.isArray(chars) || !Array.isArray(starts) || !Array.isArray(ends) || chars.length > 4096) return [];
  const cues: Cue[] = [];
  for (let i = 0; i < chars.length; i++) {
    const start: unknown = starts[i], end: unknown = ends[i], sound: unknown = chars[i];
    if (typeof sound !== "string" || typeof start !== "number" || typeof end !== "number" ||
      !Number.isFinite(start + end) || start < (cues.at(-1)?.start ?? 0) || end < start) return [];
    const prev = cues.at(-1);
    const pair = prev?.sound + sound.toLowerCase();
    if (prev && start - prev.end < joinGap && pairs.has(pair)) {
      prev.sound = pair;
      prev.end = Math.max(end, prev.end);
    } else cues.push({ sound: sound.toLowerCase(), start, end });
  }
  return cues;
}

export function estimateCues(text: string, duration: number): Cue[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const parts: string[] = [];
  for (const letter of text.toLowerCase()) {
    const prev = parts.at(-1);
    if (prev && pairs.has(prev + letter)) parts[parts.length - 1] += letter;
    else parts.push(letter);
  }
  const weights = parts.map(s => /[,.!?]/.test(s) ? 2.2 : /[aeiou]/.test(s) ? 1.5 : 0.8);
  const step = duration / (weights.reduce((a,b) => a+b,0) || 1);
  let end = 0;
  return parts.map((sound,i) => {
    const start = end;
    end += step * weights[i];
    return { sound, start, end };
  });
}

const channels = ["jaw","round","stretch","press","bite","tongue","upper","lower"] as const;
function shape(s: string): LipPose {
  const pose = { jaw: 0, round: 0, stretch: 0, press: 0, bite: 0, tongue: 0, upper: 0, lower: 0 };
  if (/^[mbp]$/.test(s)) return { ...pose, press: 1 };
  if (/^(f|v|ph)$/.test(s)) return { ...pose, jaw: .23, stretch: .27, bite: .91, upper: .72 };
  if (s === "th") return { ...pose, jaw: .34, stretch: .23, tongue: 1, upper: .32, lower: .32 };
  if (/^[tdln]$/.test(s)) return { ...pose, jaw: .27, stretch: .27, tongue: .6, upper: .24, lower: .22 };
  if (s === "k" || s === "g") return { ...pose, jaw: .37, upper: .22, lower: .2 };
  if (s === "sh" || s === "ch" || s === "j") return { ...pose, jaw: .24, round: .48, upper: .62, lower: .55 };
  if (s === "r") return { ...pose, jaw: .34, round: .29, upper: .25, lower: .2 };
  // The jaw opens for OH. OO narrows the opening and W briefly draws it tighter.
  if (s === "o" || s === "oh") return { ...pose, jaw: .7, round: .82, upper: .16, lower: .2 };
  if (s === "oo" || s === "u") return { ...pose, jaw: .46, round: .97 };
  if (s === "ou") return { ...pose, jaw: .56, round: .88 };
  if (s === "w") return { ...pose, jaw: .18, round: 1 };
  if (s === "i") return { ...pose, jaw: .32, stretch: .39, upper: .35, lower: .3 };
  if (/^(e|ee|y)$/.test(s)) return { ...pose, jaw: .42, stretch: .8, upper: .55, lower: .42 };
  if (s === "a") return { ...pose, jaw: .94, stretch: .25, upper: .42, lower: .34 };
  if (/^[sz]$/.test(s)) return { ...pose, jaw: .21, stretch: .39, upper: .5, lower: .58 };
  return /\s|[,.!?]/.test(s) ? pose : { ...pose, jaw: .52, upper: .24, lower: .22 };
}

const vowel = /^[aeiouy]/;
/** A silent letter leaves the mouth nearly closed and takes its width from the word. */
const silentPose = (): LipPose => ({ ...shape("t"), stretch: .1, tongue: .2 });
// The silent B in “doubt” can have exactly the same duration as the B in “buy”.
// Match whole spellings so “obtain”, “subtitle” and “kept” keep their stops.
const silentBeforeT = new Set([
  "debt", "debts", "debtor", "debtors", "indebted", "indebtedness",
  "doubt", "doubts", "doubted", "doubting", "doubter", "doubters", "doubtful", "doubtfully",
  "doubtless", "doubtlessly", "undoubted", "undoubtedly",
  "subtle", "subtler", "subtlest", "subtly", "subtlety", "subtleties", "unsubtle", "unsubtly",
  "receipt", "receipts", "receipted", "receipting",
]);
const longestWord = Math.max(...Array.from(silentBeforeT, word => word.length));
const wordPart = /^[\p{L}\p{M}\p{N}]+$/u;

function silentStop(cues: Cue[], i: number): boolean {
  const sound = cues[i].sound;
  if ((sound !== "b" && sound !== "p") || cues[i+1]?.sound !== "t") return false;
  let word = sound;
  for (let j = i-1; j >= 0 && wordPart.test(cues[j].sound); j--) {
    if (word.length >= longestWord) return false;
    word = cues[j].sound + word;
  }
  for (let j = i+1; j < cues.length && wordPart.test(cues[j].sound); j++) {
    if (word.length >= longestWord) return false;
    word += cues[j].sound;
  }
  return silentBeforeT.has(word);
}

// The last E in “choose” or “there” is silent. It has a time but no sound, and its wide
// pose would pull the lips back at the end of every such word. “The” and “maybe” say theirs.
function silentE(cues: Cue[], i: number): boolean {
  if (cues[i].sound !== "e" || wordPart.test(cues[i+1]?.sound ?? "") || cues[i+1]?.sound === "'" || cues[i+1]?.sound === "’") return false;
  if (!cues[i-1] || !/^[a-z]+$/.test(cues[i-1].sound) || vowel.test(cues[i-1].sound)) return false;
  let word = "", spoken = false;
  for (let j = i-1; j >= 0 && wordPart.test(cues[j].sound); j--) {
    word = cues[j].sound + word;
    if (vowel.test(cues[j].sound)) spoken = true;
  }
  return spoken && !/^(mayb|recip|karat|caf)$/.test(word);
}

// How far the lips keep a neighboring vowel's width through a consonant. S, F and R have
// a shape of their own and give up less. A seal and W keep theirs.
function yields(sound: string): number {
  if (/^([mbpw]|sh|ch|j)$/.test(sound) || vowel.test(sound)) return 0;
  if (/^(f|v|ph)$/.test(sound)) return .35;
  return /^[szr]$|^th$/.test(sound) ? .55 : .85;
}
// A lone U or O is often the short sound in “but” or “not”, so it spreads less than OO.
function spreads(sound: string): number {
  if (sound === "w") return 1;
  if (!vowel.test(sound)) return 0;
  return sound === "u" ? .45 : sound === "o" || sound === "e" ? .7 : 1;
}

interface Sound { start: number; end: number; pose: LipPose; sound: string }
/** Longer than this between two sounds is a stop, so no shape crosses it. */
const stop = .16;

/**
 * Lips round before OO starts and stay round after it ends, so the consonants between two vowels
 * take their width from both. Only width and rounding carry. The jaw, teeth and tongue stay the letter's own.
 */
function carry(sounds: Sound[]): void {
  const near = (i: number, way: 1 | -1): Sound | null => {
    for (let j = i; ; j += way) {
      const a = sounds[j], b = sounds[j + way];
      if (!b || (way > 0 ? b.start - a.end : a.start - b.end) > stop) return null;
      if (spreads(b.sound)) return b;
    }
  };
  const next = sounds.map((s, i) => {
    const give = yields(s.sound);
    if (!give) return null;
    const a = near(i, -1), b = near(i, 1);
    if (!a && !b) return null;
    const mid = (s.start + s.end) / 2;
    // The lips turn toward the coming vowel early.
    const f = !a ? 1 : !b ? 0 : smooth((mid - a.end + .04) / Math.max(.04, b.start - a.end + .02));
    const mix = (key: "round" | "stretch"): number => {
      const own = s.pose[key], from = a ? own + (a.pose[key] - own) * spreads(a.sound) : own, to = b ? own + (b.pose[key] - own) * spreads(b.sound) : own;
      return own + (from + (to - from) * f - own) * give;
    };
    return { round: mix("round"), stretch: mix("stretch") };
  });
  next.forEach((n, i) => { if (n) Object.assign(sounds[i].pose, n); });
}

// Without a waveform, hold the preceding vowel through a silent letter.
// Use that same pose during the blend into it.
const shaped = new WeakMap<Cue[], LipPose[]>();
function cueShape(cues: Cue[], i: number): LipPose {
  let poses = shaped.get(cues);
  if (!poses) {
    const all = cues.map((c, j): Sound => ({ start: c.start, end: c.end, sound: c.sound, pose: shape(silentStop(cues, j) ? cues[j-1].sound : c.sound) }));
    const spoken = all.filter((s, j) => {
      if (silentE(cues, j)) { s.sound = "h"; s.pose = silentPose(); }
      return !/^[\s\p{P}]+$/u.test(s.sound) && !silentStop(cues, j);
    });
    carry(spoken);
    shaped.set(cues, poses = all.map(s => s.pose));
  }
  return { ...poses[i] };
}

// The mouth starts shaping a vowel before the voice reaches it. A seal keeps
// its own timing, and a quick consonant gives up only part of its turn.
const lead = .075;

export function lipsAt(cues: Cue[], time: number, level: number): LipPose | undefined {
  const t = time + 0.025;
  const i = cues.findIndex(c => t < c.end);
  if (i < 0) return undefined;
  const c = cues[i], next = cues[i+1];
  // A blend has already arrived at the next pose. Hold it through tiny
  // alignment gaps without changing caption times or filling real pauses.
  if (t < c.start && (i === 0 || c.start - cues[i-1].end >= joinGap)) return undefined;
  const a = cueShape(cues, i);
  if (next && next.start - c.end < joinGap) {
    const b = cueShape(cues, i+1);
    const glide = c.sound === "w" && vowel.test(next.sound);
    const early = !a.press && vowel.test(next.sound) ? .07 : .045;
    const blend = Math.min(glide ? .09 : early, (c.end - c.start) * (glide ? .8 : .55));
    const f = blend > 0 ? Math.max(0, 1 - (c.end - t) / blend) : 0;
    for (const k of channels) a[k] += (b[k] - a[k]) * f;
  }
  a.bite *= Math.min(1, level * 4);
  a.tongue *= Math.min(1, level * 4);
  // The sound picks the opening. Loudness only adjusts it.
  a.jaw *= Math.min(1, level * 2.5) * (.74 + level * .26);
  for (const k of ["round", "stretch", "upper", "lower"] as const) a[k] *= Math.min(1, level * 4);
  return a;
}

export interface SpeechEnvelope { step: number; v: Float32Array; bands: Float32Array }

// Letter boundaries are approximate. Look nearby for the muffled hum of M
// or the quiet stop before B/P. Prefer the given timing when the signal is flat.
function sealTime(cue: Cue, env: SpeechEnvelope): number {
  const mid = (cue.start + cue.end) / 2;
  let time = mid, best = -Infinity;
  const first = Math.max(0, Math.ceil((mid - .06) / env.step - .5));
  for (let i = first; i < env.v.length; i++) {
    const at = (i + .5) * env.step;
    if (at > mid + .06) break;
    const low = env.bands[i * 4], high = env.bands[i * 4 + 2];
    const score = (cue.sound === "m" ? low : 1) - high - .23 * ((at - mid) / .06) ** 2;
    if (score > best) { best = score; time = at; }
  }
  return time;
}

// Group common vowel spellings for the face only. Captions keep every offset.
function spokenSounds(cues: Cue[], env: SpeechEnvelope) {
  const sounds: (Sound & { seal?: number })[] = [];
  for (let i = 0; i < cues.length; i++) {
    const { start, end, sound } = cues[i];
    if (/^[\s\p{P}]+$/u.test(sound) || silentStop(cues, i)) continue;
    if (silentE(cues, i)) {
      sounds.push({ start, end, pose: silentPose(), sound: "h" });
      continue;
    }
    const pose = shape(sound);
    if (pose.press) {
      sounds.push({ start, end, pose, sound, seal: sealTime(cues[i], env) });
      continue;
    }
    const next = cues[i + 1];
    const pair = next && next.start - end < joinGap ? sound + next.sound : "";
    let joined: LipPose | undefined;
    if (pair === "oa") joined = shape("oh");
    if (pair === "ea") joined = shape("ee");
    if (pair === "ay" || pair === "ai") joined = { ...shape("e"), jaw: .56, stretch: .55 };
    if (pair === "ue" && !/^[a-z]/.test(cues[i + 2]?.sound ?? "")) joined = shape("oo");
    const before = cues[i - 1];
    const from = vowel.test(sound) ? start - Math.min(lead, before ? .6 * (start - before.start) : lead) : start;
    if (joined) {
      sounds.push({ start: from, end: next.end, pose: joined, sound: pair === "oa" ? "oh" : pair === "ue" ? "oo" : "ee" });
      i++;
    } else sounds.push({ start: from, end, pose, sound });
  }
  carry(sounds);
  return sounds;
}

function smooth(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

// Ease through brief dips without keeping the jaw up in silence.
function speechEnergy(v: Float32Array, frame: number): number {
  const i = Math.floor(frame), f = frame - i;
  const a = v[i - 1] ?? 0, b = v[i] ?? 0, c = v[i + 1] ?? 0, d = v[i + 2] ?? 0;
  return ((a + 2 * b + c) * (1 - f) + (b + 2 * c + d) * f) / 4;
}

/** Sample the same motion at a given audio time during Talk and recording. */
export function lipTrack(cues: Cue[], env: SpeechEnvelope) {
  const sounds = spokenSounds(cues, env);
  return (time: number): LipPose => {
    const lips = shape(" ");
    if (time < 0 || time >= env.v.length * env.step) return lips;
    const energy = speechEnergy(env.v, time / env.step);
    const t = time + .025, radius = .08;
    let weight = 0;
    for (const { start, end, pose, seal } of sounds) {
      // Keep a short consonant closed for at least one 30 fps frame.
      // The release into a vowel is more gradual than the seal.
      if (seal !== undefined) {
        const hold = Math.max(.02, (end - start) / 2 - .06);
        const close = Math.min(start, seal - hold);
        const release = seal + hold;
        const distance = t < seal ? (close - t) / .05 : (t - release) / .07;
        lips.press = Math.max(lips.press, 1 - smooth(distance));
        continue;
      }
      if (end < t - radius || start > t + radius) continue;
      // Blend the sounds on both sides of a space. Only the waveform tells
      // us whether the speaker actually stopped between the words.
      const w = smooth(.5 + (t - start) / (2 * radius)) - smooth(.5 + (t - end) / (2 * radius));
      for (const key of channels) lips[key] += pose[key] * w;
      weight += w;
    }
    // Low weight means a gap in the alignment. Ease toward a half-open
    // vowel, with loudness controlling the actual opening even in the gap.
    const support = Math.max(.45, weight);
    const open = .5 + .72 * (lips.jaw - .5 * weight) / support;
    // The sound picks the opening and loudness only adjusts it, so a soft word
    // keeps its shape. The last factor closes the mouth on room noise.
    lips.jaw = open * energy ** .35 * smooth(energy * 10) * (1 - lips.press);
    const activity = Math.min(1, energy * 5) * (1 - lips.press) / support;
    // Leave headroom for Expressive so a rounded vowel never becomes a kiss.
    lips.round *= .8 * activity;
    lips.stretch *= activity;
    lips.bite *= activity;
    lips.tongue *= activity;
    // Strong words pull the lips further from the teeth.
    const pull = activity * (.72 + .5 * energy);
    lips.upper = Math.min(1, lips.upper * pull);
    lips.lower = Math.min(1, lips.lower * pull);
    return lips;
  };
}

// Silent previews use a phrase with mixed vowels, lip closures and two pauses.
// Real playback instead uses the voice's actual alignment and energy.
export const previewCues = estimateCues("Oh, we choose shoes. Five more?  ", 3.85);
export function exampleSpeech(seconds: number): LipPose {
  const t = Math.max(0, seconds) % 4.2;
  const pose = shape(" ");
  for (const dt of [-0.04, -0.02, 0, 0.02, 0.04]) {
    const sample = lipsAt(previewCues, t + dt, 0.73 + 0.18 * Math.sin(5.2 * t));
    if (sample) for (const key of channels) pose[key] += sample[key] / 5;
  }
  return pose;
}
