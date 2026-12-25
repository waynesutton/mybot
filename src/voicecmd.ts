// 1.22.8 (Wayne): spoken commands for every face control in Chat. Pure parsing, no DOM: live.ts runs the commands it returns.
import type { AssistState, FeelingId, GestureId, StyleId } from "./engine";
// Node runs this file directly in tests, so the import keeps its extension.
import { MOOD_LABELS, namedMove, type MoveId } from "../shared/moves.ts";

export type Cmd =
  | { k: "gesture"; g: MoveId; label: string; feeling?: FeelingId }
  | { k: "feeling"; f: FeelingId; label: string; gesture?: GestureId }
  | { k: "state"; s: AssistState | null; label: string }
  | { k: "look"; x: number; y: number; label: string }
  | { k: "eyes"; closed: boolean; label: string }
  | { k: "mouth"; on: boolean; label: string }
  | { k: "sleep"; on: boolean; label: string }
  | { k: "style"; id: StyleId | "next"; label: string }
  | { k: "bg"; op: "next" | "on" | "off" | "name"; name?: string; label: string };

export interface BgName { id: string; name: string }
export interface Parsed { cmds: Cmd[]; rest: string }

const LEAD = /^(?:hey |hi |hello |ok |okay |so |um |uh |well |and |now |then |also |yo |avatar |emily |broski |bro |buddy |please |pls |can you |could you |would you |will you |can u |could u |would u |can you please |could you please |would you please |i want you to |i need you to |i would like you to |i'd like you to |go ahead and |just |try to |try and |let's see you |lets see you |let me see you |let me see |show me how you |i'd like to see you |i want to see you |why don't you |why dont you |you should |you can |you could |you might |kindly |if you can |if you could |i wanna see you |wanna |i wanna |gonna |lemme see you |lemme see )/;
const TRAIL = / (?:please|pls|for me|now|right now|again|for a second|for a sec|for a moment|thanks|thank you|ok|okay|buddy|bro|avatar|emily|broski|there|here|too|real quick|quickly|if you can|if you could)$/;
const NOT_CMD = /^(?:i |i'm |im |my |it's |its |you're |you are |youre |that's |thats |this |what |how |why |who |where |when |is |are |do you |did you |does |was |were |have you |has |we |they |he |she |there's |let's |lets )/;

export const ACKS = ["Sure.", "Like this?", "You got it.", "Okay."];
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s: string): string => s.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");

const FEEL_WORDS: Record<FeelingId, string[]> = {
  calm: ["calm", "calm down", "relaxed", "relax", "chill", "neutral", "normal", "serene", "peaceful", "at ease"],
  warm: ["warm", "kind", "caring", "loving", "friendly", "gentle", "sweet", "affectionate", "tender"],
  curious: ["curious", "interested", "intrigued", "inquisitive", "nosy"],
  thinking: ["thinking", "thoughtful", "pensive", "contemplative", "pondering"],
  unsure: ["unsure", "uncertain", "doubtful", "hesitant", "not sure"],
  delighted: ["happy", "delighted", "joyful", "glad", "cheerful", "pleased", "joyous", "thrilled", "overjoyed", "elated", "ecstatic", "in a good mood", "playful"],
  startled: ["startled", "shocked", "alarmed", "surprised", "astonished", "stunned"],
  amazed: ["amazed", "in awe", "awestruck", "wowed"], indignant: ["indignant", "offended", "appalled", "affronted"],
  confused: ["confused", "puzzled", "perplexed"], sleepy: ["sleepy", "drowsy"], excited: ["excited"],
  bored: ["bored"], laughing: ["laughing", "laugh"], proud: ["proud"], relieved: ["relieved"],
  worried: ["worried", "concerned"], disgusted: ["disgusted"], unimpressed: ["unimpressed"],
  realHappy: ["real happy"], happyPlus: ["happy plus"],
  furious: ["furious", "enraged", "livid", "very angry", "really angry"],
  angry: ["angry", "mad", "grumpy", "annoyed", "irritated", "upset"],
  stern: ["stern", "serious", "strict"],
  scream: ["scream", "screaming", "yell", "yelling"],
  skeptical: ["skeptical", "sceptical", "suspicious", "unconvinced"],
  afraid: ["afraid", "scared", "frightened", "spooked", "terrified", "fearful"],
  bashful: ["bashful"], flirty: ["flirty"], smitten: ["smitten"], softSmile: ["soft smile", "gentle smile", "closed smile"], smirk: ["smirk", "smirking"], cry: ["cry", "crying"],
  deflated: ["deflated", "sad", "disappointed", "glum", "defeated", "unhappy", "depressed", "gloomy", "sulky", "tired", "bummed", "heartbroken"],
  listening: [],
};
const FEEL_PRE = "(?:(?:be|look|feel|act|get|go|seem|show me|show|make a|make an|make|do a|do an|do|put on a|put on|give me a|give me an|give me|try to be|try to look|try|turn|sound|become|have a|have an|have|pull a|wear a|wear an)\\s+)?(?:(?:a|an|more|very|so|really|super|extra|little|a little|a bit|kind of|sort of|slightly|totally|just|bit|truly|pretty|quite)\\s+)*";
const FEEL_TAIL = "(?:\\s+(?:face|look|expression|mood|please|state|mode|emotion|feeling))*$";
const FEEL_RES: { f: FeelingId; re: RegExp }[] = (Object.keys(FEEL_WORDS) as FeelingId[]).filter((f) => FEEL_WORDS[f].length)
  .map((f) => ({ f, re: new RegExp("^" + FEEL_PRE + "(?:" + FEEL_WORDS[f].slice().sort((a, b) => b.length - a.length).map(esc).join("|") + ")" + FEEL_TAIL) }));

