import { MoodOrder, type MoodPart } from "./mood-order";
import { PARTS_GLSL } from "./parts";
import { neckBase, neckPose, skullBase } from "./neck";
import { createBaymax } from "./baymax";
import { LUMI_RADIUS, LUMI_Y, LumiMotion, createLumi, type LumiOptions } from "./lumi";
import { SILA_DUO_ROOM, SILA_FIELD, SILA_ROOM, SilaMotion, createSila, type SilaOptions } from "./sila";
import { createRobot } from "./aumi";
import { TwoxMotion, createTwox, type TwoxOptions } from "./twox";
import { Spring } from "./spring";
import { MOODS, MOVES, type BreathMove, type MoodId, type MoveId } from "../shared/moves";
import { TalkMotion, liveliness } from "./talk-motion";
import { reactionAt, type Reaction } from "./reaction";
import VISOR_FS from "./visor.frag.glsl?raw";
import VISOR_BODY_FS from "./visor-body.frag.glsl?raw";
import { exampleSpeech, type VoiceSampler } from "./speech-shapes";
import { ListenFace } from "./listen-face";
import { exampleTalk } from "./talk-face";
import { MOUTH_GLSL, steadyJaw, type MouthFrame } from "./mouth";
import { PersonRenderer } from "./person-gl";
import type { RealisticRenderer } from "./person-real";
import type { FaceWeights } from "./person-gl";
import type { DuoView } from "./duo-stage";
import { clampPerson, defaultPerson, startingPerson } from "./person-params";
import type { PersonParams } from "./person-params";
import { RenderScale } from "./render-scale";
import { BREATH_ACTIONS, sampleBreath, zeroBreath, type BreathFrame, type BreathLevel } from "./breath";
export { BREATH_ACTIONS, type BreathFrame, type BreathLevel };
// Avatar engine: raw WebGL2, no dependencies. Shapes, colours and gesture clips are ported from
// github.com/joeblau/broski (Shaders.metal, make-head.swift, PersonaGesture.swift, PersonaEngine.swift).
export type RGB = [number, number, number];
export type ColorKey = "headStart" | "headMid" | "headEnd" | "neck" | "body" | "haze" | "eye" | "glow" | "bg";
export const BAYMAX_ACTIONS = [
  { id: "wave", label: "Wave", duration: 4.2 },
  { id: "fistBump", label: "Fist bump", duration: 3.4 },
  { id: "hug", label: "Hug", duration: 3.8 },
] as const;
type ArmGesture = typeof BAYMAX_ACTIONS[number]["id"];
export type MouthView = "front" | "detail" | "left" | "right" | "below";
export const PARTY_ACTIONS = [
  { id: "headBob", label: "Head bob", bpm: 96 },
  { id: "sway", label: "Sway", bpm: 78 },
  { id: "bounce", label: "Bounce", bpm: 124 },
] as const;
type PartyAction = typeof PARTY_ACTIONS[number];
/** Listed in shared/moves.ts. Breaths have their own controls here. */
export type GestureId = Exclude<MoveId, BreathMove>;
/** Only People has the tongue, lips and cheeks for these. */
export const PEOPLE_ACTIONS = MOVES.filter(m => "only" in m && m.only === "person").map(m => m.id as GestureId);
const armGesture = (g: GestureId): g is ArmGesture => BAYMAX_ACTIONS.some(action => action.id === g);

export type StyleId = "broski" | "visi" | "alloy" | "orb" | "clay" | "feelings" | "joystick" | "person" | "visor" | "baymax" | "lumi" | "sila" | "2x" | "aumi" | "orrivu";
/** 1.12.0: assistant / web / chat states (sticky, looping, combine with feelings). */
export type AssistState = "loading" | "searching" | "thinking" | "enter" | "listening" | "speaking" | "typing" | "reading" | "done" | "error" | "offline" | "waiting";
export const ASSIST_STATES: { id: AssistState; label: string; caption: string }[] = [
  { id: "loading", label: "Loading", caption: "Loading" },
  { id: "searching", label: "Searching", caption: "Searching" },
  { id: "thinking", label: "Thinking", caption: "Thinking" },
  { id: "enter", label: "Enter", caption: "Enter" },
  { id: "listening", label: "Listening", caption: "Listening" },
  { id: "speaking", label: "Speaking", caption: "Speaking" },
  { id: "typing", label: "Typing", caption: "Typing" },
  { id: "reading", label: "Reading", caption: "Reading" },
  { id: "done", label: "Done", caption: "Done" },
  { id: "error", label: "Error", caption: "Something went wrong" },
  { id: "waiting", label: "Waiting", caption: "Waiting" },
  { id: "offline", label: "Offline", caption: "Offline" },
];
export type FeelingId = MoodId;

// Only the rendered line follows mood. Saved looks retain the user's base color.
const ORRIVU_LINES: Partial<Record<MoodId, RGB>> = {
  warm: hexToRgb("#ff993d"), curious: hexToRgb("#27eaff"),
  thinking: hexToRgb("#428aff"), cry: hexToRgb("#428aff"),
  delighted: hexToRgb("#ffda38"), realHappy: hexToRgb("#ffda38"), happyPlus: hexToRgb("#ffda38"),
  excited: hexToRgb("#ff641f"), angry: hexToRgb("#ff3038"), furious: hexToRgb("#ff3038"),
  smitten: hexToRgb("#ff6398"), relieved: hexToRgb("#44edac"),
};
type NumKey = "dark" | "shading" | "gloss" | "matte" | "glowAmt" | "elw" | "elh" | "erw" | "erh" | "slant" | "halfMoon" | "lidTop" | "brow" | "spikes" | "dots" | "swirl" | "eyeY" | "gap" | "core" | "dither" | "points";
type CKey = "s0" | "s1" | "s2" | "s3" | "s4" | "neck" | "throat" | "body" | "haze" | "eye" | "glow" | "bg";

export const COLOR_KEYS: { key: ColorKey; label: string }[] = [
  { key: "headStart", label: "Head start (chin)" },
  { key: "headMid", label: "Head middle" },
  { key: "headEnd", label: "Head end (crown)" },
  { key: "neck", label: "Neck" },
  { key: "body", label: "Body" },
  { key: "haze", label: "Body lower haze" },
  { key: "eye", label: "Eyes" },
  { key: "glow", label: "Glow" },
  { key: "bg", label: "Background" },
];

/** Seconds. A move added to shared/moves.ts needs its length here and its motion in gestureDelta or dance. */
const LENGTHS: Record<GestureId, number> = {
  angry: 0, blink: .22, doubleBlink: .55, winkLeft: .75, winkRight: .75, smile: 1.8, tilt: 1.7, nod: 1.2, shake: 1.3,
  lookAround: 3, surprised: 1.4, squint: 1.6, think: 2.6, listen: 3, leanIn: 2.2,
  tongueOut: 2.7, tonguePlayful: 3.2, pucker: 2.4, biteLip: 2.7, pout: 3, puffCheeks: 2.6, spin: 1.5,
  ...Object.fromEntries(BAYMAX_ACTIONS.map(a => [a.id, a.duration])) as Record<ArmGesture, number>,
  sleep: Infinity, headBob: Infinity, sway: Infinity, bounce: Infinity,
};

export const FEELINGS: readonly { id: FeelingId; label: string; manualOnly?: boolean }[] = MOODS;
// Sort only the pickers. Automatic mood matching keeps its original priority.
export const MOOD_OPTIONS = [...FEELINGS].sort((a, b) => a.label.localeCompare(b.label, "en"));
/** A wink on People moves the whole face, so it needs longer to read. */
const PEOPLE_WINK = 1.4;
const gestureLength = (g: GestureId, people: boolean): number =>
  people && (g === "winkLeft" || g === "winkRight") ? PEOPLE_WINK : LENGTHS[g] ?? 0;

export interface StyleDef {
  id: StyleId; name: string; blurb: string; bodyMode: "3d" | "2d";
  colors: Record<CKey, string>; nums: Partial<Record<NumKey, number>>;
}
const NEUTRAL: Record<NumKey, number> = {
  dark: 0, shading: 0, gloss: 0, matte: 0, glowAmt: 0.75, elw: 1, elh: 1, erw: 1, erh: 1, slant: 0, halfMoon: 0,
  lidTop: 0, brow: 0, spikes: 0, dots: 0, swirl: 0, eyeY: 0, gap: 1, core: 0, dither: 0, points: 0,
};
// Orb retains its original ink, light and dither settings as a Feelings palette.
const ORB: StyleDef = { id: "orb", name: "Orb", bodyMode: "3d",
    blurb: "Not-an-orb: a charcoal bust in 1-bit dither with flamingo pink highlights, on a flat pink field. Gritty print, not glossy. Our own WebGL take, inspired by retro Mac dither art.",
    colors: { s0: "#ffc0cf", s1: "#ee7d97", s2: "#454545", s3: "#2b2b2b", s4: "#171717", neck: "#303030", throat: "#ffb3c4", body: "#202020", haze: "#f2879e", eye: "#ffe6ec", glow: "#ff9bb3", bg: "#f2879e" },
    nums: { dark: 1, shading: 0.2, gloss: 0.1, glowAmt: 0.9, core: 1, dither: 1 } };
// Flat is a finish of Gloss. Its original ID stays valid for saved looks, links and voice.
const FLAT: StyleDef = { id: "joystick", name: "Flat", bodyMode: "3d",
    blurb: "A smooth, even gradient with glowing eyes and no surface shine.",
    colors: { s0: "#ffdb40", s1: "#ff9438", s2: "#f7616e", s3: "#db6699", s4: "#a187de", neck: "#ff8f38", throat: "#ffc740", body: "#a885e6", haze: "#9fadf2", eye: "#ffffff", glow: "#ffeddb", bg: "#ffffff" },
    nums: { shading: 0, gloss: 0, glowAmt: 0.75 } };
const ALLOY_PARAMS: PersonParams = {
  ...defaultPerson(), width: 45, length: 49, chin: 42, cheeks: 56, jaw: 33,
  ears: 5, noseSize: 35, noseWidth: 34, eyeColor: 4, eyeSize: 64, iris: 45, eyeShape: 0,
  lips: 8, mouthWidth: 30, hair: 0, smile: 0, complexion: 0,
};
export const STYLES: StyleDef[] = [
  { id: "broski", name: "Gloss", bodyMode: "3d",
    blurb: "Soft shading and glossy highlights give the gradient depth.",
    colors: { s0: "#ffdb40", s1: "#ff9438", s2: "#f7616e", s3: "#db6699", s4: "#a187de", neck: "#ff8f38", throat: "#ffc740", body: "#a885e6", haze: "#9fadf2", eye: "#ffffff", glow: "#ffeddb", bg: "#fbfaf8" },
    nums: { shading: 0.5, gloss: 0.35, glowAmt: 0.75 } },
  { id: "visi", name: "Visi", bodyMode: "3d",
    blurb: "Choose a Visi character, then try a feeling or open Chat.",
    colors: { s0: "#dbedff", s1: "#5c94ff", s2: "#295eff", s3: "#1f4ff5", s4: "#193deb", neck: "#1f57ff", throat: "#e0f0ff", body: "#0d2ed9", haze: "#0a2090", eye: "#ffffff", glow: "#cde6ff", bg: "#02030a" },
    nums: { dark: 1, shading: 0.25, gloss: 0.6, glowAmt: 0.95 } },
  { id: "clay", name: "Clay", bodyMode: "3d",
    blurb: "Stylized matte clay version. Our own take, not from the repo.",
    colors: { s0: "#f2c9a0", s1: "#e8a77c", s2: "#d9876a", s3: "#c9706a", s4: "#a8708a", neck: "#e8a77c", throat: "#f2c9a0", body: "#7fa38f", haze: "#a9c4b6", eye: "#3a2a26", glow: "#000000", bg: "#efe6da" },
    nums: { shading: 0.95, gloss: 0, matte: 1, glowAmt: 0 } },
  { id: "feelings", name: "Feelings", bodyMode: "3d",
    blurb: `After Josh Kim's take: ${MOODS.length} moods, follows the cursor, melts into a ball when thinking or working.`,
    colors: { s0: "#c8d640", s1: "#9bcd3c", s2: "#8fbf3a", s3: "#b4a15a", s4: "#9db83a", neck: "#9bcd3c", throat: "#e3ec9a", body: "#b4a15a", haze: "#cfe08a", eye: "#ffffff", glow: "#ffffff", bg: "#ffffff" },
    nums: { shading: 0.2, gloss: 0.15, glowAmt: 0.8 } },
  { id: "alloy", name: "Alloy", bodyMode: "3d",
    blurb: "A narrow silver face, blue optical eyes and a jointed neck above smooth silver shoulders.",
    colors: { s0: "#f1f7ff", s1: "#b5c4cf", s2: "#8092a1", s3: "#526271", s4: "#303c47", neck: "#303b47", throat: "#aabbc5", body: "#92a2b0", haze: "#557081", eye: "#418cbd", glow: "#b4eaff", bg: "#273c4b" },
    nums: { dark: 1, shading: .9, gloss: .6, glowAmt: 0 } },
];

// 1.25.0 Person (Wayne, pt53u): a human head and shoulders you build like a game character. Its own renderer (src/person-gl.ts);
// the colours here only set the backdrop.
STYLES.push({ id: "person", name: "Person", bodyMode: "3d",
  blurb: "A human head and shoulders you design: skin, face shape, eyes, brows, mouth, hair, glasses, hats and age. Use Copy face to follow your head and shoulders.",
  colors: { s0: "#f0c8a8", s1: "#e8b896", s2: "#dfa57f", s3: "#d39566", s4: "#c18153", neck: "#dfa57f", throat: "#f0c8a8", body: "#79aee0", haze: "#a9c8ea", eye: "#ffffff", glow: "#ffffff", bg: "#eef0f2" },
  nums: { shading: 0.5, gloss: 0.3, glowAmt: 0 } });

STYLES.push({ id: "visor", name: "Visor", bodyMode: "3d",
  blurb: "A curved black glass face with twin lenses and a light display that reacts to expressions and speech.",
  colors: { ...STYLES[0].colors, eye: "#f5faff", bg: "#e9e9e6" },
  nums: { gloss: 0.82, glowAmt: 0.7 } });

STYLES.push({ id: "baymax", name: "Baymax", bodyMode: "3d",
  blurb: "A soft white robot with two connected eyes. Open Act for a fist bump.",
  colors: { ...STYLES[0].colors, eye: "#080809", body: "#ffffff", bg: "#ad1024" },
  nums: { dark: 1, glowAmt: 0 } });

STYLES.push({ id: "lumi", name: "Lumi", bodyMode: "3d",
  blurb: "A floating jelly head with a glowing edge. Tap it for a spin.",
  colors: { ...STYLES[0].colors, eye: "#ffffff", bg: "#f3f5fb" },
  nums: { glowAmt: 0.75 } });

STYLES.push({ id: "sila", name: "Sila", bodyMode: "3d",
  blurb: "A voice made of light. Spikes rise from a mirror floor with every word and fall back when it stops.",
  colors: { ...STYLES[0].colors, eye: "#d9faff", glow: "#1a99ff", bg: "#05080f" },
  nums: { dark: 1, glowAmt: 0.75 } });

STYLES.push({ id: "2x", name: "2x", bodyMode: "3d",
  blurb: "A home robot in a knit suit. Two camera eyes, no mouth, and ear rings that light up as it talks.",
  colors: { ...STYLES[0].colors, eye: "#ffffff", bg: "#e9e8e4" },
  nums: { glowAmt: 0 } });

STYLES.push({ id: "orrivu", name: "Orrivu", bodyMode: "3d",
  blurb: "A black glass visor with a light along the jaw. Turn on eyes or a mouth in Look.",
  colors: { ...STYLES[0].colors, body: "#ffffff", glow: "#ffffff", bg: "#cbd8e1" },
  nums: { glowAmt: 0 } });

STYLES.push({ id: "aumi", name: "Aumi", bodyMode: "3d",
  blurb: "A yellow robot with camera eyes and six speaker slots that light up as it talks.",
  colors: { ...STYLES[0].colors, eye: "#93e5ff", body: "#ffc451", bg: "#d6e5ed" },
  nums: { glowAmt: 0 } });

// Feeling looks: read off Josh Kim's "ten feelings" still; colours and eye shapes are approximations.
const FEEL: Record<FeelingId, { stops: string[]; nums: Partial<Record<NumKey, number>> }> = {
  calm: { stops: ["#c8d640", "#9bcd3c", "#8fbf3a", "#b4a15a", "#9db83a"], nums: { swirl: 0.8, dots: 0.4, elw: 0.9, elh: 1, erw: 0.9, erh: 1 } },
  warm: { stops: ["#ffd23f", "#ff9a3c", "#ff6f4a", "#e987b4", "#b8a0e0"], nums: { swirl: 0.3, dots: 0.6, halfMoon: 1, slant: -0.2, elw: 1.15, elh: 0.8, erw: 1.15, erh: 0.8 } },
  listening: { stops: ["#a8e8b4", "#82dcc8", "#6cc6f0", "#8ab8f8", "#9bc4ff"], nums: { dots: 0.8, elw: 1.9, elh: 1.9, erw: 1.9, erh: 1.9, gap: 1.25 } },
  curious: { stops: ["#c8e86a", "#8fe39a", "#7fd0c8", "#a98cf0", "#b79bff"], nums: { swirl: 0.4, elw: 0.9, elh: 1.0, erw: 1.5, erh: 1.9, eyeY: 0.01 } },
  thinking: { stops: ["#f48fd8", "#d27be8", "#a672ee", "#8f6ff0", "#7a6cf0"], nums: { swirl: 0.5, elw: 0.8, elh: 0.85, erw: 0.95, erh: 1, lidTop: 0.15 } },
  unsure: { stops: ["#d9d3e8", "#cfc8e6", "#c3bfe0", "#bcb8da", "#b8b4d8"], nums: { dots: 0.3, elw: 0.55, elh: 0.6, erw: 1, erh: 0.7, lidTop: 0.3, halfMoon: 0.6 } },
  delighted: { stops: ["#ffe14a", "#ffb347", "#ff7ab8", "#ff6fd0", "#ffa0e8"], nums: { swirl: 1, dots: 0.5, halfMoon: 1, slant: -0.45, elw: 1.3, elh: 0.8, erw: 1.3, erh: 0.8 } },
  startled: { stops: ["#fff09a", "#e8f4ff", "#dff0ff", "#eef6ff", "#ffffff"], nums: { spikes: 1, dots: 0.4, elw: 1.7, elh: 2.2, erw: 1.7, erh: 2.2, gap: 1.15 } },
  angry: { stops: ["#ff3e5e", "#ff5a3a", "#ff7a2a", "#ff9a28", "#ffb030"], nums: { spikes: 1, dots: 1, brow: 1, slant: 0.2, halfMoon: 0.5, elw: 1.1, elh: 0.95, erw: 1.1, erh: 0.95 } },
  stern: { stops: ["#184b54", "#29646d", "#428388", "#639e99", "#94bbb0"], nums: { slant: .25, lidTop: .38, brow: .65 } },
  furious: { stops: ["#a61723", "#d01c24", "#f44025", "#ff781d", "#ffb638"], nums: { spikes: 1, dots: .45, swirl: .75, brow: 1, slant: .75 } },
  scream: { stops: ["#de2c13", "#ff6519", "#ff9e21", "#ffd053", "#ffea84"], nums: { spikes: 1, swirl: .6, gap: 1.18, brow: .85 } },
  skeptical: { stops: ["#cc8437", "#e0a640", "#e2bd53", "#b7c26e", "#83b78a"], nums: { dots: .5, elh: 1.3, erh: .68, lidTop: .2 } },
  bashful: { stops: ["#b95652", "#e38170", "#f4ab93", "#ffc6af", "#ffdfbd"], nums: { dots: .4, lidTop: .24, elh: .85, erh: .85 } },
  flirty: { stops: ["#b33447", "#d84e63", "#f57277", "#ff995e", "#ffc273"], nums: { swirl: .45, elh: 1.24, erh: .77 } },
  smitten: { stops: ["#bc495f", "#f06783", "#ff93a0", "#ffc597", "#ffe08f"], nums: { dots: .79, halfMoon: .48, elh: 1.19, erh: 1.19 } },
  softSmile: { stops: ["#d98b6a", "#eda886", "#f7c3a0", "#fbd9b4", "#ffeccb"], nums: { dots: .3, halfMoon: .55, elh: .92, erh: .92 } },
  smirk: { stops: ["#7a3f6b", "#a9557c", "#d9777f", "#f0a07f", "#f8cb95"], nums: { swirl: .3, elh: 1.16, erh: .74, lidTop: .14 } },
  amazed: { stops: ["#ffb648", "#ffd166", "#ffe9a3", "#bfe8e0", "#7cc8d8"], nums: { spikes: .35, dots: .5, elw: 1.4, elh: 1.75, erw: 1.4, erh: 1.75, gap: 1.12 } },
  indignant: { stops: ["#8c2f39", "#c1453f", "#e2703a", "#f0a04b", "#f6c77d"], nums: { spikes: .5, dots: .4, brow: .85, slant: .4, elh: 1.05, erh: 1.05 } },
  confused: { stops: ["#356568", "#419795", "#6bb7b0", "#e0c25a", "#ffb642"], nums: { dots: .55, elh: 1.22, erh: .62 } },
  sleepy: { stops: ["#24374d", "#304f6a", "#41648a", "#7295b2", "#91b6ce"], nums: { lidTop: .72, elh: .58, erh: .58 } },
  excited: { stops: ["#df512c", "#ff8236", "#ffa837", "#ffcc42", "#fff4a3"], nums: { spikes: .55, swirl: .8, elh: 1.42, erh: 1.42 } },
  bored: { stops: ["#485363", "#667886", "#82929a", "#9dacb2", "#b6c4c9"], nums: { lidTop: .56, elh: .7, erh: .7 } },
  laughing: { stops: ["#de5846", "#f6724b", "#ff9962", "#ffb470", "#ffd281"], nums: { halfMoon: 1, dots: .8, swirl: 1 } },
  realHappy: { stops: ["#ef7c43", "#fba547", "#ffca52", "#ffe48a", "#fff1bc"], nums: { halfMoon: 1, dots: .58, swirl: .55 } },
  happyPlus: { stops: ["#cf402d", "#ef5634", "#ff7545", "#ffa237", "#ffd859"], nums: { halfMoon: 1, dots: .92, swirl: 1, spikes: .22 } },
  proud: { stops: ["#ad6225", "#ce8730", "#eca640", "#ffcf7a", "#ffe1a1"], nums: { lidTop: .26, halfMoon: .35 } },
  relieved: { stops: ["#1b6a88", "#2c91aa", "#5ebac2", "#83cbd3", "#a7e2ed"], nums: { lidTop: .48, halfMoon: .65 } },
  worried: { stops: ["#315979", "#497199", "#6795bc", "#8eb3c5", "#d6bd94"], nums: { slant: .4, dots: .32 } },
  disgusted: { stops: ["#465a1e", "#677927", "#8b992c", "#bac13e", "#dfd353"], nums: { brow: .54, slant: .48, spikes: .6 } },
  unimpressed: { stops: ["#41484e", "#52585c", "#706b62", "#968471", "#bea790"], nums: { elh: 1.05, erh: .68, lidTop: .44 } },
  afraid: { stops: ["#28668f", "#428eaf", "#67bbca", "#99dcd7", "#d7eee2"], nums: { spikes: .4, dots: .75, elh: 1.45, erh: 1.45, gap: 1.12 } },
  cry: { stops: ["#426589", "#5884a8", "#76a4bc", "#96bfd1", "#c2dae1"], nums: { dots: .28, lidTop: .5, slant: .38, elh: .64, erh: .64 } },
  deflated: { stops: ["#7d8aa0", "#7886a0", "#8a8fb0", "#9a96bd", "#a8a0c8"], nums: { dots: 0.3, lidTop: 0.65, slant: 0.25, elw: 0.8, elh: 0.8, erw: 0.8, erh: 0.8 } },
};

/** `points` draws Gloss as a mesh of glowing dots instead of a solid surface. */
export interface Swatch { name: string; colors: Partial<Record<ColorKey, string>>; points?: boolean }
export const SWATCHES: Swatch[] = [
  { name: "Sunrise", colors: { headStart: "#ffdb40", headMid: "#f7616e", headEnd: "#a187de", neck: "#ff8f38", body: "#a885e6", haze: "#9fadf2", eye: "#ffffff", glow: "#ffeddb", bg: "#fbfaf8" } },
  { name: "Mint", colors: { headStart: "#e8ffd6", headMid: "#58d6b0", headEnd: "#2a8fbd", neck: "#7fe3c0", body: "#2f6f9f", haze: "#9ad6e8", eye: "#ffffff", glow: "#e6fff5", bg: "#eefaf6" } },
  { name: "Bubblegum", colors: { headStart: "#fff1a8", headMid: "#ff7ab8", headEnd: "#b86bff", neck: "#ffb0c8", body: "#ff7ab8", haze: "#ffd0ec", eye: "#ffffff", glow: "#ffe6f6", bg: "#fff3fa" } },
  { name: "Mono", colors: { headStart: "#f5f5f5", headMid: "#a8a8a8", headEnd: "#4a4a4a", neck: "#d0d0d0", body: "#6a6a6a", haze: "#9a9a9a", eye: "#ffb020", glow: "#ffd27a", bg: "#1b1b1b" } },
  { name: "Ember", points: true, colors: { headStart: "#ff9a24", headMid: "#ff8412", headEnd: "#ff9c2a", neck: "#ff8412", body: "#ff8412", haze: "#f27208", eye: "#fff1d8", glow: "#ff9426", bg: "#000000" } },
];

