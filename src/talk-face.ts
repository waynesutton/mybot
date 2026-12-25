import { previewCues, type Cue, type SpeechEnvelope } from "./speech-shapes";

/** What the face does around the words at one moment of a reply. */
export interface TalkPose {
  /** Brows up and brows down, 0 to 1. The mood decides how much of each shows. */
  up: number; down: number;
  /** Which side leads: 1 is the face's left, -1 its right. */
  lead: number;
  /** The head keeps its tilt to this side until the next thought. 0 once the reply is over. */
  side: number;
  /** How far the head turns and tilts to that side, as a multiple of its everyday sway. */
  turn: number; tilt: number;
  /** The look held in a pause: closed lips pressed together, or a small smile. */
  press: number; smile: number;
  /** A glance away. `away` is how far the eyes have let go of the viewer. */
  x: number; y: number; away: number;
  blink: number;
  /** Seconds until the next planned blink. */
  next: number;
}
interface Phrase { start: number; end: number; up: number; down: number; lead: number; turn: number; tilt: number; ends: boolean; press: number; smile: number;
  /** When the face starts turning into this phrase's pose. */
  change: number }
interface Glance { start: number; end: number; x: number; y: number }
export interface TalkPlan { phrases: Phrase[]; glances: Glance[]; blinks: number[] }

