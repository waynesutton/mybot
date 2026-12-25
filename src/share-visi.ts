import type { FeelingId } from "./engine";
import { FEELING_NAMES, type FeelingName } from "./visi/feelings";
import { FIGURES, PAIRS } from "./visi/parts/figure";
import { createVisi } from "./visi/state";

export function visiMood(mood: FeelingId | null): FeelingName | "rest" {
  if (mood === "cry") return "deflated";
  if (mood === "bashful") return "docile";
  if (mood === "flirty") return "warm";
  if (mood === "smitten") return "delighted";
  if (mood === "amazed") return "delighted";
  if (mood === "indignant") return "angry";
  if (mood === "confused") return "unsure";
  if (mood === "sleepy") return "docile";
  if (mood === "excited" || mood === "laughing" || mood === "realHappy" || mood === "happyPlus") return "delighted";
  if (mood === "bored") return "deflated";
  if (mood === "proud") return "warm";
  if (mood === "relieved") return "calm";
  if (mood === "worried") return "afraid";
  if (mood === "disgusted") return "disdainful";
  if (mood === "unimpressed") return "skeptical";
  if (mood === "softSmile" || mood === "smirk") return "warm";
  return mood === "thinking" ? "curious" : mood === "listening" ? "warm" : mood ?? "rest";
}

// Visi has its own lazy renderer. Reuse its list of compatible heads and bodies.
export function sharedVisi(params: URLSearchParams, followPointer: boolean, mood: FeelingId | null) {
  const pair = PAIRS.find(p => p.head === params.get("head") && p.body === params.get("body")) ?? FIGURES.visitor;
  const spikes = Number(params.get("spikes") ?? NaN);
  const turn = Number(params.get("hue"));
  const tint = params.get("tint");
  const restingMood = FEELING_NAMES.find(name => name === params.get("vrest")) ?? "neutral";
  const active = params.get("vfeel");
  const feeling = active === "rest" ? "rest" : FEELING_NAMES.find(name => name === active) ?? visiMood(mood);
  // Only accept a complete crown, chin and body palette for a known feeling.
  const feelings: Partial<Record<FeelingName, string[]>> = {};
  for (const name of FEELING_NAMES) {
    const hex = params.get("v_" + name);
    if (hex && /^[0-9a-f]{18}$/i.test(hex)) feelings[name] = [0, 6, 12].map(i => "#" + hex.slice(i, i + 6));
  }
  const colours = {
    feelings,
    turn: Number.isFinite(turn) && Math.abs(turn) <= 180 ? turn : 0,
    tint: tint && /^[0-9a-f]{6}$/i.test(tint) ? "#" + tint : undefined,
  };
  const store = createVisi({
    head: pair.head, body: pair.body, followPointer, colours, restingMood,
    spikiness: spikes >= 0 && spikes <= 1 ? spikes : undefined,
  });
  if (feeling !== "rest") store.feel(feeling);
  if (params.get("form") === "ball") store.form("ball");
  const framing = params.get("frame") === "face" ? "face" : "bust";
  return { store, colours, framing, restingMood, feeling } as const;
}
