// Browser-only text mood analysis for "Emote with me". No network, no keys: a weighted lexicon plus emoji, emoticon,
// punctuation, ALL CAPS, intensifier and negation cues, applied to the latest phrase (sentence) of the text.
import type { FeelingId, GestureId } from "./engine";

export type Axis = "joy" | "warm" | "anger" | "sad" | "surprise" | "curious" | "think" | "unsure" | "playful" | "agree" | "calm" | "listen" | "stern" | "furious" | "scream" | "skeptical" | "afraid";
export type Scores = Record<Axis, number>;
const AXES: Axis[] = ["scream", "furious", "afraid", "skeptical", "stern", "anger", "surprise", "sad", "joy", "warm", "playful", "think", "unsure", "curious", "listen", "agree", "calm"]; // tie-break order

export interface Expression {
  axis: Axis | "neutral"; feeling: FeelingId; gesture: GestureId | null; extra: GestureId | null;
  label: string; level: 0 | 1 | 2 | 3;
}
export interface Mood extends Expression { phrase: string; terminal: string; typedEmoji: string[]; scores: Scores }

const zero = (): Scores => ({ joy: 0, warm: 0, anger: 0, sad: 0, surprise: 0, curious: 0, think: 0, unsure: 0, playful: 0, agree: 0, calm: 0, listen: 0, stern: 0, furious: 0, scream: 0, skeptical: 0, afraid: 0 });