/** A reply shorter than this keeps its eyes on the viewer. */
const LONG = 5;
/** A pause this long is acted. The face holds, then changes TURN seconds before the next word. */
const PAUSE = .28;
const TURN = .22;
const BLINK = .22;
/** Turn and tilt for ordinary lines, in rotation, so a long reply does not sway like a metronome. */
const HEAD = [[5.4, 2.5], [2.8, 3.8], [4.5, 1.6]];
const firm = /\b(no|not|never|stop|wrong|must|careful|serious|sorry|mad|\w+n't)\b/;

function ease(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/**
 * Plan the face for a whole reply before it plays. One phrase holds one brow pose, and a pause keeps it until just
 * before the next words. The eyes blink as the face changes or the gaze moves. Nothing here is random, so a recording
 * matches what Talk showed.
 */
export function planTalk(cues: Cue[], env?: SpeechEnvelope | null): TalkPlan {
  const loud = (from: number, to: number): number => {
    if (!env) return .6;
    let peak = 0;
    for (let i = Math.max(0, Math.floor(from / env.step)); i < Math.min(env.v.length, to / env.step); i++) peak = Math.max(peak, env.v[i]);
    return peak;
  };
  const parts: { start: number; end: number; text: string; stop: string }[] = [];
  let part: typeof parts[number] | null = null;
  for (const [i, { sound, start, end }] of cues.entries()) {
    if (/^\s+$/.test(sound)) { if (part) part.text += " "; continue; }
    // The dot in 3.5 or mybot.wtf does not end anything.
    if (/^[.,!?;:…–—]$/.test(sound) && !/^[\p{L}\p{N}]/u.test(cues[i + 1]?.sound ?? "")) {
      // A comma soon after the last break is a breath inside one thought.
      if (part && (/[.!?…]/.test(sound) || part.end - part.start > .7) && part.stop !== "?") part.stop = sound;
      continue;
    }
    if (/^\p{P}$/u.test(sound)) { if (part) part.text += sound.replace("’", "'"); continue; }
    if (part && (part.stop || start - part.end > .3)) part = null;
    if (!part) parts.push(part = { start, end, text: "", stop: "" });
    part.text += sound; part.end = Math.max(part.end, end);
  }
  // The service gives the last letter of a phrase the pause after it.
  if (env) for (const p of parts) while (p.end - p.start > .2 && loud(p.end - env.step, p.end) < .06) p.end -= env.step;

  let lead = -1, turned = -Infinity, turn = 0, tilt = 0;
  const phrases = parts.map((p, i): Phrase => {
    const gap = i ? p.start - parts[i - 1].end : Infinity;
    // A quick run of short phrases keeps its side, or the head would wag.
    const swap = gap >= PAUSE && p.start - turned > 1.2;
    if (swap) { lead = -lead; turned = p.start; }
    const strong = loud(p.start, p.end);
    let up = .22 + .3 * strong, down = 0;
    if (p.stop === "?") up = .95;
    else if (p.stop === "!") up = .5 + .25 * strong;
    else if (i % 3 === 2) up = .1;
    if (p.stop !== "?" && firm.test(p.text)) { down = .45 + .4 * strong; up = 0; }
    // One phrase holds one angle. A few quick words borrow the angle they arrive in.
    if (swap || p.end - p.start > .8) {
      // A question tips the head, a cheerful line turns it and a firm one squares up to the viewer.
      [turn, tilt] = p.stop === "?" ? [2.4, 3.8] : down ? [1.8, 1.4] : p.stop === "!" ? [5.4, 2.4] : HEAD[i % HEAD.length];
    }
    // A question waits, a cheerful line leaves a smile and anything else presses the lips.
    // Much past this, a held press folds the edge of the upper lip near its corners.
    const smile = p.stop === "!" && !down ? .3 : 0, press = p.stop === "?" ? .08 : smile ? .06 : down ? .19 : .15;
    return { start: p.start, end: p.end, up, down, lead, turn, tilt, press, smile, change: p.start - (i && gap >= PAUSE ? TURN : .12), ends: /[.!?…]/.test(p.stop) || i === parts.length - 1 };
  });

  const glances: Glance[] = [], blinks: number[] = [];
  const first = phrases[0], last = phrases.at(-1);
  if (first && last && last.end - first.start > LONG) {
    // Gather the thought, then meet the viewer's eyes.
    glances.push({ start: 0, end: first.start + .55, x: .52, y: .34 });
    for (let i = 0; i < phrases.length - 1; i++) {
      const back = phrases[i + 1].start, from = Math.max(phrases[i].end, phrases[i + 1].change);
      if (!phrases[i].ends || from - glances.at(-1)!.end < 3.4 || last.end - back < 1.2) continue;
      glances.push({ start: from, end: from + .5, x: .46 * (glances.length % 2 ? -1 : 1), y: glances.length % 2 ? -.22 : .24 });
    }
  }
  const blink = (at: number): void => { if (at >= 0 && blinks.every(b => Math.abs(b - at) > 1.1)) blinks.push(at); };
  // The lids cover the moment the eyes move. Those blinks matter most.
  for (const [i, g] of glances.entries()) blink(i ? g.start : g.end - .1);
  for (const [i, p] of phrases.entries()) if (p.ends || p.end - p.start > 1.2) blink(Math.max(p.end - .03, phrases[i + 1]?.change ?? p.end + .2));
  blinks.sort((a, b) => a - b);
  return { phrases, glances, blinks };
}

export function talkAt(plan: TalkPlan, time: number): TalkPose {
  const pose: TalkPose = { up: 0, down: 0, lead: 0, side: 0, turn: 0, tilt: 0, press: 0, smile: 0, x: 0, y: 0, away: 0, blink: 0, next: Infinity };
  for (const [i, p] of plan.phrases.entries()) {
    if (time <= p.change) break;
    // Each phrase takes over from the last one, so the look never drops in between.
    const w = ease((time - p.change) / TURN), next = plan.phrases[i + 1];
    for (const key of ["up", "down", "lead"] as const) pose[key] += (p[key] - pose[key]) * w;
    pose.side = p.lead; pose.turn = p.turn; pose.tilt = p.tilt;
    // The lips settle after the last sound and part again as the face changes.
    const gap = next ? next.start - p.end : Infinity;
    if (gap >= PAUSE) {
      const held = ease((time - p.end) / .12) * (1 - ease((time - (next ? next.change + .06 : p.end + .5)) / .14));
      pose.press = Math.max(pose.press, p.press * held); pose.smile = Math.max(pose.smile, p.smile * held);
    }
    if (!next) {
      const over = 1 - ease((time - p.end - .5) / .3);
      for (const key of ["up", "down", "lead"] as const) pose[key] *= over;
      if (!over) pose.side = 0;
    }
  }
  for (const g of plan.glances) {
    // Eyes jump. They do not drift.
    const w = ease((time - g.start) / .07) * (1 - ease((time - g.end) / .07));
    pose.x += g.x * w; pose.y += g.y * w; pose.away = Math.max(pose.away, w);
  }
  for (const at of plan.blinks) {
    const t = (time - at) / BLINK;
    // Lids close faster than they open.
    if (t > 0 && t < 1) pose.blink = Math.max(pose.blink, t < .4 ? ease(t / .4) : 1 - ease((t - .4) / .6));
    if (at >= time) pose.next = Math.min(pose.next, at - time);
  }
  return pose;
}

const previewPlan = planTalk(previewCues);
/** The silent preview's face. It repeats with exampleSpeech. */
export function exampleTalk(seconds: number): TalkPose {
  return talkAt(previewPlan, Math.max(0, seconds) % 4.2);
}