const G_PRE = "^(?:(?:do|give me|show me|make|try|let me see|take|flash|throw)\\s+)?(?:(?:a|an|the|your|that|one|some|me a|me an)\\s+)*";
const gre = (words: string, tail = 3): RegExp => new RegExp(G_PRE + "(?:" + words + ")(?:\\s+\\S+){0," + tail + "}$");

const STATE_WORDS: Record<string, AssistState | null> = {
  idle: null, loading: "loading", searching: "searching", thinking: "thinking", enter: "enter", listening: "listening", speaking: "speaking",
  typing: "typing", reading: "reading", done: "done", error: "error", offline: "offline", waiting: "waiting",
};
const CORE_STATE = new Set(["idle", "loading", "searching", "enter", "listening"]);
const STATE_RE = new RegExp("^(?:(?:go|be|show|do|act|start|keep|play|switch to|enter|set|put|get|go back|back|back to|return to|reset)(?: back)?(?: into| to| in| on)?(?: the)?(?: like)?(?: you're| you are| you)?\\s+)?(?:the )?(" + Object.keys(STATE_WORDS).join("|") + ")(?:\\s+(state|mode|animation))?$");
const STATE_RE2 = new RegExp("^(?:set )?(?:the )?state(?: to| as)? (" + Object.keys(STATE_WORDS).join("|") + ")$");