const LEXICON: Record<Axis, string> = {
  stern: "stern:2.4 sternly:2.2",
  furious: "furious:3 livid:3 enraged:3",
  scream: "scream:3 screaming:3 yelled:2.5 yelling:2.8",
  skeptical: "skeptical:2.6 sceptical:2.6 unconvinced:2.4 suspicious:2",
  afraid: "afraid:2.4 scared:2.4 frightened:2.5 terrified:3",
  joy: "happy:2 glad:1.6 great:1.8 good:1 awesome:2.2 amazing:2.2 wonderful:2.2 fantastic:2.2 excellent:2 yay:2.4 woo:2 woohoo:2.4 hooray:2.4 hurray:2.4 yippee:2.4 excited:2.2 exciting:1.8 fun:1.6 cool:1.4 nice:1.3 best:1.6 win:1.6 won:1.6 celebrate:2 party:1.8 congrats:2.2 congratulations:2.2 thrilled:2.4 delighted:2.4 joy:2 smile:1.6 laugh:1.6 enjoy:1.6 pleased:1.6 proud:1.8 brilliant:2 perfect:2 beautiful:1.8 fabulous:2.2 glorious:2 lovely:1.4 sweet:1.2 neat:1.2 epic:1.8 stoked:2.2 pumped:2.2 hyped:2.2 bliss:2 birthday:1.4 hi:1 hello:1 hey:1 heya:1 hiya:1 greetings:1 morning:0.8 yes:0.6 lol:1.4 haha:1.4 hehe:1.2 lmao:1.6 rofl:1.6 funny:1.4 hilarious:1.8 success:1.6 finally:0.8 lucky:1.4 blessed:1.4 treat:1 good:1",
  warm: "love:2.2 loved:2 loving:2 adore:2.2 care:1.4 thanks:1.8 thank:1.8 thx:1.6 grateful:2 appreciate:1.8 appreciated:1.8 hug:2 hugs:2 kind:1.4 friend:1.2 friends:1.2 miss:1.2 cozy:1.6 heart:1.6 dear:1.4 sweetheart:2 kiss:1.8 bless:1.6 welcome:1.4 cute:1.6 aww:2 awww:2 precious:1.8 sweet:1 lovely:1.2 comfort:1.4 gentle:1",
  anger: "angry:2.4 mad:2.2 hate:2.6 hated:2.4 annoyed:1.8 annoying:1.8 irritated:1.8 rage:3 pissed:2.6 damn:1.8 hell:1.4 stupid:1.8 idiot:2.2 terrible:1.8 awful:1.8 worst:2 disgusting:2.2 ugh:1.6 stop:1.2 shut:1.6 unacceptable:2 outraged:3 wtf:2.4 ridiculous:1.8 unfair:1.8 frustrated:2 frustrating:2 argh:2 grr:2 crap:1.6 screw:1.6 sucks:1.8 hateful:2.4 jerk:1.8 fed:0.8 enough:0.8 liar:2 betrayed:2.2 trash:1.6 garbage:1.6 infuriating:2.6 mean:0.8",
  sad: "sad:2.2 unhappy:2 depressed:2.6 cry:2 crying:2.2 cried:2 sorry:1.2 lonely:2.2 tired:1.4 exhausted:1.8 bored:1.4 disappointed:2 disappointing:1.8 hurt:1.8 heartbroken:2.8 lost:1.2 hopeless:2.4 gloomy:1.8 down:1 grief:2.4 upset:1.8 bad:1.2 worse:1.4 fail:1.6 failed:1.6 failure:1.8 alone:1.6 rough:1.2 miserable:2.4 sigh:1.4 meh:1.2 unfortunately:1.2 regret:1.8 sadly:1.8 tears:1.8 sorrow:2.2 deflated:2 defeated:2.2 drained:1.8 empty:1.6 missing:1.2 broke:1 pain:1.6 painful:1.6 sick:1",
  surprise: "wow:2.2 whoa:2.2 omg:2.4 surprise:2 surprised:2 shocked:2.4 shocking:2 unbelievable:2.2 incredible:1.8 insane:1.8 crazy:1.4 sudden:1.4 suddenly:1.6 gosh:1.8 yikes:2 oops:1.6 jeez:1.6 holy:1.8 unexpected:1.6 boom:1.4 gasp:2.2 wait:1 whaaat:2.2 what:0.3 seriously:1 really:0.5 spooky:1.2",
  curious: "why:1 how:0.9 who:0.7 where:0.7 when:0.6 which:0.6 wonder:1.8 curious:2.2 interesting:1.6 explain:1.2 ask:1 question:1.2 discover:1.2 explore:1.4 learn:1.2 what:0.8 whats:0.9 research:1 mystery:1.4 clue:1.2 secret:0.8 fascinating:1.8",
  think: "hmm:2 hm:1.6 think:1.6 thinking:1.8 thought:1.2 consider:1.6 ponder:2 maybe:1.2 perhaps:1.2 idea:1.4 plan:1 figure:1.2 decide:1.4 decision:1.4 analyze:1.6 calculate:1.6 reason:1.2 remember:1.2 imagine:1.4 theory:1.2 solve:1.2 puzzle:1.4 brainstorm:1.8 reflect:1.6 hypothesis:1.4 compute:1.4 debug:1.2",
  unsure: "unsure:2.4 uncertain:2.4 doubt:2 doubtful:2 confused:2.2 confusing:1.8 hesitate:1.8 idk:2.4 dunno:2.4 guess:1.4 perhaps:0.8 maybe:1.4 might:1 possibly:1.2 probably:0.8 somewhat:1 kinda:1.2 sorta:1.2 worried:1.6 nervous:1.8 anxious:2 hesitant:2 torn:1.8 eh:1 um:1.4 uh:1.2 umm:1.4 dubious:1.8",
  playful: "lol:1.4 lmao:1.4 rofl:1.4 haha:1.2 hehe:1.8 jk:2.4 kidding:2 joking:1.8 wink:2.4 tease:1.8 teasing:1.8 naughty:1.8 sneaky:1.8 mischief:2 heh:1.4 ahem:1.2 psst:1.8 flirt:2 cheeky:2 playful:2 prank:2 gotcha:1.6 bet:0.8",
  agree: "yes:1.8 yeah:1.6 yep:1.6 yup:1.6 sure:1.2 ok:1.2 okay:1.2 agree:2 agreed:2 right:0.8 exactly:2 absolutely:1.8 definitely:1.8 correct:1.4 true:1.2 totally:1.4 indeed:1.6 alright:1.2 deal:1.4 understood:1.6 roger:1.4 copy:1 affirmative:1.8 yea:1.6 ya:1.2",
  calm: "calm:2 peaceful:2 relax:2 relaxed:2 chill:1.8 quiet:1.4 serene:2 steady:1.2 breathe:1.8 zen:2 fine:0.6 slow:0.8 easy:0.8 patient:1.4 stillness:1.8 tranquil:2 mellow:1.8 rest:1.2",
  listen: "listen:2 listening:2 hear:1.4 hearing:1.4 continue:1.2 attention:1.2 ears:1.6 speak:1 tell:0.8 talk:0.8 share:0.8 describe:1",
};

