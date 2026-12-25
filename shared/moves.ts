// The one list of what an avatar can feel and do. Everything reads it: the Mood and Act buttons, spoken commands,
// the chat model's instructions, Auto in Talk and on calls, and the reactions in a call.
// To add a move, add it here. The build then fails until src/engine.ts knows how to play it.

export interface Mood {
  id: string; label: string;
  /** When to use it, in words the chat model reads. */
  hint: string;
  /** Auto off may still use it. */
  core?: true;
  /** The camera and the typed-text reader leave it alone. */
  manualOnly?: true;
  /** Never chosen by the avatar, only when someone asks. */
  ask?: true;
}

export interface Move {
  id: string; label: string; hint: string; core?: true; ask?: true;
  /** once plays and ends. loop and breath go on until stopped, or for HOLD seconds when an avatar chose them. */
  kind: "once" | "loop" | "breath";
  /** The only style that has it. */
  only?: "person" | "baymax" | "lumi";
  /** Moves the face and barely the head, so it is fine with Still on. */
  face?: true;
  /** Suits someone listening. Calls use it when the friend pauses. */
  listens?: true;
  /** No button of its own in Act. */
  hidden?: true;
  /** More ways to ask for it. The label always works. */
  say?: readonly string[];
  /** Words in a conversation that call for it, without anyone asking. */
  heard?: RegExp;
}

/** Seconds a loop or a breath lasts when nobody is there to press Stop. */
export const HOLD = 8;

export const MOODS = [
  { id: "calm", label: "Calm", hint: "neutral, at ease", core: true },
  { id: "warm", label: "Warm", hint: "friendly chat, greetings, sympathy", core: true },
  { id: "listening", label: "Listening", hint: "paying attention", core: true },
  { id: "curious", label: "Curious", hint: "asking a question", core: true },
  { id: "thinking", label: "Thinking", hint: "working something out", core: true },
  { id: "unsure", label: "Unsure", hint: "doubt, not knowing", core: true },
  { id: "delighted", label: "Delighted", hint: "genuinely exciting news only", core: true },
  { id: "startled", label: "Startled", hint: "a sudden surprise", core: true },
  { id: "angry", label: "Angry", hint: "cross on someone's behalf, never at the user", core: true },
  { id: "cry", label: "Cry", hint: "tears", manualOnly: true, ask: true },
  { id: "deflated", label: "Deflated", hint: "let down, sad", core: true },
  { id: "stern", label: "Stern", hint: "mock serious" },
  { id: "furious", label: "Furious", hint: "playing very angry in a joke or story" },
  { id: "scream", label: "Scream", hint: "playing a scream in a joke or story" },
  { id: "skeptical", label: "Skeptical", hint: "a tall tale, a dubious claim" },
  { id: "afraid", label: "Afraid", hint: "a scary story" },
  { id: "bashful", label: "Bashful", hint: "shy", manualOnly: true, ask: true },
  { id: "flirty", label: "Flirty", hint: "flirting", manualOnly: true, ask: true },
  { id: "smitten", label: "Smitten", hint: "in love", manualOnly: true, ask: true },
  { id: "softSmile", label: "Soft smile", hint: "quiet contentment, a gentle thank you", manualOnly: true },
  { id: "smirk", label: "Smirk", hint: "teasing, a sly joke", manualOnly: true },
  { id: "amazed", label: "Amazed", hint: "awe, something impressive", manualOnly: true, ask: true },
  { id: "indignant", label: "Indignant", hint: "mock outrage", manualOnly: true, ask: true },
  { id: "confused", label: "Confused", hint: "uneven brows and a sideways mouth", manualOnly: true, ask: true },
  { id: "sleepy", label: "Sleepy", hint: "heavy eyelids and a small yawn", manualOnly: true, ask: true },
  { id: "excited", label: "Excited", hint: "eager anticipation", manualOnly: true, ask: true },
  { id: "bored", label: "Bored", hint: "a distant stare", manualOnly: true, ask: true },
  { id: "laughing", label: "Laughing", hint: "a big laugh", manualOnly: true, ask: true },
  { id: "proud", label: "Proud", hint: "chin up after a win", manualOnly: true, ask: true },
  { id: "relieved", label: "Relieved", hint: "a sigh of relief", manualOnly: true, ask: true },
  { id: "worried", label: "Worried", hint: "concern with raised inner brows", manualOnly: true, ask: true },
  { id: "disgusted", label: "Disgusted", hint: "wrinkled nose and raised lip", manualOnly: true, ask: true },
  { id: "unimpressed", label: "Unimpressed", hint: "a flat stare with one raised brow", manualOnly: true, ask: true },
  { id: "realHappy", label: "Real happy", hint: "Real happy", manualOnly: true, ask: true },
  { id: "happyPlus", label: "Happy +", hint: "Happy +", manualOnly: true, ask: true },
] as const satisfies readonly Mood[];

