import { MOODS, MOVES, type Move, type Mood } from "../shared/moves";

// Keep the production snapshot explicit. A new local mood must not become a live recommendation.
const released = new Set<string>([
  "calm", "warm", "listening", "curious", "thinking", "unsure", "delighted", "startled",
  "angry", "cry", "deflated", "stern", "furious", "scream", "skeptical", "afraid",
  "bashful", "flirty", "smitten", "softSmile", "smirk", "amazed", "indignant",
  "confused", "sleepy", "excited", "bored", "laughing", "proud", "relieved", "worried",
  "disgusted", "unimpressed", "realHappy", "happyPlus",
]);
const list = (items: readonly Pick<Mood, "id" | "label">[]) =>
  items.map(m => m.label + " (<code>" + m.id + "</code>)").join(", ");
const moves: readonly Move[] = MOVES;
const live = MOODS.filter(m => released.has(m.id));
const pending = MOODS.filter(m => !released.has(m.id));

export function apiCatalog() {
  const groups = new Map<string, Move[]>();
  for (const move of moves) {
    if (move.hidden) continue;
    const label = move.only ? ({ person: "People", lumi: "Lumi", baymax: "Baymax" }[move.only] + " only") :
      move.kind === "loop" ? "Until stopped or replaced" :
      move.kind === "breath" ? "Breathing" : "One gesture";
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(move);
  }
  return `<h3 id="moods">Moods</h3>
  <p>Use the exact ID in <code>mood</code>. A mood stays selected until changed. Use <code>none</code> to clear it.</p>
  <p><strong>Automatic or manual</strong> ${list(live.filter((m: Mood) => !m.manualOnly))}.</p>
  <p><strong>Manual selection</strong> ${list(live.filter((m: Mood) => m.manualOnly))}. Camera and text detection skip these. Visi shows Deflated for Cry.</p>
  ${pending.length ? `<p><strong>Awaiting release verification</strong> ${list(pending)}.</p>` : ""}
  <h3 id="acts">Act</h3>
  <p>These are editor controls. The IDs identify moves in the source. A look URL cannot trigger them. For example, <code>mood=angry</code> holds an expression. Scowl plays once. Keep Stop available for loops and breathing.</p>
  <ul>${Array.from(groups, ([label, items]) => `<li><strong>${label}</strong> ${list(items)}.</li>`).join("\n")}</ul>`;
}
