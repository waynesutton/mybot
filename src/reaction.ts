// Both the player and live turns sample the same curves in seconds.
// Keep jaw and tongue out of automatic reactions. Speech owns the lip seal.
export const REACTIONS = ["notice", "greet", "laugh", "agree", "amused"] as const;
export type Reaction = typeof REACTIONS[number];

export function isReaction(value: unknown): value is Reaction {
  return REACTIONS.some(id => id === value);
}

// A complete short utterance is much less ambiguous than a keyword in a sentence.
export function wordReaction(words: string): Reaction | null {
  const text = words.toLowerCase().trim().replace(/[.,!?‘’']/g, "").replace(/\s+/g, " ");
  if (/^(?:yo )?(?:w+h?a+[sz]+ ?u+p+|w+a+z+a+|w+h+a+ts u{2,}p+|woo+h+oo+|we did it|lets gooo+)$/.test(text)) return "greet";
  if (/^(?:(?:ha|he)[ ]?){2,}$|^(?:lol|lmao|thats hilarious)$/.test(text)) return "laugh";
  if (/^(?:true true|yeah yeah|right right|exactly|absolutely)$/.test(text)) return "agree";
  if (/^(?:yo )?(?:whos that|is that you|youre kidding|no way really)$/.test(text)) return "amused";
  return null;
}

export function ramp(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

export function reactionAt(id: Reaction, t: number, duration = 1.15) {
  const pulse = (start: number, peak: number, fall: number, end: number) =>
    ramp((t - start) / (peak - start)) * (1 - ramp((t - fall) / (end - fall)));
  const eyes = id === "notice" ? pulse(0, .085, .32, .7) : 0;
  const turn = id === "notice" ? pulse(.105, .38, .56, 1.08) : 0;
  const nod = id === "agree" ? pulse(.04, .16, .18, .4) + .75 * pulse(.52, .65, .68, .93) : 0;
  const laugh = id === "laugh", shout = laugh || id === "greet";
  const crest = shout ? pulse(.04, .27, duration - .23, duration) : 0;
  const smile = shout ? pulse(0, .22, duration - .12, duration + .32)
    : id === "amused" ? .55 * pulse(.07, .42, .7, 1.35) : 0;
  return {
    gazeX: -.58 * eyes, gazeY: .52 * eyes, yaw: -.32 * turn,
    pitch: .11 * turn - .085 * nod + (.2 + (laugh ? .03 * Math.sin(18 * t) : 0)) * crest,
    roll: (laugh ? .15 : -.055) * crest + (id === "amused" ? -.16 * smile : 0),
    brow: .32 * eyes + .24 * smile, wide: .42 * eyes,
    lids: (laugh ? .84 : .91) * crest, cheek: .68 * smile,
    smile: (laugh ? .76 : .59) * smile, crest,
  };
}