const STYLE_NAMES: [string, StyleId][] = [
  ["gloss", "broski"], ["emily 3d", "broski"], ["emily", "broski"], ["broski 3d", "broski"], ["broski", "broski"],
  ["visi", "visi"], ["vizzy", "visi"], ["blue glow", "visi"], ["clay", "clay"], ["feelings", "feelings"],
  ["feeling", "feelings"], ["flat", "joystick"], ["joystick", "joystick"], ["glossy", "broski"], ["lumi", "lumi"], ["lumie", "lumi"], ["loomy", "lumi"], ["sila", "sila"], ["silla", "sila"], ["seela", "sila"], ["scylla", "sila"], ["orb", "orb"], ["orb color", "orb"], ["orb colour", "orb"],
  ["alloy", "alloy"], ["robot", "alloy"], ["silver robot", "alloy"], ["visor", "visor"], ["black visor", "visor"],
  ["baymax", "baymax"], ["bay max", "baymax"], ["big hero six", "baymax"], ["big hero 6", "baymax"],
  ["orrivu", "orrivu"], ["black visor robot", "orrivu"], ["aumi", "aumi"], ["yellow robot", "aumi"],
  ["2x", "2x"], ["2 x", "2x"], ["two x", "2x"], ["knit robot", "2x"],
  ["people", "person"], ["person", "person"],
];
const STYLE_LABEL: Record<StyleId, string> = { broski: "Gloss", visi: "Visi", clay: "Clay", feelings: "Feelings", joystick: "Flat", alloy: "Alloy", orb: "Orb", visor: "Visor", person: "People", baymax: "Baymax", lumi: "Lumi", sila: "Sila", "2x": "2x", orrivu: "Orrivu", aumi: "Aumi" };
const STYLE_ALT = STYLE_NAMES.map(([n]) => esc(n)).sort((a, b) => b.length - a.length).join("|");
const STYLE_RE = new RegExp("^(?:(?:switch|change|go|swap|turn|set|flip|jump|move|show|use|give|try|be|become|look like|put on|pick|select|choose|make it|make yourself|make you)(?: it| yourself| him| me| back| over| the style)?(?: back)?(?: over)?(?: to| into| as)?\\s+)?(?:the |a |an |your )?(" + STYLE_ALT + ")(?: style| look| finish| avatar| version| mode| theme)$|^(?:(?:switch|change|go|swap|turn|set|flip|jump|move)(?: it| yourself| him| me| back| over)?(?: back)?(?: over)?(?: to| into| as)\\s+)(?:the |a |an |your )?(" + STYLE_ALT + ")$|^(?:show|use|try|be|become|pick|select|choose|give)(?: me)?(?: the| a| an| your)?\\s+(" + STYLE_ALT + ")$");
const STYLE_NEXT = /^(?:(?:change|switch|swap|next|new|another|different|other|cycle|shuffle|flip)(?: to)?(?: the| your| a)?(?: different| new| next| another| other)? ?style|(?:change|switch|swap|try|show|give me|go to)(?: me)?(?: to)?(?: a| the| your)? ?(?:different|new|next|another|other) (?:style|look|avatar|version))$/;

const LOOK_VERB = /^(?:look|glance|gaze|stare|turn|move|point|face|swing|roll|aim|eyes|lift|raise|lower|drop|tip)\b(.*)$/;
const FILLER_RE = /\b(?:up|down|left|right|upward|upwards|downward|downwards|to|the|a|an|bit|little|slightly|your|head|eyes|eye|gaze|face|and|over|toward|towards|at|me|camera|screen|straight|forward|forwards|ahead|center|centre|front|back|ceiling|sky|floor|ground|above|below|high|low|all|way|slowly|quickly|more|again|just|side|direction|corner|so|can|see|you|us|please|now|into|in|on|of)\b/g;
function dirs(r: string): { x: number; y: number; words: string[]; center: boolean } {
  let x = 0, y = 0; const words: string[] = [];
  if (/\b(?:up|upward|upwards|ceiling|sky|above|high)\b/.test(r)) { y += 0.9; words.push("up"); }
  if (/\b(?:down|downward|downwards|floor|below|ground|low)\b/.test(r)) { y -= 0.9; words.push("down"); }
  if (/\bleft\b/.test(r)) { x -= 0.9; words.push("left"); }
  if (/\bright\b/.test(r)) { x += 0.9; words.push("right"); }
  const center = !words.length && /\b(?:straight|forward|forwards|ahead|center|centre|front|back|at me|at the camera|at the screen|at us|at you)\b/.test(r);
  return { x, y, words, center };
}