// In the order the buttons appear.
export const MOVES = [
  { id: "smile", label: "Smile", kind: "once", hint: "friendly, pleased", core: true, face: true },
  { id: "nod", label: "Nod", kind: "once", hint: "yes, agreement", core: true, listens: true, heard: /\b(?:exactly|i agree|totally agree|for sure|absolutely(?! not)|that's right)\b/ },
  { id: "angry", label: "Scowl", kind: "once", hint: "a quick mock scowl" },
  { id: "winkRight", label: "Wink", kind: "once", hint: "a joke, a shared secret", core: true, face: true },
  { id: "winkLeft", label: "Wink left", kind: "once", hint: "a joke, a shared secret", core: true, face: true, hidden: true },
  { id: "blink", label: "Blink", kind: "once", hint: "a plain blink", core: true, face: true },
  { id: "doubleBlink", label: "Double blink", kind: "once", hint: "mild disbelief", core: true, face: true },
  { id: "tilt", label: "Tilt", kind: "once", hint: "sympathy or a question", core: true, listens: true },
  { id: "shake", label: "Shake", kind: "once", hint: "no, disagreement", core: true, heard: /\b(?:absolutely not|nope|not a chance)\b/ },
  { id: "lookAround", label: "Look around", kind: "once", hint: "searching, being somewhere new", core: true },
  { id: "surprised", label: "Surprised", kind: "once", hint: "a surprise", core: true },
  { id: "think", label: "Think", kind: "once", hint: "working something out", core: true },
  { id: "squint", label: "Squint", kind: "once", hint: "doubt, a closer look", core: true },
  { id: "listen", label: "Listen", kind: "once", hint: "listening closely", listens: true },
  { id: "leanIn", label: "Lean in", kind: "once", hint: "someone confides in you or you ask to hear more", core: true, listens: true, heard: /\b(?:guess what|between (?:you and me|us)|don't tell anyone)\b/ },
  { id: "tongueOut", label: "Tongue out", kind: "once", only: "person", hint: "being silly or grossed out" },
  { id: "tonguePlayful", label: "Playful tongue", kind: "once", only: "person", hint: "teasing, just kidding", heard: /\b(?:just kidding|gotcha)\b/ },
  { id: "pucker", label: "Pucker", kind: "once", only: "person", hint: "a selfie face or a goodbye kiss" },
  { id: "biteLip", label: "Bite lip", kind: "once", only: "person", ask: true, hint: "tuck the lower lip under the front teeth", say: ["bite your lip", "bite your lower lip", "bite your bottom lip", "lip bite", "lower lip bite"] },
  { id: "pout", label: "Pout", kind: "once", only: "person", ask: true, hint: "sad eyes and a protruding lower lip", say: ["sad pout", "pout your lips", "pouty face"] },
  { id: "puffCheeks", label: "Puff cheeks", kind: "once", only: "person", hint: "being full, holding your breath, a silly face" },
  { id: "spin", label: "Spin", kind: "once", only: "lumi", hint: "celebrating, showing off", say: ["twirl"], heard: /\b(?:hooray|we did it|woo ?hoo)\b/ },
  { id: "wave", label: "Wave", kind: "once", only: "baymax", hint: "hello and goodbye", heard: /^(?:hi|hey|hello|bye)\b|\b(?:goodbye|bye bye|see you (?:later|soon|tomorrow))\b/ },
  { id: "fistBump", label: "Fist bump", kind: "once", only: "baymax", hint: "well done, teamwork", heard: /\b(?:we did it|nailed it|nice work|good job)\b/ },
  { id: "hug", label: "Hug", kind: "once", only: "baymax", hint: "comfort, affection", heard: /\b(?:need a hug|big hug|sending (?:you )?(?:a |big )?hugs?)\b/ },
  { id: "sleep", label: "Sleep", kind: "loop", hint: "falls asleep", ask: true },
  { id: "headBob", label: "Head bob", kind: "loop", hint: "music, dancing, a good beat", say: ["dance", "little dance", "bob your head"], heard: /\b(?:let's dance|love this song|this beat|turn it up)\b/ },
  { id: "sway", label: "Sway", kind: "loop", hint: "slow music, singing, a lullaby", say: ["slow dance", "sway side to side"], heard: /\b(?:slow dance|lullaby)\b/ },
  { id: "bounce", label: "Bounce", kind: "loop", hint: "big excitement, celebrating with someone", say: ["bounce up and down", "jump up and down"], heard: /\b(?:so excited|i got the job|let's party)\b/ },
  { id: "breathLight", label: "Light breath", kind: "breath", hint: "settling down", say: ["breathe", "breathe with me"] },
  { id: "breathMid", label: "Mid breath", kind: "breath", hint: "breathing with someone to calm them", say: ["take a deep breath", "deep breath", "breathe deeply"], heard: /\bdeep breath\b/ },
  { id: "breathHeavy", label: "Heavy breath", kind: "breath", hint: "out of breath after exercise", say: ["breathe hard", "pant"] },
] as const satisfies readonly Move[];

export type MoodId = typeof MOODS[number]["id"];
export const MOOD_LABELS = Object.fromEntries(MOODS.map(m => [m.id, m.label])) as Record<MoodId, string>;
export type MoveId = typeof MOVES[number]["id"];
export type BreathMove = Extract<typeof MOVES[number], { kind: "breath" }>["id"];
type Listed = Move & { id: MoveId };

/** Everything this style can do. */
export const movesFor = (style: string): Listed[] => (MOVES as readonly Listed[]).filter(m => !m.only || m.only === style);
/** What it may choose by itself. With Auto off that is the small everyday set. */
export const choices = (style: string, auto: boolean): Listed[] => movesFor(style).filter(m => !m.ask && (auto || m.core));
export const moodChoices = (auto: boolean): (Mood & { id: MoodId })[] =>
  (MOODS as readonly (Mood & { id: MoodId })[]).filter(m => !m.ask && (auto || m.core));

export const findMove = (id: unknown, style?: string): Listed | undefined =>
  (style === undefined ? MOVES as readonly Listed[] : movesFor(style)).find(m => m.id === id);

const plain = (text: string): string => text.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();
const ASK = /^(?:do|give me|show me|play|start|make|try)\s+(?:(?:a|an|the|your|some|me a)\s+)?/;

/** A move asked for by name: "sway", "do a head bob". */
export function namedMove(text: string, style: string): Listed | undefined {
  const said = plain(text), bare = said.replace(ASK, "");
  return movesFor(style).find(m => [m.label.toLowerCase(), ...(m.say ?? [])].some(name => name === said || name === bare));
}
/** A move that ordinary words call for. */
export function heardMove(text: string, style: string): Listed | undefined {
  const said = plain(text);
  return choices(style, true).find(m => m.heard?.test(said));
}
/** A short spoken answer to "what moves do you know?" The style's own moves come first. */
export function moveNames(style: string, most = 6): string {
  const own = movesFor(style).filter(m => !m.hidden && m.kind !== "breath");
  const names = [...own.filter(m => m.only), ...own.filter(m => !m.only && !m.core), ...own.filter(m => m.core)]
    .slice(0, most).map(m => m.label.toLowerCase());
  return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
}