// word -> [axis, weight][]
const INDEX = new Map<string, [Axis, number][]>();
for (const axis of Object.keys(LEXICON) as Axis[]) {
  for (const part of LEXICON[axis].split(/\s+/)) {
    if (!part) continue;
    const [w, v] = part.split(":"); const list = INDEX.get(w) ?? [];
    if (!list.some((e) => e[0] === axis)) list.push([axis, parseFloat(v)]);
    INDEX.set(w, list);
  }
}

const NEGATORS = new Set(["not", "no", "never", "dont", "don't", "doesnt", "doesn't", "didnt", "didn't", "isnt", "isn't", "wasnt", "wasn't", "cant", "can't", "wont", "won't", "wouldnt", "wouldn't", "couldnt", "couldn't", "shouldnt", "shouldn't", "arent", "aren't", "aint", "ain't", "without", "hardly", "nothing", "neither", "nor"]);
const NEG_MAP: Partial<Record<Axis, [Axis, number]>> = {
  stern: ["calm", .7], furious: ["calm", 1], scream: ["calm", .8], skeptical: ["calm", .7], afraid: ["calm", 1],
  joy: ["sad", 0.8], warm: ["sad", 0.5], agree: ["sad", 0.6], anger: ["calm", 1], sad: ["calm", 0.8], surprise: ["calm", 0.8],
  curious: ["calm", 0.6], think: ["unsure", 0.8], unsure: ["calm", 0.8], playful: ["calm", 0.6], calm: ["unsure", 0.8], listen: ["calm", 0.6],
};
const INTENSIFIERS = new Map<string, number>([["very", 1.4], ["so", 1.3], ["really", 1.3], ["super", 1.4], ["extremely", 1.6], ["totally", 1.2], ["absolutely", 1.4], ["incredibly", 1.5], ["truly", 1.2], ["too", 1.1], ["such", 1.2], ["insanely", 1.5], ["freaking", 1.4], ["slightly", 0.6], ["bit", 0.7], ["little", 0.7], ["somewhat", 0.7], ["barely", 0.5], ["almost", 0.8]]);