/** Turn one spoken phrase into face-control commands. Anything it can't read as a command comes back in rest, for the normal reply. */
export function parseVoiceCommands(raw: string, bgs: BgName[] = [], style?: StyleId): Parsed {
  const cmds: Cmd[] = []; const rest: string[] = [];
  const bgAlt = bgNames(bgs);
  const bgRe = bgAlt ? new RegExp("^(?:(?:change|switch|go|set|swap|turn|put|show|use|give me|try|pick|select|choose|make it|set the|switch the|change the)(?: it| the background| your background| background| the backdrop)?(?: back)?(?: to| into)?\\s+|show me\\s+|(?:background|backdrop)\\s+)?(?:the |a |an )?(" + bgAlt + ")(?: background| backdrop| bg)?$") : null;
  const segs = raw.split(/[,.;!?]+|\s+(?:and then|then|also)\s+|\s+and\s+(?!(?:to )?(?:the )?(?:up|down|left|right)\b)/i);
  for (const seg of segs) {
    let s = seg.toLowerCase().replace(/\bhappy\s*\+/g, "happy plus").replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();
    if (!s) continue;
    // Speech recognition can split the name into two words or add a comma after it.
    if (style === "baymax" && !STYLE_RE.test(s)) s = s.replace(/^(?:hey )?bay ?max(?: |$)/, "");
    // Keep legacy look names when parsing a style command.
    for (let i = 0; i < 8; i++) { const n = s.replace(LEAD, ""); if (n === s || STYLE_RE.test(s)) break; s = n; }
    for (let i = 0; i < 6; i++) { const n = s.replace(TRAIL, ""); if (n === s || STYLE_RE.test(s)) break; s = n; }
    s = s.trim();
    if (!s) continue;
    if (style === "lumi" && /^(?:spin|spin around|do a spin|give me a spin|turn around|do a twirl|twirl)$/.test(s)) {
      cmds.push({ k: "gesture", g: "spin", label: "Spin" }); continue;
    }
    if (style === "baymax" && /^(?:wave|wave hello|wave at me|wave your hand|give me a wave)$/.test(s)) {
      cmds.push({ k: "gesture", g: "wave", label: "Wave" }); continue;
    }
    if (style === "baymax" && /^(?:hug|hug me|give me a hug)$/.test(s)) {
      cmds.push({ k: "gesture", g: "hug", label: "Hug" }); continue;
    }
    if (style === "baymax" && /^(?:(?:give me|do) a )?fist ?bump(?: me)?$/.test(s)) {
      cmds.push({ k: "gesture", g: "fistBump", label: "Fist bump" }); continue;
    }
    // Only People has a tongue. In other styles the words go to the normal reply.
    if (style === "person" && /^(?:(?:please|do|make|show me|give me|pull|be) )?(?:a |an |some )?(?:playful|cheeky|silly|goofy) (?:tongue|tongue face|face with (?:your|the) tongue(?: out)?)$|^(?:wag|wiggle|waggle) (?:your|the) tongue(?: at me)?$/.test(s)) {
      cmds.push({ k: "gesture", g: "tonguePlayful", label: "Playful tongue" }); continue;
    }
    if (style === "person" && /^(?:please )?(?:stick|poke|put|push) (?:out )?(?:your|the) tongue(?: out)?(?: at me| again| for me)?$|^(?:show me|let me see) (?:your|the) tongue$|^tongue out$/.test(s)) {
      cmds.push({ k: "gesture", g: "tongueOut", label: "Tongue out" }); continue;
    }
    if (style === "person" && /^(?:please )?(?:pucker(?: up)?|(?:pucker|purse|push out) (?:up )?(?:your|the) lips|(?:(?:do|make|pull|show me|give me) )?(?:a |the |your )?(?:duck|fish|pucker) face)$/.test(s)) {
      cmds.push({ k: "gesture", g: "pucker", label: "Pucker" }); continue;
    }
    if (style === "person" && /^(?:please )?(?:(?:puff|blow)(?: (?:up|out))?(?: (?:your|the))? cheeks(?: (?:up|out))?|(?:(?:do|make|show me|give me) )?(?:a |the )?(?:puffer ?fish|chipmunk)(?: face| cheeks)?)$/.test(s)) {
      cmds.push({ k: "gesture", g: "puffCheeks", label: "Puff cheeks" }); continue;
    }
    const c = NOT_CMD.test(s + " ") ? null : one(s, bgRe, bgs, style);
    if (c?.[0].k === "style") style = c[0].id === "next" ? undefined : c[0].id;
    if (c) cmds.push(...c); else rest.push(seg.trim());
  }
  return { cmds, rest: rest.join(" ").trim() };
}
function bgNames(bgs: BgName[]): string {
  const words: string[] = [];
  const count = new Map<string, number>();
  for (const b of bgs) for (const w of b.name.toLowerCase().split(/\s+/)) if (w.length >= 4) count.set(w, (count.get(w) ?? 0) + 1);
  for (const b of bgs) { words.push(b.name.toLowerCase()); for (const w of b.name.toLowerCase().split(/\s+/)) if (w.length >= 4 && count.get(w) === 1) words.push(w); }
  words.push("hyperspace", "warp", "clouds", "cloud", "mercury", "liquid mercury", "synthwave", "synthwave dusk", "synth", "riso", "riso paper", "halftone", "chroma", "chroma key", "green screen", "dither", "pink dither", "pink");
  return Array.from(new Set(words)).sort((a, b) => b.length - a.length).map(esc).join("|");
}
const ALIAS: Record<string, string> = { hyperspace: "warp", warp: "warp", clouds: "clouds", cloud: "clouds", mercury: "mercury", "liquid mercury": "mercury", synthwave: "synth", "synthwave dusk": "synth", synth: "synth", riso: "riso", "riso paper": "riso", halftone: "halftone", chroma: "chroma", "chroma key": "chroma", "green screen": "chroma", dither: "pinkdither", "pink dither": "pinkdither", pink: "pinkdither" };
function bgId(word: string, bgs: BgName[]): { id: string; name: string } | null {
  const w = word.toLowerCase();
  const exact = bgs.find((b) => b.name.toLowerCase() === w); if (exact) return exact;
  const al = ALIAS[w]; if (al) { const b = bgs.find((x) => x.id === al); if (b) return b; }
  return bgs.find((b) => b.name.toLowerCase().split(/\s+/).includes(w)) ?? null;
}