function hexToRgb(h: string): RGB {
  const v = parseInt(h.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
function rgbToHex(c: RGB): string {
  const f = (x: number): string => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0");
  return "#" + f(c[0]) + f(c[1]) + f(c[2]);
}
function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// ---------- matrices (column-major) ----------
type M4 = Float32Array;
function ident(): M4 { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
function mul(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
function translate(x: number, y: number, z: number): M4 { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; }
function rotX(a: number): M4 { const c = Math.cos(a), s = Math.sin(a); const m = ident(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
function rotY(a: number): M4 { const c = Math.cos(a), s = Math.sin(a); const m = ident(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
function rotZ(a: number): M4 { const c = Math.cos(a), s = Math.sin(a); const m = ident(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
function perspective(fovY: number, aspect: number, near: number, far: number): M4 {
  const f = 1 / Math.tan(fovY / 2); const m = new Float32Array(16);
  m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = (2 * far * near) / (near - far);
  return m;
}
function lookAt(e: number[], c: number[]): M4 {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
  let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = zz, xy = 0, xz = -zx;
  l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const m = new Float32Array(16);
  m[0] = xx; m[1] = yx; m[2] = zx; m[4] = xy; m[5] = yy; m[6] = zy; m[8] = xz; m[9] = yz; m[10] = zz;
  m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
  m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
  m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
  m[15] = 1;
  return m;
}
function xform(m: M4, x: number, y: number, z: number): number[] {
  const o = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) o[i] = m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i];
  return o;
}

// ---------- meshes ----------
/** `grid` holds each vertex's distance down the surface and its share of the way round. `rings` is the distance round at RINGS + 1 even steps down. */
interface Mesh { pos: Float32Array; nor: Float32Array; idx: Uint32Array; grid: Float32Array; rings: Float32Array; length: number }
const RINGS = 64;
function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1); return t * t * (3 - 2 * t);
}
function gridMesh(rings: number, segs: number, fn: (u: number, v: number) => number[], skipTop: boolean, skipBottom: boolean, useY: boolean): Mesh {
  const row = segs + 1; const n = (rings + 1) * row;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  const eps = 1e-4;
  for (let r = 0; r <= rings; r++) for (let s = 0; s <= segs; s++) {
    const u = r / rings, v = s / segs;
    const p = fn(u, v);
    const du = fn(Math.min(1, u + eps), v), dd = fn(Math.max(0, u - eps), v);
    const dv = fn(u, v + eps), dw = fn(u, v - eps);
    const t = [du[0] - dd[0], du[1] - dd[1], du[2] - dd[2]], q = [dv[0] - dw[0], dv[1] - dw[1], dv[2] - dw[2]];
    let nx = t[1] * q[2] - t[2] * q[1], ny = t[2] * q[0] - t[0] * q[2], nz = t[0] * q[1] - t[1] * q[0];
    let l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) { nx = 0; ny = r === 0 ? 1 : -1; nz = 0; l = 1; }
    nx /= l; ny /= l; nz /= l;
    if (nx * p[0] + nz * (p[2] - 0.02) + (useY ? ny * (p[1] + 0.2) : 0) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const i = (r * row + s) * 3;
    pos[i] = p[0]; pos[i + 1] = p[1]; pos[i + 2] = p[2]; nor[i] = nx; nor[i + 1] = ny; nor[i + 2] = nz;
  }
  const idx: number[] = [];
  for (let r = 0; r < rings; r++) for (let s = 0; s < segs; s++) {
    const a = r * row + s, b = a + row, c = b + 1, d = a + 1;
    if (!(skipTop && r === 0)) idx.push(a, b, d);
    if (!(skipBottom && r === rings - 1)) idx.push(d, b, c);
  }
  return { pos, nor, idx: new Uint32Array(idx), ...surfaceGrid(pos, rings, segs) };
}
// Evenly spaced dots need real distances: angles bunch up at the crown and stretch across the shoulders.
function surfaceGrid(pos: Float32Array, rings: number, segs: number): Pick<Mesh, "grid" | "rings" | "length"> {
  const row = segs + 1, grid = new Float32Array((rings + 1) * row * 2);
  const gap = (a: number, b: number): number => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  const down: number[] = [], round: number[] = [];
  for (let r = 0; r <= rings; r++) {
    let step = 0; const along = [0];
    for (let s = 0; s < segs; s++) {
      if (r) step += gap(r * row + s, (r - 1) * row + s) / segs;
      along.push(along[s] + gap(r * row + s, r * row + s + 1));
    }
    down.push(r ? down[r - 1] + step : 0); round.push(along[segs]);
    for (let s = 0; s <= segs; s++) {
      grid[(r * row + s) * 2] = down[r];
      grid[(r * row + s) * 2 + 1] = along[segs] > 1e-6 ? along[s] / along[segs] : s / segs;
    }
  }
  const length = down[rings], out = new Float32Array(RINGS + 1);
  for (let i = 0, r = 0; i <= RINGS; i++) {
    const at = length * i / RINGS;
    while (r < rings - 1 && down[r + 1] < at) r++;
    out[i] = round[r] + (round[r + 1] - round[r]) * Math.min(1, (at - down[r]) / (down[r + 1] - down[r]));
  }
  return { grid, rings: out, length };
}
// make-head.swift: egg-shaped cranium tapering to a narrow chin; crown y=+0.56, chin y=-0.60, faces +Z.
function headSurface(u: number, v: number): number[] {
  const theta = Math.PI * u, phi = 2 * Math.PI * v;
  const y = -0.02 + 0.58 * Math.cos(theta);
  const templeY = 0.13, above = y >= templeY;
  const height = above ? (y - templeY) / (0.56 - templeY) : (templeY - y) / (templeY + 0.6);
  const radius = Math.sqrt(Math.max(0, 1 - Math.pow(height, above ? 2 : 1.68)));
  const jaw = smooth(templeY, -0.6, y);
  const facing = Math.cos(phi);
  const centerZ = -0.045 + 0.19 * jaw;
  const depth = facing >= 0 ? 0.44 - 0.085 * jaw : 0.48 - 0.13 * jaw;
  return [0.41 * radius * Math.sin(phi), y, centerZ + depth * radius * facing];
}
// Taller, straighter temples and a rounded chin. The glass and the rear
// housing share one continuous surface, even in profile.
function visorSurface(u: number, v: number): number[] {
  const y = -0.02 + 0.58 * Math.cos(Math.PI * u);
  const phi = 2 * Math.PI * v, jaw = smooth(0.08, -0.58, y);
  const h = y > 0.15 ? (y - 0.15) / 0.41 : (0.15 - y) / 0.75;
  const radius = Math.sqrt(Math.max(0, 1 - Math.pow(h, y > 0.15 ? 2.12 : 3.35)));
  const sn = Math.sin(phi), cs = Math.cos(phi);
  const round = Math.pow(Math.abs(sn) ** 2.28 + Math.abs(cs) ** 2.28, -1 / 2.28);
  return [
    (0.367 - 0.046 * jaw) * radius * sn * round,
    y,
    -0.025 + 0.118 * jaw + (0.422 - 0.054 * jaw) * radius * cs * round,
  ];
}
const K = 2.762; // head object units per block unit (headHeight 1.16 / 0.42)
const BLOCK_Y0 = -0.02;
function profileWidth(y: number, ax: number, ay: number, bx: number, by: number, sa: number, sb: number): number {
  const span = bx - ax; const t = Math.min(Math.max((y - ax) / span, 0), 1);
  return ay + (by - ay) * (t * t * (3 - 2 * t)) + span * t * (1 - t) * ((1 - t) * sa - t * sb);
}
// Body silhouette from Shaders.metal (collar/shoulder/outer landmarks), in object units.
function bodyHalfWidth(Y: number): number {
  const yb = (BLOCK_Y0 - Y) / K - 0.19;
  let w: number;
  // 1.19.2: a human neck. About 0.40 of the head's width under the jaw, widening a little toward its base (about 0.46), then a long
  // concave trapezius slope that eases out of the neck (no knee) into rounded shoulder caps. Before (1.17.0): 0.52 of the head's width,
  // straight sides, then a sharp flare (slope 0.2 to 2.2 within 0.12 block units) into a flat slab.
  if (yb < 0.075) { const t = Math.min(Math.max((yb + 0.0524) / 0.1274, 0), 1); w = profileWidth(yb, -0.0524, 0.0615, 0.075, 0.073, 0, 0.30) - 0.0025 * Math.sin(Math.PI * t); }
  else if (yb < 0.225) w = profileWidth(yb, 0.075, 0.073, 0.225, 0.300, 0.30, 1.1);
  else w = profileWidth(yb, 0.225, 0.300, 0.37, 0.382, 1.1, 0);
  return w * K;
}
function bodySurface(u: number, v: number): number[] {
  const Y = -0.3 + (-2.02 + 0.3) * u;
  let W = bodyHalfWidth(Y);
  // 1.19.2: the neck is a little shallower than the old tube (0.22) and sits forward of the torso centre, under the jaw and the back of the skull.
  let D = 0.165 + 0.095 * smooth(-0.4, -0.85, Y) + (0.56 - 0.26) * smooth(-0.7, -1.2, Y);
  const zc = 0.02 + 0.05 * (1 - smooth(-0.7, -1.15, Y));
  const taper = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, -Y - 1.62) / 0.4, 2)));
  W *= taper; D *= taper;
  const n = 2 + 0.7 * smooth(-0.8, -1.3, Y);
  const phi = 2 * Math.PI * v; const sn = Math.sin(phi), cs = Math.cos(phi);
  const x = W * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
  const z = D * Math.sign(cs) * Math.pow(Math.abs(cs), 2 / n) + zc;
  return [x, Y, z];
}

// ---------- shaders ----------
const HEAD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aGrid;
out vec2 vGrid;
uniform mat4 uVP; uniform mat4 uModel; uniform vec4 uFx; uniform float uTime;
out vec3 vObj; out vec3 vNor; out vec3 vWorld;
void main(){
  vec3 p = aPos; vec3 n = aNor;
  float spikes = uFx.x; float melt = uFx.w;
  if (spikes > 0.001) {
    float ang = atan(p.x, p.z);
    float up = smoothstep(0.15, 0.48, p.y) * smoothstep(0.03, 0.2, length(p.xz));
    float h = pow(max(0.0, cos(ang * 13.0 + sin(ang * 5.0) * 1.2)), 4.0);
    p += (n * 0.55 + vec3(0.0, 0.8, 0.0)) * (0.24 * spikes * up * h);
  }
  if (melt > 0.001) {
    vec3 c = vec3(0.0, -0.02, 0.0);
    vec3 dir = normalize(aPos - c);
    float y01 = clamp((aPos.y + 0.6) / 1.16, 0.0, 1.0);
    float m = smoothstep(0.0, 1.0, clamp(melt * 1.5 - 0.5 * y01, 0.0, 1.0));
    float wob = 1.0 + 0.05 * sin(uTime * 3.2) * melt;
    vec3 ball = c + vec3(0.0, -0.14, 0.0) + dir * vec3(0.36 * wob, 0.34 / wob, 0.36 * wob);
    p = mix(p, ball, m);
    n = normalize(mix(n, dir, m));
  }
  vec4 w = uModel * vec4(p, 1.0);
  gl_Position = uVP * w;
  vGrid = aGrid;
  vObj = aPos; vNor = normalize((uModel * vec4(n, 0.0)).xyz); vWorld = w.xyz;
}`;
const LIGHTING = `
vec3 lightIt(vec3 color, vec3 n, vec3 v, vec4 look, vec3 glowCol) {
  float shading = look.x, gloss = look.y, dark = look.z;
  vec3 L = normalize(vec3(-0.4, 0.8, 0.6));
  float lambert = 0.55 + 0.45 * clamp(dot(n, L), 0.0, 1.0);
  color *= mix(1.0, lambert, shading);
  vec3 h = normalize(L + v);
  color += gloss * pow(max(dot(n, h), 0.0), 40.0) * 0.55;
  float rim = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  color += dark * glowCol * pow(rim, 3.0) * 0.6;
  color += gloss * (1.0 - dark) * 0.10 * pow(rim, 2.5);
  return color;
}
float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;
const DITHER_FN = `
uniform float uDith;
float bay2(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float bay4(vec2 a){ return bay2(0.5 * a) * 0.25 + bay2(a); }
// 1.22.8: 1-bit ordered-dither shading (Orb). Quantises the lighting to four steps with a Bayer pattern, keeping the hue.
vec3 ditherShade(vec3 c, float amt){
  if (amt < 0.5) return c;
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  float q = floor(l * 4.0 + bay4(floor(gl_FragCoord.xy / 2.0))) / 4.0;
  return c * clamp(q / max(l, 0.03), 0.0, 3.0);
}
`;
const POINTS_FN = `
in vec2 vGrid;
uniform float uPoints; uniform float uGridLen; uniform float uRings[${RINGS + 1}];
float ringAt(float s){
  float x = clamp(s / uGridLen, 0.0, 1.0) * ${RINGS}.0; int i = int(min(floor(x), ${RINGS - 1}.0));
  return mix(uRings[i], uRings[i + 1], x - float(i));
}
// One lit dot per grid cell over a near-black surface. gone 0..1 drops short runs of dots so the lower edge breaks up into dashes.
// Returns light that is already multiplied by its own coverage.
vec4 pointMesh(vec3 base, vec3 n, vec3 v, vec2 surface, float gone){
  const float PITCH = 0.0148;
  float row = floor(vGrid.x / PITCH);
  float ring = ringAt((row + 0.5) * PITCH);
  float count = max(1.0, floor(ring / PITCH + 0.5));
  float across = vGrid.y * count; float col = floor(across + 0.5);
  vec2 q = vec2((across - col) * ring / count, vGrid.x - (row + 0.5) * PITCH);
  float d = length(q);
  // The pixel footprint stretches near the outline. Soften along each axis, then settle on the average before dots turn to moire.
  vec2 px = vec2(fwidth(vGrid.y) * ring, fwidth(vGrid.x));
  float aa = max(length(q / max(d, 1e-6) * px), 1e-6) * 0.75;
  float r = PITCH * 0.25;
  float dot1 = 1.0 - smoothstep(r - aa, r + aa, d);
  float cover = mix(dot1, 0.2, smoothstep(0.45, 1.0, max(px.x, px.y) / PITCH));
  float shift = hash21(vec2(row, 3.0));
  float runs = hash21(vec2(floor(mod(col, count) / (4.0 + 9.0 * shift) + 17.0 * shift), row));
  cover *= step(gone, runs * 0.999);
  vec3 L = normalize(vec3(-0.4, 0.8, 0.6));
  float rim = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  float level = mix(0.65, 0.14 + 0.72 * clamp(dot(n, L), 0.0, 1.0), clamp(surface.x * 1.5, 0.0, 1.0));
  level += surface.y * 1.3 * pow(max(dot(n, normalize(L + v)), 0.0), 18.0) + 1.5 * pow(rim, 2.2);
  vec3 lit = base * level * 1.7; // Overdriven channels clip, so orange runs hot yellow instead of grey.
  float solid = 1.0 - gone;
  vec3 fill = base * (0.035 + 0.6 * pow(rim, 3.0)) * solid;
  return vec4(fill + lit * cover, max(solid, cover));
}
`;
const HEAD_FS = `#version 300 es
precision highp float;
${PARTS_GLSL}
in vec3 vObj; in vec3 vNor; in vec3 vWorld; layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outEye;
uniform mat4 uModel;
uniform vec3 uCam; uniform vec3 uStops[5]; uniform vec3 uEyeC; uniform vec3 uGlowC;
uniform vec4 uBlink; uniform vec4 uGaze; uniform vec4 uP1; uniform vec4 uP2; uniform vec4 uP3; uniform vec4 uLook; uniform vec4 uFx; uniform vec4 uFace;
uniform vec4 uOrb; uniform vec4 uRing; uniform vec4 uTint; uniform vec4 uFx2; uniform float uMask;
` + LIGHTING + DITHER_FN + POINTS_FN + `
${MOUTH_GLSL}
float sdArc(vec2 p, float radius, float thickness, float halfAngle){
  p.x = abs(p.x); vec2 sc = vec2(sin(halfAngle), cos(halfAngle));
  float d = (sc.y * p.x > sc.x * p.y) ? length(p - sc * radius) : abs(length(p) - radius);
  return d - thickness;
}
float eyeDist(vec2 p, float side, float blink, vec2 sc, float scale){
  float smile = uBlink.z, squint = uGaze.w;
  vec2 offset = uGaze.xy * vec2(0.030, 0.020);
  vec2 center = vec2(0.145 * side * uP3.y, -0.065 + uP3.x) + offset;
  vec2 q = p - center;
  float a = -(0.20 + uP2.x) * side;
  q = vec2(cos(a) * q.x - sin(a) * q.y, sin(a) * q.x + cos(a) * q.y);
  float open = max(1.0 - blink, 0.0) * (1.0 - 0.45 * squint);
  float w = 0.064 * sc.x * scale * (1.0 + 0.30 * (1.0 - open));
  float h = max(0.056 * sc.y * scale * open, 0.0075);
  float d = sdRoundBox(q, vec2(w, h), min(w, h) * 0.98);
  float cut = mix(mix(1.0, 0.45, open), 0.0, uP2.y);
  d = max(d, -q.y - h * cut);
  d = max(d, q.y - h * mix(1.0, -0.05, uP2.z));
  float b = 0.55 * uP2.w; vec2 nn = vec2(-side * sin(b), cos(b));
  d = max(d, dot(q, nn) - h * mix(2.0, 0.05, uP2.w));
  float dr = uFace.x; vec2 nd = vec2(side * sin(0.6 * dr), cos(0.6 * dr));
  d = max(d, dot(q, nd) - h * mix(2.0, 0.0, dr));
  float dS = sdArc(q + vec2(0.0, 0.05 * scale), 0.092 * scale, 0.0085 + 0.013 * uFace.y, 1.15 + 0.12 * uFace.y);
  return mix(d, dS, smoothstep(0.0, 1.0, smile));
}
float mouthDist(vec2 p){
  const float MY = -0.36;
  vec2 q = p - vec2(uGaze.x * 0.024, MY + uP3.x * 0.7 + uGaze.y * 0.016);
  return mouthShape(q);
}
vec3 ramp5(float t){
  vec3 c = uStops[0];
  c = mix(c, uStops[1], smoothstep(-1.0, -0.55, t));
  c = mix(c, uStops[2], smoothstep(-0.55, -0.05, t));
  c = mix(c, uStops[3], smoothstep(-0.05, 0.45, t));
  c = mix(c, uStops[4], smoothstep(0.45, 1.0, t));
  return c;
}
void main(){
  vec3 n = normalize(vNor); vec3 v = normalize(uCam - vWorld);
  float facing = clamp(dot(n, v), 0.0, 1.0);
  float t = clamp((vObj.y + 0.03) / 0.59, -1.0, 1.0);
  float side = vObj.x / 0.41;
  float tt = t + side * 0.06 + uFx.z * 0.30 * sin(vObj.x * 7.0 + vObj.y * 4.5 + vObj.z * 3.0 + uGaze.z * 0.35);
  vec3 color = ramp5(clamp(tt, -1.0, 1.0)); vec3 base = color;
  float dots = uFx.y;
  if (dots > 0.001) {
    vec2 g = vec2(atan(vObj.x, vObj.z) * 30.0, vObj.y * 46.0);
    float m = smoothstep(0.46, 0.26, length(fract(g) - 0.5));
    float region = 1.0 - 0.55 * smoothstep(-0.3, 0.45, vObj.y);
    color += 0.13 * m * dots * region;
  }
  color *= 1.0 - uLook.w * 0.07 * hash21(floor(vObj.xy * 160.0 + vObj.z * 90.0));
  color = lightIt(color, n, v, uLook, uGlowC);
  color += uGlowC * uFx2.y * 0.55 * pow(facing, 2.5) * exp(-pow((vObj.y + 0.02) / 0.34, 2.0));
  float cA = 1.0;
  vec3 tintC = uTint.rgb; float rimT = 1.0 - facing;
  color = mix(color, tintC * (0.6 + 0.6 * uLook.z), clamp(uTint.w * (0.18 + 0.82 * pow(rimT, 1.4)), 0.0, 1.0));
  vec2 p = vObj.xy;
  float onFace = smoothstep(0.18, 0.32, vObj.z);
  float scale = uP3.z;
  float dL = eyeDist(p, -1.0, uBlink.x, vec2(uP1.x, uP1.y), scale);
  float dR = eyeDist(p, 1.0, uBlink.y, vec2(uP1.z, uP1.w), scale);
  float de = min(dL, dR);
  float aa = max(fwidth(de), 1e-4) * 0.9;
  float core = (1.0 - smoothstep(-aa, aa, de)) * onFace * uFx2.x;
  float width = 0.006 + uP3.w * 0.045;
  float halo = uBlink.w * exp(-max(de, 0.0) / width) * onFace * uFx2.x;
  vec3 part = mix(partHead, partEyes, core);
  if (uMouth.x > 0.001) {
    float dm = mouthDist(p);
    float aam = max(fwidth(dm), 1e-4) * 0.9;
    float mc = (1.0 - smoothstep(-aam, aam, dm)) * onFace * uMouth.x;
    halo = max(halo, 1.35 * uBlink.w * exp(-max(dm, 0.0) / (width * 1.6)) * onFace * uMouth.x);
    part = mix(part, partMouth, mc);
    core = max(core, mc);
  }
  vec3 haloC = mix(uGlowC, tintC, clamp(uTint.w * 1.2, 0.0, 1.0));
  color = ditherShade(color, uDith);
  if (uPoints > 0.5) color = pointMesh(mix(base, tintC, clamp(uTint.w, 0.0, 1.0)), n, v, uLook.xy, 0.0).rgb;
  color = mix(color, haloC, clamp(halo * 0.85, 0.0, 1.0));
  color = mix(color, uEyeC, core);
  float front = smoothstep(0.05, 0.25, vObj.z);
  if (uOrb.w > 0.001) {
    vec2 od = p - uOrb.xy; float r2 = dot(od, od);
    float og = exp(-r2 / (uOrb.z * uOrb.z * 4.0));
    float oc = smoothstep(uOrb.z, uOrb.z * 0.35, sqrt(r2));
    color += haloC * og * 0.75 * uOrb.w * front;
    color = mix(color, vec3(1.0), oc * uOrb.w * front * 0.95);
  }
  if (uRing.w > 0.001) {
    vec2 rd = p - uRing.xy; float rr = length(rd);
    float band = exp(-pow((rr - uRing.z) / 0.014, 2.0));
    float ang = atan(rd.y, rd.x);
    float da = mod(uFx2.w - ang, 6.2831853);
    float trail = exp(-da * 1.3);
    float m = band * trail * uRing.w * front;
    color += haloC * m * 0.9;
    color = mix(color, vec3(1.0), clamp(m * 0.8, 0.0, 1.0));
  }
  color = partTint(color * uFx2.z, part);
  float alpha = smoothstep(0.0, 0.1, facing) * cA;
  outColor = vec4(color * alpha, alpha);
  if (uMask > 0.5) outColor = vec4(alpha, 0.0, 0.0, alpha);
  outEye = vec4(core, 0.0, 0.0, 1.0);
}`;
const BODY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aGrid;
out vec2 vGrid;
uniform mat4 uVP; uniform vec4 uMotion; uniform float uMelt; uniform mat4 uBodyM;
uniform vec3 uHeadRot; uniform vec3 uHeadT; uniform vec3 uPivot; // 1.17.0 neck skinning: head yaw, pitch, roll; lift, lean; pivot
out vec3 vPos; out vec3 vNor; out vec3 vRest; out vec3 vHN;
mat3 rX(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rY(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rZ(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
void main(){
  vec3 p = aPos;
  vRest = aPos; vGrid = aGrid;
  p.y = -0.4 + (p.y + 0.4) * (1.0 + uMotion.w * 0.012);
  float mb = clamp(uMelt * 1.25, 0.0, 1.0); mb = mb * mb * (3.0 - 2.0 * mb);
  vec3 c = vec3(0.0, -0.15, 0.0);
  p = mix(p, c + (p - c) * 0.03, mb);
  // The neck follows the head: full head transform from the jaw up (w = 1, so the neck top moves exactly with the head),
  // easing to the rigid body at the shoulders. Angles are scaled, not matrices blended, so a 50 degree turn twists the
  // neck along its length without thinning it.
  float w = smoothstep(-1.02, -0.58, aPos.y);
  w = w * w * (3.0 - 2.0 * w) * (1.0 - mb);
  mat3 R = rY(uHeadRot.x * w) * rX(-uHeadRot.y * w) * rZ(uHeadRot.z * w);
  p = uHeadT * w + uPivot + R * (p - uPivot);
  vec3 n = R * aNor;
  p = (uBodyM * vec4(p, 1.0)).xyz;
  // Normal of the head's lower shell (an ellipsoid fit of the jaw) at this point, for the fillet blend in the fragment shader.
  vec3 hn = normalize((aPos - vec3(0.0, -0.02, 0.07)) / vec3(0.168, 0.336, 0.18));
  vPos = p; vNor = mat3(uBodyM) * n; vHN = mat3(uBodyM) * (R * hn);
  gl_Position = uVP * vec4(p, 1.0);
}`;
const BODY_FS = `#version 300 es
precision highp float;
${PARTS_GLSL}
in vec3 vPos; in vec3 vNor; in vec3 vRest; in vec3 vHN; layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outEye;
uniform vec3 uStops[5]; uniform vec4 uFx; uniform float uSwirlT;
uniform vec3 uCam; uniform vec3 uNeckC; uniform vec3 uThroatC; uniform vec3 uBodyC; uniform vec3 uHazeC; uniform vec3 uGlowC; uniform vec4 uLook; uniform float uGlowAmt; uniform vec4 uTint; uniform float uDim; uniform float uMask;
` + LIGHTING + DITHER_FN + POINTS_FN + `
vec3 ramp5(float t){
  vec3 c = uStops[0];
  c = mix(c, uStops[1], smoothstep(-1.0, -0.55, t));
  c = mix(c, uStops[2], smoothstep(-0.55, -0.05, t));
  c = mix(c, uStops[3], smoothstep(-0.05, 0.45, t));
  c = mix(c, uStops[4], smoothstep(0.45, 1.0, t));
  return c;
}
void main(){
  vec3 n = normalize(vNor); vec3 v = normalize(uCam - vPos);
  // 1.17.0: colours come from the rest position, so they stay on the surface while the neck bends with the head.
  vec3 q = vRest;
  // Fillet: just under the jaw the neck takes the jaw's normal, so light and gloss roll from the head into the neck
  // instead of breaking on a crease where the two surfaces meet.
  vec3 nGeo = n;
  n = normalize(mix(n, normalize(vHN), 0.95 * smoothstep(-0.88, -0.56, q.y)));
  // 1.17.0: the rim glow uses whichever normal faces the camera more, the neck's own or the blended one. The jaw normal points down, so under a chin tilted down it
  // turns away from the camera and the rim lit the neck up as a bright band (Blue glow).
  float yy = -q.y; float dark = uLook.z;
  float neckness = 1.0 - smoothstep(0.10, 0.42, abs(q.x));
  vec3 c = mix(uNeckC, uBodyC, smoothstep(0.78, 1.30, yy));
  c = mix(c, uThroatC, (1.0 - smoothstep(0.55, 0.95, yy)) * neckness * (1.0 - dark));
  float lower = smoothstep(1.40, 1.90, yy);
  vec3 haze = mix(uHazeC, mix(uHazeC, vec3(0.72, 0.90, 0.84), 0.5), smoothstep(-0.6, 0.6, q.x));
  c = mix(c, haze, lower * 0.85);
  float throat = exp(-pow(length(vec2(q.x, q.y + 0.93) * vec2(1.6, 1.0)) / 0.42, 2.0));
  // The neck continues the head's own gradient (same ramp, side shift, swirl and dots as the head shader) from the jaw,
  // then hands over to the neck and body palette by the collarbone, so there is no colour step at the jaw.
  float hk = smoothstep(-0.88, -0.56, q.y);
  float ht = (q.y + 0.03) / 0.59 + (q.x / 0.41) * 0.06 + uFx.z * 0.30 * sin(q.x * 7.0 + q.y * 4.5 + q.z * 3.0 + uSwirlT * 0.35);
  vec3 headC = ramp5(clamp(ht, -1.0, 1.0));
  if (uFx.y > 0.001) {
    vec2 g = vec2(atan(q.x, q.z) * 30.0, q.y * 46.0);
    headC += 0.13 * smoothstep(0.46, 0.26, length(fract(g) - 0.5)) * uFx.y;
  }
  c = mix(c, uThroatC, clamp(throat * (0.85 + 0.4 * uGlowAmt), 0.0, 1.0) * dark * (1.0 - hk));
  c = mix(c, headC, hk);
  c *= mix(1.0, mix(1.0, 0.35, dark), lower);
  c *= 1.0 - uLook.w * 0.07 * hash21(floor(q.xy * 120.0 + q.z * 60.0));
  c = lightIt(c, n, v, vec4(uLook.x, uLook.y, 0.0, uLook.w), uGlowC);
  { float rimG = 1.0 - clamp(max(dot(nGeo, v), dot(n, v)), 0.0, 1.0);
    c += uLook.z * uGlowC * pow(rimG, 3.0) * 0.6;
    c += uLook.y * (1.0 - uLook.z) * 0.10 * pow(rimG, 2.5); }
  float rimB = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  c = mix(c, uTint.rgb * (0.6 + 0.6 * dark), clamp(uTint.w * (0.10 + 0.6 * pow(rimB, 1.6)) * (1.0 - smoothstep(0.9, 1.7, yy)), 0.0, 1.0));
  c = ditherShade(c, uDith);
  c *= uDim;
  float cA = 1.0;
  float a = (1.0 - smoothstep(1.30, 1.92, yy)) * cA;
  outColor = vec4(partTint(c, partBody) * a, a);
  if (uPoints > 0.5) {
    vec3 base = mix(mix(uNeckC, uBodyC, smoothstep(0.78, 1.30, yy)), uHazeC, lower * 0.85);
    base = mix(mix(base, headC, hk), uTint.rgb, clamp(uTint.w * (1.0 - smoothstep(0.9, 1.7, yy)), 0.0, 1.0));
    vec4 dots = pointMesh(base, n, v, uLook.xy, smoothstep(1.12, 1.86, yy));
    outColor = vec4(partTint(dots.rgb * uDim, partBody * dots.a), dots.a);
  }
  if (uMask > 0.5) outColor = vec4(0.0, a, q.y > -0.80 ? a : 0.0, a);
  outEye = vec4(0.0);
}`;
const FLAT_VS = `#version 300 es
precision highp float;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
// Port of bodyFragment (Shaders.metal): the original 2D SDF body, painted behind the 3D head.
const FLAT_FS = `#version 300 es
precision highp float;
${PARTS_GLSL}
layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outEye;
uniform vec2 uRes; uniform vec2 uCenter; uniform float uUnit; uniform vec2 uNeck; uniform float uShift; uniform float uBreath; uniform float uDark; uniform float uGlowAmt; uniform vec3 uRigid; // bx (block units), lean (rad)
uniform vec3 uNeckC; uniform vec3 uThroatC; uniform vec3 uBodyC; uniform vec3 uHazeC;
float profileWidth(float y, vec2 a, vec2 b, float slopeA, float slopeB){
  float span = b.x - a.x; float t = clamp((y - a.x) / span, 0.0, 1.0);
  return mix(a.y, b.y, t * t * (3.0 - 2.0 * t)) + span * t * (1.0 - t) * ((1.0 - t) * slopeA - t * slopeB);
}
float ss(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
void main(){
  vec2 p = (vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) - uCenter) / uUnit;
  float dark = uDark; float neckX = 0.0; float shift = 0.0; float headY = uNeck.y;
  { vec2 q = p - vec2(uRigid.x, 0.66); float c = cos(uRigid.y), sn = sin(uRigid.y); p = vec2(c * q.x - sn * q.y, sn * q.x + c * q.y) + vec2(0.0, 0.66); }
  p.y -= uBreath * 0.004 * ss(headY, 0.15, p.y);
  vec2 collar = vec2(0.070, 0.089); vec2 shoulder = vec2(0.193, 0.282); vec2 outerEdge = vec2(0.310, 0.382);
  float width;
  if (p.y < collar.x) width = profileWidth(p.y, vec2(min(headY, collar.x - 0.01), 0.081), collar, 0.0, 0.20);
  else if (p.y < shoulder.x) width = profileWidth(p.y, collar, shoulder, 0.20, 2.2);
  else width = profileWidth(p.y, shoulder, outerEdge, 2.2, 0.0);
  width *= mix(0.55, 1.0, ss(headY, headY + 0.085, p.y));
  float bodyCenter = mix(neckX, shift, ss(headY, outerEdge.x, p.y));
  float d = max(abs(p.x - bodyCenter) - width, headY - p.y);
  float soft = mix(0.002, 0.040, ss(0.22, 0.46, p.y)) + 1.0 / uUnit;
  float alpha = 1.0 - ss(-soft, soft, d);
  float fadeY = p.y + 0.045 * pow(clamp(abs(p.x - bodyCenter) / width, 0.0, 1.0), 2.0);
  alpha *= 1.0 - ss(0.275, 0.51, fadeY);
  if (alpha <= 0.001) discard;
  float side = abs(p.x - shift);
  float neckness = 1.0 - ss(0.03, 0.14, abs(p.x - mix(neckX, shift, ss(headY, 0.2, p.y))));
  vec3 light = uNeckC;
  light = mix(light, uThroatC, (1.0 - ss(headY + 0.085, headY + 0.205, p.y)) * neckness);
  light = mix(light, mix(uNeckC, vec3(0.96, 0.50, 0.48), 0.6), ss(0.14, 0.28, p.y) * 0.6);
  light = mix(light, uBodyC, ss(0.05, 0.22, side) * ss(0.10, 0.22, p.y));
  float lower = ss(0.20, 0.40, p.y);
  vec3 haze = mix(uHazeC, mix(uHazeC, vec3(0.72, 0.90, 0.84), 0.6), ss(-0.25, 0.20, p.x - shift));
  light = mix(light, haze, lower * 0.9);
  vec3 darkC = uBodyC;
  float throat = exp(-pow(length((p - vec2(mix(neckX, shift, 0.5), 0.14)) * vec2(1.6, 1.0)) / 0.14, 2.0));
  darkC = mix(darkC, min(uBodyC * 2.2, vec3(1.0)), (1.0 - ss(0.05, 0.30, side)) * 0.8);
  darkC = mix(darkC, uThroatC, clamp(throat * (0.85 + 0.4 * uGlowAmt), 0.0, 1.0));
  darkC *= mix(1.0, 0.35, lower);
  vec3 color = partTint(mix(light, darkC, dark), partBody);
  outEye = vec4(0.0);
  outColor = vec4(color * alpha, alpha);
}`;

// ---------- engine port ----------
const easeInOut = (x: number): number => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); };
const armSprings = () => ({ wave: new Spring(), swing: new Spring(), hug: new Spring(), bump: new Spring(), open: new Spring() });
function envelope(t: number, attack = 0.2, release = 0.25): number {
  if (t <= 0 || t >= 1) return 0;
  if (t < attack) return easeInOut(t / attack);
  if (t > 1 - release) return easeInOut((1 - t) / release);
  return 1;
}
function blinkPulse(time: number, at: number, length = 0.2): number {
  const x = (time - at) / length;
  if (x <= 0 || x >= 1) return 0;
  return x < 0.4 ? easeInOut(x / 0.4) : easeInOut((1 - x) / 0.6);
}
interface Delta { yaw: number; pitch: number; roll: number; lift: number; lean: number; blinkL: number; blinkR: number; smile: number; squint: number; eyeScale: number; glow: number; look: [number, number] | null; lookW: number;
  tongue: number; tongueJaw: number; tongueSide: number; tongueCurl: number; pucker: number; biteLip: number; pout: number; browUp: number; puffL: number; puffR: number; wince: number; near: number }
const newDelta = (): Delta => ({ yaw: 0, pitch: 0, roll: 0, lift: 0, lean: 0, blinkL: 0, blinkR: 0, smile: 0, squint: 0, eyeScale: 0, glow: 0, look: null, lookW: 0, tongue: 0, tongueJaw: 0, tongueSide: 0, tongueCurl: 0, pucker: 0, biteLip: 0, pout: 0, browUp: 0, puffL: 0, puffR: 0, wince: 0, near: 0 });
function addDelta(a: Delta, o: Delta): void {
  a.yaw += o.yaw; a.pitch += o.pitch; a.roll += o.roll; a.lift += o.lift; a.lean += o.lean;
  a.blinkL = Math.max(a.blinkL, o.blinkL); a.blinkR = Math.max(a.blinkR, o.blinkR);
  a.smile = Math.max(a.smile, o.smile); a.squint = Math.max(a.squint, o.squint);
  a.eyeScale += o.eyeScale; a.glow += o.glow;
  a.tongue = Math.max(a.tongue, o.tongue); a.tongueJaw = Math.max(a.tongueJaw, o.tongueJaw);
  a.tongueSide += o.tongueSide; a.tongueCurl = Math.max(a.tongueCurl, o.tongueCurl);
  a.biteLip = Math.max(a.biteLip, o.biteLip); a.pout = Math.max(a.pout, o.pout);
  a.pucker = Math.max(a.pucker, o.pucker); a.browUp = Math.max(a.browUp, o.browUp);
  a.near += o.near;
  a.puffL = Math.max(a.puffL, o.puffL); a.puffR = Math.max(a.puffR, o.puffR); a.wince += o.wince;
  if (o.look && o.lookW >= a.lookW) { a.look = o.look; a.lookW = o.lookW; }
}
// The shoulders lead the turn. A lighter offbeat gives each pair of nods a pulse.
function dance(d: Delta, action: PartyAction, seconds: number, reduced: boolean): number {
  const beat = seconds * action.bpm * Math.PI / 30;
  const weight = easeInOut(Math.min(1, seconds / .32)) * (reduced ? .3 : 1);
  const deg = weight * Math.PI / 180;
  const dip = Math.cos(beat) * (.85 + .15 * Math.cos(beat / 2));
  const side = Math.sin(beat / 2);
  switch (action.id) {
    case "headBob":
      d.pitch -= deg * (3 + 12 * dip);
      d.roll += deg * 3 * Math.sin(beat / 4);
      d.lean += weight * .03 * Math.cos(beat + .5);
      return 0;
    case "sway":
      d.yaw += deg * 14 * Math.sin(beat / 4 - .4);
      d.roll -= deg * 11 * Math.sin(beat / 4);
      d.pitch -= deg * 4 * side;
      return weight * .062 * Math.sin(beat / 4 + .6);
    case "bounce":
      d.lift -= weight * .055 * Math.cos(beat + .45);
      d.pitch -= deg * (3 + 9 * dip);
      d.yaw += deg * 12 * side;
      d.roll += deg * 10 * Math.cos(beat / 2);
      return weight * .055 * Math.sin(beat / 2 + .55);
  }
}

function gestureDelta(g: GestureId, time: number, people = false): Delta {
  const d = newDelta(); const dur = gestureLength(g, people); const t = time / dur; const deg = Math.PI / 180;
  switch (g) {
    case "wave": {
      const e = envelope(t,.22,.26);
      d.roll = .068 * e; d.yaw = -.11 * e; d.pitch = -.069 * blinkPulse(time,.45,1.1);
      break;
    }
    case "fistBump": {
      const e = envelope(t,.25,.32);
      d.yaw = -.15*e; d.pitch = -.1*e + .19*blinkPulse(time,1.39,1.07);
      d.roll = .095*e; d.lean = .085*e; d.eyeScale = .19*blinkPulse(time,1.58,.68);
      break;
    }
    case "hug": {
      const e = envelope(t,.31,.34);
      d.lean = .11 * e; d.pitch = -.13 * e; d.roll = -.095 * e; d.smile = .94 * e;
      break;
    }
    case "blink": { const b = blinkPulse(time, 0, dur); d.blinkL = b; d.blinkR = b; break; }
    case "doubleBlink": { const b = Math.max(blinkPulse(time, 0, 0.2), blinkPulse(time, 0.28, 0.22)); d.blinkL = b; d.blinkR = b; break; }
    case "winkLeft": case "winkRight": {
      const e = envelope(t, 0.18, 0.35);
      if (g === "winkLeft") d.blinkL = e; else d.blinkR = e;
      if (people) {
        // A grin climbs into the closing eye and takes the brow and nose with it.
        const side = g === "winkLeft" ? 1 : -1, grin = envelope(t, .14, .38);
        d.smile = .9 * grin; d.wince = -side * grin;
        d.roll = side * 6 * deg * grin; d.yaw = side * 3 * deg * grin; d.pitch = -1.5 * deg * grin; d.lean = .02 * grin;
        break;
      }
      d.roll = (g === "winkLeft" ? 1 : -1) * 7 * deg * e; d.smile = 0.25 * e; d.lift = 0.01 * e; break;
    }
    case "smile": {
      const e = envelope(t, 0.15, 0.25);
      // Keep the chin near level so looking back at the camera doesn't
      // close the upper lids over a smiling portrait's raised cheeks.
      d.smile = e; d.pitch = (people ? 1 : 5) * deg * e;
      d.roll = 4 * deg * Math.sin(time * 3) * e; d.lift = 0.015 * e; d.glow = 0.15 * e;
      break;
    }
    case "tilt": { const e = envelope(t, 0.25, 0.3); d.roll = 17 * deg * e; d.yaw = -6 * deg * e; d.pitch = 3 * deg * e; d.eyeScale = 0.06 * e; break; }
    case "nod": { const e = envelope(t, 0.1, 0.25); d.pitch = -11 * deg * Math.sin(time * 2 * Math.PI * 2) * e; d.blinkL = 0.15 * e; d.blinkR = 0.15 * e; break; }
    case "shake": { const e = envelope(t, 0.1, 0.3); d.yaw = 16 * deg * Math.sin(time * 2 * Math.PI * 2.2) * e; d.squint = 0.3 * e; break; }
    case "lookAround": {
      let x: number;
      if (time < 0.4) x = -easeInOut(time / 0.4); else if (time < 1.2) x = -1; else if (time < 1.7) x = -1 + 2 * easeInOut((time - 1.2) / 0.5);
      else if (time < 2.5) x = 1; else x = 1 - easeInOut((time - 2.5) / 0.5);
      d.look = [x * 0.85, 0.05]; d.lookW = envelope(t, 0.05, 0.12); d.blinkL = blinkPulse(time, 1.25, 0.2); d.blinkR = d.blinkL; break;
    }
    case "surprised": { const e = envelope(t, 0.06, 0.45); d.eyeScale = 0.32 * e; d.pitch = 8 * deg * e; d.lift = 0.035 * e; d.lean = -0.06 * e; d.glow = 0.6 * e; break; }
    case "squint": { const e = envelope(t, 0.2, 0.3); d.squint = 0.85 * e; d.pitch = -4 * deg * e; d.yaw = 7 * deg * e; d.lean = 0.05 * e; break; }
    case "think": { const e = envelope(t, 0.18, 0.2); d.look = [0.55, 0.65]; d.lookW = e; d.roll = -6 * deg * e; d.squint = 0.3 * e; d.glow = (0.25 + 0.25 * Math.sin(time * 6)) * e; break; }
    case "listen": { const e = envelope(t, 0.15, 0.2); d.lean = 0.08 * e; d.roll = 8 * deg * e; d.eyeScale = 0.05 * e; d.glow = (0.2 + 0.35 * (0.5 + 0.5 * Math.sin(time * 5))) * e; break; }
    case "leanIn": {
      // Come closer from the shoulders, hold the viewer's eye, then ease back. The chin tucks so the eyes stay level.
      const e = envelope(t, .2, .34);
      d.lean = .12 * e; d.near = .09 * e; d.pitch = -4 * deg * e; d.lift = -.012 * e; d.browUp = .22 * e; d.smile = .2 * e;
      d.look = [0, 0]; d.lookW = e; d.glow = .12 * e;
      break;
    }
    case "tongueOut": {
      // The jaw drops first and closes last. The face stays level, as if for a doctor.
      const e = envelope(t, .22, .2), jaw = envelope(t, .13, .16);
      d.tongue = e; d.tongueJaw = .56 * jaw; d.pitch = 3.2 * deg * jaw; d.lean = .02 * jaw;
      break;
    }
    case "tonguePlayful": {
      // A grin and a wink around a quick wag from side to side.
      const e = envelope(t, .17, .17), jaw = envelope(t, .1, .13), wag = easeInOut((time - .75) / .3) * (1 - easeInOut((time - 1.9) / .4));
      d.tongue = .84 * e; d.tongueJaw = .37 * jaw; d.smile = .74 * jaw;
      d.tongueSide = e * (.6 * (1 - wag) + wag * Math.cos((time - .75) * 2 * Math.PI * 1.75));
      d.tongueCurl = .30 * e;
      d.blinkR = envelope((time - 1.75) / 1.05, .16, .3);
      d.roll = -8 * deg * jaw; d.yaw = 5 * deg * jaw; d.pitch = 2 * deg * jaw; d.lift = .012 * jaw;
      break;
    }
    case "pucker": {
      // A light duck face: lifted brows, open eyes and a small second push of the lips.
      const e = envelope(t, .2, .24);
      d.pucker = e * (1 - .2 * blinkPulse(time, .95, .5)); d.browUp = .3 * e;
      d.roll = 3 * deg * e; d.pitch = 1.5 * deg * e; d.lean = .015 * e;
      break;
    }
    case "biteLip": {
      const e = envelope(t, .18, .22);
      d.biteLip = e; d.roll = -2.5 * deg * e; d.pitch = 2 * deg * e;
      d.squint = .14 * e; d.look = [0, -.12]; d.lookW = .55 * e;
      break;
    }
    case "pout": {
      const e = envelope(t, .21, .25);
      d.pout = e; d.pitch = -4 * deg * e; d.roll = 2 * deg * e;
      d.look = [0, .24]; d.lookW = .72 * e; d.squint = .09 * e;
      break;
    }
    case "puffCheeks": {
      // Hold a breath in both cheeks and let it wobble from side to side.
      const e = envelope(t, .2, .2), slosh = .1 * Math.sin((time - .5) * 5.2) * e;
      d.puffL = e * .9 + slosh; d.puffR = e * .9 - slosh; d.browUp = .8 * e;
      d.pitch = 1.5 * deg * e; d.roll = 1.6 * deg * Math.sin((time - .5) * 5.2) * e; d.lift = .008 * e;
      d.look = [0, .22]; d.lookW = .6 * e;
      break;
    }
    case "sleep": { const e = easeInOut(time / 1.2); d.blinkL = e; d.blinkR = e; d.pitch = -14 * deg * e + 2 * deg * Math.sin(time * 1.1) * e; d.roll = 6 * deg * e; d.lift = -0.02 * e; d.glow = -0.55 * e; break; }
  }
  return d;
}

// Sustained face for "Emote with me": eye shape, gaze and small rigid head offsets per mood axis. Blended with springs.
export type Axis = "joy" | "warm" | "anger" | "sad" | "surprise" | "curious" | "think" | "unsure" | "playful" | "agree" | "calm" | "listen" | "neutral"
  | "stern" | "furious" | "scream" | "skeptical" | "afraid" | "bashful" | "flirty" | "smitten" | "cry" | "softSmile" | "smirk" | "amazed" | "indignant"
  | "confused" | "sleepy" | "excited" | "bored" | "laughing" | "proud" | "relieved" | "worried" | "disgusted" | "unimpressed"
  | "realHappy" | "happyPlus";
interface FacePose {
  w: number; jaw: number; round: number; squeeze: number; snarl: number; doubt: number; worry: number; seal: number; smirk: number;
  /** One-sided touches: lips drawn right, a slight purse, left brow up, right corner down, right brow down. */
  aside: number; purse: number; arch: number; dip: number; knit: number;
  smile: number; squint: number; slant: number; halfMoon: number; lidTop: number; brow: number; closed: number;
  elw: number; elh: number; erw: number; erh: number; eyeScale: number;
  lookX: number; lookY: number; lookW: number; pitch: number; roll: number; slowBlink: number; droop: number; lean: number; lift: number; bounce: number; yaw: number;
}
const FEELING_FACE: Record<FeelingId, Axis> = { calm: "calm", warm: "warm", listening: "listen", curious: "curious", thinking: "think", unsure: "unsure", delighted: "joy", startled: "surprise", angry: "anger", deflated: "sad",
  stern: "stern", furious: "furious", scream: "scream", skeptical: "skeptical", afraid: "afraid", bashful: "bashful", flirty: "flirty", smitten: "smitten", cry: "cry", softSmile: "softSmile", smirk: "smirk", amazed: "amazed", indignant: "indignant",
  realHappy: "realHappy", happyPlus: "happyPlus",
  confused: "confused", sleepy: "sleepy", excited: "excited", bored: "bored", laughing: "laughing", proud: "proud", relieved: "relieved", worried: "worried", disgusted: "disgusted", unimpressed: "unimpressed" };
const FACE_FEELING: Partial<Record<Axis, FeelingId>> = {
  ...Object.fromEntries(Object.entries(FEELING_FACE).map(([feeling, axis]) => [axis, feeling])), playful: "flirty", agree: "warm",
};
const NEUTRAL_FACE: FacePose = { w: 0, jaw: 0, round: 0, squeeze: 0, snarl: 0, doubt: 0, worry: 0, seal: 0, smirk: 0, aside: 0, purse: 0, arch: 0, dip: 0, knit: 0, smile: 0, squint: 0, slant: 0, halfMoon: 0, lidTop: 0, brow: 0, closed: 0, elw: 1, elh: 1, erw: 1, erh: 1, eyeScale: 1, lookX: 0, lookY: 0, lookW: 0, pitch: 0, roll: 0, slowBlink: 0, droop: 0, lean: 0, lift: 0, bounce: 0, yaw: 0 };
const deg2 = Math.PI / 180;
const face = (o: Partial<FacePose>): FacePose => ({ ...NEUTRAL_FACE, w: 1, ...o });
const FACES: Record<Axis, FacePose> = {
  joy: face({ smile: 1, bounce: 1 }),
  playful: face({ smile: 1, slant: -0.15, bounce: 0.6 }),
  warm: face({ smile: 0.6, lidTop: 0.35 }),
  calm: face({ lidTop: 0.5, elh: 0.9, erh: 0.9 }),
  agree: face({ smile: 0.55, lidTop: 0.3 }),
  listen: face({ elw: 1.25, elh: 1.3, erw: 1.25, erh: 1.3, roll: 6 * deg2 }),
  anger: face({ brow: 1, slant: 0.6, squint: 0.6, elh: 0.95, erh: 0.95, lean: 0.14, pitch: -4 * deg2 }),
  cry: face({ droop: 1, worry: .78, lidTop: .32, squint: .23, slant: .32, pitch: -9 * deg2, roll: 3 * deg2, lookY: -.32, lookW: .7, jaw: .16, slowBlink: .55, lift: -.025 }),
  sad: face({ droop: 1, lidTop: 0.42, pitch: -17 * deg2, lift: -0.05 }),
  surprise: face({ elw: 1.0, elh: 1.2, erw: 1.0, erh: 1.2, eyeScale: 1.22, lean: -0.1, pitch: 6 * deg2 }),
  curious: face({ elw: 0.8, elh: 0.85, erw: 1.7, erh: 2.1, roll: 17 * deg2, lookX: 0.1, lookY: 0.35, lookW: 0.6, lean: 0.07 }),
  think: face({ knit: .22, purse: .24, lookX: 0.85, lookY: 0.9, lookW: 0.95, lidTop: 0.25, roll: -7 * deg2, yaw: -9 * deg2, slowBlink: 1 }),
  unsure: face({ arch: .6, dip: .41, lookX: -0.9, lookY: 0.2, lookW: 0.9, lidTop: 0.3, elw: 0.7, elh: 0.75, slowBlink: 0.6 }),
  stern: face({ brow: .65, slant: .24, squint: .35, lidTop: .32, elh: .69, erh: .69, pitch: -5 * deg2, lookW: .8 }),
  furious: face({ brow: 1, slant: .85, squint: .38, jaw: .42, droop: .13, lean: .17, roll: -5 * deg2, pitch: -7 * deg2 }),
  scream: face({ brow: .83, slant: .65, squint: .84, elh: .75, erh: .75, jaw: 1, lift: .045, pitch: 12 * deg2, lookW: .75 }),
  skeptical: face({ elw: 1.2, elh: 1.48, erw: .95, erh: .66, lidTop: .24, lookX: .81, lookY: .1, lookW: .88, yaw: -19 * deg2, roll: -11 * deg2 }),
  afraid: face({ elw: 1.11, erw: 1.11, elh: 1.65, erh: 1.65, droop: .63, jaw: .25, lean: -.14, pitch: -3 * deg2, roll: 4 * deg2 }),
  bashful: face({ smile: .46, pitch: -8 * deg2, roll: 6 * deg2, yaw: 10 * deg2, lookX: -.54, lookY: -.42, lookW: .86, lidTop: .22, slowBlink: .5 }),
  flirty: face({ smile: .74, yaw: -13 * deg2, roll: -7 * deg2, lookX: .62, lookY: .14, lookW: .94, elh: 1.26, erh: .82, squint: .11, lean: .035 }),
  smitten: face({ smile: .93, pitch: 4 * deg2, roll: 9 * deg2, eyeScale: 1.12, lookY: .29, lookW: .84, lean: .054, bounce: .18 }),
  softSmile: face({ smile: .6, lidTop: .18, roll: 2 * deg2 }),
  smirk: face({ smile: .42, yaw: 7 * deg2, roll: -6 * deg2, lookX: -.22, lookY: .06, lookW: .7, elh: 1.16, erh: .74 }),
  amazed: face({ smile: .6, jaw: .42, elw: 1.05, erw: 1.05, elh: 1.3, erh: 1.3, eyeScale: 1.12, lean: -.05, pitch: 5 * deg2, lift: .02, lookY: .12, lookW: .4 }),
  indignant: face({ brow: .85, slant: .45, jaw: .24, elh: 1.08, erh: 1.08, lean: .13, yaw: -6 * deg2, roll: 4 * deg2, pitch: -4 * deg2, lookW: .7 }),
  confused: face({ aside: .52, doubt: .94, elh: 1.23, erh: .62, squint: .28, roll: 11 * deg2, yaw: -4 * deg2, lookW: .9, jaw: .07 }),
  sleepy: face({ squeeze: .62, lidTop: .72, elh: .58, erh: .58, jaw: .17, round: .58, slowBlink: 1, pitch: -8 * deg2, lift: -.022 }),
  excited: face({ smile: .93, elh: 1.41, erh: 1.41, eyeScale: 1.08, jaw: .28, lean: .06, lift: .024, bounce: .86 }),
  bored: face({ squeeze: .38, lidTop: .56, elh: .7, erh: .7, slowBlink: .77, lookX: -.58, lookY: .08, lookW: .82, roll: -5 * deg2, lean: -.05 }),
  laughing: face({ smile: 1, halfMoon: 1, squeeze: .71, squint: .73, jaw: .54, pitch: 6 * deg2, bounce: .5, roll: 3 * deg2 }),
  realHappy: face({ smile: .76, halfMoon: .78, closed: 1, squint: .19, worry: .44, jaw: .44, round: .16, pitch: 10 * deg2, roll: -4 * deg2, lookW: .85, lift: .012 }),
  happyPlus: face({ smile: .91, halfMoon: 1, closed: 1, squint: .38, worry: .72, brow: .22, jaw: .79, round: .26, pitch: 14 * deg2, roll: 8 * deg2, yaw: -5 * deg2, lookW: .92, lift: .026 }),
  proud: face({ smile: .58, seal: 1, squeeze: .18, lidTop: .26, pitch: 10 * deg2, lift: .032, lookY: -.22, lookW: .85 }),
  relieved: face({ smile: .42, halfMoon: .65, seal: 1, squeeze: .25, lidTop: .4, slowBlink: 1, pitch: -3 * deg2, lift: -.024, lean: -.035 }),
  worried: face({ worry: 1, brow: .21, droop: .47, slant: .37, elh: 1.13, erh: 1.13, roll: -4 * deg2, pitch: -4 * deg2, lookW: .85 }),
  disgusted: face({ snarl: 1, brow: .48, slant: .48, droop: .31, squint: .54, jaw: .115, lean: -.08, yaw: 7 * deg2, roll: -5 * deg2 }),
  unimpressed: face({ doubt: .55, squeeze: .27, elh: 1.06, erh: .68, lidTop: .44, lookW: 1, yaw: 4 * deg2, pitch: 3 * deg2 }),
  neutral: face({ w: 0 }),
};
const FACE_KEYS = Object.keys(NEUTRAL_FACE) as (keyof FacePose)[];
/** Which part of the face each value belongs to. Anything not listed sits around the eyes. */
const FACE_PART: Partial<Record<keyof FacePose, MoodPart>> = {
  smile: "mouth", jaw: "mouth", round: "mouth", snarl: "mouth", seal: "mouth", smirk: "mouth", droop: "mouth", aside: "mouth", purse: "mouth", dip: "mouth",
  brow: "brows", doubt: "brows", worry: "brows", arch: "brows", knit: "brows",
  pitch: "head", roll: "head", yaw: "head", lean: "head", lift: "head", bounce: "head",
};
// For People, let the eyes lead a glance. Keep head angles and jaw motion
// within a conversational range even when viewed in a tight crop.
const PORTRAIT_FACES: Record<Axis, FacePose> = {
  ...FACES,
  warm: face({ smile: .52, squint: .05, lidTop: .16, roll: 1.2 * deg2 }),
  joy: face({ smile: .94, squint: .13, bounce: .22, pitch: 1.6 * deg2, roll: -2.3 * deg2 }),
  // Looking at you, not past you, with the head tipped a little.
  smitten: face({ smile: .92, pitch: 1.2 * deg2, roll: 5 * deg2, eyeScale: 1.02, lookY: .05, lookW: .6, lean: .03, bounce: .1 }),
  // Seal keeps the lips together. Smirk leaves most of the smile on one side.
  softSmile: face({ smile: .78, seal: 1, squint: .08, lidTop: .08, roll: 1.6 * deg2 }),
  smirk: face({ smile: .98, seal: 1, smirk: 1, squint: .1, lidTop: .17, yaw: 5 * deg2, roll: -3.6 * deg2, lookX: -.1, lookW: .5 }),
  listen: face({ elh: 1.11, erh: 1.09, roll: 4.8 * deg2, lean: .036, smile: .1 }),
  curious: face({ elh: .96, erh: 1.35, roll: 8 * deg2, lookX: .12, lookY: .12, lookW: .52, lean: .04 }),
  think: face({ knit: .22, purse: .24, lookX: .67, lookY: .52, lookW: .83, lidTop: .2, roll: -4 * deg2, yaw: -12 * deg2, slowBlink: .24 }),
  unsure: face({ arch: .6, dip: .41, lookX: -.7, lookY: .14, lookW: .76, yaw: 12 * deg2, roll: -2 * deg2, lidTop: .22, squint: .11 }),
  anger: { ...FACES.anger, pitch: -2.4 * deg2, lean: .04 },
  stern: { ...FACES.stern, pitch: -5 * deg2, squint: .2, squeeze: .26 },
  furious: { ...FACES.furious, jaw: .32, snarl: 1, squeeze: .17, lean: .065, roll: -3 * deg2, pitch: -4 * deg2 },
  scream: { ...FACES.scream, jaw: .82, squint: .93, squeeze: .35, pitch: 7 * deg2, lift: .022 },
  skeptical: { ...FACES.skeptical, doubt: 1, lookX: .71, yaw: -14 * deg2, roll: -6 * deg2 },
  afraid: { ...FACES.afraid, worry: 1, elh: 1.45, erh: 1.45, jaw: .16, droop: .49, lean: -.052 },
  sad: face({ droop: .65, lidTop: .53, pitch: -7 * deg2, lift: -.019, lookY: -.28, lookW: .52 }),
  surprise: face({ elh: 1.16, erh: 1.16, eyeScale: 1.115, lean: -.045, pitch: 2.1 * deg2 }),
};

// Blend the lip shape with the rest of the expression. The Alloy plate
// keeps its smaller range of motion.
const PEOPLE_FACES: Record<Axis, FacePose> = {
  ...PORTRAIT_FACES,
  // Relaxed candid smile with level chin and clear eyes instead of a wide grin.
  joy: face({ smile: .85, squint: .03, lidTop: 0, bounce: .14, pitch: -.8 * deg2, roll: -1.8 * deg2 }),
  curious: { ...PORTRAIT_FACES.curious, jaw: .2, round: .27, erh: 1.47 },
  surprise: { ...PORTRAIT_FACES.surprise, jaw: .33, round: .3, elh: 1.26, erh: 1.26, eyeScale: 1.14 },
  // Wonder, not alarm: the brows arch from the middle and the corners of the open mouth turn up.
  amazed: face({ smile: .7, jaw: .4, round: .12, worry: .6, elh: 1.36, erh: 1.36, eyeScale: 1.07, lean: -.03, pitch: 2 * deg2, roll: -3 * deg2, lookY: .08, lookW: .5 }),
  // "Excuse me?" The brow drops but the eyes stay open, and the lips push out around a short "oh".
  indignant: face({ brow: .92, jaw: .22, round: .62, slant: .3, elh: 1.3, erh: 1.2, lean: .06, yaw: -5 * deg2, roll: 4 * deg2, pitch: -3 * deg2, lookW: .85 }),
};

class Prog {
  p: WebGLProgram; locs = new Map<string, WebGLUniformLocation | null>(); gl: WebGL2RenderingContext;
  constructor(gl: WebGL2RenderingContext, vs: string, fs: string) {
    this.gl = gl;
    const mk = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader: " + gl.getShaderInfoLog(s));
      return s;
    };
    this.p = gl.createProgram()!;
    gl.attachShader(this.p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(this.p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(this.p);
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) throw new Error("link: " + gl.getProgramInfoLog(this.p));
  }
  use(): void { this.gl.useProgram(this.p); }
  l(name: string): WebGLUniformLocation | null {
    if (!this.locs.has(name)) this.locs.set(name, this.gl.getUniformLocation(this.p, name));
    return this.locs.get(name) ?? null;
  }
  m4(n: string, v: M4): void { this.gl.uniformMatrix4fv(this.l(n), false, v); }
  f(n: string, v: number): void { this.gl.uniform1f(this.l(n), v); }
  v2(n: string, a: number, b: number): void { this.gl.uniform2f(this.l(n), a, b); }
  v3(n: string, c: ArrayLike<number>): void { this.gl.uniform3f(this.l(n), c[0], c[1], c[2]); }
  v4(n: string, a: number, b: number, c: number, d: number): void { this.gl.uniform4f(this.l(n), a, b, c, d); }
}
interface GpuMesh { vao: WebGLVertexArrayObject; count: number; rings: Float32Array; length: number }

type Look = { c: Record<CKey, RGB>; n: Record<NumKey, number> };
const CKEYS: CKey[] = ["s0", "s1", "s2", "s3", "s4", "neck", "throat", "body", "haze", "eye", "glow", "bg"];
const NKEYS = Object.keys(NEUTRAL) as NumKey[];
const FEEL_NUMS: NumKey[] = ["elw", "elh", "erw", "erh", "slant", "halfMoon", "lidTop", "brow", "spikes", "dots", "swirl", "eyeY", "gap"];
function makeLook(def: StyleDef): Look {
  const c = {} as Record<CKey, RGB>; for (const k of CKEYS) c[k] = hexToRgb(def.colors[k]);
  const n = { ...NEUTRAL, ...def.nums } as Record<NumKey, number>;
  return { c, n };
}
function copyLook(l: Look): Look {
  const c = {} as Record<CKey, RGB>; for (const k of CKEYS) c[k] = [l.c[k][0], l.c[k][1], l.c[k][2]];
  return { c, n: { ...l.n } };
}

export class BroskiScene {
  canvas: HTMLCanvasElement; gl: WebGL2RenderingContext;
  styleId: StyleId = "broski"; feeling: FeelingId = "calm"; meltOnThinking = true;
  onChange: (() => void) | null = null;
  /** Called at the end of every rendered frame (the WebGL buffer is still readable here). */
  onFrame: (() => void) | null = null;
  onInviteFrame: (() => void) | null = null;
  private head: Prog; private body: Prog; private flat: Prog;
  private visor?: { head: Prog; body: Prog; mesh: GpuMesh };
  private baymax?: ReturnType<typeof createBaymax>;
  private lumi?: ReturnType<typeof createLumi>;
  private lumiMotion = new LumiMotion();
  private sila?: ReturnType<typeof createSila>;
  private silaMotion = new SilaMotion();
  private orrivu?: ReturnType<typeof createRobot>;
  orrivuEyes = false;
  orrivuMoodLine = true;
  get orrivuAccent(): RGB | undefined {
    return this.styleId === "orrivu" && this.orrivuMoodLine && this.selectedMood
      ? ORRIVU_LINES[this.selectedMood] : undefined;
  }
  get orrivuLine(): string { return rgbToHex(this.orrivuAccent ?? this.tgt.c.glow); }
  private orrivuMouth = false;
  private aumi?: ReturnType<typeof createRobot>;
  private twox?: ReturnType<typeof createTwox>;
  private twoxMotion = new TwoxMotion();
  private arms = armSprings();
  private fullFigure = false;
  private figureMix = 0;
  private reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  private headMesh: GpuMesh; private bodyMesh: GpuMesh;
  private cur: Look; private tgt: Look;
  private raf = 0; private last = 0; private disposed = false;
  /** 1.25.4 picture-in-picture: the window whose requestAnimationFrame and devicePixelRatio drive the loop (the PiP window while the stage lives there). */
  private frameWin: Window = window;
  /** Called synchronously right after each frame is drawn, while the WebGL drawing buffer is still valid (used to copy frames for video PiP). */
  onClipFrame: (() => void) | null = null;
  onDrawn: (() => void) | null = null;
  private time = 0;
  /** The clock for drifting colours and swirls. Still stops it. */
  private flowTime = 0;
  private clips: { g: GestureId; start: number; automatic?: boolean; hold?: number }[] = []; private asleep = false; private sleepStart = 0;
  private breathLevel: BreathLevel | null = null; private breathStart = 0; private breathCur: BreathFrame = zeroBreath();
  private target: [number, number] | null = null; private targetSetAt = 0; private attention = "idle";
  private eyeContact = 0;
  private nextBlink = 1.5; private nextSaccade = 0.8; private saccade: [number, number] = [0, 0];
  private sp = { eyeX: new Spring(), eyeY: new Spring(), yaw: new Spring(), pitch: new Spring(), roll: new Spring(), lift: new Spring(), lean: new Spring(), near: new Spring(), body: new Spring(), ox: new Spring(), oy: new Spring(), bx: new Spring(), leanB: new Spring(), smile: new Spring(), eyeSmile: new Spring(), squint: new Spring(), eyeScale: new Spring(1), glow: new Spring(0.75), melt: new Spring(0), moodLook: new Spring(0), tongue: new Spring(), tongueJaw: new Spring(), tongueSide: new Spring(), tongueCurl: new Spring(), pucker: new Spring(), biteLip: new Spring(), pout: new Spring(), browUp: new Spring(), puffL: new Spring(), puffR: new Spring(), wince: new Spring() };
  move: [number, number] = [0, 0];
  private pose = { yaw: 0, pitch: 0, roll: 0, lift: 0, lean: 0, blinkL: 0, blinkR: 0, smile: 0, squint: 0, eyeScale: 1, glow: 0.75, eye: [0, 0], breath: 0, bodyShift: 0, melt: 0, ox: 0, oy: 0, bx: 0, leanB: 0, tongue: 0, tongueJaw: 0, tongueSide: 0, tongueCurl: 0, pucker: 0, biteLip: 0, pout: 0, browUp: 0, puffL: 0, puffR: 0, wince: 0, near: 0 };
  private taskUntil = 0; private meltHold = false;
  private cam = { yaw: 0, pitch: 0.06, dist: 5.2, tYaw: 0, tPitch: 0.06, tDist: 5.2 };
  // Keep manual zoom independent of the camera's fit above a mobile sheet.
  private magnify = { s: 1, x: 0, y: 0, ts: 1, tx: 0, ty: 0 };
  private anchor = { x: 0, y: 0, unit: 100 };
  private framePan = 0;
  private talkOffset = { x: 0, y: 0, tx: 0, ty: 0 };
  private frameRegion: { top: number; bottom: number } | null = null;
  editingShirt = false;
  private frameMaxScale = 1;
  private sideInset = 0;
  private sideTarget = 0;
  private sideShift = 0;
  /** The editor is docked on the left, so the free space is on the right. */
  get sideOnLeft(): boolean { return this.sideTarget < 0; }
  setSideInset(width: number, immediate: boolean): void {
    // Negative offsets reserve space on the left. Both sides reduce the available width.
    this.sideInset = Math.abs(width);
    this.sideTarget = width;
    if (immediate) this.sideShift = width;
  }
  private faceId: Axis = "neutral";
  private mix: Partial<Record<FeelingId, number>> | null = null; private mixFace: FacePose | null = null;
  private faceCur: FacePose = { ...NEUTRAL_FACE };
  private moodOrder = new MoodOrder<FacePose>(NEUTRAL_FACE);
  /** The smile as the eyes show it. They warm before the lips finish. */
  private eyeSmile = 0;
  // 1.12.0 mouth + assistant states
  private mouthPreference = false;
  get mouthOn(): boolean { return this.styleId === "orrivu" ? this.orrivuMouth : !this.faceless && (this.isPortrait || this.mouthPreference); }
  get fixedMouth(): boolean { return this.isPortrait || this.faceless; }
  /** Styles that show speech as light instead of a mouth. */
  private get faceless(): boolean { return this.styleId === "baymax" || this.styleId === "sila" || this.styleId === "2x" || this.styleId === "aumi"; }
  material = { layer: 0, previous: 0, start: 0, parts: 0, meshReveal: 1 };
  portraitLight?: import("./portrait-light").PortraitLight;
  setMaterial(layer: number, sweep = false, parts = 0): void {
    this.material = { layer, parts, meshReveal: 1, previous: sweep ? this.material.layer : layer, start: this.time };
  }
  assist: AssistState | null = null; bgOn = false;
  private stateStart = 0; private talkUntil = 0; private voiceLevel: number | null = null;
  private shoulders: { roll: number; x: number } | null = null;
  private torsoRoll = new Spring();
  private torsoX = new Spring();
  setShoulders(pose: { roll: number; x: number } | null): void { this.shoulders = pose; }
  private track: { yaw: number; pitch: number; roll: number; blinkL: number; blinkR: number; jaw: number } | null = null; private trackW = 0;
  private fx = { eyeVis: 1, dim: 1, tint: [1, 1, 1, 0] as number[], orb: [0, 0.24, 0.05, 0] as number[], ring: [0, -0.03, 0.13, 0] as number[], ringA: 0, mouthVis: 0, mouthOpen: 0, mouthCurve: 0.3, mouthW: 0.05 };
  /** 1.22.8: Chat voice commands. A look-direction override that expires, and eyes held shut until opened. */
  private lookHold: [number, number] | null = null; private lookHoldUntil = 0; eyesClosed = false;
  holdLook(x: number | null, y = 0, seconds = 6): void { if (x === null) { this.lookHold = null; return; } this.lookHold = [x, y]; this.lookHoldUntil = this.time + seconds; }
  visiGaze(): [number, number] | null {
    if (this.track) return [this.track.yaw, this.track.pitch];
    return this.attention === "joystick" ? this.target : this.lookHold ?? this.phoneLook ?? (this.duoOn ? [this.duo!.look[0] * .5, this.duo!.look[1] * .35] : null);
  }
  getLookHold(): [number, number] | null { return this.lookHold; }
  setEyesClosed(on: boolean): void { this.eyesClosed = on; }
  blinkHold = false; // Emote with me: no random blinks while a mood shows or a clip records
  private fr = { s: 1, y: 0 };
  private ptrs = new Map<number, { x: number; y: number }>(); private downAt = 0; private moved = 0; private pinch = 0;
  // 1.24.1: double tap / double click reset, detected from pointer events (touch dblclick is unreliable and slow to synthesise).
  private taps: { x: number; y: number; t: number }[] = []; private multiTouch = false; private lastResetAt = -1e9; private tapSmile = 0;
  private cleanup: (() => void)[] = [];
  /** Test hook (1.17.0): hold the head at a fixed pose with frozen idle motion. Angles in radians. */
  /** 1.25.10 test hook: no idle wander, saccades, breathing or idle roll, so screenshot diffs only see the face and gestures. */
  debugStill = false;
  /**
   * No swaying, breathing, glancing or head movement of its own. Blinks, moods, actions and speech still show.
   * Starts from the device's reduced motion setting and follows it until someone chooses.
   */
  still = this.reducedMotion.matches;
  private followMotion = (): void => { if (!this.stillChosen) { this.still = this.reducedMotion.matches; this.onChange?.(); } };
  private stillChosen = false;
  setStill(on: boolean): void {
    this.stillChosen = true;
    if (on && this.attention === "pointer") { this.target = null; this.attention = "idle"; }
    this.still = on;
    this.onChange?.();
  }
  private talkMotion = new TalkMotion();
  /** How far a planned reply has taken the head over from the idle wander. */
  private talkLead = 0;
  private listenFace = new ListenFace();
  /** The planned brows, lead side and held look as shown, eased so an interruption never snaps them. */
  private talkBrow = { up: 0, down: 0, lead: 0, press: 0, smile: 0 };
  private reaction: { id: Reaction; start: number; at: number } | null = null;
  react(id: Reaction | null): void {
    this.reaction = id ? { id, start: this.time, at: performance.now() } : null;
  }
  /** 1.25.10 test hook: software GL runs the engine at a fraction of real time, so tests freeze the clock and step it by hand with debugAdvance(). */
  debugFreeze = false;
  debugAdvance(seconds: number): void { for (let i = 0, n = Math.max(1, Math.ceil(seconds / 0.05)); i < n; i++) this.stepEngine(0.05); }
  debugPose: { yaw: number; pitch: number; roll: number; lift?: number; lean?: number } | null = null;
  /** Test hook (1.17.0): draw the head red and the body (neck and torso) green, no style effects. */
  debugMask = false;
  /** test hook: pin the dynamic resolution scale (null = automatic) */
  debugScale: number | null = null;
  private stops = new Float32Array(15);
  private stopsArr(): Float32Array { const L = this.cur; [L.c.s0, L.c.s1, L.c.s2, L.c.s3, L.c.s4].forEach((col, i) => { this.stops[i * 3] = col[0]; this.stops[i * 3 + 1] = col[1]; this.stops[i * 3 + 2] = col[2]; }); return this.stops; }
  // 1.17.0: while the mouse is over a control, face forward and stop following the cursor (hover never starts anything).
  private uiFace = false; private uiW = 0; private uiSnap = false;
  /** Face forward while the pointer rests on the controls. instant = snap (reduced motion). */
  setUiFace(on: boolean, instant = false): void {
    if (on === this.uiFace) return;
    this.uiFace = on;
    if (on && this.attention === "pointer") { this.target = null; this.attention = "idle"; }
    if (instant) this.uiSnap = true;
  }
  /** Test hook: whether the controls hold the head forward, and the eased weight 0..1. */
  uiFaceState(): { on: boolean; w: number } { return { on: this.uiFace, w: this.uiW }; }
  private capReq: ((px: Uint8Array, w: number, h: number) => void) | null = null;
  /** Test hook (1.17.0): read back the next rendered frame (RGBA, bottom row first). */
  capture(): Promise<{ px: Uint8Array; w: number; h: number }> { return new Promise((res) => { this.capReq = (px, w, h) => res({ px, w, h }); }); }
  /** Test hook (1.17.0): jump the orbit camera (no easing). */
  setCamera(yaw: number, pitch: number, dist: number): void { this.clearMagnification(true); const c = this.cam; c.yaw = c.tYaw = yaw; c.pitch = c.tPitch = pitch; c.dist = c.tDist = dist; }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    // 1.25.0: antialias off on the canvas; the scene renders into our own 4x MSAA framebuffer and is resolved onto the canvas.
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true });
    if (!gl) throw new Error("WebGL2 is not available in this browser");
    this.gl = gl;
    this.head = new Prog(gl, HEAD_VS, HEAD_FS); this.body = new Prog(gl, BODY_VS, BODY_FS); this.flat = new Prog(gl, FLAT_VS, FLAT_FS);
    this.headMesh = this.upload(gridMesh(96, 128, headSurface, true, true, true));
    this.bodyMesh = this.upload(gridMesh(90, 72, bodySurface, false, false, false));
    this.cur = makeLook(STYLES[0]); this.tgt = copyLook(this.cur);
    this.faceId = FEELING_FACE[this.feeling]; // 1.10.0: start on the calm face so the selected Calm token matches
    this.setStyle(this.styleId);
    this.bindInput();
    this.reducedMotion.addEventListener("change", this.followMotion);
    this.cleanup.push(() => this.reducedMotion.removeEventListener("change", this.followMotion));
    this.last = performance.now();
    const loop = (now: number): void => {
      if (this.disposed) return;
      if (!this.covered || this.frameWin !== window) this.frame(now);
      this.raf = this.frameWin.requestAnimationFrame(loop);
    };
    this.loopFn = loop;
    this.raf = requestAnimationFrame(loop);
  }
  /** Set while the homepage ring hides the stage. Nothing is drawn until it leaves, except in a floating window. */
  covered = false;
  private loopFn: FrameRequestCallback | null = null;
  /** Hand the render loop to another window (the document PiP window keeps animating while the opener tab is hidden) or back to the page. */
  setFrameWindow(w: Window): void {
    if (w === this.frameWin || !this.loopFn) return;
    this.frameWin.cancelAnimationFrame(this.raf); this.frameWin = w; this.raf = w.requestAnimationFrame(this.loopFn);
  }
  frameWindow(): Window { return this.frameWin; }
  /** Draw one frame right now (video PiP: a hidden tab gets no requestAnimationFrame, so a timer pumps frames). */
  pump(): void { if (!this.disposed) this.frame(performance.now()); }

  private upload(m: Mesh): GpuMesh {
    const gl = this.gl; const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    const vb = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const nb = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, m.nor, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    const db = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, db); gl.bufferData(gl.ARRAY_BUFFER, m.grid, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer()!; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: m.idx.length, rings: m.rings, length: m.length };
  }

  private pointGrid(p: Prog, m: GpuMesh): void {
    p.f("uPoints", this.cur.n.points); p.f("uGridLen", m.length);
    this.gl.uniform1fv(p.l("uRings"), m.rings);
  }

  // ----- public API -----
  get isPortrait(): boolean { return this.styleId === "person" || this.styleId === "alloy"; }
  private get facePoses() { return this.styleId === "person" ? PEOPLE_FACES : this.styleId === "alloy" ? PORTRAIT_FACES : FACES; }
  private get portrait(): PersonParams { return this.styleId === "alloy" ? ALLOY_PARAMS : this.personP; }
  private palette: "mood" | "orb" | "custom" = "mood";
  get moodColoursOn(): boolean { return this.styleId === "feelings" && this.palette === "mood"; }
  get orbOn(): boolean { return this.styleId === "feelings" && this.palette === "orb"; }
  private flatFinish = false;
  /** Gloss without the surface shading and shine. */
  get flatOn(): boolean { return this.styleId === "broski" && this.flatFinish; }
  setFlat(on: boolean): void {
    if (on === this.flatFinish) return;
    const from = this.flatFinish ? FLAT : STYLES[0], to = on ? FLAT : STYLES[0];
    this.flatFinish = on;
    if (this.styleId !== "broski") return;
    // Change the surface and keep any colours the user picked.
    if (rgbToHex(this.tgt.c.bg) === from.colors.bg) this.tgt.c.bg = hexToRgb(to.colors.bg);
    for (const key of ["shading", "gloss"] as const) this.tgt.n[key] = to.nums[key] ?? 0;
    this.onChange?.();
  }
  /** The original ID for storage, including the finishes that used to be separate styles. */
  get savedStyle(): StyleId { return this.orbOn ? "orb" : this.flatOn ? "joystick" : this.styleId; }
  get styleDef(): StyleDef { return this.flatOn ? FLAT : STYLES.find(s => s.id === this.styleId)!; }
  get lumiOptions(): LumiOptions { return { ...this.lumiMotion.options }; }
  setLumi(options: Partial<LumiOptions>): void {
    this.lumiMotion.options = { ...this.lumiMotion.options, ...options };
    this.duo?.refit();
    this.onChange?.();
  }
  /** One 3D turn for Lumi. Reduced motion gets a short glow instead. */
  spin(): void { this.perform("spin"); }
  lumiState() { return this.lumiMotion.state(); }
  get silaOptions(): SilaOptions { return { ...this.silaMotion.options }; }
  setSila(options: Partial<SilaOptions>): void {
    this.silaMotion.options = { ...this.silaMotion.options, ...options };
    this.onChange?.();
  }
  silaState() { return this.silaMotion.state(); }
  get twoxOptions(): TwoxOptions { return { ...this.twoxMotion.options }; }
  setTwox(options: Partial<TwoxOptions>): void {
    this.twoxMotion.options = { ...this.twoxMotion.options, ...options };
    this.onChange?.();
  }
  twoxState() { return this.twoxMotion.state(); }
  /** 0..1 loudness of the person speaking, from the open microphone. */
  private micLevel = 0;
  setMicLevel(level: number): void { this.micLevel = Math.max(0, Math.min(1, level)); }
  private silaMood(): Partial<Record<FeelingId, number>> {
    if (this.angryActive) return { angry: 1 };
    if (this.mix) return this.mix;
    // Emote sets a face without changing the saved mood, so read the mood back from the face.
    const id = FACE_FEELING[this.faceId];
    return id ? { [id]: 1 } : {};
  }
  private moodTone(): RGB {
    const mix = this.mix ?? { [this.feeling]: 1 }, out: RGB = [0, 0, 0];
    const rest = Math.max(0, 1 - Object.values(mix).reduce((sum, w) => sum + w, 0));
    for (const [id, w] of [...Object.entries(mix), ["calm", rest]] as [FeelingId, number][]) {
      for (const stop of [1, 2, 3]) hexToRgb(FEEL[id].stops[stop]).forEach((v, i) => { out[i] += v * w / 3; });
    }
    return out;
  }
  setOrb(on: boolean): void {
    this.palette = on ? "orb" : "mood";
    if (this.styleId !== "feelings") return;
    const look = makeLook(on ? ORB : STYLES.find(s => s.id === "feelings")!);
    this.applyFeelingLook(look);
    this.tgt = look; this.cur = copyLook(look);
    this.onChange?.();
  }
  setStyle(id: StyleId): void {
    this.react(null);
    if (this.palette === "custom") this.palette = "mood";
    if (id === "orb") { this.palette = "orb"; id = "feelings"; }
    if (id === "joystick") { this.flatFinish = true; id = "broski"; }
    this.releaseAngry();
    if (id !== this.styleId) {
      this.clearMagnification(true);
      this.talkOffset = { x: 0, y: 0, tx: 0, ty: 0 };
      if (this.focusId !== "full") this.resetView();
      else this.syncView();
    }
    this.canvas.removeAttribute("data-loading-person");
    if (id !== this.styleId) {
      this.setMaterial(0);
      this.stopSpeechPreview();
      this.taskUntil = 0;
      this.meltHold = false;
    }
    if ((id === "alloy") !== (this.styleId === "alloy")) this.realDirty = this.personDirty = true;
    const wasPortrait = this.isPortrait;
    const entering = id === "baymax" && this.styleId !== id;
    if (id !== this.styleId) {
      this.clips = this.clips.filter(c => c.g !== "spin");
      // Keep the same visible gaze when entering Visi after a full orbit.
      if (id === "visi") {
        this.cam.yaw = Math.asin(Math.sin(this.cam.yaw));
        this.cam.tYaw = Math.asin(Math.sin(this.cam.tYaw));
        this.syncView();
      }
      if (id === "lumi") this.lumiMotion.entrance(this.reducedMotion.matches || this.debugStill);
      if (id === "2x") this.twoxMotion.entrance();
    }
    if (id === "sila" && (this.styleId !== id || this.debugStill)) this.silaMotion.entrance(this.reducedMotion.matches || this.debugStill);
    if (this.styleId === "baymax" && id !== this.styleId) {
      this.clips = this.clips.filter(c => !armGesture(c.g));
      this.arms = armSprings();
      this.fullFigure = false; this.figureMix = 0;
      this.syncView();
    }
    this.styleId = id;
    const t = makeLook(this.orbOn ? ORB : this.styleDef);
    if (id === "feelings") this.applyFeelingLook(t);
    this.tgt = t; this.cur = copyLook(t);
    if (this.mix && this.isPortrait !== wasPortrait) this.setFeelingMix(this.mix);
    if (this.asleep) this.asleep = false;
    if (entering && !this.reducedMotion.matches && !this.track) this.perform("wave", true);
    this.onChange?.();
  }
  bodyMode(): "3d" | "2d" { return STYLES.find((s) => s.id === this.styleId)!.bodyMode; }
  private feelingColours(l: Look, st: RGB[]): void {
    l.c.s0 = st[0]; l.c.s1 = st[1]; l.c.s2 = st[2]; l.c.s3 = st[3]; l.c.s4 = st[4];
    l.c.neck = st[1]; l.c.throat = mixRgb(st[0], [1, 1, 1], 0.35); l.c.body = st[3]; l.c.haze = mixRgb(st[4], [1, 1, 1], 0.45);
  }
  private applyFeelingTo(l: Look, f: FeelingId): void {
    const d = FEEL[f];
    if (this.moodColoursOn) this.feelingColours(l, d.stops.map(hexToRgb));
    for (const k of FEEL_NUMS) l.n[k] = NEUTRAL[k];
    for (const k of NKEYS) { const v = d.nums[k]; if (v !== undefined) l.n[k] = v; }
  }
  private applyFeelingLook(l: Look): void { if (this.mix) this.applyFeelingMixTo(l, this.mix); else this.applyFeelingTo(l, this.feeling); }
  /** 1.15.0: colours and eye shapes as a weighted mix of feelings (calm takes up the rest of the weight). */
  private applyFeelingMixTo(l: Look, mix: Partial<Record<FeelingId, number>>): void {
    const parts = Object.entries(mix) as [FeelingId, number][];
    const total = parts.reduce((a, [, v]) => a + v, 0);
    const calmW = Math.max(0, 1 - total);
    const all: [FeelingId, number][] = [["calm", calmW], ...parts.filter(([, v]) => v > 0)];
    if (this.moodColoursOn) this.feelingColours(l, [0, 1, 2, 3, 4].map((i) => {
      const o: RGB = [0, 0, 0];
      for (const [f, w] of all) { const c = hexToRgb(FEEL[f].stops[i]); o[0] += c[0] * w; o[1] += c[1] * w; o[2] += c[2] * w; }
      return o;
    }));
    for (const k of FEEL_NUMS) { let v = 0; for (const [f, w] of all) v += (FEEL[f].nums[k] ?? NEUTRAL[k]) * w; l.n[k] = v; }
  }
  /** 1.15.0 camera mimic: drive the face from the strength (0..1) of each feeling instead of switching. null returns to a single feeling. */
  setFeelingMix(mix: Partial<Record<FeelingId, number>> | null): void {
    let dom: FeelingId = "calm", dv = 0.3;
    if (mix) for (const [f, v] of Object.entries(mix) as [FeelingId, number][]) if (v > dv) { dv = v; dom = f; }
    if (!mix || document.body.classList.contains("emote-on")) {
      this.mix = null; this.mixFace = null;
      if (mix && dom !== this.feeling) this.setFeeling(dom);
      return;
    }
    let total = 0; const m: Partial<Record<FeelingId, number>> = {};
    for (const [f, v] of Object.entries(mix) as [FeelingId, number][]) if (v > 0.001) { m[f] = v; total += v; }
    if (total > 1) for (const f of Object.keys(m) as FeelingId[]) m[f] = (m[f] ?? 0) / total;
    this.mix = m;
    const w = Math.min(1, total), calmW = 1 - w;
    const faces = this.facePoses;
    const mf = { ...NEUTRAL_FACE }; for (const key of FACE_KEYS) mf[key] = faces.calm[key] * calmW;
    for (const [f, v] of Object.entries(m) as [FeelingId, number][]) { const fp = faces[FEELING_FACE[f]]; for (const key of FACE_KEYS) mf[key] += fp[key] * v; }
    // A camera blend shifts every frame, so it leaves the one-sided touches out.
    mf.aside = mf.purse = mf.arch = mf.dip = mf.knit = 0;
    this.mixFace = mf;
    if (this.styleId === "feelings") this.applyFeelingMixTo(this.tgt, m);
    this.faceId = FEELING_FACE[dom]; this.angryHoldUntil = -1;
    if (dom !== this.selectedMood) { this.moodOff = false; this.feeling = dom; this.onChange?.(); }
  }
  /** Current mix of feelings (null when one feeling is shown). */
  feelingMix(): Partial<Record<FeelingId, number>> | null { return this.mix ? { ...this.mix } : null; }
  // A cleared mood keeps the base palette, but releases even the Calm eyelid pose.
  private moodOff = false;
  get selectedMood(): FeelingId | null { return this.moodOff ? null : this.feeling; }
  private cryStart = 0;
  setFeeling(f: FeelingId | null): void {
    if (f === "cry" && this.selectedMood !== f) this.cryStart = this.time;
    this.moodOff = f === null;
    this.feeling = f ?? "calm"; this.mix = null; this.mixFace = null;
    if (this.styleId === "feelings") this.applyFeelingTo(this.tgt, this.feeling);
    // 1.10.0: the feeling's face (eyes, head and body accents) shows in every style via the shared face blend.
    if (!document.body.classList.contains("emote-on")) { this.faceId = f ? FEELING_FACE[f] : "neutral"; this.angryHoldUntil = -1; }
    this.onChange?.();
  }
  setMouth(on: boolean): void {
    if (this.styleId === "orrivu") this.orrivuMouth = on;
    else this.mouthPreference = on;
    this.onChange?.();
  }
  /** 1.13.0 camera mimic: head angles in radians (Broski's frame, already mirrored), eye blinks and jaw 0..1. null releases. */
  setTracking(t: { yaw: number; pitch: number; roll: number; blinkL: number; blinkR: number; jaw: number } | null): void {
    if (t && !this.track) this.stopSpeechPreview();
    if (!t) this.setShoulders(null);
    this.track = t ? { ...t } : null;
    if (t && this.asleep) this.asleep = false;
  }
  isTracking(): boolean { return this.track !== null; }
  /** 1.25.13 Copy face: calibrated ARKit-style weights (0..1, already mirrored) that drive the face directly, over the feelings mix. null releases. */
  private raw: Record<string, number> | null = null;
  setRawFace(w: Record<string, number> | null, elapsedMs = 0): void {
    const face = w ? { ...w } : null;
    if (this.isPortrait && face?.jawOpen !== undefined && this.raw?.jawOpen !== undefined) {
      face.jawOpen = steadyJaw(face.jawOpen, this.raw.jawOpen, elapsedMs);
    }
    this.raw = face;
  }
  get portraitRig() { return this.isPortrait ? this.realR?.rig : undefined; }
  rawFace(): Record<string, number> | null { return this.raw ? { ...this.raw } : null; }
  /** Flap the mouth for a short while (Emote with me typing and playback). */
  talk(seconds = 0.35): void { this.talkUntil = Math.max(this.talkUntil, this.time + seconds); }
  private previewStart = -10;
  get previewingSpeech(): boolean { return this.time - this.previewStart < 4.2; }
  stopSpeechPreview(): void { this.previewStart = -10; }
  previewSmile(): void {
    if (this.styleId !== "person" || this.asleep || this.track || this.voiceSrc || this.voiceLevel !== null ||
        this.assist || this.isTalking() || document.body.classList.contains("chat-on")) return;
    this.clearPreview();
    this.perform("smile");
  }
  private smileUntil = -1;
  private teethUntil = -1;
  /** Hold a smile while its sliders move. A portrait that smiles with closed lips parts them for the teeth. */
  holdSmile(teeth: boolean): void {
    if (this.styleId !== "person" || this.asleep || this.track || this.voiceSrc || this.voiceLevel !== null ||
        this.assist || this.isTalking() || document.body.classList.contains("chat-on")) return;
    if (this.smileUntil <= this.time) this.clearPreview();
    this.tongueUntil = -1;
    this.smileUntil = this.time + 2.4;
    if (teeth) this.teethUntil = this.time + 3;
  }
  private tongueUntil = -1;
  /** Hold the tongue out while its sliders move. */
  previewTongue(): void {
    if (this.styleId !== "person" || this.asleep || this.track || this.voiceSrc || this.voiceLevel !== null ||
        this.assist || this.isTalking() || document.body.classList.contains("chat-on")) return;
    if (this.tongueUntil <= this.time) this.clearPreview();
    this.smileUntil = -1;
    this.tongueUntil = this.time + 2.4;
  }
  previewSpeech(): boolean {
    if (this.previewingSpeech) { this.stopSpeechPreview(); return true; }
    if (this.track || this.voiceSrc || this.voiceLevel !== null || this.talkUntil > this.time || document.body.classList.contains("chat-on")) return false;
    this.setAssist(null);
    this.clearPreview();
    this.previewStart = this.time;
    return true;
  }
  /** 1.19.0: drive the mouth from real audio. level 0..1 follows the voice loudness; null returns to the built-in lip-flap. */
  setVoiceLevel(level: number | null): void {
    if (level !== null) this.stopSpeechPreview();
    this.voiceLevel = level === null ? null : Math.max(0, Math.min(1, level));
  }
  /** 1.19.1: pull the voice loudness inside the render frame (no extra frame of delay between the sound and the mouth). */
  private voiceSrc: VoiceSampler | null = null;
  private heardAt = -Infinity;
  // React once when speech is confirmed, before a transcript or reply arrives.
  acknowledgeSpeech(): void {
    if (this.assist === "listening") this.listenFace.hear();
    if (!this.isPortrait || this.assist !== "listening" || this.time - this.heardAt < 2.4 ||
        this.track || this.asleep || this.debugStill || this.still || this.clips.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    this.heardAt = this.time;
  }
  setVoiceSource(fn: (() => number) | null): void {
    this.voiceSrc = fn;
    if (fn) this.stopSpeechPreview();
    else this.voiceLevel = null;
  }
  isTalking(): boolean { return this.talkUntil > this.time || this.assist === "speaking"; }
  setAssist(s: AssistState | null): void {
    if (s) this.stopSpeechPreview();
    if (s === this.assist) return;
    if (this.asleep) this.asleep = false;
    this.assist = s; this.stateStart = this.time; this.onChange?.();
  }
  mouthState(): { vis: number; open: number; curve: number } { return { vis: this.fx.mouthVis, open: this.fx.mouthOpen, curve: this.fx.mouthCurve }; }
  fxState(): { eyeVis: number; dim: number; tint: number; orb: number; ring: number } { return { eyeVis: this.fx.eyeVis, dim: this.fx.dim, tint: this.fx.tint[3], orb: this.fx.orb[3], ring: this.fx.ring[3] }; }
  /** Set the sustained face used by Emote with me (null = neutral). Blends smoothly. */
  setFace(id: Axis | null): void { this.releaseAngry(); this.faceId = id ?? "neutral"; }
  faceState(): FacePose & { id: Axis } { return { ...this.faceCur, id: this.angryActive ? "anger" : this.faceId }; }
  getColors(): Record<ColorKey, string> {
    const c = this.tgt.c;
    return { headStart: rgbToHex(c.s0), headMid: rgbToHex(c.s2), headEnd: rgbToHex(c.s4), neck: rgbToHex(c.neck), body: rgbToHex(c.body), haze: rgbToHex(c.haze), eye: rgbToHex(c.eye), glow: rgbToHex(c.glow), bg: rgbToHex(c.bg) };
  }
  setColor(key: ColorKey, hex: string): void {
    if (this.orbOn && key !== "bg") this.setOrb(false);
    if (this.styleId === "feelings" && key.startsWith("head")) this.palette = "custom";
    const rgb = hexToRgb(hex);
    for (const l of [this.tgt, this.cur]) {
      if (key === "headStart") l.c.s0 = rgb; else if (key === "headMid") l.c.s2 = rgb; else if (key === "headEnd") l.c.s4 = rgb;
      else l.c[key] = [rgb[0], rgb[1], rgb[2]];
      if (key === "headStart" || key === "headMid" || key === "headEnd") {
        l.c.s1 = mixRgb(l.c.s0, l.c.s2, 0.55); l.c.s3 = mixRgb(l.c.s2, l.c.s4, 0.4);
      }
    }
  }
  applySwatch(s: Swatch): void {
    const bg = s.colors.bg;
    const dark = bg ? (hexToRgb(bg).reduce((a, b) => a + b, 0) < 1.2 ? 1 : 0) : this.tgt.n.dark;
    for (const k of Object.keys(s.colors) as ColorKey[]) this.setColor(k, s.colors[k]!);
    this.tgt.n.dark = dark; this.cur.n.dark = dark;
    this.setPoints(!!s.points);
    // Dots carry their own light, so Flat can stay flat.
    if (dark === 1 && !this.pointsOn && this.tgt.n.shading < 0.2) { this.tgt.n.shading = 0.25; this.cur.n.shading = 0.25; }
  }
  /** The glowing dot mesh. Only Gloss has it. */
  get pointsOn(): boolean { return this.tgt.n.points > 0.5; }
  setPoints(on: boolean): void { this.tgt.n.points = this.cur.n.points = on && this.styleId === "broski" ? 1 : 0; }
  /** The swatch that matches the current colours and surface exactly. */
  get swatch(): Swatch | undefined {
    const c = this.getColors();
    return SWATCHES.find(s => !!s.points === this.pointsOn && COLOR_KEYS.every(({ key }) => s.colors[key] === c[key]));
  }
  getNum(k: "shading" | "glowAmt" | "gloss"): number { return this.tgt.n[k]; }
  setNum(k: "shading" | "glowAmt" | "gloss", v: number): void { this.tgt.n[k] = v; this.cur.n[k] = v; }
  private angryHoldUntil = -1;
  // A quick expression temporarily covers the chosen mood without changing it.
  private get angryActive(): boolean {
    return this.angryHoldUntil > 0 && performance.now() / 1000 < this.angryHoldUntil;
  }
  releaseAngry(): void { this.angryHoldUntil = -1; }
  holdAngry(seconds = 1.5): void {
    if (document.body.classList.contains("emote-on")) return;
    this.angryHoldUntil = performance.now() / 1000 + seconds;
  }
  // Only a manual choice replaces the previous expression. Scripted gestures
  // still compose, and a scheduled blink never counts as a pressed button.
  clearPreview(keepBreath = false): void {
    this.react(null);
    this.releaseAngry();
    if (this.meltHold || this.taskActive) {
      this.setMeltHold(false);
      this.onChange?.();
    }
    this.asleep = false;
    if (!keepBreath) this.breathLevel = null;
    this.tongueUntil = this.smileUntil = -1;
    this.clips = this.clips.filter(c => c.automatic && !armGesture(c.g));
    this.stopSpeechPreview();
  }
  get breath(): BreathLevel | null { return this.breathLevel; }
  breathState(): BreathFrame { return { ...this.breathCur }; }
  private breathUntil = Infinity;
  setBreath(level: BreathLevel | null, hold = Infinity): void {
    if (level !== null && this.asleep) this.asleep = false;
    this.breathUntil = this.time + hold;
    if (level === this.breathLevel) return;
    this.breathLevel = level;
    if (level !== null) this.breathStart = this.time;
    this.onChange?.();
  }
  toggleBreath(level: BreathLevel): void {
    this.setBreath(this.breathLevel === level ? null : level);
  }
  toggleGesture(g: GestureId): void {
    if (armGesture(g) && this.styleId !== "baymax" || g === "spin" && this.styleId !== "lumi" ||
        PEOPLE_ACTIONS.includes(g) && this.styleId !== "person") return;
    // A turn always finishes facing front, so a repeat tap has nothing to cancel.
    if (g === "spin") { this.perform(g); return; }
    const stop = this.activeGestures(false).includes(g);
    this.clearPreview(g !== "sleep");
    if (!stop) this.perform(g);
  }
  /** hold ends a looping action after that many seconds. */
  perform(g: GestureId, automatic = false, hold?: number): void {
    if (PEOPLE_ACTIONS.includes(g) && this.styleId !== "person") return;
    if (armGesture(g)) {
      if (this.styleId !== "baymax") return;
      this.clips = this.clips.filter(c => !armGesture(c.g));
      this.asleep = false;
    }
    if (g === "spin") {
      if (this.styleId !== "lumi" || this.lumiMotion.spinning) return;
      if (this.asleep) this.wake();
      this.lumiMotion.spin(this.reducedMotion.matches);
      this.clips = [...this.clips.filter(c => c.g !== g), { g, start: this.time, automatic }];
      return;
    }
    if (g === "angry" && !this.asleep) {
      if (this.angryActive) this.releaseAngry();
      else this.holdAngry();
      return;
    }
    this.releaseAngry();
    if (g === "sleep") { if (this.asleep) this.wake(); else { this.clips = []; this.breathLevel = null; this.asleep = true; this.sleepStart = this.time; } return; }
    if (this.asleep) { this.wake(); return; }
    this.clips = this.clips.filter((c) => c.g !== g); this.clips.push({ g, start: this.time, automatic, hold });
  }
  private wake(): void { this.asleep = false; this.clips = [{ g: "surprised", start: this.time }, { g: "doubleBlink", start: this.time + 0.1 }]; }
  isAsleep(): boolean { return this.asleep; }
  /** Head centre and radii in CSS px relative to the canvas (for floating emoji and overlays). */
  headBox(): { x: number; y: number; rx: number; ry: number } {
    const dpr = this.canvas.width / Math.max(1, this.canvas.clientWidth);
    const u = this.anchor.unit / dpr;
    if (this.styleId === "baymax") return { x: this.anchor.x / dpr, y: this.anchor.y / dpr, rx: .68*u/K, ry: .46*u/K };
    if (this.styleId === "orrivu") return { x: this.anchor.x / dpr, y: this.anchor.y / dpr, rx: .49*u/K, ry: .66*u/K };
    if (this.styleId === "aumi") return { x: this.anchor.x / dpr, y: this.anchor.y / dpr, rx: .68*u/K, ry: .59*u/K };
    if (this.styleId === "lumi") return { x: this.anchor.x / dpr, y: this.anchor.y / dpr, rx: LUMI_RADIUS*u/K, ry: LUMI_RADIUS*u/K };
    if (this.styleId === "sila") return { x: this.anchor.x / dpr, y: this.anchor.y / dpr, rx: SILA_FIELD * .8 * u / K, ry: u / K };
    return { x: this.anchor.x / dpr, y: this.anchor.y / dpr, rx: 0.15 * u, ry: 0.21 * u };
  }
  /** Fit the head between two CSS y positions (used while the phone keyboard is open). null restores the normal framing. */
  setHeadRegion(top: number | null, bottom = 0): void { this.frameRegion = top === null ? null : { top, bottom }; }
  /** Allow the region fit to zoom in past the normal size (typing view on phones). */
  setFrameMaxScale(v: number): void { this.frameMaxScale = v; }
  setMeltHold(on: boolean): void { this.taskUntil = 0; this.meltHold = on; }
  isMeltHeld(): boolean { return this.meltHold; }
  get taskActive(): boolean { return this.taskUntil > this.time; }
  runTask(seconds: number): void { this.meltHold = false; this.taskUntil = this.time + seconds; }
  meltAmount(): number { return this.sp.melt.value; }
  joystick(x: number, y: number): void { this.attend([x, y], "joystick"); }
  activeGestures(includeAutomatic = true): string[] {
    const out: string[] = this.clips.filter(c => includeAutomatic || !c.automatic).map(c => c.g);
    if (this.asleep) out.push("sleep");
    if (this.angryActive) out.push("angry");
    return out;
  }
  joystickRelease(): void { if (this.attention === "joystick") { this.target = null; this.attention = "idle"; } this.move = [0, 0]; }
  /** Debug/test hook: head turn and joystick body offset. */
  poseState(): { yaw: number; pitch: number; x: number; y: number } { return { yaw: this.pose.yaw, pitch: this.pose.pitch, x: this.pose.bx, y: 0 }; }
  // Phone orientation is a separate input so a joystick or Copy face can
  // take over temporarily without ending the motion session.
  private phoneLook: [number, number] | null = null;
  tilt(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const start = !this.phoneLook;
    this.phoneLook = [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))];
    if (start) this.syncView();
  }
  tiltRelease(): void { this.phoneLook = null; this.syncView(); }
  /** Duo view (src/duo.ts): the stage seen through the viewer's eye. Absent in embeds and until it is first used. */
  duo: DuoView | null = null;
  /** The editor's close-ups need the orbit camera, so Duo view steps aside while one is open. */
  private get duoOn(): boolean { return !!this.duo?.active && this.focusId === "full"; }
  duoMoved = false;
  private viewMoved = false;
  syncView(): void {
    const c = this.cameraState();
    const moved = this.duoOn ? this.duoMoved || !!this.phoneLook : this.fullFigure || !!this.talkOffset.tx || !!this.talkOffset.ty || !!this.phoneLook || this.focusId !== "full" || Math.abs(c.yaw) > .005 || Math.abs(c.pitch - .06) > .005 || Math.abs(c.dist - 5.2) > .02;
    if (moved === this.viewMoved) return;
    this.viewMoved = moved;
    this.canvas.dispatchEvent(new Event("broski-viewchange"));
  }
  // Capture targets, not an intermediate frame of the camera easing.
  talkView() {
    const { tYaw, tPitch, tDist } = this.cam;
    const { ts, tx, ty } = this.magnify;
    const d = this.duoOn ? this.duo : null;
    return { tYaw, tPitch, tDist, ts, tx, ty, panX: this.talkOffset.tx, panY: this.talkOffset.ty, target: [...this.camT.t], focus: this.focusId,
      mouth: this.mouthView, body: this.fullFigure,
      duo: d ? { size: d.size, shift: d.shift, rise: d.rise, auto: d.auto } : null };
  }
  restoreTalkView(v: ReturnType<BroskiScene["talkView"]>): void {
    if (v.duo) { this.duo?.setPlacement?.(v.duo); return; }
    this.showBody(v.body);
    this.talkOffset.tx = v.panX; this.talkOffset.ty = v.panY;
    this.focusId = v.focus; this.mouthView = v.mouth;
    this.camT.t = [...v.target];
    this.cam.tYaw = v.tYaw; this.cam.tPitch = v.tPitch; this.cam.tDist = v.tDist;
    Object.assign(this.magnify, { ts: v.ts, tx: v.tx, ty: v.ty });
    this.syncView(); this.onChange?.();
  }
  moveFrame(x: number, y: number): void {
    const z = this.talkOffset;
    const limit = (n: number) => Math.max(-.6, Math.min(.6, n));
    z.tx = x || y ? limit(z.tx + x) : 0;
    z.ty = x || y ? limit(z.ty + y) : 0;
    this.lastInput = performance.now();
    this.syncView();
  }
  get canRecenter(): boolean { return this.viewMoved; }
  orbit(dx: number, dy: number): void {
    if (this.duoOn) { this.lastInput = performance.now(); this.duo!.onDrag?.(dx, dy); return; }
    this.lastInput = performance.now(); this.cam.tYaw -= dx * 0.008;
    // Visi uses sin(yaw) for gaze. Beyond a quarter turn the head reverses.
    if (this.styleId === "visi") this.cam.tYaw = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.cam.tYaw));
    // Stay above Sila's floor, which hides the light from below.
    this.cam.tPitch = Math.min(1.2, Math.max(this.styleId === "sila" ? -.2 : -1.0, this.cam.tPitch + dy * 0.006));
    this.syncView();
  }
  private clearMagnification(immediate = false): void {
    const z = this.magnify;
    z.ts = 1; z.tx = z.ty = 0;
    if (immediate) { z.s = 1; z.x = z.y = 0; }
  }
  zoom(f: number, point?: { x: number; y: number; dx: number; dy: number }): void {
    if (!Number.isFinite(f) || f <= 0) return;
    if (this.duoOn) { this.lastInput = performance.now(); this.duo!.onPinch?.(f, point); return; }
    // Magnify the projection around the fingers or cursor. The lens stays
    // outside the head, even at the closest zoom with glasses and a hat.
    const z = this.magnify, dist = this.cam.tDist;
    // Cap the effective zoom from Full, including any editor crop.
    const closest = 5.2 / 16;
    const scale = Math.max(dist / 11, Math.min(dist / closest, z.ts / f));
    const ratio = scale / z.ts;
    if (scale <= 1) z.tx = z.ty = 0;
    else if (point) {
      const r = this.canvas.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      // Use viewport height for both axes so rotating a phone keeps
      // the same facial feature in view as the aspect ratio changes.
      const x = (2 * (point.x - r.left) - r.width * (1 + this.framePan)) / r.height;
      const y = 1 - 2 * (point.y - r.top) / r.height - this.fr.y - this.talkOffset.y;
      // Translate the old midpoint to the new one, including two-finger
      // pans. Bound the focal point to the head even on a wide screen.
      const tx = ratio * z.tx + ((1 - ratio) * x + ratio * 2 * point.dx / r.height) / this.fr.s;
      const ty = ratio * z.ty + ((1 - ratio) * y - ratio * 2 * point.dy / r.height) / this.fr.s;
      const unit = (scale - 1) / (dist * Math.tan(17 * Math.PI / 180));
      const body = this.fullFigure;
      const limit = (body ? 1.35 : this.styleId === "baymax" ? .72 : .53) * unit;
      z.tx = Math.max(-limit, Math.min(limit, tx));
      const center = this.styleId === "baymax" || this.styleId === "lumi" || this.styleId === "sila" ? 0 : this.camT.t[1];
      const reach = body ? 1.65 : .85;
      z.ty = Math.max((center - (body ? reach : .55)) * unit, Math.min((center + reach) * unit, ty));
    } else {
      z.tx = 0; z.ty = this.focusId === "full" && this.styleId !== "lumi" && this.styleId !== "sila" ? (1 - scale) * (this.frameRegion ? .14 : .2) : 0;
    }
    z.ts = scale;
    this.lastInput = performance.now();
    this.syncView();
  }
  get showingBody(): boolean { return this.fullFigure; }
  showBody(on: boolean): void {
    if (this.styleId !== "baymax" || this.fullFigure === on) return;
    this.clearMagnification();
    this.fullFigure = on;
    this.cam.tDist = 5.2;
    this.syncView(); this.onChange?.();
  }
  resetView(): void {
    this.showBody(false);
    this.talkOffset.tx = this.talkOffset.ty = 0;
    this.clearMagnification();
    // Return by the shortest arc even after several full spins.
    this.cam.yaw = Math.atan2(Math.sin(this.cam.yaw), Math.cos(this.cam.yaw));
    this.cam.tYaw = 0; this.cam.tPitch = 0.06; this.cam.tDist = 5.2;
    this.camT.t = [0, -0.62, 0]; this.focusId = "full"; this.mouthView = "front";
    this.syncView();
  }
  // ----- 1.25.0 Person -----
  private personR: PersonRenderer | null = null; private personP: PersonParams = startingPerson(); private personDirty = true; private personCoarse = false;
  mouthView: MouthView = "front";
  focusId: "full" | "face" | "eyes" | "nose" | "mouth" = "full";
  private camT = { c: [0, -0.62, 0], t: [0, -0.62, 0] };
  private fw: FaceWeights = {};
  private finishedDrag = false;
  setPerson(p: PersonParams, coarse = false): void {
    // A range input may send its last input and change before the same frame.
    this.finishedDrag = this.personCoarse && !coarse;
    this.personP = clampPerson(p);
    this.personDirty = this.realDirty = true;
    this.personCoarse = coarse;
    this.duo?.refit();
    this.onChange?.();
  }
  getPerson(): PersonParams { return { ...this.personP }; }
  visi?: (width: number, height: number, voice: number | null, mouth: MouthFrame, pose: Pick<BroskiScene["pose"], "yaw" | "pitch" | "roll" | "blinkL" | "blinkR" | "smile" | "near">, frame: Float32Array) => void;
  /** A friend's Visi during a call. It draws in place of the editor's own. */
  guestVisi?: BroskiScene["visi"];
  private realR: RealisticRenderer | null = null; private realLoading = false; private realDirty = true;
  private realFailed = false;
  /** Load the shared portrait rig on first use of People or Alloy. */
  preparePeople(): void {
    if (!this.realR && !this.realLoading && !this.realFailed) this.loadReal(this.gl);
  }
  private loadReal(gl: WebGL2RenderingContext): void {
    { this.realLoading = true;
      import("./person-real").then((m) => { this.realR = new m.RealisticRenderer(gl); this.realDirty = true; this.duo?.refit(); this.onChange?.(); })
        .catch((e) => { this.realFailed = true; console.warn("Realistic Person unavailable", e); (window as unknown as { __personReal?: unknown }).__personReal = { ready: false, error: String(e) }; })
        .finally(() => { this.realLoading = false; }); }
  }
  isPersonReal(): boolean { return true; }
  realActive(): boolean { return !!this.realR && this.realR.ready; }
  personStats(): { builds: number; lastBuildMs: number; tris: number; coarse: boolean } | null { return this.realR ? { ...this.realR.stats } : null; }
  /** Shared face state: ARKit-style blendshape weights (plus gaze, mouth curve and width) built every frame from feelings, gestures,
   *  assistant states, lip-sync and camera mimic. The Person renderer reads only this. */
  faceWeights(): FaceWeights { return { ...this.fw }; }
  /** One-tap focus (Person): animate the camera to the face, the eyes or the mouth; "full" is the default framing. */
  focus(id: "full" | "face" | "eyes" | "nose" | "mouth", view: MouthView = "front"): void {
    this.mouthView = id === "mouth" || id === "nose" ? view : "front";
    this.focusId = id;
    this.talkOffset.tx = this.talkOffset.ty = 0;
    if (id === "full") { this.resetView(); return; }
    this.clearMagnification();
    this.syncView();
    const a = this.realActive() ? this.realR!.anchors() : this.personR?.anchors(); const hs = a ? a.hs : 1;
    const pt = a ? (id === "eyes" ? a.eyes : id === "nose" ? a.nose : id === "mouth" ? a.mouth : a.face) : [0, 0, 0.4];
    const w = [pt[0] * hs, -0.45 + (pt[1] + 0.45) * hs, pt[2] * hs];
    this.camT.t = [0, w[1], id === "face" ? 0 : w[2] * 0.5];
    this.cam.tYaw = 0; this.cam.tPitch = id === "mouth" ? -0.02 : 0.02; this.cam.tDist = id === "face" ? 2.85 : id === "eyes" ? 1.25 : 1.35;
    if (id === "mouth" && view !== "front") {
      // Orbit the lip seam itself so a side view stays on the mouth.
      this.camT.t[2] = .52 * hs;
      this.cam.tYaw = view === "left" ? -1.12 : view === "right" ? 1.12 : 0;
      this.cam.tDist = view === "detail" ? .72 : 1.04;
    }
    if (id === "nose") {
      // Profile shows the bridge and tip, and Below shows the nostrils.
      this.camT.t[2] = .5 * hs;
      this.cam.tYaw = view === "left" ? -1.45 : view === "right" ? 1.45 : 0;
      this.cam.tPitch = view === "below" ? -.55 : .02;
      this.cam.tDist = 1.35;
    }
    // 1.25.10: on narrow portrait screens the horizontal field is small, so the Eyes zoom cropped one eye off the side. Pull back until
    // both eyes plus the outer corners fit with a margin (about 0.5 world units across, scaled with the head).
    if (id === "eyes" || (id === "mouth" && view === "front")) {
      const asp = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
      const need = (id === "eyes" ? .95 : .6) * hs;
      this.cam.tDist = Math.max(this.cam.tDist, need / (2 * Math.tan(17 * Math.PI / 180) * asp));
    }
  }
  /** Test hook: render resolution and anti-aliasing (canvas backing store, internal render scale, MSAA samples, pixel budget). */
  renderInfo(): { cssW: number; cssH: number; dpr: number; dprUsed: number; W: number; H: number; rw: number; rh: number; scale: number; samples: number; budget: number; frameMs: number } {
    return { ...this.ri };
  }
  private ri = { cssW: 0, cssH: 0, dpr: 1, dprUsed: 1, W: 0, H: 0, rw: 0, rh: 0, scale: 1, samples: 0, budget: 0, frameMs: 0 };
  private lastInput = 0;
  private dyn = { scale: 1, ema: 16, lastDrop: 0 };
  private restScale = new RenderScale();
  private fbo: { fb: WebGLFramebuffer; color: WebGLRenderbuffer; depth: WebGLRenderbuffer; w: number; h: number; samples: number } | null = null;
  private rsv: { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null = null;
  private fboFailed = false;
  private ensureFbo(w: number, h: number): boolean {
    const gl = this.gl;
    if (this.fboFailed) return false;
    if (this.fbo && this.fbo.w === w && this.fbo.h === h) return true;
    if (this.fbo) { gl.deleteFramebuffer(this.fbo.fb); gl.deleteRenderbuffer(this.fbo.color); gl.deleteRenderbuffer(this.fbo.depth); this.fbo = null; }
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
    const fb = gl.createFramebuffer()!, color = gl.createRenderbuffer()!, depth = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, color); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { this.fboFailed = true; gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(color); gl.deleteRenderbuffer(depth); return false; }
    this.fbo = { fb, color, depth, w, h, samples };
    return true;
  }
  private ensureResolve(w: number, h: number): void {
    const gl = this.gl;
    if (this.rsv && this.rsv.w === w && this.rsv.h === h) return;
    if (this.rsv) { gl.deleteFramebuffer(this.rsv.fb); gl.deleteTexture(this.rsv.tex); }
    const tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
    this.rsv = { fb, tex, w, h };
  }
  private lipGap = 0;
  private lipGapAt = 0;
  private computeWeights(): void {
    const p = this.pose, fc = this.faceCur, L = this.cur, F = this.fx;
    // One value can shape several parts, so read it from the part it lands on.
    const { eyes, mouth, brows } = this.moodOrder;
    const mixF = (base: number, key: "elh" | "erh" | "lidTop" | "halfMoon" | "brow" | "slant", from = eyes): number => base + (from[key] - base) * from.w;
    const c01 = (x: number): number => Math.max(0, Math.min(1, x));
    const wideness = (from: FacePose): [number, number, number, number] => {
      const es = p.eyeScale * (1 + (from.eyeScale - 1) * from.w) * (1 + 0.35 * p.melt);
      const elh = mixF(L.n.elh, "elh", from), erh = mixF(L.n.erh, "erh", from);
      return [c01((elh - 1) / 0.9 + (es - 1) * 2.6), c01((erh - 1) / 0.9 + (es - 1) * 2.6), elh, erh];
    };
    const [wideL, wideR] = wideness(eyes), [archL, archR, elh, erh] = wideness(brows);
    const lid = mixF(L.n.lidTop, "lidTop"), half = mixF(L.n.halfMoon, "halfMoon"), slant = mixF(L.n.slant, "slant");
    const scowl = mixF(L.n.brow, "brow"), brow = mixF(L.n.brow, "brow", brows);
    const hide = c01((1 - F.eyeVis) * 1.1);
    // The human lid morph closes much farther than the graphic styles at rest.
    const restingLid = this.isPortrait
      ? Math.max(fc.squeeze, lid * 0.14, scowl * (this.portrait.eyeShape === 0 ? 0.15 : 0.085))
      : lid * 0.6;
    const droop = mouth.droop * mouth.w;
    this.fw = {
      eyeBlinkLeft: c01(Math.max(p.blinkL, restingLid, hide)), eyeBlinkRight: c01(Math.max(p.blinkR, restingLid, hide)),
      eyeSquintLeft: c01(Math.max(p.squint, scowl * 0.45)), eyeSquintRight: c01(Math.max(p.squint, scowl * 0.45)),
      eyeWideLeft: wideL, eyeWideRight: wideR,
      cheekSquintLeft: c01(Math.max(half * 0.85, p.smile * 0.5)), cheekSquintRight: c01(Math.max(half * 0.85, p.smile * 0.5)),
      browDownLeft: c01(brow), browDownRight: c01(brow),
      browInnerUp: c01(brows.droop * brows.w * 0.9 + c01(mixF(L.n.lidTop, "lidTop", brows) - 0.25) * 0.3 * (1 - brow)),
      browOuterUpLeft: c01(archL * 0.9 + c01((elh - erh) * 0.6)), browOuterUpRight: c01(archR * 0.9 + c01((erh - elh) * 0.6)),
      browRaise: c01(Math.max(archL, archR) * 0.8),
      mouthSmileLeft: c01(p.smile), mouthSmileRight: c01(p.smile), mouthFrownLeft: c01(droop), mouthFrownRight: c01(droop),
      jawOpen: c01(F.mouthOpen), noseSneerLeft: c01(brow * 0.5), noseSneerRight: c01(brow * 0.5),
      eyeLookX: p.eye[0], eyeLookY: p.eye[1], eyeSlant: slant, mouthCurve: F.mouthCurve, mouthWidth: F.mouthW,
    };
    // A spoken consonant and a surprised face should not compete for the jaw.
    const person = this.isPortrait;
    const playing = this.previewingSpeech;
    const preview = person && !this.voiceSrc && this.voiceLevel === null && (playing || this.isTalking()) && !this.track;
    const lips = this.voiceSrc?.lips ?? (preview ? exampleSpeech(this.time - (playing ? this.previewStart : this.stateStart)) : undefined);
    if (person && this.voiceLevel !== null && !lips) {
      // During speech gaps let the jaw return to rest, even with a wide-eyed mood.
      this.fw.jawOpen = Math.min(this.fw.jawOpen, this.voiceLevel) * 0.48;
      this.fw.mouthWidth = .105;
    }
    if (person && !this.track) {
      // The cheeks start moving before the lips part. Leave small smiles,
      // captured expressions and speech independent of the smile preference.
      const peak = c01((p.smile - .56) / .44);
      // Act > Smile still parts the lips over a sealed mood.
      const seal = fc.seal * c01(1 - 5 * (p.smile - fc.smile));
      const part = peak * peak * (3 - 2 * peak) * (1 - seal);
      this.fw.mouthSmileRight *= this.styleId === "person" ? (.96 - .04 * (1 - peak)) : (.97 - .055 * (1 - peak));
      if (fc.smirk > .001) {
        // One corner climbs into its cheek. The other only tightens, and the brow above it lifts.
        const still = 1 - .86 * fc.smirk;
        this.fw.mouthSmileRight *= still;
        this.fw.cheekSquintRight *= still;
        this.fw.mouthCurve = .32 + (this.fw.mouthCurve - .32) * (1 - fc.smirk);
        this.fw.mouthLeft = .30 * fc.smirk;
        this.fw.browOuterUpRight = Math.max(this.fw.browOuterUpRight, .30 * brows.smirk);
      }
      if (!this.isTalking() && this.voiceLevel === null && !lips) {
        const broad = this.styleId === "person" ? .095 : .21;
        const parted = this.portrait.smile || (this.teethUntil > this.time ? 1 : 0);
        const jaw = parted === 0 ? 0 : parted === 2 ? broad : this.styleId === "person" ? .068 : .122;
        this.fw.jawOpen = Math.max(this.fw.jawOpen, part * jaw);
        if (fc.round > .001) this.fw.mouthFunnel = fc.round;
        if (this.portrait.smile === 2) this.fw.mouthStretch = .16 * part;
        if (fc.snarl > .001) this.fw.mouthStretch = .49 * fc.snarl;
        if (this.styleId !== "person") {
          // Let the cheeks narrow the eyes as the smile builds.
          this.fw.eyeSquintLeft = Math.max(this.fw.eyeSquintLeft, .14 * part);
          this.fw.eyeSquintRight = Math.max(this.fw.eyeSquintRight, .13 * part);
        }
      }
      // Keep the raised brow unilateral and ease it through blends and release.
      this.fw.browRaise *= 1 - fc.doubt;
      this.fw.browDownRight = Math.max(this.fw.browDownRight, .33 * fc.doubt);
      this.fw.eyeSquintRight = Math.max(this.fw.eyeSquintRight, .42 * eyes.doubt);
      this.fw.mouthFrownRight = Math.max(this.fw.mouthFrownRight, .27 * mouth.doubt);
      this.fw.noseSneerLeft += .44 * fc.snarl;
      this.fw.noseSneerRight += .3 * fc.snarl;
      this.fw.browInnerUp = Math.max(this.fw.browInnerUp, .88 * fc.worry);
      const own = (k: string, v: number): void => { if (v > .001) this.fw[k] = Math.max(this.fw[k] ?? 0, v); };
      own("browOuterUpLeft", fc.arch); own("browDownRight", fc.knit); own("mouthFrownRight", fc.dip);
      if (!lips && this.voiceLevel === null) { own("mouthRight", fc.aside); own("mouthPucker", fc.purse); }
    }
    if (this.styleId === "person") {
      // Lips that rest apart come together for words, kisses and Copy face,
      // and a smile opens them its own way.
      const busy = lips || this.isTalking() || this.voiceLevel !== null || this.fw.jawOpen > .02 || !!this.fw.mouthPucker || !!this.fw.mouthFunnel || this.breathCur.jaw > .02 || this.breathCur.funnel > .05;
      const goal = busy ? 0 : this.portrait.lipsApart / 100 * .080 * c01(1 - 2.5 * p.smile) * c01(1 - brow) * (1 - this.trackW);
      this.lipGap += (goal - this.lipGap) * (1 - Math.exp(-Math.max(0, this.time - this.lipGapAt) * (goal < this.lipGap ? 16 : 7)));
      this.lipGapAt = this.time;
      this.fw.lipsApart = this.lipGap;
      this.fw.jawOpen = Math.max(this.fw.jawOpen, this.lipGap);
    }
    if (lips) {
      // Jaw rotation, a lip seal (m/b/p), and rounding have separate limits.
      const strength = person ? .78 + .22 * this.portrait.speech : 1;
      this.fw.jawOpen = person ? Math.min(lips.jaw * .52 * strength, .58 * (1 - lips.press)) : lips.jaw;
      if (person) this.fw.mouthWidth = 0.105;
      // OO is an open vowel. Reserve the tight, forward pucker for a
      // pursed mouth captured by Copy face.
      if (person) this.fw.mouthFunnel = c01(lips.round * strength);
      else this.fw.mouthPucker = lips.round;
      this.fw.mouthStretch = person ? c01(lips.stretch * strength * (1 - lips.round)) : lips.stretch;
      if (person) {
        const soften = 1 - .82 * Math.max(lips.press, lips.round);
        this.fw.mouthSmileLeft *= soften;
        this.fw.mouthSmileRight *= soften;
        this.fw.mouthCurve = .32 + (this.fw.mouthCurve - .32) * soften;
        this.fw.lowerLipBite = lips.bite;
        this.fw.tongueUp = lips.tongue;
      }
      this.fw.lipPress = lips.press;
      if (this.styleId === "person") {
        // The lips leave the teeth by themselves, a little more on the side that leads. A smile already lifts them.
        const free = strength * (1 - lips.press) * (1 - .45 * p.smile), tip = .14 * this.talkBrow.lead;
        for (const [side, way] of [["Left", 1], ["Right", -1]] as const) {
          this.fw["mouthUpperUp" + side] = c01((lips.upper || 0) * free * (1 + way * tip));
          this.fw["mouthLowerDown" + side] = c01((lips.lower || 0) * free * (1 - lips.bite) * (1 + way * tip));
        }
      }
    }
    if (this.styleId === "person" && this.talkBrow.press + this.talkBrow.smile > .002) {
      // A pause keeps a look on closed lips, a little to the side that leads. A real consonant already pressed harder.
      const t = this.talkBrow, own = 1 - this.trackW, size = own * (.78 + .22 * this.portrait.speech) * (1 - c01(this.fw.jawOpen * 6));
      const smile = t.smile * size * (1 - c01(brow)) * (1 - c01(droop)) * (1 - fc.worry), press = t.press * size * (1 - .7 * c01(p.smile));
      const most = (k: string, v: number): void => { this.fw[k] = Math.max(this.fw[k] ?? 0, v); };
      for (const [side, way] of [["Left", 1], ["Right", -1]] as const) {
        const near = 1 + .3 * way * t.lead;
        most("mouthPress" + side, press);
        most("mouthSmile" + side, smile * near);
        most("cheekSquint" + side, .5 * smile * near);
      }
      most(t.lead > 0 ? "mouthLeft" : "mouthRight", .6 * press * Math.abs(t.lead));
    }
    if (this.styleId === "person" && this.talkBrow.up + this.talkBrow.down > .002) {
      // One brow pose per phrase, inside the mood's range: a scowl barely lifts, a grin barely lowers.
      const t = this.talkBrow, size = Math.min(1.25, liveliness(this.mix ?? { [this.feeling]: 1 })) * (.78 + .22 * this.portrait.speech) * (1 - this.trackW);
      const up = t.up * size * (1 - .85 * c01(brow)), down = t.down * size * (1 - .7 * c01(p.smile)) * (1 - fc.worry);
      const lift = (k: string, v: number): void => { this.fw[k] += (1 - this.fw[k]) * c01(v); };
      // A mood that raises or lowers one brow owns that difference.
      const lead = t.lead * (1 - Math.max(fc.doubt, fc.smirk));
      // Lift the whole brow. The inner ends alone read as worry.
      lift("browRaise", .42 * up);
      lift("browInnerUp", .1 * up);
      for (const [side, way] of [["Left", 1], ["Right", -1]] as const) {
        lift("browOuterUp" + side, .5 * up * (1 + .4 * way * lead));
        lift("browDown" + side, .48 * down * (1 + .3 * way * lead));
        lift("eyeSquint" + side, .14 * down);
      }
    }
    if (this.styleId === "person") {
      // Happy eyes narrow from below. The squint shape also drops the upper lid,
      // which reads as suspicion, so hold that lid up and relax the brow. This
      // carries on through speech, and Copy face blends over it below. Release
      // it for a blink, a wink, a lowered brow or the raised side of a smirk.
      const glad = this.eyeSmile * this.eyeSmile * c01(1 - scowl), left = 1 - this.fw.eyeBlinkLeft, right = (1 - this.fw.eyeBlinkRight) * (1 - .8 * eyes.smirk);
      const most = (k: string, v: number): void => { this.fw[k] = Math.max(this.fw[k], v); };
      // Raise the lower lid softly in the shader instead of pinching the whole eye with heavy squint.
      const big = c01((this.portrait.eyeSize - 25) / 50) * .5 + (this.portrait.eyeShape === 0 ? .5 : 0);
      const raise = .15 + .10 * big, hold = .18 - .05 * big;
      most("eyeSquintLeft", raise * glad * left); most("eyeSquintRight", raise * .96 * glad * right);
      most("eyeWideLeft", hold * glad * left); most("eyeWideRight", hold * .97 * glad * right);
      most("browOuterUpLeft", .04 * glad); most("browOuterUpRight", .036 * glad * (1 - .5 * fc.smirk));
      most("browInnerUp", .032 * glad);
    }
    // Copy face can infer surprise from the eyes alone. The measured mouth
    // stays independent of that guess. Allow audio and blinks to keep moving.
    const R = this.raw, tw = this.trackW;
    if (R && tw > 0.001) {
      const trackedJaw = person && R.jawOpen !== undefined && !lips && !this.isTalking() && this.voiceLevel === null;
      if (trackedJaw) this.fw.mouthWidth += (.105 - this.fw.mouthWidth) * tw;
      if (person && R.browInnerUp !== undefined) this.fw.browRaise *= 1 - tw;
      for (const [k, v] of Object.entries(R)) {
        // The tongue and cheeks go through the gesture springs below.
        if (k === "tongueOut" || (k === "lowerLipBite" && !trackedJaw)) continue;
        const cur = this.fw[k] ?? 0;
        const keepLarger = k.startsWith("eyeBlink") || (k === "jawOpen" && !trackedJaw);
        this.fw[k] = keepLarger ? Math.max(cur * (1 - tw), Math.max(cur, v) * tw) : cur + (c01(v) - cur) * tw;
      }
      const sm = ((R.mouthSmileLeft ?? 0) + (R.mouthSmileRight ?? 0)) / 2 - ((R.mouthFrownLeft ?? 0) + (R.mouthFrownRight ?? 0)) / 2;
      this.fw.mouthCurve = this.fw.mouthCurve + (0.32 + 0.3 * sm - this.fw.mouthCurve) * tw;
    }
    // Only a deliberate or camera bite raises the upper lip. Speech uses
    // lowerLipBite alone for F and V, with its own jaw and tooth timing.
    if (this.styleId === "person" && !lips && !this.isTalking() && this.voiceLevel === null && !this.asleep) {
      const bite = this.track ? (R?.lowerLipBite ?? 0) * tw : p.biteLip;
      const pout = this.track ? 0 : p.pout;
      const k = Math.max(bite, pout);
      if (k > .002) {
        for (const key of ["jawOpen", "lipsApart", "mouthPucker", "mouthFunnel", "mouthStretch", "mouthSmileLeft", "mouthSmileRight", "mouthPressLeft", "mouthPressRight", "mouthPoutLower", "lipPress", "mouthFrownLeft", "mouthFrownRight"])
          if (this.fw[key]) this.fw[key] *= 1 - k;
        this.fw.mouthCurve += (.32 - this.fw.mouthCurve) * k;
        this.fw.mouthWidth += (.105 - this.fw.mouthWidth) * k;
        this.fw.lipTuck = this.fw.lowerLipBite = bite;
        this.fw.mouthPoutLower = (this.fw.mouthPoutLower ?? 0) + pout;
        this.fw.mouthFrownLeft += .79 * pout;
        this.fw.mouthFrownRight += .79 * pout;
        if (pout > .002) {
          this.fw.browInnerUp = Math.max(this.fw.browInnerUp, .98 * pout);
          this.fw.browRaise *= 1 - pout;
          for (const side of ["Left", "Right"]) {
            this.fw["browDown" + side] = this.fw["browDown" + side] * (1 - pout) + .28 * pout;
            this.fw["browOuterUp" + side] *= 1 - pout;
            this.fw["eyeWide" + side] *= 1 - pout;
          }
        }
      }
    }
    if (this.styleId === "person" && (p.tongue > .002 || p.tongueJaw > .01)) {
      const open = easeInOut(p.tongueJaw / .2);
      this.fw.tongueOut = p.tongue; this.fw.tongueSide = p.tongueSide; this.fw.tongueCurl = p.tongueCurl;
      // A visible tongue can become the detector's lower lip landmark.
      const visibleJaw = this.track ? Math.min(this.fw.jawOpen, 1 - .48 * p.tongue) : this.fw.jawOpen;
      this.fw.jawOpen = Math.max(visibleJaw, p.tongueJaw);
      // Lips that purse, press or tuck under would close on it.
      for (const k of ["mouthPucker", "mouthFunnel", "mouthPressLeft", "mouthPressRight", "mouthPoutLower", "lowerLipBite", "lipTuck", "lipPress", "mouthFrownLeft", "mouthFrownRight"])
        if (this.fw[k]) this.fw[k] *= 1 - open;
    }
    if (this.styleId === "person" && p.pucker > .002) {
      // Gather the lips over whatever the mood was doing with them.
      const k = p.pucker, keep = 1 - k;
      for (const key of ["jawOpen", "mouthFunnel", "mouthStretch", "mouthSmileLeft", "mouthSmileRight", "mouthPressLeft", "mouthPressRight", "mouthPoutLower", "lowerLipBite", "lipTuck", "lipPress", "mouthFrownLeft", "mouthFrownRight"])
        if (this.fw[key]) this.fw[key] *= keep;
      this.fw.mouthCurve = .32 + (this.fw.mouthCurve - .32) * keep;
      this.fw.mouthPucker = Math.max(this.fw.mouthPucker ?? 0, .85 * k);
      this.fw.lipGather = .45 * k;
      this.fw.browRaise = Math.max(this.fw.browRaise ?? 0, p.browUp);
    }
    const air = Math.max(p.puffL, p.puffR);
    if (this.styleId === "person" && air > .002) {
      // The lips seal before the cheeks fill and let go last.
      const k = c01(Math.sqrt(c01(air)) * 1.15), keep = 1 - k;
      for (const key of ["jawOpen", "lipsApart", "mouthFunnel", "mouthStretch", "mouthSmileLeft", "mouthSmileRight", "mouthPoutLower", "lowerLipBite", "lipTuck", "mouthFrownLeft", "mouthFrownRight"])
        if (this.fw[key]) this.fw[key] *= keep;
      this.fw.mouthCurve = .32 + (this.fw.mouthCurve - .32) * keep;
      this.fw.mouthPucker = Math.max(this.fw.mouthPucker ?? 0, .68 * k);
      this.fw.puffLeft = c01(p.puffL); this.fw.puffRight = c01(p.puffR);
      this.fw.browRaise = Math.max(this.fw.browRaise ?? 0, p.browUp);
      if (!this.track) for (const key of ["eyeWideLeft", "eyeWideRight"]) this.fw[key] = Math.max(this.fw[key], .3 * k);
    }
    if (this.styleId === "person" && Math.abs(p.wince) > .002 && !this.track) {
      const k = c01(Math.abs(p.wince)), near = p.wince > 0 ? "Right" : "Left", far = p.wince > 0 ? "Left" : "Right";
      const most = (key: string, v: number): void => { this.fw[key] = Math.max(this.fw[key] ?? 0, v); };
      most("browDown" + near, .5 * k); most("eyeSquint" + near, .75 * k); most("cheekSquint" + near, k); most("noseSneer" + near, .4 * k);
      most("browOuterUp" + far, .22 * k);
      if (!lips && this.voiceLevel === null) {
        this.fw["mouthSmile" + far] *= 1 - .16 * k;
        this.fw["mouth" + near] = .14 * k;
      }
    }
    // Layer active breathing facial cues (yields cleanly to live speech, tongue gestures and Copy face).
    const bc = this.breathCur;
    if (person && !this.asleep && !this.debugPose && (bc.chest > 0.001 || bc.jaw > 0.001 || bc.browIn > 0.001 || bc.lidEase > 0.001)) {
      const speaking = !!(lips || this.isTalking() || this.voiceLevel !== null);
      const tongueBusy = p.tongue > 0.02 || p.tongueJaw > 0.01 || p.pucker > 0.02 || p.biteLip > .02 || p.pout > .02 || air > 0.02;
      const freeMouth = (1 - this.trackW) * (speaking || tongueBusy ? 0 : 1);
      const freeFace = (1 - this.trackW) * (speaking ? 0.35 : 1);
      if (freeMouth > 0.001) {
        this.fw.jawOpen = Math.max(this.fw.jawOpen ?? 0, bc.jaw * freeMouth);
        this.fw.mouthFunnel = Math.max(this.fw.mouthFunnel ?? 0, bc.funnel * freeMouth);
        this.fw.mouthPucker = Math.max(this.fw.mouthPucker ?? 0, bc.pucker * freeMouth);
        this.fw.mouthStretch = Math.max(this.fw.mouthStretch ?? 0, bc.stretch * freeMouth);
      }
      if (freeFace > 0.001) {
        this.fw.browInnerUp = Math.max(this.fw.browInnerUp ?? 0, bc.browIn * freeFace);
        this.fw.browDownLeft = Math.max(this.fw.browDownLeft ?? 0, bc.browDown * freeFace);
        this.fw.browDownRight = Math.max(this.fw.browDownRight ?? 0, bc.browDown * freeFace);
        this.fw.eyeBlinkLeft = Math.max(this.fw.eyeBlinkLeft ?? 0, bc.lidEase * freeFace);
        this.fw.eyeBlinkRight = Math.max(this.fw.eyeBlinkRight ?? 0, bc.lidEase * freeFace);
      }
    }
    // test hook: a frozen pose (debugPose) also freezes the face, so screenshot diffs only see real edits
    if (this.debugPose) { for (const k of Object.keys(this.fw)) this.fw[k] = 0; this.fw.mouthCurve = 0.32; this.fw.mouthWidth = 0.05; }
  }
  /** Double click / double tap on the canvas: ease the camera back to the default front framing. */
  recenterView(): void {
    this.lastResetAt = performance.now();
    const c = this.cameraState(), off = this.fullFigure || !!this.talkOffset.tx || !!this.talkOffset.ty || Math.abs(c.yaw) > 0.005 || Math.abs(c.pitch - 0.06) > 0.005 || Math.abs(c.dist - 5.2) > 0.02;
    this.resetView();
    this.canvas.dispatchEvent(new CustomEvent("broski-viewreset", { detail: { moved: off } }));
  }
  cameraState(): { yaw: number; pitch: number; dist: number } { return { yaw: this.cam.tYaw, pitch: this.cam.tPitch, dist: this.cam.tDist / this.magnify.ts }; }
  /** Test hook: the camera as drawn this frame (eases toward cameraState()). */
  cameraNow(): { yaw: number; pitch: number; dist: number } { return { yaw: this.cam.yaw, pitch: this.cam.pitch, dist: this.cam.dist / this.magnify.s }; }
  dispose(): void { this.disposed = true; clearTimeout(this.tapSmile); this.frameWin.cancelAnimationFrame(this.raf); for (const f of this.cleanup) f(); }

  private attend(p: [number, number], source: string): void {
    if (this.asleep) this.wake();
    this.target = [Math.max(-1.2, Math.min(1.2, p[0])), Math.max(-1.2, Math.min(1.2, p[1]))];
    this.targetSetAt = this.time; this.attention = source;
    if (source === "joystick") this.move = [p[0], p[1]];
  }

  private overHead(e: MouseEvent): boolean {
    const c = this.canvas, r = c.getBoundingClientRect(), box = this.headBox();
    // The Duo preview shows the canvas scaled down, so undo that before comparing with the head.
    const shrink = c.clientWidth / Math.max(1, r.width);
    return Math.hypot(((e.clientX - r.left) * shrink - box.x) / box.rx, ((e.clientY - r.top) * shrink - box.y) / box.ry) < 1.15;
  }
  /** One tap smiles, after a short wait so a double tap can nod without smiling first. Lumi's head spins. */
  private tapped(e: MouseEvent): void {
    clearTimeout(this.tapSmile);
    const onHead = this.overHead(e);
    if (this.styleId === "lumi" && onHead) this.perform("spin");
    else if (this.asleep) this.wake();
    else this.tapSmile = window.setTimeout(() => { if (!this.asleep) this.perform("smile"); }, 300);
    if (this.styleId === "sila" && onHead) this.silaMotion.pulse();
  }
  private doubleTapped(e: MouseEvent): void {
    clearTimeout(this.tapSmile);
    if (this.styleId !== "lumi" || !this.overHead(e)) {
      this.clips = this.clips.filter(c => c.g !== "smile");   // a slow second tap can land after the smile starts
      this.perform("nod");
    }
    this.recenterView();
  }

  private bindInput(): void {
    const c = this.canvas; c.style.touchAction = "none";
    const on = <T extends Event>(t: EventTarget, n: string, f: (e: T) => void, o?: AddEventListenerOptions): void => {
      t.addEventListener(n, f as EventListener, o); this.cleanup.push(() => t.removeEventListener(n, f as EventListener));
    };
    on<PointerEvent>(c, "pointerdown", (e) => {
      c.setPointerCapture(e.pointerId); this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.downAt = e.timeStamp; this.moved = 0;
      if (this.ptrs.size > 1) this.multiTouch = true;   // a pinch is never a tap
      if (this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    });
    on<PointerEvent>(c, "pointermove", (e) => {
      const prev = this.ptrs.get(e.pointerId);
      if (prev) {
        const dx = e.clientX - prev.x, dy = e.clientY - prev.y; this.moved += Math.abs(dx) + Math.abs(dy);
        this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.ptrs.size === 1 && !this.multiTouch) this.orbit(dx, dy);
        else if (this.ptrs.size === 2) {
          const [a, b] = [...this.ptrs.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (this.pinch > 0) this.zoom(this.pinch / d, {x:(a.x+b.x)/2, y:(a.y+b.y)/2, dx:dx/2, dy:dy/2});
          this.pinch = d;
        }
      } else if (e.pointerType === "mouse" && !this.uiFace) {
        const r = c.getBoundingClientRect(); const dpr = c.width / r.width;
        if (this.duoOn) { this.duo!.onHover?.((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); return; }
        const dx = (e.clientX - r.left) * dpr - this.anchor.x, dy = (e.clientY - r.top) * dpr - this.anchor.y;
        if (!this.still) this.attend([dx / (0.55 * this.anchor.unit), -dy / (0.55 * this.anchor.unit)], "pointer");
      }
    });
    const up = (e: PointerEvent): void => {
      const wasDown = this.ptrs.has(e.pointerId);
      const tap = wasDown && this.ptrs.size === 1 && !this.multiTouch && this.moved < 5 && e.timeStamp - this.downAt < 400 && e.type === "pointerup";
      if (tap) this.tapped(e);
      this.ptrs.delete(e.pointerId); this.pinch = 0;
      if (this.ptrs.size === 0) this.multiTouch = false;
      if (!wasDown) return;
      if (!tap) { this.taps = []; return; }   // a drag, hold, pinch or cancel breaks the double tap
      const now = e.timeStamp;   // when the finger lifted, not when a busy main thread got to it
      this.taps = this.taps.filter((t) => now - t.t <= 600 && now >= t.t);
      this.taps.push({ x: e.clientX, y: e.clientY, t: now });
      if (this.taps.length >= 2) {
        const a = this.taps[this.taps.length - 2], b = this.taps[this.taps.length - 1];
        const reach = e.pointerType === "mouse" ? 24 : 44;
        if (Math.hypot(a.x - b.x, a.y - b.y) <= reach) { this.taps = []; this.doubleTapped(e); }
      }
    };
    on<PointerEvent>(c, "pointerup", up); on<PointerEvent>(c, "pointercancel", up);
    on<PointerEvent>(c, "lostpointercapture", up);
    on<WheelEvent>(c, "wheel", (e) => { e.preventDefault();
      // A trackpad pinch arrives as a wheel with ctrlKey and much smaller steps.
      this.zoom(Math.exp(e.deltaY * (e.ctrlKey && this.duoOn ? .01 : .0012)), {x:e.clientX,y:e.clientY,dx:0,dy:0}); }, { passive: false });
    // Fallback for anything that sends dblclick without pointer events; skipped if the pointer path just reset.
    on<MouseEvent>(c, "dblclick", (e) => { if (performance.now() - this.lastResetAt > 700) this.doubleTapped(e); });
  }

  private stepEngine(rawDt: number): void {
    const dt = Math.min(Math.max(rawDt, 0), 1 / 20); this.time += dt; if (!this.still) this.flowTime += dt; const deg = Math.PI / 180; const time = this.time;
    if (this.attention === "pointer" && time - this.targetSetAt > 2.5) { this.target = null; this.attention = "idle"; }
    const still = this.debugStill || this.still; if (still) this.saccade = [0, 0];
    const wander: [number, number] = still ? [0, 0] : [(Math.sin(time * 0.31) * 0.6 + Math.sin(time * 0.73 + 1.3) * 0.4) * 0.22, (Math.sin(time * 0.23 + 0.7) * 0.5 + Math.sin(time * 0.61) * 0.3) * 0.22];
    // The wander can turn a head further than a phrase does, and often the other way.
    wander[0] *= 1 - .8 * this.talkLead;
    const directed = this.target ?? this.phoneLook;
    let look: [number, number] = directed ?? wander;
    if (!directed && !still && this.duoOn) { const v = this.duo!.look; look = [v[0] + wander[0] * .35, v[1] + wander[1] * .35]; }
    {
      const want = this.uiFace ? 1 : 0;
      if (this.uiSnap) this.uiW = want; else this.uiW += (want - this.uiW) * (1 - Math.exp(-dt * 12)); // ease-out, ~95% in 250 ms
      if (Math.abs(want - this.uiW) < 0.002) this.uiW = want;
      if (this.attention !== "joystick" && !this.phoneLook) look = [look[0] * (1 - this.uiW), look[1] * (1 - this.uiW)];
    }
    if (this.lookHold) { if (time < this.lookHoldUntil) look = [this.lookHold[0], this.lookHold[1]]; else this.lookHold = null; }
    this.clips = this.clips.filter((c) => time - c.start <= Math.min(c.hold ?? Infinity, gestureLength(c.g, this.styleId === "person")));
    if (this.breathLevel && time > this.breathUntil) this.setBreath(null);
    const d = newDelta();
    let dancing = false, shift = 0;
    for (const c of this.clips) {
      if (time < c.start) continue;
      const party = PARTY_ACTIONS.find(action => action.id === c.g);
      if (party) {
        dancing = true;
        shift = dance(d, party, time - c.start, this.reducedMotion.matches);
      } else addDelta(d, gestureDelta(c.g, time - c.start, this.styleId === "person"));
    }
    if (this.styleId === "baymax") {
      // Interruptions reverse the arm from its current bend without snapping it down.
      const clip = this.clips.find(c => armGesture(c.g));
      const age = clip ? time - clip.start : 0;
      const t = clip ? age / BAYMAX_ACTIONS.find(a => a.id === clip.g)!.duration : 0;
      const wave = clip?.g === "wave" ? envelope(t,.19,.24) : 0;
      this.arms.wave.step(wave,dt,15);
      this.arms.swing.step(wave*.18*Math.sin((age-.8)*5.35),dt,21);
      this.arms.hug.step(clip?.g === "hug" ? envelope(t,.29,.32) : 0,dt,15);
      this.arms.bump.step(clip?.g === "fistBump" ? envelope(t,.22,.29) : 0,dt,15);
      this.arms.open.step(clip?.g === "fistBump" ? easeInOut((age-1.5)/.18) : 0,dt,24);
      this.figureMix += (Number(this.fullFigure)-this.figureMix)*(this.reducedMotion.matches ? 1 : 1-Math.exp(-dt*8));
    }
    if (this.asleep) addDelta(d, gestureDelta("sleep", time - this.sleepStart));
    const sx = this.stateFx(time, dt, d);
    // With no sound to follow, as in the State preview, a built-in phrase moves the mouth and head together.
    const phrase = this.voiceLevel === null && this.assist === "speaking" ? Math.min(1, exampleSpeech(time - this.stateStart).jaw * 1.3) : null;
    // A human face needs less movement than a simple one, and on a call it leaves the head to the camera.
    const voice = this.isPortrait && this.assist !== "speaking" ? null : this.voiceLevel ?? phrase;
    // Copy face, a dance and sleep own the head.
    const talkW = this.still || this.asleep || dancing ? 0 : 1 - this.trackW;
    // The words plan a People reply's brows, blinks, glances and pauses. A voice without words, as on a call, plans nothing.
    const speaking = this.styleId === "person" && this.assist === "speaking" && talkW > .5;
    const face = !speaking ? undefined : this.voiceSrc ? this.voiceSrc.face : phrase !== null ? exampleTalk(time - this.stateStart) : undefined;
    // A scowl holds its stare, and reduced motion keeps the small sway.
    const wide = this.reducedMotion.matches ? 0 : 1 - .8 * this.faceCur.brow * this.faceCur.w;
    const head = face && { side: face.side, turn: 1 + (face.turn - 1) * wide, tilt: 1 + (face.tilt - 1) * wide };
    this.talkLead += ((face?.side ? wide : 0) - this.talkLead) * (1 - Math.exp(-dt * 3));
    const talk = this.talkMotion.step(dt, voice, liveliness(this.mix ?? { [this.feeling]: 1 }) * (this.isPortrait ? .55 : 1), head);
    d.pitch += talk.pitch * talkW; d.yaw += talk.yaw * talkW; d.roll += talk.roll * talkW; d.lift += talk.lift * talkW; d.lean += talk.lean * talkW;
    if (!this.isPortrait) d.glow += .3 * talk.loud;
    // While you talk, the listener's face follows your microphone. Anything chosen by hand owns the face.
    const attends = this.styleId === "person" && this.assist === "listening" && talkW > .5 && !this.reaction && !this.angryActive &&
      !this.blinkHold && !this.eyesClosed && !this.clips.some(c => !c.automatic);
    const heard = this.listenFace.step(dt, attends, this.micLevel);
    if (heard.blink > 0) {
      d.blinkL = Math.max(d.blinkL, heard.blink); d.blinkR = Math.max(d.blinkR, heard.blink);
      this.nextBlink = Math.max(this.nextBlink, time + 2.4);
    }
    // A scowl may blink and move its brows as it listens, but it does not smile.
    const warm = Math.max(0, 1 - 2 * Math.max(this.faceCur.brow, this.faceCur.droop, this.faceCur.worry) * this.faceCur.w);
    const shown = face ?? (attends ? { ...heard, smile: heard.smile * warm, press: 0 } : undefined);
    // The voice can stop with a sentence still on the face. Let that look fade.
    const kt = 1 - Math.exp(-dt * (shown ? 26 : 8));
    for (const key of ["up", "down", "lead", "press", "smile"] as const) this.talkBrow[key] += ((shown?.[key] ?? 0) - this.talkBrow[key]) * kt;
    if (face && !this.blinkHold && !this.eyesClosed) {
      d.blinkL = Math.max(d.blinkL, face.blink); d.blinkR = Math.max(d.blinkR, face.blink);
      // The random blink only fills a long stretch without a planned one.
      if (face.blink > 0) this.nextBlink = Math.max(this.nextBlink, time + 2.4 + Math.random() * 1.6);
      else if (face.next < 1.2) this.nextBlink = Math.max(this.nextBlink, time + face.next + .3);
    }
    if (this.eyesClosed && !this.asleep) { d.blinkL = Math.max(d.blinkL, 1); d.blinkR = Math.max(d.blinkR, 1); this.nextBlink = Math.max(this.nextBlink, time + 1.5); }
    if (d.look) look = [look[0] + (d.look[0] - look[0]) * d.lookW, look[1] + (d.look[1] - look[1]) * d.lookW];
    const thinkingMood = this.styleId === "feelings" && this.feeling === "thinking";
    const mw = this.sp.moodLook.step(thinkingMood ? 0.65 : 0, dt, 6);
    look = [look[0] + (0.5 - look[0]) * mw, look[1] + (0.55 - look[1]) * mw];
    if (this.blinkHold && !this.asleep) { this.nextBlink = Math.max(this.nextBlink, time + 1.5); }
    if (this.track) this.nextBlink = Math.max(this.nextBlink, time + 0.5);
    if (!this.asleep && !this.blinkHold && time >= this.nextBlink) {
      this.clips.push({ g: Math.random() < 0.15 ? "doubleBlink" : "blink", start: time, automatic: true }); this.nextBlink = time + 2.2 + Math.random() * 3.3;
    }
    if (!still && time >= this.nextSaccade) { this.saccade = [(Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.36]; this.nextSaccade = time + 0.6 + Math.random() * 1.8; }
    const faces = this.facePoses;
    const fT = this.angryActive ? faces.anger : this.mixFace ?? faces[this.faceId];
    const fc = this.faceCur, order = this.moodOrder;
    // People take up a mood eyes first. A camera mix is already moving in its own time, and a tapped Scowl should land at once.
    const scowling = this.angryActive && this.faceId !== "anger";
    order.step(fT, dt, this.styleId !== "person" || !!this.track || !!this.mixFace || scowling);
    // Leave blinks to speech and Copy face while either is active.
    const releaseLids = this.track || this.voiceSrc || this.voiceLevel !== null || this.isTalking() || this.previewingSpeech;
    const closed = fc.closed;
    for (const key of FACE_KEYS) fc[key] = order[FACE_PART[key] ?? "eyes"][key];
    fc.closed = closed + ((releaseLids ? 0 : fT.closed) - closed) * (1 - Math.exp(-dt * 14));
    d.blinkL = Math.max(d.blinkL, fc.closed);
    d.blinkR = Math.max(d.blinkR, fc.closed);
    const fw = fc.w;
    if (!still && !this.track && !this.asleep && !this.mixFace && !this.angryActive && !this.reducedMotion.matches) {
      if (this.faceId === "sleepy") d.pitch -= .09 * fw * Math.sin(Math.PI * Math.min(1, (time % 3.4) / 1.1));
      if (this.faceId === "laughing") d.pitch += .043 * fw * Math.sin(time * 15);
      if (this.faceId === "relieved") d.lift -= .017 * fw * Math.sin(Math.PI * Math.min(1, (time % 3.4) / 1.75));
    }
    // The eyes get there first and the head turns after them, so each keeps its own share of the glance.
    const glance = (from: FacePose): [number, number] => from.lookW > 0.001 ? [look[0] + (from.lookX - look[0]) * from.lookW, look[1] + (from.lookY - look[1]) * from.lookW] : look;
    let turn = glance(order.head);
    look = glance(order.eyes);
    if (fc.slowBlink > 0.05) { const cyc = (time % 3.4) / 1.1; if (cyc < 1) { const sb = Math.sin(Math.PI * cyc) * fc.slowBlink; d.blinkL = Math.max(d.blinkL, sb); d.blinkR = Math.max(d.blinkR, sb); } }
    if (this.isPortrait && !still && !this.track && !this.asleep && !this.clips.length && !directed && !this.uiFace) {
      const listening = this.assist === "listening";
      d.pitch += deg * (0.45 * Math.sin(time * 1.52) + 0.27 * Math.sin(time * 0.83));
      d.yaw += deg * 0.65 * Math.sin(time * 0.94);
      if (listening) d.lean += 0.035;
    }
    // A directed look always wins over automatic attention.
    const contact = this.isPortrait && !this.track && !directed && !this.lookHold &&
      !this.asleep && !this.debugStill && !d.look && !this.debugPose;
    // Steady the automatic gaze during a scowl. Deliberate turns still win.
    if (contact && fc.brow > 0.001) {
      const drift = 1 - 0.82 * fc.brow;
      look = [look[0] * drift, look[1] * drift]; turn = [turn[0] * drift, turn[1] * drift];
    }
    // A mood that already holds the eyes somewhere keeps them there.
    const away = contact && face && !this.uiFace && !this.reducedMotion.matches ? face.away * (1 - fc.lookW) * (1 - .8 * fc.brow) : 0;
    const focus = contact ? (1 - fc.lookW) * (this.assist === "listening" ? 1 : 0.90 + 0.1 * fc.brow) * (1 - away) : 0;
    this.eyeContact += (focus - this.eyeContact) * (1 - Math.exp(-dt * (contact && !away ? 8 : 22)));
    if (away) {
      look = [look[0] * (1 - away), look[1] * (1 - away)]; turn = [turn[0] * (1 - away), turn[1] * (1 - away)];
      // The head follows a glance a little way.
      d.yaw += .06 * face!.x * away; d.pitch += .04 * face!.y * away;
    }
    const breathTarget = this.breathLevel && !this.asleep && !this.debugPose
      ? sampleBreath(this.breathLevel, Math.max(0, time - this.breathStart), this.reducedMotion.matches)
      : zeroBreath();
    const kb = 1 - Math.exp(-dt * 18);
    const bc = this.breathCur;
    for (const k of Object.keys(bc) as (keyof BreathFrame)[]) bc[k] += (breathTarget[k] - bc[k]) * kb;
    const breathHeadScale = (1 - this.trackW) * (this.isPortrait ? 1 : 0.75);
    const headYaw = Math.max(-35 * deg, Math.min(35 * deg, turn[0] * 34 * deg + fc.yaw)) + d.yaw, headPitch = Math.max(-20 * deg, Math.min(20 * deg, Math.max(-20 * deg, Math.min(20 * deg, turn[1] * 20 * deg)) + fc.pitch)) + d.pitch + bc.headPitch * breathHeadScale;
    const headRoll = -turn[0] * 4 * deg + d.roll + (still ? 0 : Math.sin(time * 0.5) * 1.2 * deg) + fc.roll;
    const sac = (directed ? 0.3 : 1) * (this.lookHold ? 0.15 : 1) * (1 - 0.7 * fc.lookW) * (1 - 0.8 * this.uiW);
    const eye: [number, number] = [Math.max(-1, Math.min(1, look[0] * 0.9 + this.saccade[0] * sac)), Math.max(-1, Math.min(1, look[1] * 0.9 + this.saccade[1] * sac))];
    if (away) { eye[0] += (face!.x - eye[0]) * away; eye[1] += (face!.y - eye[1]) * away; }
    // Gaze is relative to the tracked head. Ignore the covered eye in a wink.
    const gaze = this.raw;
    if (this.track && gaze?.eyeLookInLeft !== undefined) {
      const l = 1 - (gaze.eyeBlinkLeft ?? 0), r = 1 - (gaze.eyeBlinkRight ?? 0);
      const axis = (a: number, b: number) => Math.max(-1, Math.min(1, (a * l + b * r) / Math.max(.5, l + r)));
      const diff = (a: string, b: string) => (gaze[a] ?? 0) - (gaze[b] ?? 0);
      const x = axis(diff("eyeLookOutLeft", "eyeLookInLeft"), diff("eyeLookInRight", "eyeLookOutRight"));
      const y = axis(diff("eyeLookUpLeft", "eyeLookDownLeft"), diff("eyeLookUpRight", "eyeLookDownRight"));
      const weight = this.trackW;
      eye[0] += ((l + r < .35 ? this.pose.eye[0] : x) - eye[0]) * weight;
      eye[1] += ((l + r < .35 ? this.pose.eye[1] : y) - eye[1]) * weight;
    }
    const idleBreath = still ? 0 : Math.sin((time * 2 * Math.PI) / 4.2);
    const breathActive = this.breathLevel !== null || bc.chest > 0.002;
    const breath = breathActive ? bc.bodyPulse : idleBreath;
    const s = this.sp; const p = this.pose;
    // A mood's glance is a quick flick. The gap between the eyes and the head shows one is under way.
    const flick = Math.min(1, 2 * Math.hypot(order.eyes.lookX * order.eyes.lookW - order.head.lookX * order.head.lookW, order.eyes.lookY * order.eyes.lookW - order.head.lookY * order.head.lookW));
    const eyeRate = 18 + 30 * flick;
    p.eye = [s.eyeX.step(eye[0], dt, eyeRate), s.eyeY.step(eye[1], dt, eyeRate)];
    this.trackW += ((this.track ? 1 : 0) - this.trackW) * (1 - Math.exp(-dt * 6));
    const TR = this.track, tw = this.trackW;
    const torso = this.isPortrait && TR ? this.shoulders : null;
    this.torsoRoll.step(torso?.roll ?? 0, dt, 14);
    this.torsoX.step(torso?.x ?? 0, dt, 14);
    const cl = (v: number, m: number): number => Math.max(-m, Math.min(m, v));
    const tY = TR ? headYaw + (cl(TR.yaw, 40 * deg) + d.yaw - headYaw) * tw : headYaw;
    const tP = TR ? headPitch + (cl(TR.pitch, 25 * deg) + d.pitch - headPitch) * tw : headPitch;
    const tR = TR ? headRoll + (cl(TR.roll, 30 * deg) + d.roll - headRoll) * tw : headRoll;
    const easing = this.uiW > 0.002 && this.uiW < 0.998 ? 1 : 0; // a quicker head while the controls hold or release it
    // Follow the faster beats without changing idle or tracking response.
    const om = dancing ? 19 : this.breathLevel === "heavy" ? 13 : 6.5 + 7 * tw + 7 * easing + 8 * talk.active * talkW;
    if (this.uiSnap) { for (const [sp, v] of [[s.yaw, tY], [s.pitch, tP], [s.roll, tR]] as [Spring, number][]) { sp.value = v; sp.velocity = 0; } this.uiSnap = false; }
    p.yaw = s.yaw.step(tY, dt, om); p.pitch = s.pitch.step(tP, dt, om); p.roll = s.roll.step(tR, dt, om - 1);
    // 1.25.13 latency: once tracking has faded in, the head follows the filtered camera angles directly (no spring on top of the One Euro filter)
    if (TR && tw > 0.97 && this.uiW < 0.002) { for (const [sp, v] of [[s.yaw, tY], [s.pitch, tP], [s.roll, tR]] as [Spring, number][]) { sp.value = v; sp.velocity = 0; } p.yaw = tY; p.pitch = tP; p.roll = tR; }
    const bounce = this.still ? 0 : fc.bounce * 0.028 * Math.max(0, Math.sin(time * 2 * Math.PI * 1.3));
    const breathLift = breathActive ? bc.headLift * breathHeadScale : idleBreath * 0.006;
    p.lift = s.lift.step(d.lift + breathLift + fc.lift + bounce, dt, dancing ? 17 : this.breathLevel === "heavy" ? 13 : 7); p.near = s.near.step(d.near, dt, 7); p.lean = s.lean.step(d.lean + fc.lean + bc.headLean * breathHeadScale, dt, this.breathLevel === "heavy" ? 11 : 6);
    p.bx = s.bx.step(this.move[0] * 0.07 + shift, dt, dancing ? 12 : 4.5); p.leanB = s.leanB.step(this.move[0] * 4 * deg, dt, 4.5);
    p.bodyShift = s.body.step(turn[0] * 0.022 + d.roll * 0.03, dt, 3);
    p.blinkL = Math.min(1, Math.max(d.blinkL, 0)); p.blinkR = Math.min(1, Math.max(d.blinkR, 0));
    if (TR) { p.blinkL = Math.max(p.blinkL, TR.blinkL * tw); p.blinkR = Math.max(p.blinkR, TR.blinkR * tw); }
    p.smile = s.smile.step(Math.min(1, Math.max(d.smile, fc.smile, this.smileUntil > time ? 1 : 0)), dt, this.styleId === "person" ? 15 : 12); p.squint = s.squint.step(Math.min(1, Math.max(d.squint, fc.squint)), dt, this.styleId === "person" ? 18 : 12);
    this.eyeSmile = s.eyeSmile.step(Math.min(1, Math.max(d.smile, order.eyes.smile, this.smileUntil > time ? 1 : 0)), dt, 18);
    p.eyeScale = s.eyeScale.step(1 + d.eyeScale, dt, 16);
    {
      // Speech needs the tongue back in the mouth. Springs carry it there if an action is cut short.
      const free = this.voiceLevel === null && !this.voiceSrc && !this.isTalking() && !this.asleep;
      const held = this.tongueUntil > time;
      const copy = this.styleId === "person" && TR && free ? this.raw : null;
      const tongue = Math.max(d.tongue, copy?.tongueOut ?? 0);
      const puff = (copy?.cheekPuff ?? 0) * (1 - tongue);
      p.tongue = Math.max(0, Math.min(1, s.tongue.step(free ? held ? 1 : tongue : 0, dt, free ? 17 : 30)));
      const need = .27 * easeInOut(p.tongue / .3);
      p.tongueJaw = Math.max(need, s.tongueJaw.step(free ? held ? .56 : Math.max(d.tongueJaw, .46 * tongue) : 0, dt, 20));
      p.tongueSide = s.tongueSide.step(free && !held ? d.tongueSide : 0, dt, 19);
      p.tongueCurl = s.tongueCurl.step(free && !held ? d.tongueCurl : 0, dt, 14);
      // Copy face and speech own the lips too.
      const lipsFree = free && !this.track;
      p.biteLip = Math.max(0, Math.min(1, s.biteLip.step(lipsFree ? d.biteLip : 0, dt, lipsFree ? 20 : 32)));
      p.pout = Math.max(0, Math.min(1, s.pout.step(lipsFree ? d.pout : 0, dt, lipsFree ? 16 : 32)));
      p.pucker = Math.max(0, Math.min(1, s.pucker.step(lipsFree ? d.pucker : 0, dt, lipsFree ? 17 : 30)));
      p.browUp = Math.max(0, s.browUp.step(lipsFree ? d.browUp : 0, dt, 15));
      p.puffL = Math.max(0, s.puffL.step(lipsFree ? d.puffL : puff, dt, free ? 15 : 30));
      p.puffR = Math.max(0, s.puffR.step(lipsFree ? d.puffR : puff, dt, free ? 15 : 30));
      p.wince = s.wince.step(this.track ? 0 : d.wince, dt, 17);
    }
    p.glow = s.glow.step(Math.min(1.6, Math.max(0, this.tgt.n.glowAmt + d.glow)), dt, 8);
    p.breath = breath;
    {
      const F = this.fx; const kf = (w: number): number => 1 - Math.exp(-dt * w);
      if (this.voiceSrc) this.voiceLevel = Math.max(0, Math.min(1, this.voiceSrc()));
      const talking = this.talkUntil > time || this.assist === "speaking" || this.voiceLevel !== null;
      // A silent open-jaw pose reveals the mouth only while held. Leave the
      // saved visibility preference and the speech and tracking channels alone.
      const moodJaw = talking || this.track ? 0 : fc.jaw;
      const want = !this.faceless && (this.mouthOn || fc.jaw > .01 || this.assist === "speaking" || this.track !== null) && sx.eyeVis > 0.5 ? 1 : 0;
      F.mouthVis += (want - F.mouthVis) * kf(10);
      const lip = order.mouth, droop = lip.droop * lip.w, brow = lip.brow * lip.w;
      const curveT = Math.max(-1, Math.min(1.1, 0.32 + 0.8 * p.smile - 1.15 * droop - 0.55 * brow + sx.curve));
      F.mouthCurve += (curveT - F.mouthCurve) * kf(9);
      const surpriseOpen = Math.max(0, (lip.eyeScale - 1) * lip.w * 2.2, d.eyeScale * 1.6);
      const flap = this.voiceLevel ?? (this.isPortrait ? null : phrase) ?? (talking ? 0.12 + 0.88 * Math.abs(Math.sin(time * 12.5)) * (0.6 + 0.4 * Math.sin(time * 4.1 + 0.7)) : 0);
      // People already gets the calibrated lip gap in jawOpen. Feeding it
      // through the slower generic mouth too kept the jaw open after speech.
      const directJaw = this.isPortrait && this.raw?.jawOpen !== undefined;
      const tracked = directJaw ? 0 : (this.track?.jaw ?? 0) * 1.25;
      const breathOpen = !this.isPortrait && !talking && !this.track ? bc.jaw * 0.85 : 0;
      const openT = Math.min(1, Math.max(flap, moodJaw, Math.min(0.8, surpriseOpen), tracked, breathOpen));
      F.mouthOpen += (openT - F.mouthOpen) * kf(talking ? 32 : 10);
      const widen = this.isPortrait ? 0 : moodJaw * (this.styleId === "visi" ? .092 : .045);
      const wT = 0.105 + 0.013 * p.smile - 0.013 * Math.min(1, surpriseOpen) + widen;
      F.mouthW += (wT - F.mouthW) * kf(10);
    }
    if (this.reaction) {
      // A suspended tab must not replay an old response when it wakes up.
      const age = Math.max(time - this.reaction.start, (performance.now() - this.reaction.at) / 1000);
      if (age >= 1.5 || this.track || this.asleep || still || this.eyesClosed || directed ||
          this.lookHold || this.angryActive || this.clips.some(c => !c.automatic)) {
        this.reaction = null;
      } else {
        const r = reactionAt(this.reaction.id, age);
        // Apply after the idle springs so the glance leads the turn even at 30 fps.
        if (!this.reducedMotion.matches) {
          p.pitch += .52 * r.pitch; p.yaw += .42 * r.yaw; p.roll += .55 * r.roll;
        }
        p.eye[0] = cl(p.eye[0] + .7 * r.gazeX, 1); p.eye[1] = cl(p.eye[1] + .7 * r.gazeY, 1);
        if (r.wide) this.eyeContact *= 1 - Math.min(1, r.wide * 2.5);
        p.blinkL = Math.max(p.blinkL, .65 * r.lids); p.blinkR = Math.max(p.blinkR, .65 * r.lids);
        p.smile = Math.max(p.smile, .75 * r.smile); this.eyeSmile = Math.max(this.eyeSmile, .75 * r.smile);
        p.squint = Math.max(p.squint, .38 * r.cheek); p.eyeScale += .12 * r.wide;
      }
    }
    if (this.styleId === "lumi") {
      this.lumiMotion.step(dt, { mood: this.moodTone(), lift: p.lift, eyeScale: p.eyeScale * (1 + (fc.eyeScale - 1) * fw), squint: p.squint,
        droop: fc.droop * fw, mouth: this.fx.mouthOpen, state: this.assist, asleep: this.asleep, still, reduced: this.reducedMotion.matches });
    }
    if (this.styleId === "2x") {
      this.twoxMotion.step(dt, { tone: this.moodTone(), voice: this.voiceLevel ?? (this.isTalking() ? this.fx.mouthOpen : this.track?.jaw ?? 0),
        mic: this.assist === "listening" ? this.micLevel : 0, state: this.assist, asleep: this.asleep, still: still || this.reducedMotion.matches });
    }
    if (this.styleId === "sila") {
      const dancing = this.clips.find(c => time >= c.start && PARTY_ACTIONS.some(a => a.id === c.g));
      const bpm = PARTY_ACTIONS.find(a => a.id === dancing?.g)?.bpm ?? 0;
      const age = time - this.stateStart;
      // A preview has no audio, so it borrows the built-in phrase, pauses included.
      const acting = this.talkUntil > time || this.assist === "speaking" || this.previewingSpeech;
      const spoken = this.voiceLevel ?? (acting ? Math.min(1, exampleSpeech(this.previewingSpeech ? time - this.previewStart : age).jaw * 1.3) : this.track?.jaw ?? 0);
      // Random blinks would read as flicker. Keep the ones somebody chose or made on camera.
      const lids = this.track || this.eyesClosed || this.clips.some(c => !c.automatic) ? 1 : 0;
      const copied = ((this.raw?.mouthSmileLeft ?? 0) + (this.raw?.mouthSmileRight ?? 0)) / 2 * this.trackW;
      this.silaMotion.step(dt, {
        mood: this.silaMood(), tone: this.moodTone(), voice: spoken, bands: this.voiceLevel === null ? undefined : this.voiceSrc?.bands,
        mic: this.assist === "listening" ? this.micLevel : 0, state: this.assist, age, asleep: this.asleep, still, reduced: this.reducedMotion.matches,
        yaw: p.yaw, pitch: p.pitch, roll: p.roll - fc.roll, shift: p.bx, lift: d.lift, smile: Math.max(p.smile * (1 - fc.smile), copied), burst: p.eyeScale - 1, blink: [p.blinkL * lids, p.blinkR * lids],
        tracked: !!this.track, beat: dancing ? (time - dancing.start) * bpm / 60 : null, dance: dancing?.g ?? "",
      });
    }
    const wantMelt = this.styleId === "feelings" && (this.meltHold || this.taskUntil > time || (this.meltOnThinking && this.feeling === "thinking"));
    p.melt = Math.max(0, s.melt.step(wantMelt ? 1 : 0, dt, 9, 0.5));
    const k = 1 - Math.exp(-dt * 7);
    const accent = this.orrivuAccent;
    for (const key of CKEYS) {
      const target = key === "glow" && accent ? accent : this.tgt.c[key];
      for (let i = 0; i < 3; i++) this.cur.c[key][i] += (target[i] - this.cur.c[key][i]) * k;
    }
    for (const key of NKEYS) this.cur.n[key] += (this.tgt.n[key] - this.cur.n[key]) * k;
  }

  /** 1.12.0: per-state looping motion (added into the gesture delta) and light effects (eyes, dim, tint, orb, spinner). */
  private stateFx(time: number, dt: number, d: Delta): { eyeVis: number; curve: number } {
    const deg = Math.PI / 180; const st = time - this.stateStart; const s = this.assist;
    // Still holds each state's pose. The lights and progress marks keep going.
    const sway = this.still ? 0 : time, since = this.still ? 0 : st;
    const ramp = easeInOut(st / 0.45);
    let eyeVis = 1, dim = 1, curve = 0; const tint = [1, 1, 1, 0]; const orb = [this.fx.orb[0], this.fx.orb[1], 0.05, 0]; const ring = [0, -0.03, 0.13, 0];
    const add = (o: Partial<Delta>): void => { const x = newDelta(); Object.assign(x, o); for (const k of ["yaw", "pitch", "roll", "lift", "lean", "eyeScale", "glow", "smile", "squint", "blinkL", "blinkR", "lookW"] as const) x[k] *= ramp; addDelta(d, x); };
    switch (s) {
      case "loading":
        eyeVis = 0.1; ring[3] = 1; ring[2] = 0.135; add({ glow: 0.2 + 0.15 * Math.sin(time * 3), pitch: 2 * deg * Math.sin(sway * 1.6) }); break;
      case "searching": {
        const ph = time * 0.95, roam = this.still ? 0 : 1;
        add({ roll: 13 * deg * roam * Math.sin(ph), yaw: 16 * deg * roam * Math.sin(ph + 0.7), pitch: 6 * deg, look: [0.32 * roam * Math.sin(ph + 0.7), 0.8], lookW: 0.85, smile: 0.22, glow: 0.15 });
        orb[0] = 0.11 * Math.sin(ph * 1.9); orb[1] = 0.235; orb[2] = 0.048; orb[3] = 1; break;
      }
      case "thinking":
        add({ look: [0.62, 0.72], lookW: 0.92, roll: -7 * deg, yaw: -6 * deg, squint: 0.22, glow: 0.12 + 0.12 * Math.sin(time * 2.4) });
        orb[0] = 0.15; orb[1] = 0.27; orb[2] = 0.032; orb[3] = 0.55 + 0.35 * Math.sin(time * 3.1);
        if ((time % 3.6) < 0.9) { const b = Math.sin(Math.PI * (time % 3.6) / 0.9) * 0.85; d.blinkL = Math.max(d.blinkL, b); d.blinkR = Math.max(d.blinkR, b); }
        break;
      case "enter": {
        const c = (since % 2.8) / 2.8; const nod = c < 0.32 ? Math.sin(c / 0.32 * Math.PI * 2) * Math.sin(c / 0.32 * Math.PI) : 0;
        add({ smile: 0.62, pitch: -6 * deg * nod + 3 * deg, lean: 0.045, eyeScale: 0.05, glow: 0.25 }); curve = 0.15; break;
      }
      case "listening": {
        if (this.isPortrait) {
          const heard = time - this.heardAt;
          const nod = heard < .72 && !this.track && !this.target && !this.lookHold && !this.clips.length ?
            Math.sin(Math.PI * heard / .72) ** 2 : 0;
          add({ lean: .036 + .024 * nod, roll: 1.2 * deg, pitch: deg * (.65 - 3.8 * nod) });
        } else add({ lean: 0.085, roll: 7 * deg, eyeScale: 0.09, glow: 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(time * 4)), pitch: 2 * deg });
        break;
      }
      case "speaking":
        // TalkMotion moves the head with the voice.
        if (!this.isPortrait) add({ glow: 0.1, smile: 0.15 }); break;
      case "typing":
        add({ look: [-0.12, -0.6], lookW: 0.88, pitch: -5 * deg, lift: 0.004 * Math.abs(Math.sin(sway * 13)), roll: 1.5 * deg * Math.sin(sway * 9) }); break;
      case "reading": {
        const line = 1.5; const c = (time % line) / line; const row = Math.floor(sway / line) % 3;
        const x = this.still ? 0 : c < 0.82 ? -0.55 + 1.1 * easeInOut(c / 0.82) : 0.55 - 1.1 * easeInOut((c - 0.82) / 0.18);
        add({ look: [x, 0.05 - 0.18 * row], lookW: 0.9, pitch: -4 * deg, squint: 0.15, yaw: x * 5 * deg }); break;
      }
      case "done": {
        const c = (since % 3.4) / 3.4; const nod = c < 0.3 ? Math.sin(c / 0.3 * Math.PI * 2) * Math.sin(c / 0.3 * Math.PI) : 0;
        add({ smile: 0.85, pitch: -9 * deg * nod, glow: 0.25, lift: 0.01 });
        tint[0] = 0.35; tint[1] = 1.0; tint[2] = 0.6; tint[3] = 0.22 + 0.25 * Math.exp(-((st % 3.4) * 1.6)); break;
      }
      case "error": {
        const c = (since % 2.8); const e = c < 0.9 ? Math.sin(Math.PI * c / 0.9) : 0;
        add({ yaw: 13 * deg * Math.sin(c * Math.PI * 2 * 3.2) * e, squint: 0.3, pitch: -3 * deg });
        tint[0] = 1.0; tint[1] = 0.22; tint[2] = 0.2; tint[3] = 0.38 + 0.18 * Math.sin(time * 3.4) + 0.2 * e; curve = -0.5; break;
      }
      case "offline":
        add({ blinkL: 1, blinkR: 1, pitch: -13 * deg + 1.5 * deg * Math.sin(sway * 0.9), roll: 5 * deg, lift: -0.02, glow: -0.55 });
        dim = 1 - 0.45 * ramp; eyeVis = 0.75; break;
      case "waiting": {
        add({ roll: 3 * deg * Math.sin(sway * 0.8), look: [0.22 * Math.sin(sway * 0.45), 0.05], lookW: 0.5, glow: 0.1 * Math.sin(sway * 1.7) });
        if ((sway % 4.2) < 1.0) { const b = Math.sin(Math.PI * (sway % 4.2)) * 0.9; d.blinkL = Math.max(d.blinkL, b); d.blinkR = Math.max(d.blinkR, b); }
        ring[2] = 0.135; ring[3] = 0.35 + 0.2 * Math.sin(sway * 2); break;
      }
    }
    const F = this.fx; const k = 1 - Math.exp(-dt * 8), kq = 1 - Math.exp(-dt * 5);
    F.eyeVis += (eyeVis - F.eyeVis) * k; F.dim += (dim - F.dim) * kq;
    for (let i = 0; i < 4; i++) { F.tint[i] += (tint[i] - F.tint[i]) * k; F.ring[i] += (ring[i] - F.ring[i]) * k; }
    for (let i = 0; i < 2; i++) F.orb[i] += (orb[i] - F.orb[i]) * (1 - Math.exp(-dt * 10));
    F.orb[2] += (orb[2] - F.orb[2]) * k; F.orb[3] += (orb[3] - F.orb[3]) * k;
    F.ringA = s === "waiting" ? time * 2.2 : time * 6.0;
    return { eyeVis, curve };
  }

  private frame(now: number): void {
    const gl = this.gl; const c = this.canvas;
    // 1.25.0: the backing store matches the device pixels (iPhone 13 renders at its full 3x) up to a pixel budget, instead of a DPR cap of 2.
    const dprRaw = this.frameWin.devicePixelRatio || 1, cw = Math.max(1, c.clientWidth), ch = Math.max(1, c.clientHeight);
    const budget = matchMedia("(pointer: coarse)").matches ? 3.4e6 : 8.3e6;
    const dpr = Math.min(dprRaw, 3, Math.sqrt(budget / (cw * ch)));
    const W = Math.max(2, Math.round(cw * dpr)), H = Math.max(2, Math.round(ch * dpr));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    // After a long pause the browser can pass a time from before it. A negative step would fling the camera away.
    const dt = Math.max(0, now - this.last) / 1000; this.last = now;
    // Dynamic resolution: a drag or pinch shrinks the picture at once when frames run late, and lets go 150 ms after input stops.
    const D = this.dyn; D.ema += (Math.min(Math.max(dt, 0) * 1000, 250) - D.ema) * 0.1;
    const moving = this.ptrs.size > 0 || now - this.lastInput < 150;
    if (moving) { this.restScale.pause(now); if (D.ema > 24 && now - D.lastDrop > 300) { D.scale = Math.max(0.6, D.scale * 0.85); D.lastDrop = now; } }
    // At rest a smaller picture has to earn its place. See render-scale.ts.
    else if (!this.orbOn && this.debugScale === null) D.scale = this.restScale.step(now, dt * 1000, dpr, this.styleId, W + "x" + H);
    const scale = this.orbOn ? 1 : this.debugScale ?? D.scale;
    const rw = Math.max(2, Math.round(W * scale)), rh = Math.max(2, Math.round(H * scale));
    const useFbo = this.ensureFbo(rw, rh);
    this.ri = { cssW: cw, cssH: ch, dpr: dprRaw, dprUsed: dpr, W, H, rw: useFbo ? rw : W, rh: useFbo ? rh : H, scale: useFbo ? scale : 1, samples: useFbo && this.fbo ? this.fbo.samples : 0, budget, frameMs: D.ema };
    if (!this.debugFreeze) this.stepEngine(dt);
    if (this.debugPose) {
      const P = this.pose, D = this.debugPose;
      P.yaw = D.yaw; P.pitch = D.pitch; P.roll = D.roll; P.lift = D.lift ?? 0; P.lean = D.lean ?? 0;
      P.blinkL = 0; P.blinkR = 0; P.eye = [0, 0]; P.breath = 0; P.bodyShift = 0; P.bx = 0; P.leanB = 0; P.smile = 0; P.squint = 0; P.eyeScale = 1;
    }
    const cam = this.cam; const kk = 1 - Math.exp(-Math.min(dt, 0.05) * 12);
    cam.yaw += (cam.tYaw - cam.yaw) * kk; cam.pitch += (cam.tPitch - cam.pitch) * kk; cam.dist += (cam.tDist - cam.dist) * kk;
    { const T = this.camT; for (let i = 0; i < 3; i++) T.c[i] += (T.t[i] - T.c[i]) * kk; }
    const baymax = this.styleId === "baymax", lumi = this.styleId === "lumi", sila = this.styleId === "sila", full = this.figureMix;
    const target = baymax ? [0,.095-3.2*full,0] : lumi ? [0, LUMI_Y, 0] : sila ? [0, 0, 0] : this.camT.c;
    // A longer portrait lens reduces the close-up distortion of the nose and jaw.
    const lens = baymax ? 2.5 : this.isPortrait ? 1.32 : 1;
    const distance = cam.dist * lens * (1+1.35*full);
    // Sila needs a slightly higher seat, so the floor and its reflection open up below the light.
    const rise = sila ? Math.max(-.12, cam.pitch + .085) : cam.pitch;
    const eyePos = [target[0] + distance * Math.sin(cam.yaw) * Math.cos(rise), target[1] + distance * Math.sin(rise), target[2] + distance * Math.cos(cam.yaw) * Math.cos(rise)];
    const view = lookAt(eyePos, target);
    const proj = perspective(2 * Math.atan(Math.tan(17 * Math.PI / 180) / lens), W / H, Math.min(0.1, cam.dist * 0.04), Math.max(60, distance + 10));
    const vpRaw = mul(proj, view);
    // Leave space for Aumi's broad corners to turn, including beside the editor.
    const widthFit = this.styleId === "aumi" ? 1.54 * Math.max(1, cw - this.sideInset) / ch : Infinity;
    let tS = Math.min(1, widthFit), tY = 0;
    // Keep the eyes near the upper third in landscape. Ease back to full
    // framing for narrow screens, manual zoom and the editor's focus views.
    if (this.isPortrait && !this.frameRegion && this.focusId === "full" && !this.debugPose) {
      const c01 = (x: number): number => Math.max(0, Math.min(1, x));
      const crop = c01((W / H - 0.62) / 0.48) * c01((cam.dist - 3) / 2.2);
      tS += 0.42 * crop;
      tY -= 0.37 * crop;
    }
    let pan = 0;
    if (baymax) {
      // Leave room beside the face for the raised hand, even above a phone sheet.
      const region = this.frameRegion ?? { top: Math.min(60,ch*.12), bottom: ch-Math.min(110,ch*.2) };
      const height = Math.max(1,region.bottom-region.top);
      const width = Math.max(1,cw-this.sideInset);
      const wave = this.arms.wave.value*(1-full), hug = this.arms.hug.value*(1-full);
      const bump = this.arms.bump.value*(1-full);
      const span = 3.02+1.32*wave+1.3*hug+1.10*bump+3.13*full;
      const pixels = Math.min(width/span,height/(2.63+5.3*full));
      tS = pixels * 2 * 5.2 * (1+1.35*full) * Math.tan(17*Math.PI/180) / ch;
      tY = 1 - 2*(region.top + height*(.31+.19*full))/ch;
      pan = Math.max(0,2.96*pixels-width/2)*(wave+.7*bump)*Math.cos(cam.yaw)*2/cw;
    } else if (lumi) {
      // With no body to anchor, centre the head in the open space and leave room for its glow.
      const region = this.frameRegion ?? { top: Math.min(60, ch * .12), bottom: ch - Math.min(110, ch * .2) };
      const height = Math.max(1, region.bottom - region.top), width = Math.max(1, cw - this.sideInset);
      tS = Math.min(height * .62, width * .58) * 5.2 * Math.tan(17 * Math.PI / 180) / (LUMI_RADIUS * ch);
      tY = 1 - 2 * (region.top + height * .5) / ch;
    } else if (sila) {
      // Frame the light from the front of its pool to the tips, and let the chamber run off every side.
      const region = this.frameRegion ?? { top: Math.min(60, ch * .12), bottom: ch - Math.min(110, ch * .2) };
      const height = Math.max(1, region.bottom - region.top), width = Math.max(1, cw - this.sideInset);
      const span = 5.2 * Math.tan(17 * Math.PI / 180);
      tS = Math.min(height / 2.95, width / 2.35) * 2 * span / ch;
      tY = 1 - 2 * (region.top + height * .5) / ch - .14 / span * tS;
    } else if (this.editingShirt && this.styleId === "person" && this.focusId === "full" && !this.duoOn) {
      // Fit the crown and the bottom of the zipper above the moving sheet.
      // Keep the neutral camera distance here so manual zoom still works.
      const region = this.frameRegion ?? { top: ch*.06, bottom: ch-Math.min(110,ch*.16) };
      const height = Math.max(1,region.bottom-region.top);
      const pixels = Math.min(height/2.84, Math.max(1,cw-this.sideInset)/2.36);
      tS = pixels * 2 * 5.2 * Math.tan(17*Math.PI/180) / ch;
      tY = 1 - (region.top + region.bottom) / ch;
    } else if (this.frameRegion) {
      const bq = xform(vpRaw, 0, -0.02, 0), bq1 = xform(vpRaw, 0, 0.98, 0);
      const by = (1 - (bq[1] / bq[3] * 0.5 + 0.5)) * H, bunit = Math.abs((1 - (bq1[1] / bq1[3] * 0.5 + 0.5)) * H - by) * K;
      const hh = 2 * 0.21 * bunit, regH = (this.frameRegion.bottom - this.frameRegion.top) * dpr;
      const yc = ((this.frameRegion.top + this.frameRegion.bottom) / 2) * dpr;
      if (this.focusId !== "full") {
        // Person focus (face, eyes, mouth) with a sheet open: the focused part is at the screen centre; fit it into the free region
        tS = Math.max(0.3, Math.min(1, regH / (hh * (this.focusId === "face" ? 1.25 : 0.5))));
        tY = 1 - 2 * yc / H;
      } else {
        tS = Math.max(0.3, Math.min(this.frameMaxScale, widthFit, regH / (hh * 1.2)));
        tY = (1 - 2 * yc / H) - tS * (1 - 2 * by / H);
      }
    }
    if (this.isPortrait && this.focusId === "mouth" && this.mouthView !== "front") {
      // Fit the lips into the exposed rectangle, independent of the phone sheet.
      // Keep the lens outside the mesh and crop the projection for detail.
      const detail = this.mouthView === "detail";
      const height = this.frameRegion ? this.frameRegion.bottom-this.frameRegion.top : ch;
      const width = Math.max(1, cw-this.sideInset);
      const span = 2 * this.cam.tDist * Math.tan(17*Math.PI/180);
      tS = span * Math.min(width / (detail ? .40 : .52), height / (detail ? .25 : .37)) / ch;
    }
    if (this.isPortrait && this.focusId === "nose") {
      const height = this.frameRegion ? this.frameRegion.bottom-this.frameRegion.top : ch;
      const span = 2 * this.cam.tDist * Math.tan(17*Math.PI/180);
      tS = span * Math.min(Math.max(1, cw-this.sideInset) / .56, height / .5) / ch;
    }
    const fit = baymax && this.reducedMotion.matches ? 1 : kk;
    this.fr.s += (tS - this.fr.s) * fit; this.fr.y += (tY - this.fr.y) * fit;
    const F = ident(); F[0] = this.fr.s; F[5] = this.fr.s; F[13] = this.fr.y;
    // Shift the projection, keeping the backdrop and input canvas full width.
    this.sideShift += (this.sideTarget - this.sideShift) * (1 - Math.exp(-dt * 19));
    // Keep spoken placement independent of pinch focus and screen aspect ratio.
    const offset = this.talkOffset;
    offset.x += (offset.tx - offset.x) * kk; offset.y += (offset.ty - offset.y) * kk;
    F[12] = this.framePan = pan - this.sideShift / cw + offset.x;
    F[13] += offset.y;
    {
      const z = this.magnify;
      z.s += (z.ts-z.s)*kk; z.x += (z.tx-z.x)*kk; z.y += (z.ty-z.y)*kk;
      F[0] *= z.s; F[5] *= z.s;
      F[12] += z.x * this.fr.s * H / W; F[13] += z.y * this.fr.s;
    }
    const vp = mul(F, vpRaw);
    const p = this.pose; const L = this.cur;
    const pivot = [0, -0.42, -0.05];
    // Rigid body: small whole-body translate + lean of a few degrees around the base. Shared by the head, so the neck joint never opens.
    const people = this.isPortrait && !this.debugPose;
    const shoulderRoll = people ? this.torsoRoll.value : 0;
    const bodyM = mul(translate(p.bx + (people ? this.torsoX.value : 0), 0, p.near * 4.5), mul(translate(0, -2.0, 0), mul(rotZ(-p.leanB), translate(0, 2.0, 0))));
    let torsoM = bodyM, model: M4;
    if (this.isPortrait) {
      // Hair, eyes and glasses share the skull transform even on a tilted torso.
      const n = neckPose(p, shoulderRoll);
      const base = mul(bodyM, translate(0, neckBase.y + n.lift, neckBase.z + n.lean));
      const collar = mul(base, mul(rotZ(shoulderRoll), rotY(n.torsoYaw)));
      torsoM = mul(collar, translate(0, -neckBase.y, -neckBase.z));
      const joint = mul(collar, translate(n.x, n.y, n.z));
      const turn = mul(mul(rotY(n.yaw), rotX(-n.pitch)), rotZ(n.roll));
      model = mul(joint, mul(turn, translate(0, -skullBase.y, -skullBase.z)));
    } else {
      const rot = mul(mul(rotY(p.yaw), rotX(-p.pitch)), rotZ(p.roll));
      model = mul(mul(bodyM, translate(0, p.lift, p.lean)), mul(translate(pivot[0], pivot[1], pivot[2]), mul(rot, translate(-pivot[0], -pivot[1], -pivot[2]))));
    }
    const neckW = xform(model, 0, -0.2, 0.02);
    const proj2px = (x: number, y: number, z: number): number[] => { const q = xform(vp, x, y, z); return [(q[0] / q[3] * 0.5 + 0.5) * W, (1 - (q[1] / q[3] * 0.5 + 0.5)) * H]; };
    const duo = this.duoOn && !this.debugMask ? this.duo : null;
    if (duo) duo.step(this.styleId, cw, ch, this.frameRegion, this.sideShift, dt, this.asleep || this.clips.some(c => c.g !== "blink" && c.g !== "doubleBlink"));
    const spot = (x: number, y: number, z: number): number[] => duo ? duo.locate(x, y, z).map(v => v * dpr) : proj2px(x, y, z);
    const a0 = baymax ? spot(0,.122,.20) : spot(0, -0.02, 0);
    const a1 = baymax ? spot(0,1.122,.20) : spot(0, 0.98, 0);
    const unit = Math.abs(a1[1] - a0[1]) * K;
    this.anchor = { x: a0[0], y: a0[1], unit };

    this.computeWeights();
    if (useFbo) gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo!.fb);
    gl.viewport(0, 0, useFbo ? rw : W, useFbo ? rh : H);
    if (this.bgOn || this.debugMask) gl.clearColor(0, 0, 0, 0); else gl.clearColor(L.c.bg[0], L.c.bg[1], L.c.bg[2], 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const lookV = [L.n.shading, L.n.gloss, L.n.dark, L.n.matte];
    const melt = p.melt;

    // Everything the avatar needs to draw itself, seen from one eye. Duo view runs it once for each half of the screen.
    const avatar = (vp: M4, eyePos: number[], right: number[], up: number[], cam: { yaw: number; pitch: number }): void => {
    if (this.bodyMode() === "2d") {
      gl.disable(gl.DEPTH_TEST); const f = this.flat; f.use(); f.f("uParts", this.material.parts);
      const bc = [a0[0], a0[1] + 0.19 * unit];
      const neckPx = proj2px(neckW[0], neckW[1], neckW[2]);
      f.v2("uRes", W, H); f.v2("uCenter", bc[0], bc[1]); f.f("uUnit", unit);
      f.v2("uNeck", (neckPx[0] - bc[0]) / unit, (neckPx[1] - bc[1]) / unit);
      f.f("uShift", 0); f.v3("uRigid", [p.bx * 1.762, p.leanB, 0]); f.f("uBreath", p.breath); f.f("uDark", L.n.dark); f.f("uGlowAmt", p.glow);
      f.v3("uNeckC", L.c.neck); f.v3("uThroatC", L.c.throat); f.v3("uBodyC", L.c.body); f.v3("uHazeC", L.c.haze);
      gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
    if (baymax) {
      const draw = this.baymax ??= createBaymax(gl,(vs,fs) => new Prog(gl,vs,fs));
      draw({ vp, body: bodyM, eye: eyePos, time: this.time, pose: p, face: this.fw, mask: this.debugMask, parts: this.material.parts,
        wave: this.arms.wave.value, swing: this.arms.swing.value, hug: this.arms.hug.value,
        bump: this.arms.bump.value, open: this.arms.open.value,
        speech: this.voiceLevel ?? (this.isTalking() ? this.fx.mouthOpen : this.track?.jaw ?? 0), state: this.assist });
    } else if (lumi) {
      const draw = this.lumi ??= createLumi(gl, (vs, fs) => new Prog(gl, vs, fs));
      const held = !!this.debugPose, face = this.faceCur, w = this.fw, FX = this.fx;
      const look = this.lumiMotion.frame({ still: this.debugStill || this.still, reduced: this.reducedMotion.matches }, held);
      const rigid = mul(translate(p.bx * 1.5, LUMI_Y + p.lift * 2 + look.y, p.lean + p.near * 4.5), mul(rotZ(-p.leanB), mul(mul(rotY(p.yaw + look.yaw), rotX(look.tip - p.pitch)), rotZ(p.roll + look.roll))));
      const mix = (base: number, f: number): number => base + (f - base) * face.w;
      const smile = ((w.mouthSmileLeft ?? 0) + (w.mouthSmileRight ?? 0)) / 2;
      draw({ vp, rigid, eye: eyePos, right, up, time: held ? 7.3 : this.time, look,
        blink: [p.blinkL, p.blinkR, Math.max(p.smile, smile), p.eyeScale * mix(1, face.eyeScale)],
        gaze: [p.eye[0], p.eye[1], p.squint, Math.max(w.mouthPucker ?? 0, w.mouthFunnel ?? 0)],
        eyeSize: [mix(1, face.elw), mix(1, face.elh), mix(1, face.erw), mix(1, face.erh)],
        lids: [mix(0, face.slant), mix(0, face.halfMoon), mix(0, face.lidTop), mix(0, face.brow)],
        face: [face.droop * face.w, 1, 0, w.mouthStretch ?? 0],
        mouth: [FX.mouthVis, Math.max(0, w.jawOpen - (w.lipPress ?? 0)), w.mouthCurve, w.mouthWidth],
        tint: FX.tint, orb: FX.orb, ring: FX.ring, ringAngle: FX.ringA, eyes: FX.eyeVis, dim: FX.dim, glow: p.glow / .75,
        parts: this.material.parts, mask: this.debugMask });
    } else if (sila) {
      const draw = this.sila ??= createSila(gl, (vs, fs) => new Prog(gl, vs, fs));
      draw({ vp, eye: eyePos, look: this.silaMotion.frame(), room: duo?.layout === "laptop" ? SILA_DUO_ROOM : SILA_ROOM,
        open: this.bgOn, parts: this.material.parts, mask: this.debugMask });
    } else if (this.styleId === "aumi" || this.styleId === "orrivu") {
      const orrivu = this.styleId === "orrivu";
      const draw = this[this.styleId] ??= createRobot(gl, (vs, fs) => new Prog(gl, vs, fs), orrivu);
      const narrow = (height: number) => Math.max(0, .9 - height) * 3 * this.faceCur.w;
      draw({ vp, model, body: bodyM, eye: eyePos, weights: this.fw, breath: p.breath,
        orrivu: orrivu ? { paint: L.c.body, line: L.c.glow, eyes: this.orrivuEyes, mouth: this.mouthOn } : undefined,
        narrow: [narrow(this.faceCur.elh), narrow(this.faceCur.erh)],
        speech: this.voiceLevel ?? (this.isTalking() ? this.fx.mouthOpen : this.track?.jaw ?? 0),
        tint: this.fx.tint, dim: this.fx.dim, parts: this.material.parts, mask: this.debugMask });
    } else if (this.styleId === "2x") {
      const draw = this.twox ??= createTwox(gl, (vs, fs) => new Prog(gl, vs, fs));
      const face = this.faceCur, FX = this.fx, w = this.fw;
      const mix = (base: number, f: number): number => base + (f - base) * face.w;
      const size = p.eyeScale * mix(1, face.eyeScale), wide = (x: number, y: number): number => size * (mix(1, x) + mix(1, y)) / 2;
      draw({ vp, model, body: bodyM, eye: eyePos, pivot, look: this.twoxMotion.frame(), pose: p,
        blink: [p.blinkL, p.blinkR], size: [wide(face.elw, face.elh), wide(face.erw, face.erh)],
        smile: Math.max(p.smile, ((w.mouthSmileLeft ?? 0) + (w.mouthSmileRight ?? 0)) / 2), squint: p.squint,
        halfMoon: mix(0, face.halfMoon), lidTop: mix(0, face.lidTop), brow: mix(0, face.brow), droop: face.droop * face.w, slant: mix(0, face.slant),
        gaze: p.eye, tint: FX.tint, angle: FX.ringA, dim: FX.dim, parts: this.material.parts, mask: this.debugMask });
    } else if (this.styleId === "visi") {
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      (this.guestVisi ?? this.visi)?.(useFbo ? rw : W, useFbo ? rh : H, this.voiceLevel, this.fx, p, F);
    } else if (this.isPortrait) {
      this.preparePeople();
      if (this.realR && this.realDirty) {
        this.realR.setParams(this.portrait, this.styleId === "alloy", this.finishedDrag);
        this.realDirty = this.finishedDrag = false;
      }
      const useReal = this.realActive();
      const fallback = this.realFailed || !!this.realR?.state.error;
      this.canvas.toggleAttribute("data-loading-person", !useReal && !fallback);
      if (!this.personR) this.personR = new PersonRenderer(gl);
      const needAcc = useReal && this.styleId === "person" && (this.personP.glasses > 0 || this.personP.hat > 0);
      if (this.personDirty && (fallback || needAcc)) { this.personR.setParams(this.portrait, this.personCoarse); this.personDirty = false; }
      const rotL = (v: number[]): number[] => { const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch * 0.5), sp = Math.sin(cam.pitch * 0.5);
        const y1 = v[1] * cp + v[2] * sp, z1 = -v[1] * sp + v[2] * cp; const x = v[0] * cy + z1 * sy, z = -v[0] * sy + z1 * cy; const l = Math.hypot(x, y1, z); return [x / l, y1 / l, z / l]; };
      const FX = this.fx;
      const crying = this.styleId === "person" && this.faceId === "cry" && !this.angryActive && !this.track && !this.asleep;
      const cryTime = crying ? (this.reducedMotion.matches ? 1.6 : this.time - this.cryStart) : 0;
      const bc = this.breathCur;
      const breathVec: [number, number, number, number] = this.debugPose ? [0, 0, 0, 0] : [bc.chest, bc.shoulder, bc.nostril * (1 - this.trackW), bc.cheekIn * (1 - this.trackW)];
      const PF = { cryTime, breath: breathVec, alloy: this.styleId === "alloy", material: this.material, orbit: cam, contact: this.debugPose ? 0 : this.eyeContact, vp, cam: eyePos, model, bodyM: torsoM, time: this.debugPose ? 7.3 : this.time, w: this.fw, tint: FX.tint, dim: FX.dim, orb: FX.orb, ring: FX.ring, ringA: FX.ringA, mask: this.debugMask,
        light: this.portraitLight,
        lights: [rotL(useReal && this.portraitLight?.enabled ? this.portraitLight.key : [-0.72, 0.46, 0.64]), rotL([0.8, 0.05, 0.55]), rotL([0.4, 0.5, -0.8])] };
      if (useReal) {
        this.realR!.draw(PF);
        const st = needAcc ? this.personR.accShape() : null; const am = st ? this.realR!.accMatrix(model, st) : null;
        if (am) this.personR.draw(PF, am);
      } else if (fallback) this.personR.draw(PF);
    } else {
    // Compile the extra materials only when this look is first requested.
    const visor = this.styleId === "visor" ? (this.visor ??= {
      head: new Prog(gl, HEAD_VS, VISOR_FS.replace("// PARTS", PARTS_GLSL)),
      body: new Prog(gl, BODY_VS, VISOR_BODY_FS.replace("// PARTS", PARTS_GLSL)),
      mesh: this.upload(gridMesh(104, 144, visorSurface, true, true, true)),
    }) : null;
    if (this.bodyMode() === "3d") {
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); const b = visor?.body ?? this.body; b.use(); b.f("uParts", this.material.parts);
      b.m4("uVP", vp); b.v3("uCam", eyePos); b.m4("uBodyM", bodyM);
      b.v4("uMotion", neckW[0], neckW[2] - 0.02, p.bodyShift, p.breath); b.f("uMelt", melt);
      b.v3("uHeadRot", [p.yaw, p.pitch, p.roll]); b.v3("uHeadT", [0, p.lift, p.lean]); b.v3("uPivot", pivot);
      gl.uniform3fv(b.l("uStops"), this.stopsArr()); b.v4("uFx", L.n.spikes, L.n.dots, L.n.swirl, melt); b.f("uSwirlT", this.debugPose ? 7.3 : this.flowTime);
      b.v3("uNeckC", L.c.neck); b.v3("uThroatC", L.c.throat); b.v3("uBodyC", L.c.body); b.v3("uHazeC", L.c.haze); b.v3("uGlowC", L.c.glow);
      b.v4("uLook", lookV[0], lookV[1], lookV[2], lookV[3]); b.f("uGlowAmt", p.glow); b.f("uDith", L.n.dither); this.pointGrid(b, this.bodyMesh);
      b.v4("uTint", this.fx.tint[0], this.fx.tint[1], this.fx.tint[2], this.fx.tint[3]); b.f("uDim", this.fx.dim); b.f("uMask", this.debugMask ? 1 : 0);
      gl.bindVertexArray(this.bodyMesh.vao); gl.drawElements(gl.TRIANGLES, this.bodyMesh.count, gl.UNSIGNED_INT, 0);
    }
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
    const h = visor?.head ?? this.head; h.use(); h.f("uParts", this.material.parts);
    h.m4("uVP", vp); h.m4("uModel", model); h.v3("uCam", eyePos); h.f("uTime", this.debugPose ? 7.3 : this.flowTime);
    gl.uniform3fv(h.l("uStops"), this.stopsArr());
    h.v3("uEyeC", L.c.eye); h.v3("uGlowC", L.c.glow);
    h.v4("uBlink", p.blinkL, p.blinkR, p.smile, p.glow);
    h.v4("uGaze", p.eye[0], p.eye[1], this.debugPose ? 7.3 : this.flowTime, p.squint);
    const mixF = (base: number, f: number): number => base + (f - base) * this.faceCur.w;
    h.v4("uP1", mixF(L.n.elw, this.faceCur.elw), mixF(L.n.elh, this.faceCur.elh), mixF(L.n.erw, this.faceCur.erw), mixF(L.n.erh, this.faceCur.erh));
    h.v4("uP2", mixF(L.n.slant, this.faceCur.slant), mixF(L.n.halfMoon, this.faceCur.halfMoon), mixF(L.n.lidTop, this.faceCur.lidTop), mixF(L.n.brow, this.faceCur.brow));
    h.v4("uP3", L.n.eyeY, L.n.gap, p.eyeScale * mixF(1, this.faceCur.eyeScale) * (1 + 0.35 * melt), 0.5);
    h.v4("uFace", this.faceCur.droop * this.faceCur.w, this.faceCur.smile * this.faceCur.w, 0, 0);
    h.v4("uLook", lookV[0], lookV[1], lookV[2], lookV[3]);
    h.f("uDith", L.n.dither);
    h.v4("uFx", L.n.spikes, L.n.dots, L.n.swirl, melt);
    const FX = this.fx;
    h.v4("uMouth", FX.mouthVis * (1 - melt), FX.mouthOpen, FX.mouthCurve, FX.mouthW);
    h.v4("uOrb", FX.orb[0], FX.orb[1], FX.orb[2], FX.orb[3]);
    h.v4("uRing", FX.ring[0], FX.ring[1], FX.ring[2], FX.ring[3]);
    h.v4("uTint", FX.tint[0], FX.tint[1], FX.tint[2], FX.tint[3]);
    h.v4("uFx2", FX.eyeVis, L.n.core, FX.dim, FX.ringA); h.f("uMask", this.debugMask ? 1 : 0);
    const mesh = visor?.mesh ?? this.headMesh;
    this.pointGrid(h, mesh);
    gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);
    };
    if (duo) {
      // The eye moves and the avatar stays put, so its lights and hair see a camera that never orbits.
      duo.draw({ buffer: useFbo ? this.fbo!.fb : null, w: useFbo ? rw : W, h: useFbo ? rh : H, clear: this.bgOn ? null : L.c.bg, room: sila,
        visi: this.styleId === "visi" ? (w, h, frame) => (this.guestVisi ?? this.visi)?.(w, h, this.voiceLevel, this.fx, p, frame) : undefined,
        avatar: v => avatar(v.vp, v.eye, v.right, v.up, { yaw: 0, pitch: 0 }) });
    } else avatar(vp, eyePos, [view[0], view[4], view[8]], [view[1], view[5], view[9]], cam);
    if (useFbo) {
      // resolve the multisampled frame onto the canvas (through a same-size texture when the render scale is below 1)
      const fb = this.fbo!;
      if (rw === W && rh === H) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
        gl.blitFramebuffer(0, 0, rw, rh, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      } else {
        this.ensureResolve(rw, rh);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.rsv!.fb);
        gl.blitFramebuffer(0, 0, rw, rh, 0, 0, rw, rh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.rsv!.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
        gl.blitFramebuffer(0, 0, rw, rh, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    if (this.capReq) { const cb = this.capReq; this.capReq = null; const px = new Uint8Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); cb(px, W, H); }
    this.onFrame?.();
    this.onInviteFrame?.();
    this.onDrawn?.();
    this.onClipFrame?.();
  }
}

// Keep the original export working for existing embeds.
export { BroskiScene as AvatarScene };
