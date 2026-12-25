import { previewCues, type Cue, type SpeechEnvelope } from "./speech-shapes";

/** What the upper face does at one moment of a reply. */
export interface TalkPose {
  /** Brows up and brows down, 0 to 1. The mood decides how much of each shows. */
  up: number; down: number;
  /** Which side leads: 1 is the face's left, -1 its right. */
  lead: number;
  /** A glance away. `away` is how far the eyes have let go of the viewer. */
  x: number; y: number; away: number;
  blink: number;
  /** Seconds until the next planned blink. */
  next: number;
}
interface Phrase { start: number; end: number; up: number; down: number; lead: number; ends: boolean }
interface Glance { start: number; end: number; x: number; y: number }
export interface TalkPlan { phrases: Phrase[]; glances: Glance[]; blinks: number[] }

/** A reply shorter than this keeps its eyes on the viewer. */
const LONG = 5;
const BLINK = .22;
const firm = /\b(no|not|never|stop|wrong|must|careful|serious|sorry|mad|\w+n't)\b/;

function ease(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/**
 * Plan the brows, blinks and glances for a whole reply before it plays. One phrase holds one brow pose. The eyes
 * blink where a phrase ends or the gaze moves. Nothing here is random, so a recording matches what Talk showed.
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

  const phrases = parts.map((p, i): Phrase => {
    const strong = loud(p.start, p.end);
    let up = .22 + .3 * strong, down = 0;
    if (p.stop === "?") up = .95;
    else if (p.stop === "!") up = .5 + .25 * strong;
    else if (i % 3 === 2) up = .1;
    if (p.stop !== "?" && firm.test(p.text)) { down = .45 + .4 * strong; up = 0; }
    return { start: p.start, end: p.end, up, down, lead: i % 2 ? -1 : 1, ends: /[.!?…]/.test(p.stop) || i === parts.length - 1 };
  });

  const glances: Glance[] = [], blinks: number[] = [];
  const first = phrases[0], last = phrases.at(-1);
  if (first && last && last.end - first.start > LONG) {
    // Gather the thought, then meet the viewer's eyes.
    glances.push({ start: 0, end: first.start + .55, x: .52, y: .34 });
    for (let i = 0; i < phrases.length - 1; i++) {
      const from = phrases[i].end, back = phrases[i + 1].start;
      if (!phrases[i].ends || from - glances.at(-1)!.end < 3.4 || last.end - back < 1.2) continue;
      glances.push({ start: from - .04, end: Math.max(back + .2, from + .5), x: .46 * (glances.length % 2 ? -1 : 1), y: glances.length % 2 ? -.22 : .24 });
    }
  }
  const blink = (at: number): void => { if (at >= 0 && blinks.every(b => Math.abs(b - at) > 1.1)) blinks.push(at); };
  // The lids cover the moment the eyes move. Those blinks matter most.
  for (const [i, g] of glances.entries()) blink(i ? g.start : g.end - .1);
  for (const p of phrases) if (p.ends || p.end - p.start > 1.2) blink(p.end - .03);
  blinks.sort((a, b) => a - b);
  return { phrases, glances, blinks };
}

export function talkAt(plan: TalkPlan, time: number): TalkPose {
  const pose: TalkPose = { up: 0, down: 0, lead: 0, x: 0, y: 0, away: 0, blink: 0, next: Infinity };
  for (const { start, end, up, down, lead } of plan.phrases) {
    // Brows arrive with the first word, hold, and drop quickly afterwards.
    const w = ease((time - start + .12) / .24) * (1 - ease((time - end + .05) / .25));
    pose.up = Math.max(pose.up, up * w); pose.down = Math.max(pose.down, down * w);
    pose.lead += lead * w;
  }
  pose.lead = Math.max(-1, Math.min(1, pose.lead));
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