function one(s: string, bgRe: RegExp | null, bgs: BgName[], style?: StyleId): Cmd[] | null {
  let m: RegExpMatchArray | null;
  // sleep and wake
  if (/^(?:wake(?: up)?|get up|rise and shine|wakey wakey)$/.test(s)) return [{ k: "sleep", on: false, label: "Wake up" }];
  if (/^(?:go to sleep|go to bed|sleep|take a nap|nap|fall asleep|sleep now|go night night|take a rest)$/.test(s)) return [{ k: "sleep", on: true, label: "Sleep" }];
  // eyes and mouth
  if (/^(?:close|shut)(?: up)?(?: your| the| both| those)? ?(?:eyes|eye)$|^(?:keep )?(?:your )?eyes? (?:closed|shut)$|^eyes? (?:closed|shut)$|^close them$/.test(s)) return [{ k: "eyes", closed: true, label: "Close eyes" }];
  if (/^open(?: up)?(?: your| the| both| those)? ?(?:eyes|eye)(?: back up| again| wide| up)?$|^eyes? open$|^open them$/.test(s)) return [{ k: "eyes", closed: false, label: "Open eyes" }];
  if ((m = s.match(/^(?:turn|switch|put|set|toggle)(?: your| the)? mouth (on|off)$|^mouth (on|off)$|^(?:turn|switch) (on|off)(?: your| the)? mouth$/))) { const on = (m[1] ?? m[2] ?? m[3]) === "on"; return [{ k: "mouth", on, label: "Mouth " + (on ? "on" : "off") }]; }
  if ((m = s.match(/^(show|add|hide|remove|get rid of|take away|use|bring back|give me|lose)(?: your| the| a)? mouth$/))) { const on = /^(show|add|use|bring back|give me)$/.test(m[1]); return [{ k: "mouth", on, label: "Mouth " + (on ? "on" : "off") }]; }
  if (/^(?:no|without)(?: a| your| the)? mouth$/.test(s)) return [{ k: "mouth", on: false, label: "Mouth off" }];
  if (/^(?:with|use)(?: a| your| the)? mouth$/.test(s)) return [{ k: "mouth", on: true, label: "Mouth on" }];
  // gestures
  if (/^(?:look|glance|gaze|scan|survey|peek)(?: all)?(?: around| about)(?: the room| you| here)?$|^look all around$/.test(s)) return [{ k: "gesture", g: "lookAround", label: "Look around" }];
  if (gre("double blink|blink twice|blink two times|two blinks|blink double|blink a couple times|blink a few times", 2).test(s)) return [{ k: "gesture", g: "doubleBlink", label: "Double blink" }];
  if (gre("blink|blinking", 3).test(s)) return [{ k: "gesture", g: "blink", label: "Blink" }];
  if ((m = s.match(gre("wink|winking", 3)))) { const left = /\bleft\b/.test(s); return [{ k: "gesture", g: left ? "winkLeft" : "winkRight", label: left ? "Wink left" : "Wink" }]; }
  if (gre("nod|nodding|say yes|agree|nod yes", 3).test(s)) return [{ k: "gesture", g: "nod", label: "Nod" }];
  if (gre("shake(?: your| ur| the)? head|shake|say no|disagree|shake it|shake no|shake your head no", 3).test(s)) return [{ k: "gesture", g: "shake", label: "Shake" }];
  if (/^(?:please )?lean (?:in|closer|forward)(?: a (?:bit|little))?(?: please)?$/.test(s)) return [{ k: "gesture", g: "leanIn", label: "Lean in" }];
  if (gre("tilt|tilt your head|tip your head|lean your head", 3).test(s)) return [{ k: "gesture", g: "tilt", label: "Tilt" }];
  if (gre("squint|squinting|narrow your eyes|narrow them", 3).test(s)) return [{ k: "gesture", g: "squint", label: "Squint" }];
  if (new RegExp("^(?:(?:do|give me|show me|make|put on|flash)\\s+)?(?:(?:a|an|the|your|that|one|some|big|little|nice|happy|wide|huge|great|cute)\\s+)*(?:smile|smiling|grin|grinning|beam|giggle|laugh)(?:\\s+\\S+){0,4}$").test(s) || /^(?:smile|grin)(?: big| wide| more| again| a little)?$/.test(s)) return [{ k: "gesture", g: "smile", label: "Smile", feeling: "delighted" }];
  // People can pout briefly without replacing a selected mood.
  if (style === "person") {
    const action = namedMove(s.replace(/^please /, ""), style);
    if (action?.id === "pout" || action?.id === "biteLip") return [{ k: "gesture", g: action.id, label: action.label }];
  }
  if (/^(?:frown|pout|sulk|sigh|scowl)(?:\s+\S+){0,2}$|^(?:a |the |your )?(?:frown|pout|sad face)$/.test(s)) return [{ k: "feeling", f: /scowl/.test(s) ? "angry" : "deflated", label: "Frown" }];
  if (/^(?:think|ponder|hmm+|let me think|think about it|think hard|think for a (?:second|sec|moment))(?:\s+\S+){0,2}$|^(?:a |the |your )?(?:thinking face|thinking pose)$/.test(s)) return [{ k: "feeling", f: "thinking", label: "Think", gesture: "think" }];
  if (/^(?:gasp|be surprised|look surprised|act surprised|get surprised|surprised|surprise|be shocked|look shocked)$|^(?:do|give me|show me|make|put on)(?: a| an| the)? (?:surprised|surprise|shocked)(?: face| look| expression)?$|^(?:a |the )?(?:surprised|shocked) (?:face|look|expression)$/.test(s)) return [{ k: "feeling", f: "startled", label: "Surprised", gesture: "surprised" }];
  // states
  const st = s.match(STATE_RE2) ?? s.match(STATE_RE);
  if (st) {
    const word = st[1]; const suffix = st[2] ?? (STATE_RE2.test(s) ? "state" : "");
    const hasPrefix = !new RegExp("^(?:the )?" + word + "(?:\\s+(?:state|mode|animation))?$").test(s);
    const core = CORE_STATE.has(word);
    if (word === "thinking" && !suffix) { /* a feeling, below */ }
    else if (word === "listening" && !suffix && !hasPrefix) return [{ k: "state", s: "listening", label: "Listening" }, { k: "gesture", g: "listen", label: "Listen" }];
    else if (core || suffix || hasPrefix) return [{ k: "state", s: STATE_WORDS[word], label: cap(word) + " state" }];
  }
  if (/^(?:listen(?: to me| up| carefully| closely| now| here)?|hear me out|pay attention)$/.test(s)) return [{ k: "state", s: "listening", label: "Listening" }, { k: "gesture", g: "listen", label: "Listen" }];
  if (/^(?:press|hit|push|tap|do|show)(?: the)? enter(?: key| button)?$/.test(s)) return [{ k: "state", s: "enter", label: "Enter state" }];
  if (/^(?:stop|clear|end|cancel|exit|leave)(?: the| that| this| your)?(?: state| loading| searching| animation)?$|^(?:reset|clear)(?: the| your)? state$/.test(s) && /state|loading|searching|animation/.test(s)) return [{ k: "state", s: null, label: "Idle" }];
  // look direction (only when the rest of the phrase is direction words, so "look up the weather" is left alone)
  if ((m = s.match(LOOK_VERB))) {
    const verb = s.split(" ")[0]; const r = m[1].trim();
    const d = dirs(" " + r + " ");
    const left = r.replace(FILLER_RE, " ").replace(/\s+/g, " ").trim();
    const eyeVerb = /^(?:look|glance|gaze|stare|eyes)$/.test(verb);
    const dirFirst = /^(?:your )?(?:head |eyes |gaze |face )?(?:over )?(?:to )?(?:the )?(?:up|down|left|right|upward|downward|upwards|downwards)\b/.test(r);
    if (left === "" && (d.words.length || (d.center && eyeVerb)) && (eyeVerb || dirFirst)) return [{ k: "look", x: d.x, y: d.y, label: d.words.length ? "Look " + d.words.join(" ") : "Look center" }];
  }
  if (/^(?:eyes|gaze|head|your head) (?:up|down|left|right)$/.test(s)) { const d = dirs(s); return [{ k: "look", x: d.x, y: d.y, label: "Look " + d.words.join(" ") }]; }
  if (/^(?:reset|center|centre|recenter)(?: your)?(?: gaze| eyes| head| look| face)$/.test(s)) return [{ k: "look", x: 0, y: 0, label: "Look center" }, { k: "eyes", closed: false, label: "Open eyes" }, { k: "feeling", f: "calm", label: "Calm" }];
  // styles
  if (STYLE_NEXT.test(s)) return [{ k: "style", id: "next", label: "Next style" }];
  if ((m = s.match(STYLE_RE))) {
    const nm = (m[1] ?? m[2] ?? m[3] ?? "").replace(/^the /, ""); const hit = STYLE_NAMES.find(([n]) => n === nm);
    if (hit) return [{ k: "style", id: hit[1], label: hit[1] === "orb" ? "Orb colour" : STYLE_LABEL[hit[1]] + " style" }];
  }
  // backgrounds
  if (/^(?:(?:change|switch|swap|next|new|another|different|other|cycle|shuffle|flip|try|show me|give me)(?: to)?(?: the| your| a| me a)?(?: different| new| next| another| other)? ?(?:background|backdrop|backgrounds|bg)|(?:next|new|another|different) (?:background|backdrop|bg))$/.test(s)) return [{ k: "bg", op: "next", label: "Change background" }];
  if (/^(?:(?:turn|switch|put|set|toggle)(?: the| your)? (?:background|backdrop|bg) off|(?:turn|switch|toggle) off(?: the| your)? (?:background|backdrop|bg)|(?:no|remove|hide|clear|kill|lose|drop|get rid of|take away)(?: the| your)? (?:background|backdrop|bg)|(?:background|backdrop|bg) off)$/.test(s)) return [{ k: "bg", op: "off", label: "Background off" }];
  if (/^(?:(?:turn|switch|put|set|toggle)(?: the| your)? (?:background|backdrop|bg) on|(?:turn|switch|toggle) on(?: the| your)? (?:background|backdrop|bg)|(?:show|add|bring back|restore|give me)(?: the| your| a)? (?:background|backdrop|bg)|(?:background|backdrop|bg) on)$/.test(s)) return [{ k: "bg", op: "on", label: "Background on" }];
  if (bgRe && (m = s.match(bgRe))) { const b = bgId(m[1], bgs); if (b && m[0].length > m[1].length) return [{ k: "bg", op: "name", name: b.id, label: b.name + " background" }]; }
  // feelings last (strict, whole phrase)
  for (const { f, re } of FEEL_RES) {
    if (re.test(s)) {
      if (f === "thinking") return [{ k: "feeling", f, label: "Think", gesture: "think" }];
      if (f === "startled" && /surprised|astonished|stunned|shocked/.test(s)) return [{ k: "feeling", f, label: "Surprised", gesture: "surprised" }];
      return [{ k: "feeling", f, label: MOOD_LABELS[f] }];
    }
  }
  // Every other move answers to its name, including ones added later.
  const move = namedMove(s, style ?? "");
  return move ? [{ k: "gesture", g: move.id, label: move.label }] : null;
}