type Add = Partial<Scores>;
const PHRASES: [RegExp, Add][] = [
  [/\bnot sure\b|\bnot certain\b|\bno idea\b|\bdon'?t know\b|\bwho knows\b|\bi guess\b|\bnot convinced\b/g, { unsure: 2.4 }],
  [/\bkind of\b|\bsort of\b/g, { unsure: 1.2 }],
  [/\bjust kidding\b|\bjust joking\b/g, { playful: 2.6 }],
  [/\bcan'?t wait\b/g, { joy: 2.2 }],
  [/\bcan'?t believe\b|\bno way\b|\boh my god\b|\boh my gosh\b|\bwhat the\b|\bholy cow\b/g, { surprise: 2.2 }],
  [/\boh no\b/g, { surprise: 1.4, sad: 1.2 }],
  [/\bnot bad\b/g, { joy: 1.2 }],
  [/\bno problem\b|\bno worries\b|\btake it easy\b|\bit'?s fine\b|\bit'?s okay\b/g, { calm: 1.8 }],
  [/\bthank you\b|\bi love\b|\bi miss you\b|\blove you\b/g, { warm: 2.2 }],
  [/\bgood morning\b|\bgood night\b|\bgood evening\b|\bwhat'?s up\b/g, { joy: 1.2 }],
  [/\blet me think\b|\blet'?s see\b|\bhow about\b|\bwhat if\b/g, { think: 2, curious: 0.6 }],
  [/\bsounds good\b|\bmakes sense\b|\bgot it\b|\bof course\b|\bfor sure\b/g, { agree: 2 }],
  [/\btell me\b|\bi'?m all ears\b|\btalk to me\b|\bsay more\b|\bgo on\b/g, { listen: 2.2 }],
  [/\bfed up\b|\bsick of\b|\btired of\b|\bback off\b|\bshut up\b/g, { anger: 2.4 }],
  [/\bfeel(?:ing)? (?:down|low|blue|empty)\b/g, { sad: 2 }],
];
const EMOTICONS: [RegExp, Add][] = [
  [/(?:^|\s)[:=]-?[)\]](?=\s|$|[.,!?])/, { joy: 1.6 }],
  [/(?:^|\s)[:=]-?D+(?=\s|$|[.,!?])/, { joy: 2 }],
  [/(?:^|\s);-?[)\]D](?=\s|$|[.,!?])/, { playful: 2.4 }],
  [/(?:^|\s):'-?\(|(?:^|\s)T[_.]T|(?:^|\s);[_.];/, { sad: 2.2 }],
  [/(?:^|\s)[:=]-?\((?=\s|$|[.,!?])/, { sad: 1.8 }],
  [/(?:^|\s)[:=]-?[/\\](?=\s|$|[.,!?])/, { unsure: 1.4 }],
  [/(?:^|\s)[:=]-?[oO](?=\s|$|[.,!?])/, { surprise: 1.8 }],
  [/>[:=]-?\(|>_</, { anger: 2.2 }],
  [/<3/, { warm: 2 }],
  [/\b[xX]D\b/, { joy: 1.4, playful: 1 }],
  [/(?:^|\s)[:=]-?[pP](?=\s|$|[.,!?])/, { playful: 1.6 }],
  [/\^[_.]?\^/, { joy: 1.8 }],
  [/[oO][_.][oO]/, { surprise: 1.6 }],
  [/-_-/, { unsure: 0.8, sad: 0.6 }],
];

const EMOJI_AXES: [string, Add][] = [
  ["😀😃😄😁😆😊🙂😎🥳🎉🎊✨😺😸🙌👏🏆💃🕺🌟⭐", { joy: 2 }],
  ["🤩", { joy: 2.2, surprise: 0.6 }],
  ["❤💛💙💚💜🧡🤍💕💖💗💓💞💝😘😻🤗☺🫶🙏🌹", { warm: 2.2 }],
  ["😍🥰", { warm: 2.4, joy: 0.6 }],
  ["😉😜😝😛😏🤪😈", { playful: 2.2 }],
  ["😂🤣😹", { joy: 1.6, playful: 1.4 }],
  ["😢😭😞😔😟😥😿💔🥺😪😓", { sad: 2.2 }],
  ["😠😡🤬👿💢😤", { anger: 2.4 }],
  ["😮😯😲😱🤯😳❗‼⁉", { surprise: 2.2 }],
  ["🤔💭🧠", { think: 2 }],
  ["🧐🤨❓❔👀", { curious: 1.8 }],
  ["😕😐😬🤷🫤😶😰😨", { unsure: 1.8 }],
  ["👍👌✅🙆✔", { agree: 1.8 }],
  ["😌😇🧘☮🌿", { calm: 2 }],
  ["😴", { sad: 0.8, calm: 1.2 }],
  ["👂", { listen: 2 }],
];
const EMOJI_MAP = new Map<string, Add>();
for (const [chars, add] of EMOJI_AXES) for (const ch of Array.from(chars)) EMOJI_MAP.set(ch, add);

// Output per axis: feeling, gesture, optional extra gesture at high intensity, floating emoji (primary first).
interface Out { feeling: [FeelingId, FeelingId]; gesture: GestureId | null; extra: GestureId | null } // feeling: [level1, level2+]
const OUT: Record<Axis, Out> = {
  stern: { feeling: ["stern", "stern"], gesture: null, extra: null },
  furious: { feeling: ["furious", "furious"], gesture: null, extra: null },
  scream: { feeling: ["scream", "scream"], gesture: null, extra: null },
  skeptical: { feeling: ["skeptical", "skeptical"], gesture: null, extra: null },
  afraid: { feeling: ["afraid", "afraid"], gesture: null, extra: null },
  joy: { feeling: ["warm", "delighted"], gesture: "smile", extra: "nod" },
  warm: { feeling: ["warm", "warm"], gesture: "smile", extra: "nod" },
  playful: { feeling: ["delighted", "delighted"], gesture: "winkRight", extra: "smile" },
  anger: { feeling: ["angry", "angry"], gesture: "squint", extra: "shake" },
  sad: { feeling: ["deflated", "deflated"], gesture: null, extra: null },
  surprise: { feeling: ["startled", "startled"], gesture: "surprised", extra: null },
  curious: { feeling: ["curious", "curious"], gesture: "listen", extra: "tilt" },
  think: { feeling: ["thinking", "thinking"], gesture: "think", extra: null },
  unsure: { feeling: ["unsure", "unsure"], gesture: "lookAround", extra: null },
  agree: { feeling: ["calm", "warm"], gesture: "nod", extra: "smile" },
  calm: { feeling: ["calm", "calm"], gesture: null, extra: null },
  listen: { feeling: ["listening", "listening"], gesture: "listen", extra: null },
};
const EXTRA_AT: Partial<Record<Axis, number>> = { joy: 3, warm: 3, playful: 2, anger: 2, sad: 9, surprise: 3, curious: 3, think: 9, unsure: 9, agree: 2, calm: 9, listen: 9 };
const LABELS: Record<FeelingId, string> = { calm: "Calm", warm: "Warm", listening: "Listening", curious: "Curious", thinking: "Thinking", unsure: "Unsure", delighted: "Delighted", startled: "Startled", angry: "Angry", deflated: "Deflated",
  stern: "Stern", furious: "Furious", scream: "Scream", skeptical: "Skeptical", afraid: "Afraid", bashful: "Bashful", flirty: "Flirty", smitten: "Smitten", cry: "Cry", softSmile: "Soft smile", smirk: "Smirk", amazed: "Amazed", indignant: "Indignant",
  confused: "Confused", sleepy: "Sleepy", excited: "Excited", bored: "Bored", laughing: "Laughing", proud: "Proud", relieved: "Relieved", worried: "Worried", disgusted: "Disgusted", unimpressed: "Unimpressed" };

/** The latest sentence/phrase of the text, with its trailing punctuation. */
export function latestPhrase(text: string): { text: string; terminal: string } {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return { text: "", terminal: "" };
  const parts = t.match(/[^.!?…]+(?:[.!?…]+|$)|[.!?…]+/g) ?? [t];
  const chunks: string[] = [];
  for (const p of parts) {
    const c = p.trim(); if (!c) continue;
    if (/^[.!?…\s]+$/.test(c) && chunks.length) chunks[chunks.length - 1] += c; else chunks.push(c);
  }
  const last = chunks[chunks.length - 1] ?? t;
  const m = last.match(/[.!?…]+$/);
  return { text: last, terminal: m ? m[0] : "" };
}

/** Every mapped or pictographic emoji typed in the text, in order. */
export function typedEmoji(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\p{Extended_Pictographic}/gu)) { const cp = m[0].codePointAt(0) ?? 0; if (cp >= 0x203c) out.push(m[0]); }
  return out;
}

const ACRONYMS = new Set(["I", "OK", "AI", "TV", "US", "UK", "PM", "AM", "ID", "UI", "UX", "PC", "OS", "DM", "FYI", "CEO"]);

function normalizeToken(tok: string): { word: string; elongated: boolean } {
  if (INDEX.has(tok) || INTENSIFIERS.has(tok) || NEGATORS.has(tok)) return { word: tok, elongated: false };
  const two = tok.replace(/(.)\1{2,}/g, "$1$1"); const one = tok.replace(/(.)\1+/g, "$1");
  for (const c of [two, one]) if (c !== tok && (INDEX.has(c) || INTENSIFIERS.has(c))) return { word: c, elongated: true };
  if (/^(?:ha|he){2,}h?$/.test(tok)) return { word: "haha", elongated: true };
  return { word: tok, elongated: false };
}

function add(s: Scores, a: Add, k = 1): void { for (const key of Object.keys(a) as Axis[]) s[key] += (a[key] ?? 0) * k; }

/** Clause breaks inside a sentence reset the mood: the latest clause with content drives the face. */
const CLAUSE_BREAK = /[,;]|\b(?:but|though|although|however|yet)\b|\band then\b/gi;
export function latestClause(phrase: string): string {
  const parts = phrase.split(CLAUSE_BREAK).map((p) => p.trim()).filter((p) => /[a-z0-9]/i.test(p) || /\p{Extended_Pictographic}|[:=;]-?[)(DPp/\\]/u.test(p));
  return parts.length ? parts[parts.length - 1] : phrase;
}

export function analyze(text: string): Mood {
  const ph = latestPhrase(text);
  const raw = latestClause(ph.text);
  const scores = zero();
  const typed = typedEmoji(text);
  let s = raw.toLowerCase().replace(/[’‘]/g, "'");

  // Phrases first, then remove them so their words are not counted twice.
  for (const [re, a] of PHRASES) { re.lastIndex = 0; if (re.test(s)) { add(scores, a); re.lastIndex = 0; s = s.replace(re, " "); } }
  // Single words with negation and intensifiers.
  const tokens = s.match(/[a-z][a-z']*/g) ?? [];
  // A word still being typed ("Hell" on the way to "Hello") is not scored if it is a strict prefix of a known word.
  const incomplete = /[a-z']$/i.test(text.trimEnd()) && !/[.!?,;:]$/.test(text.trimEnd());
  if (incomplete && tokens.length) {
    const last = tokens[tokens.length - 1];
    { let pre = false; for (const w of INDEX.keys()) if (w.length > last.length && w.startsWith(last)) { pre = true; break; } if (pre) tokens.pop(); }
  }
  let negLeft = 0, boost = 1, boostLeft = 0;
  for (const tok of tokens) {
    const { word, elongated } = normalizeToken(tok);
    if (NEGATORS.has(word) || /n't$/.test(word)) { negLeft = 3; continue; }
    const inten = INTENSIFIERS.get(word);
    if (inten !== undefined && !INDEX.has(word)) { boost = inten; boostLeft = 2; continue; }
    const entries = INDEX.get(word);
    if (entries) {
      const k = (boostLeft > 0 ? boost : 1) * (elongated ? 1.2 : 1);
      for (const [axis, w] of entries) {
        if (negLeft > 0) { const m = NEG_MAP[axis]; if (m) scores[m[0]] += w * k * m[1]; }
        else scores[axis] += w * k;
      }
      negLeft = 0; boostLeft = 0; boost = 1;
      continue;
    }
    if (negLeft > 0) negLeft--;
    if (boostLeft > 0) { boostLeft--; if (boostLeft === 0) boost = 1; }
  }
  // Emoticons and emoji (taken from the raw text).
  for (const [re, a] of EMOTICONS) if (re.test(raw)) add(scores, a);
  for (const ch of typedEmoji(raw)) { const a = EMOJI_MAP.get(ch.replace(/\uFE0F/g, "")); if (a) add(scores, a); }

  const lexTop = Math.max(...AXES.map((a) => scores[a]));
  // Cues: exclamation, question, ellipsis, ALL CAPS.
  const excl = (raw.match(/!/g) ?? []).length + (raw.match(/‼/g) ?? []).length * 2 + (raw.match(/⁉/g) ?? []).length;
  const q = (raw.match(/\?/g) ?? []).length + (raw.match(/[❓❔⁉]/g) ?? []).length;
  const ell = /\.{2,}|…/.test(raw);
  const words = raw.match(/[A-Za-z][A-Za-z']*/g) ?? [];
  const caps = words.map((w) => w.replace(/'+$/, "")).filter((w) => w.length >= 2 && w === w.toUpperCase() && !ACRONYMS.has(w));   // "I'" mid-contraction is not shouting
  const capsIntense = caps.length >= 1 && (caps.length / Math.max(1, words.length) >= 0.5 || caps.length >= 2 || words.length <= 2);
  const mult = (1 + 0.2 * Math.min(excl, 4)) * (capsIntense ? 1.45 : caps.length ? 1.2 : 1);
  for (const a of AXES) scores[a] *= mult;
  if (q > 0) scores.curious += 0.9 + 0.25 * Math.min(q - 1, 2);
  if (q > 0 && excl > 0) scores.surprise += 1.1;
  if (ell) { scores.unsure += 1; scores.think += 0.35; }
  if (excl > 0 && lexTop < 0.6) { scores.joy += 0.5 * Math.min(excl, 3); scores.surprise += 0.2 * Math.min(excl, 3); }
  if (excl > 0 && scores.agree >= 0.6) scores.joy += 0.3 * Math.min(excl, 3);
  if (capsIntense && lexTop < 0.6) scores.surprise += 0.9;

  let best: Axis = "calm", top = -1;
  for (const a of AXES) if (scores[a] > top + 1e-9) { top = scores[a]; best = a; }
  const base = { phrase: raw, terminal: ph.terminal, typedEmoji: typed, scores };
  if (top < 0.6) {
    return { ...base, axis: "neutral", feeling: raw ? "listening" : "calm", gesture: null, extra: null, label: LABELS[raw ? "listening" : "calm"], level: 0 };
  }
  const level: 1 | 2 | 3 = top < 1.7 ? 1 : top < 2.9 ? 2 : 3;
  const o = OUT[best];
  const feeling = o.feeling[level >= 2 ? 1 : 0];
  return {
    ...base, axis: best, feeling, gesture: o.gesture, extra: o.extra && level >= (EXTRA_AT[best] ?? Infinity) ? o.extra : null,
    label: LABELS[feeling], level,
  };
}

export function toExpression(m: Mood): Expression {
  return { axis: m.axis, feeling: m.feeling, gesture: m.gesture, extra: m.extra, label: m.label, level: m.level };
}
