// 1.25.0 Person (Wayne, pt53u): the avatar's parameter record. Mii-style: a short list of small integers, easy to save (3 slots in
// localStorage) and to share (base64url in the URL hash). Order and ranges are fixed: append new keys at the end, never reorder.
export const currentPersonKey = "broski-person";
export const P_DEFS = [
  ["skin", 11, 4], ["under", 100, 55], ["blush", 100, 35], ["freckles", 100, 0],
  ["head", 100, 50], ["width", 100, 50], ["length", 100, 50], ["jaw", 100, 45], ["chin", 100, 50], ["cheeks", 100, 55], ["ears", 100, 50], ["stylize", 100, 60],
  ["eyeColor", 10, 0], ["eyeSize", 100, 50], ["eyeSpacing", 100, 50], ["iris", 100, 50], ["eyeShape", 2, 0],
  ["brow", 5, 1], ["browColor", 32, 0], ["browThick", 100, 50], ["browHeight", 100, 50],
  ["noseSize", 100, 45], ["noseWidth", 100, 50], ["mouthWidth", 100, 50], ["lips", 100, 50], ["lipColor", 23, 0],
  ["hair", 40, 2], ["hairColor", 32, 2], ["highlight", 10, 0],
  ["glasses", 6, 0], ["frame", 7, 0], ["tint", 5, 0],
  ["hat", 4, 0], ["hatColor", 7, 0],
  ["age", 100, 35],
  ["shoulders", 100, 50], ["shirt", 10, 7],
  ["hatTurn", 1, 0],   // 1.25.1: Baseball cap worn Forward (0) or Backward (1). Appended last, so older share links still decode.
  ["stubble", 100, 0], ["liner", 100, 0], ["complexion", 100, 38],
  ["beard", 8, 0], ["beardLength", 100, 50], ["ridge", 100, 50], ["bridge", 100, 50], ["jawAngle", 100, 50],
  ["lipGloss", 100, 40], ["enamel", 100, 50], ["speech", 2, 1],
  ["smile", 2, 1], // Older looks keep a Natural smile.
  // Append only. At 50 the existing lip mesh stays untouched.
  ["upperLip", 100, 50], ["lowerLip", 100, 50], ["cupidBow", 100, 50],
  ["lipDepth", 100, 50], ["mouthCorners", 100, 50],
  ["lipCoverage", 100, 70], // Older looks keep the original medium coverage.
  ["lashLength", 100, 50], ["lashVolume", 100, 50], ["lashCurl", 100, 50], ["mascara", 100, 0],
  ["pupil", 100, 50], ["eyeWhite", 100, 50], ["eyeShine", 100, 50],
  ["bridgeWidth", 100, 50], ["noseProfile", 100, 50], ["tipSize", 100, 50], ["tipAngle", 100, 50], ["tipDepth", 100, 50], ["nostrils", 100, 50], ["noseWings", 100, 50],
  ["tongueLength", 100, 50], ["tongueWidth", 100, 50], ["tongueTip", 100, 50], ["tongueColor", 100, 50], ["mouthShine", 100, 50],
  ["smileWidth", 100, 50], ["smileCurve", 100, 50], ["teethSize", 100, 50], ["teethShape", 100, 50], ["teethEven", 100, 50],
  ["lipLines", 100, 50], ["lipEdge", 100, 50], ["lipTone", 100, 50],
  ["teeth", 3, 0], ["teethLength", 100, 50], ["teethGap", 100, 0], ["gums", 100, 35], ["lowerTeeth", 100, 50],
  ["lipTwoTone", 100, 40], ["lipWarmth", 100, 50], ["lipPads", 100, 50], ["lipBorder", 100, 35], ["lipSides", 100, 50],
  ["philtrum", 100, 45], ["lipsApart", 100, 0], ["lipLiner", 100, 0], ["lipFinish", 4, 0],
  ["lipNatural", 30, 0], ["beardCurl", 100, 45], ["beardFullness", 100, 60],
  ["hairVolume", 100, 50], ["curlSize", 100, 50], ["lineUp", 100, 70], ["fade", 100, 50], ["hairPart", 3, 0], ["edges", 100, 0],
  ["hairShine", 100, 50], ["hairRoots", 100, 0], ["beardColor", 32, 0], ["hairRed", 255, 96], ["hairGreen", 255, 32], ["hairBlue", 255, 48],
  ["earrings", 4, 0],
  ["eyeRed", 255, 63], ["eyeGreen", 255, 125], ["eyeBlue", 255, 122],
  ["shirtStyle", 3, 0], ["zip", 100, 55],
  ["shirtRed", 255, 38], ["shirtGreen", 255, 50], ["shirtBlue", 255, 79],
  ["ageLines", 100, 50], ["greyHair", 100, 50],
] as const;
export type PKey = (typeof P_DEFS)[number][0];
export type PersonParams = Record<PKey, number>;
export const P_KEYS = P_DEFS.map((d) => d[0]) as PKey[];
const MAX = Object.fromEntries(P_DEFS.map((d) => [d[0], d[1]])) as Record<PKey, number>;
export const MIN_AGE = 21;
export const pMin = (k: PKey): number => k === "age" ? MIN_AGE : 0;
export const pMax = (k: PKey): number => MAX[k];
export function defaultPerson(): PersonParams { return Object.fromEntries(P_DEFS.map((d) => [d[0], d[2]])) as PersonParams; }
export function clampPerson(p: Partial<Record<string, unknown>>): PersonParams {
  const o = defaultPerson();
  for (const k of P_KEYS) { const v = Number(p[k]); if (Number.isFinite(v)) o[k] = Math.max(pMin(k), Math.min(MAX[k], Math.round(v))); }
  return o;
}
/** Version byte, then one byte per key. base64url without padding: about 50 characters. */
export function encodePerson(p: PersonParams): string {
  const safe = clampPerson(p);
  const b = [1, ...P_KEYS.map((k) => safe[k])];
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodePerson(s: string): PersonParams | null {
  // Room to add settings. A tighter cap once dropped People from calls and embeds as the code grew.
  if (s.length > 1024) return null;
  try {
    const raw = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    if (raw.length < 2 || raw.charCodeAt(0) !== 1) return null;
    const o: Record<string, number> = {};
    P_KEYS.forEach((k, i) => { if (i + 1 < raw.length) o[k] = raw.charCodeAt(i + 1); });
    return clampPerson(o);
  } catch { return null; }
}
export function randomPerson(rnd: () => number = Math.random): PersonParams {
  const o = defaultPerson();
  const r = (k: PKey, lo = 0, hi = MAX[k]): void => { o[k] = Math.round(lo + rnd() * (hi - lo)); };
  r("skin"); r("under", 20, 80); r("blush", 10, 70); o.freckles = rnd() < 0.35 ? Math.round(30 + rnd() * 60) : 0;
  for (const k of ["head", "width", "length", "jaw", "chin", "cheeks", "ears", "eyeSize", "eyeSpacing", "iris", "browThick", "browHeight", "noseSize", "noseWidth", "mouthWidth", "lips", "shoulders"] as PKey[]) r(k, 20, 80);
  r("stylize", 35, 90); r("eyeColor", 0, EYES.length - 1); r("eyeShape"); r("brow"); o.browColor = 0; o.lipColor = rnd() < 0.45 ? 0 : 1 + Math.floor(rnd() * MAX.lipColor);
  // Coily cuts, braids and locs come up most on deeper skin, and on anyone sometimes.
  const pick = (list: number[]) => list[Math.floor(rnd() * list.length)];
  o.hair = rnd() < 0.15 + 0.065 * o.skin ? pick(TEXTURED) : pick(OTHER_CUTS);
  // Mostly natural colors, which run darker with skin. Bright dye is the exception.
  const dyed = rnd() < 0.12;
  o.hairColor = dyed ? 19 + Math.floor(rnd() * 13) : pick(o.skin >= 7 ? [0, 0, 1, 10, 10, 11, 12, 13] : o.skin >= 4 ? [0, 1, 2, 10, 11, 12, 13, 14, 16] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 13, 14, 15, 17, 18]);
  // Dye rarely reaches the roots or the beard.
  if (dyed) { o.hairRoots = rnd() < 0.6 ? Math.round(40 + rnd() * 50) : 0; o.beardColor = 1 + pick([0, 1, 10, 11, 12]); }
  o.highlight = !dyed && rnd() < 0.3 ? 1 + Math.floor(rnd() * 10) : 0;
  for (const k of ["hairVolume", "curlSize", "fade", "hairShine"] as PKey[]) r(k, 20, 80);
  r("lineUp", 15, 100); o.hairPart = rnd() < 0.2 ? 1 + Math.floor(rnd() * 3) : 0; o.edges = rnd() < 0.3 ? Math.round(35 + rnd() * 55) : 0;
  r("lashLength", 25, 75); r("lashVolume", 25, 80); r("lashCurl", 25, 80); o.mascara = rnd() < 0.4 ? Math.round(30 + rnd() * 60) : 0;
  r("pupil", 25, 75);
  for (const k of ["bridgeWidth", "noseProfile", "tipSize", "tipAngle", "tipDepth", "nostrils", "noseWings"] as PKey[]) r(k, 12, 88);
  for (const k of ["tongueLength", "tongueWidth", "tongueTip", "tongueColor", "mouthShine"] as PKey[]) r(k, 25, 75);
  for (const k of ["smileWidth", "smileCurve", "teethSize", "teethShape", "teethEven", "lipLines", "lipEdge", "lipTone", "teethLength", "gums", "lowerTeeth"] as PKey[]) r(k, 20, 80);
  for (const k of ["upperLip", "lowerLip"] as PKey[]) r(k, 40, 88);
  for (const k of ["cupidBow", "lipDepth", "lipWarmth", "lipPads", "lipBorder", "lipSides", "philtrum"] as PKey[]) r(k, 20, 82);
  // Two-tone lips are most common on deeper skin.
  r("lipTwoTone", 10 + 3 * o.skin, 48 + 4 * o.skin);
  // Brown and Black skin usually has browner lips than a pink tint of the skin.
  if (o.skin >= 6 && rnd() < 0.75) r("lipNatural", o.skin >= 9 ? 1 : 4, o.skin >= 9 ? 8 : 11);
  o.lipsApart = rnd() < 0.3 ? Math.round(25 + rnd() * 45) : 0;
  if (o.lipColor) { r("lipFinish"); o.lipLiner = rnd() < 0.25 ? Math.round(25 + rnd() * 45) : 0; }
  if (rnd() < 0.24) { r("beard", 1); r("beardLength", 20, 85); r("beardCurl", 10 + 4 * o.skin, 50 + 4 * o.skin); r("beardFullness", 35, 95); }
  r("ridge", 24, 76); r("bridge", 20, 80); r("jawAngle", 18, 82);
  o.glasses = rnd() < 0.4 ? 1 + Math.floor(rnd() * MAX.glasses) : 0; r("frame"); o.tint = o.glasses === 4 ? 1 + Math.floor(rnd() * 5) : 0;
  o.hat = rnd() < 0.3 ? 1 + Math.floor(rnd() * 4) : 0; r("hatColor");
  r("age", MIN_AGE, 95); r("shirt", 0, SHIRT.length - 1);
  // Keep the base color so the same cut can grow younger again.
  if (o.age > 75) r("greyHair", 24, 84);
  o.earrings = rnd() < 0.3 ? 1 + Math.floor(rnd() * 4) : 0;
  // Last, so the rest of a seeded look stays the same.
  if (o.skin < 6 && rnd() < 0.4) o.lipNatural = pick(LIP_TONES[lipToneFor(o.skin)].shades);
  r("shirtStyle");
  r("ageLines", 23, 80);
  if (o.age <= 75) r("greyHair", 20, 80);
  return o;
}

// ---------- palettes (all original, named generically) ----------
export const SKIN = ["#f7dccb", "#f2c9ac", "#e9b793", "#dfa57f", "#d39566", "#c18153", "#b47a52", "#a46a43", "#8c5535", "#744329", "#5b331f", "#422517"];
export const SKIN_NAMES = ["Porcelain", "Fair", "Light", "Beige", "Golden", "Tan", "Olive", "Caramel", "Bronze", "Brown", "Deep", "Ebony"];
export const EYES = ["#6b3e1f", "#3b2314", "#8a6a2e", "#b27a1f", "#4f7d3a", "#2f7f7a", "#3f74c4", "#7fb0e6", "#7f8a94", "#7a5aa8"];
export const EYE_NAMES = ["Brown", "Dark brown", "Hazel", "Amber", "Green", "Teal", "Blue", "Light blue", "Grey", "Violet"];
/** One past the palette, like CUSTOM_HAIR. */
export const CUSTOM_EYE = EYES.length;
const mixed = (...rgb: number[]) => "#" + rgb.map(v => v.toString(16).padStart(2, "0")).join("");
export function eyeHex(p: Pick<PersonParams, "eyeColor" | "eyeRed" | "eyeGreen" | "eyeBlue">): string {
  return p.eyeColor === CUSTOM_EYE ? mixed(p.eyeRed, p.eyeGreen, p.eyeBlue) : EYES[p.eyeColor] ?? EYES[0];
}
// Append only: saved looks store the position.
export const HAIR = ["#1d1714", "#3b2619", "#5e3a22", "#8a5a34", "#8e3b1f", "#c0562a", "#d4935a", "#e0b86a", "#efe2c4", "#b8b4ae",
  "#0c0b0d", "#2a211d", "#392316", "#4a2a1b", "#6b3a22", "#a06a3a", "#7a4a24", "#b9813f", "#d3b593", "#9c3a18", "#6e2a40", "#3f1420",
  "#8e1626", "#47203f", "#d9819a", "#d93b82", "#a58fd0", "#5b3590", "#2a4fa8", "#1c7f80", "#3f7a3a", "#f6f2ea"];
export const HAIR_NAMES = ["Black", "Dark brown", "Brown", "Light brown", "Auburn", "Ginger", "Strawberry", "Blonde", "Platinum", "Silver",
  "Jet black", "Soft black", "Espresso", "Chocolate", "Chestnut", "Caramel", "Bronze", "Honey", "Beige blonde", "Copper red", "Burgundy", "Wine",
  "Cherry", "Plum", "Rose pink", "Hot pink", "Lilac", "Purple", "Blue", "Teal", "Green", "White"];
/** One past the palette: the red, green and blue saved with the look. */
export const CUSTOM_HAIR = HAIR.length;
export function hairHex(p: Pick<PersonParams, "hairColor" | "hairRed" | "hairGreen" | "hairBlue">, index = p.hairColor): string {
  if (index !== CUSTOM_HAIR) return HAIR[index] ?? HAIR[2];
  return mixed(p.hairRed, p.hairGreen, p.hairBlue);
}
export const HIGHLIGHT = ["", "#f0c878", "#d0703a", "#f2ead8", "#ff7aa8", "#b48cff", "#5c9cff", "#3cc8b4", "#e0403a", "#d8d8dc", "#c08850"];
export const HIGHLIGHT_NAMES = ["None", "Honey", "Copper", "Platinum", "Pink", "Lilac", "Blue", "Teal", "Red", "Silver", "Caramel"];
/** On close cuts this one grows in like natural gray. The others are dye. */
export const SILVER_HIGHLIGHT = HIGHLIGHT_NAMES.indexOf("Silver");
export const LIPS = ["", "#c4566a", "#8e2f4a", "#e46a5a", "#b98270", "#c0282f", "#6e2c44", "#e89a84", "#aa6256", "#c11431", "#985755", "#d9708b",
  "#c4151f", "#b01642", "#ec8078", "#c97468", "#8a1238", "#ab0f1c", "#e2543f", "#b3233c", "#4a0a0e", "#d8685a", "#96493a", "#b57a6c"];
export const LIP_NAMES = ["Natural", "Rose", "Berry", "Coral", "Nude", "Red", "Plum", "Peach", "Cinnamon", "Ruby", "Rosewood", "Petal",
  "Scarlet", "Raspberry", "Blush", "Dusty rose", "Wine", "Crimson", "Papaya", "Garnet", "Oxblood", "Guava", "Terracotta", "Mauve nude"];
/** Bare lips as [upper, lower]. The upper lip carries more pigment and the pink sits inside the lower one. */
export const BARE_LIPS: [string, string][] = [["", ""],
  ["#3d2721", "#5f3c34"], ["#4a2f29", "#7b4c43"], ["#4a2e35", "#80505a"], ["#5b382a", "#9c6250"], ["#5c4037", "#b07a6c"], ["#644a42", "#cb9088"],
  ["#644543", "#a87271"], ["#6d4a3d", "#ad6d5e"], ["#7d5340", "#ad7860"], ["#94644e", "#c58d78"], ["#a5786a", "#d3a096"],
  ["#cd9a94", "#d49c97"], ["#b97f7a", "#c5847f"], ["#ab7a77", "#b98581"], ["#c3957f", "#cd9a85"], ["#b58d79", "#c09380"], ["#97706a", "#a97971"], ["#a07a7e", "#ad858a"], ["#b0706a", "#c27f78"],
  ["#a0685a", "#bf8676"], ["#96594f", "#b4766b"], ["#a57a62", "#b88a70"], ["#86605f", "#9c7170"], ["#8a5240", "#ab7259"],
  ["#33201d", "#54332e"], ["#38262a", "#5b3d43"], ["#523026", "#865040"], ["#533433", "#9c5f5f"], ["#43302f", "#6a4a4b"], ["#4a302b", "#b87a76"]];
export const BARE_LIP_NAMES = ["Match skin", "Espresso", "Mahogany", "Fig", "Chestnut", "Cocoa", "Cocoa and pink", "Mauve brown", "Clay", "Caramel", "Toffee", "Almond",
  "Ballet pink", "Soft rose", "Dusty pink", "Peach beige", "Warm beige", "Rosy brown", "Cool mauve", "Flushed",
  "Honey rose", "Warm rose", "Golden beige", "Dusk mauve", "Sienna",
  "Cacao", "Black fig", "Umber", "Rose umber", "Raisin", "Deep and pink"];
const lips = (...names: string[]) => names.map(name => BARE_LIP_NAMES.indexOf(name));
/** The natural shades by the skin they suit, lightest first. A few suit two. Any shade still works on any skin. */
export const LIP_TONES = [
  { label: "Light skin", shades: lips("Ballet pink", "Soft rose", "Peach beige", "Warm beige", "Almond", "Dusty pink", "Cool mauve", "Flushed", "Rosy brown") },
  { label: "Medium skin", shades: lips("Golden beige", "Almond", "Honey rose", "Toffee", "Warm rose", "Caramel", "Dusk mauve", "Sienna", "Clay", "Mauve brown", "Cocoa") },
  { label: "Deep skin", shades: lips("Clay", "Mauve brown", "Cocoa and pink", "Cocoa", "Chestnut", "Deep and pink", "Rose umber", "Umber", "Mahogany", "Fig", "Raisin", "Espresso", "Black fig", "Cacao") },
];
export const lipToneFor = (skin: number): number => skin < 4 ? 0 : skin < 7 ? 1 : 2;
export const LIP_FINISHES = ["Satin", "Matte", "Metallic", "Vinyl", "Ombré"];
/** Starting points for the lip sliders. They leave the lipstick, the mouth width and the resting gap alone. */
export const LIP_LOOKS: Record<string, Partial<PersonParams>> = {
  Natural: { lips: 50, upperLip: 58, lowerLip: 52, cupidBow: 50, lipDepth: 50, lipSides: 50, lipPads: 50, lipLines: 48, lipEdge: 50, lipBorder: 38, lipTone: 50, lipTwoTone: 40, lipWarmth: 50, lipGloss: 38 },
  "Full two-tone": { lips: 72, upperLip: 88, lowerLip: 68, cupidBow: 54, lipDepth: 60, lipSides: 72, lipPads: 66, lipLines: 60, lipEdge: 56, lipBorder: 44, lipTone: 58, lipTwoTone: 88, lipWarmth: 50, lipGloss: 50 },
  Soft: { lips: 48, upperLip: 60, lowerLip: 56, cupidBow: 42, lipDepth: 50, lipSides: 56, lipPads: 44, lipLines: 24, lipEdge: 26, lipBorder: 22, lipTone: 42, lipTwoTone: 22, lipWarmth: 46, lipGloss: 26 },
  Dewy: { lips: 58, upperLip: 70, lowerLip: 62, cupidBow: 54, lipDepth: 56, lipSides: 60, lipPads: 74, lipLines: 38, lipEdge: 52, lipBorder: 48, lipTone: 44, lipTwoTone: 46, lipWarmth: 54, lipGloss: 86 },
  Pillowy: { lips: 66, upperLip: 84, lowerLip: 76, cupidBow: 48, lipDepth: 66, lipSides: 58, lipPads: 96, lipLines: 44, lipEdge: 48, lipBorder: 44, lipTone: 46, lipTwoTone: 36, lipWarmth: 50, lipGloss: 52 },
  Heart: { lips: 54, upperLip: 78, lowerLip: 64, cupidBow: 94, lipDepth: 56, lipSides: 26, lipPads: 72, lipLines: 40, lipEdge: 68, lipBorder: 58, lipTone: 48, lipTwoTone: 40, lipWarmth: 46, lipGloss: 48 },
  Fine: { lips: 26, upperLip: 42, lowerLip: 42, cupidBow: 46, lipDepth: 42, lipSides: 44, lipPads: 34, lipLines: 56, lipEdge: 46, lipBorder: 34, lipTone: 48, lipTwoTone: 28, lipWarmth: 50, lipGloss: 26 },
  Weathered: { lips: 42, upperLip: 50, lowerLip: 50, cupidBow: 40, lipDepth: 46, lipSides: 48, lipPads: 38, lipLines: 96, lipEdge: 34, lipBorder: 24, lipTone: 58, lipTwoTone: 50, lipWarmth: 54, lipGloss: 14 },
};
export const FRAMES = ["#1b1b1d", "#6b3a1c", "#c9a23a", "#b9bcc2", "#c4372f", "#d8d0c6", "#22325a", "#f2f0ea"];
export const FRAME_NAMES = ["Black", "Tortoise", "Gold", "Silver", "Red", "Clear", "Navy", "White"];
export const TINTS = ["#ffffff", "#4a4d52", "#6b4a2a", "#3f5a3c", "#3a5f8f", "#c87a8a"];
export const TINT_NAMES = ["Clear", "Grey", "Brown", "Green", "Blue", "Rose"];
export const HATC = ["#23314f", "#b83a32", "#d49a2a", "#2f5a3c", "#1c1c1e", "#eee4cf", "#6a3e22", "#6aa6d6"];
export const HATC_NAMES = ["Navy", "Red", "Mustard", "Forest", "Black", "Cream", "Leather", "Sky"];
export const SHIRT = ["#f1efe9", "#9a9ca1", "#2a2a2d", "#26324f", "#c43d34", "#d6a032", "#3a6b4a", "#79aee0", "#a896d8", "#f08b6e"];
export const SHIRT_NAMES = ["White", "Grey", "Black", "Navy", "Red", "Mustard", "Forest", "Sky", "Lavender", "Coral"];
export const CUSTOM_SHIRT = SHIRT.length;
export const SHIRT_STYLES = ["Crew neck", "V-neck", "Open collar", "Zip-up"];
export const ZIP_UP = SHIRT_STYLES.indexOf("Zip-up");
export function shirtHex(p: Pick<PersonParams, "shirt" | "shirtRed" | "shirtGreen" | "shirtBlue">): string {
  return p.shirt === CUSTOM_SHIRT ? mixed(p.shirtRed, p.shirtGreen, p.shirtBlue) : SHIRT[p.shirt] ?? SHIRT[7];
}
export const HAIR_STYLES = ["Bald", "Buzz", "Short", "Bob", "Long", "Ponytail", "Bun", "Curly", "Waves", "Low fade", "Coil fade", "Shag", "Side part", "Cascade", "Pixie", "Tucked", "Low pony", "Low bun", "Long fringe", "Blunt fringe", "Sleek fringe",
  "Short afro", "Afro", "Round afro", "Picked-out afro", "Side-part afro", "Cornrows and afro", "Afro puff", "High-top fade", "Tapered curls", "Cropped coils", "360 waves",
  "Twist-out", "Blowout", "Silk press", "Cornrows", "Box braids", "Locs", "Quiff", "Layered curls", "Curtains"];
/** The renderer's name for each style, in the same order. */
export const HAIR_KEYS = ["bald", "buzz", "short", "bob", "long", "ponytail", "bun", "curly", "waves", "fade", "coils", "shag", "swept", "cascade", "pixie", "tucked", "lowpony", "lowbun", "fringe", "blunt", "sleek",
  "shortfro", "afro", "roundfro", "pickfro", "sidefro", "cornfro", "puff", "hightop", "tapered", "crop", "waves360", "twistout", "blowout", "silk", "cornrows", "boxbraids", "locs", "quiff", "layered", "curtains"];
const group = (...keys: string[]) => keys.map(key => HAIR_KEYS.indexOf(key));
const curls = { label: "Afros and curls", styles: group("shortfro", "afro", "roundfro", "pickfro", "sidefro", "cornfro", "puff", "curly", "coils", "tapered", "twistout", "blowout", "layered") };
const closeCuts = { label: "Close cuts", styles: group("bald", "buzz", "fade", "waves360", "crop", "hightop") };
const braids = { label: "Braids and locs", styles: group("cornrows", "boxbraids", "locs") };
const straight = { label: "Straight and wavy", styles: group("silk", "short", "swept", "pixie", "quiff", "bob", "long", "waves", "shag", "cascade", "tucked", "fringe", "blunt", "sleek", "curtains") };
const tied = { label: "Tied back", styles: group("ponytail", "lowpony", "bun", "lowbun") };
export const HAIR_GROUPS = [closeCuts, straight, tied, braids, curls];
// Shuffle has its own order so moving a group never changes a seeded look.
const TEXTURED = [...curls.styles, ...closeCuts.styles, ...braids.styles];
const OTHER_CUTS = [...straight.styles, ...tied.styles];
/** Cuts with faded sides, and cuts a barber finishes with a line-up. */
export const FADED = ["fade", "coils", "tapered", "hightop", "waves360"];
export const LINED = [...FADED, "buzz", "crop", "shortfro"];
const COILY = ["shortfro", "afro", "roundfro", "pickfro", "sidefro", "cornfro", "puff", "hightop", "tapered", "crop", "curly", "coils", "twistout", "blowout", "layered"];
/** Which cuts each control changes. */
export const HAIR_USES: Partial<Record<PKey, (cut: string) => boolean>> = {
  hairVolume: cut => COILY.includes(cut) || ["quiff", "curtains", "buzz", "fade", "waves360", "boxbraids", "locs"].includes(cut),
  curlSize: cut => COILY.includes(cut),
  lineUp: cut => LINED.includes(cut),
  fade: cut => FADED.includes(cut),
  hairPart: cut => ["buzz", "fade", "waves360", "boxbraids", "locs"].includes(cut) || (COILY.includes(cut) && !["cornfro", "puff"].includes(cut)),
  // Baby hairs need a hairline that shows.
  edges: cut => ["afro", "roundfro", "pickfro", "sidefro", "cornfro", "puff", "curly", "twistout", "blowout", "layered", "silk", "cornrows", "boxbraids", "locs", "ponytail", "lowpony", "bun", "lowbun"].includes(cut),
  hairShine: cut => cut !== "bald",
  hairRoots: cut => cut !== "bald" && !["buzz", "fade", "waves360"].includes(cut),
};
export const PARTS = ["None", "Left", "Right", "Middle"];
export const FACIAL_HAIR = ["None", "Mustache", "Trimmed", "Full beard", "Goatee", "Chin patch", "Boxed beard", "Chin strap", "Light scruff"];
export const BROW_STYLES = ["Straight", "Arched", "Soft", "Bold", "Angled", "Thin"];
export const EYE_SHAPES = ["Round", "Almond", "Soft"];
export const GLASSES = ["None", "Round", "Rectangle", "Aviator", "Sunglasses", "Cat-eye", "Oval"];
export const EARRINGS = ["None", "Pearl studs", "Gold hoops", "Drops", "Jeweled"];
export const HATS = ["None", "Baseball cap", "Beanie", "Flight cap", "Sun hat"];

// Only age and grooming change. A shirt, glasses or a new eye color survive the comparison.
export const PORTRAIT_AGES = [26, 42, 62] as const;
export const JOHN_AGES = {
  26: { age: 26, hair: 40, hairVolume: 12, hairColor: 2, highlight: 10, beard: 0, stubble: 0, beardLength: 18, beardFullness: 40 },
  42: { age: 42, hair: 40, hairVolume: 53, hairColor: 2, highlight: 1, beard: 8, stubble: 26, beardLength: 23, beardFullness: 47 },
  62: { age: 62, hair: 40, hairVolume: 86, hairColor: 2, highlight: SILVER_HIGHLIGHT, beard: 2, stubble: 38, beardLength: 34, beardFullness: 78 },
} satisfies Record<typeof PORTRAIT_AGES[number], Partial<PersonParams>>;

// Keep preset values independent of saved slots, and create a fresh editable copy on selection.
export const portraits: Record<string, Partial<PersonParams>> = {
  Sienna: {
    age: 30, skin: 5, under: 68, blush: 32, complexion: 70, stylize: 25,
    width: 46, length: 58, jaw: 32, jawAngle: 38, chin: 40, cheeks: 68, ridge: 38,
    hair: 39, hairColor: CUSTOM_HAIR, hairRed: 116, hairGreen: 48, hairBlue: 23, highlight: 2, hairRoots: 72, hairVolume: 52, curlSize: 54, hairShine: 44,
    brow: 1, browColor: 12, browThick: 74, browHeight: 67, eyeColor: 1, eyeShape: 1, eyeSize: 58, iris: 52,
    liner: 48, mascara: 56, lashLength: 58, lashCurl: 64, glasses: 6, frame: 0, tint: 0,
    noseWidth: 66, noseSize: 48, bridgeWidth: 52, bridge: 42, noseProfile: 42, tipSize: 58, tipAngle: 56, tipDepth: 48, nostrils: 62, noseWings: 68,
    lipsApart: 0, lips: 71, upperLip: 68, lowerLip: 76, cupidBow: 64, lipDepth: 56, lipSides: 58, lipPads: 72, philtrum: 50,
    lipNatural: 21, lipTwoTone: 78, lipWarmth: 51, lipGloss: 42, lipLines: 56, lipEdge: 52, lipBorder: 36, mouthWidth: 64, mouthCorners: 46,
    smileWidth: 54, smileCurve: 50, teethShape: 54, teethEven: 62, shoulders: 42, shirt: 2,
  },
  Romy: {
    upperLip: 62, lowerLip: 56, cupidBow: 66, lipDepth: 54, lipSides: 46, lipPads: 60, lipTwoTone: 18, lipWarmth: 50, lipBorder: 42, philtrum: 54,
    smileWidth: 50, smileCurve: 54, teethSize: 50, teethShape: 46, teethEven: 74, lipLines: 38, lipEdge: 72, lipTone: 46, teethLength: 50, gums: 34, lowerTeeth: 44, enamel: 62,
    noseWidth: 40, noseSize: 40, bridgeWidth: 40, bridge: 54, noseProfile: 46, tipSize: 50, tipAngle: 58, tipDepth: 48, nostrils: 44, noseWings: 44,
    age: 31, skin: 1, under: 46, blush: 44, complexion: 58, stylize: 34,
    hair: 38, hairColor: 32, hairRed: 238, hairGreen: 206, hairBlue: 148, highlight: 3, hairRoots: 38, hairVolume: 56, hairShine: 52, brow: 1, browColor: 13, browThick: 56, browHeight: 58,
    width: 44, length: 52, jaw: 40, jawAngle: 46, chin: 44, cheeks: 66, ridge: 30,
    eyeColor: 8, eyeSize: 66, eyeShape: 1, iris: 50, liner: 88, mascara: 85, lashLength: 64, lashVolume: 62, lashCurl: 62,
    lips: 50, lipColor: 5, lipFinish: 1, lipCoverage: 88, lipLiner: 24, lipGloss: 22, mouthCorners: 62, mouthWidth: 46, shoulders: 38, shirt: 2, earrings: 4,
  },
  Imani: {
    lipNatural: 6, upperLip: 84, lowerLip: 68, cupidBow: 62, lipDepth: 58, lipSides: 66, lipPads: 70, lipTwoTone: 74, lipWarmth: 52, lipBorder: 46, philtrum: 52, lipsApart: 28,
    smileWidth: 60, smileCurve: 56, teethSize: 52, teethShape: 50, teethEven: 70, lipLines: 50, lipEdge: 58, lipTone: 58, teethLength: 50, gums: 40, lowerTeeth: 48, enamel: 58,
    noseWidth: 72, noseSize: 38, bridgeWidth: 48, bridge: 30, noseProfile: 54, tipSize: 72, tipAngle: 66, tipDepth: 46, nostrils: 70, noseWings: 60,
    age: 28, skin: 10, under: 60, blush: 34, complexion: 80, stylize: 30,
    hair: 22, hairColor: 10, hairVolume: 62, curlSize: 46, brow: 4, browHeight: 58, browThick: 48,
    width: 50, length: 56, jaw: 34, jawAngle: 44, chin: 48, cheeks: 72, ridge: 30,
    eyeColor: 1, eyeSize: 60, eyeShape: 1, iris: 48, liner: 70, mascara: 55,
    lips: 70, lipColor: 5, lipCoverage: 40, lipGloss: 60, mouthWidth: 60, shirt: 4,
  },
  Zuri: {
    lipNatural: 5,
    upperLip: 88, lowerLip: 64, cupidBow: 54, lipDepth: 60, lipSides: 72, lipPads: 66, lipTwoTone: 82, lipWarmth: 48, lipBorder: 44, philtrum: 48, lipsApart: 30,
    smileWidth: 64, smileCurve: 44, teethSize: 55, teethShape: 56, teethEven: 58, lipLines: 54, lipEdge: 62, lipTone: 62, teethLength: 53, gums: 48, lowerTeeth: 56, teethGap: 34,
    noseWidth: 74, noseSize: 40, bridgeWidth: 66, bridge: 34, noseProfile: 36, tipSize: 66, tipAngle: 56, tipDepth: 34, nostrils: 74, noseWings: 60,
    age: 31, skin: 10, under: 55, blush: 31, complexion: 86, stylize: 27,
    hair: 17, hairColor: 0, edges: 62, brow: 1, browHeight: 51, browThick: 29,
    width: 56, length: 50, jaw: 42, jawAngle: 39, chin: 46, cheeks: 54, ridge: 32,
    eyeColor: 1, eyeSize: 54, eyeShape: 1, eyeSpacing: 50, iris: 48, liner: 71, mascara: 45,
    lips: 79, lipGloss: 52, mouthWidth: 67, enamel: 48, shirt: 2, smile: 2,
  },
  Vera: {
    upperLip: 56, lowerLip: 50, cupidBow: 60, lipDepth: 48, lipSides: 40, lipPads: 46, lipTwoTone: 28, lipWarmth: 44, lipBorder: 42, philtrum: 56,
    smileWidth: 46, smileCurve: 42, teethSize: 43, teethShape: 58, teethEven: 66, lipLines: 66, lipEdge: 58, lipTone: 46, teethLength: 40, gums: 22, lowerTeeth: 60, teeth: 2, enamel: 44,
    noseWidth: 24, noseSize: 52, bridgeWidth: 30, bridge: 66, noseProfile: 56, tipSize: 26, tipAngle: 54, tipDepth: 60, nostrils: 32, noseWings: 62,
    age: 37, skin: 2, under: 42, blush: 45, complexion: 73, freckles: 6, stylize: 27,
    hair: 15, hairColor: 7, highlight: 3, browColor: 3, brow: 4, browHeight: 56, browThick: 40,
    width: 43, length: 59, jaw: 28, jawAngle: 32, chin: 51, cheeks: 62, ridge: 44,
    eyeColor: 4, eyeShape: 1, eyeSize: 48, iris: 38, liner: 62, mascara: 40,
    lips: 43, mouthWidth: 57, lipColor: 10, lipCoverage: 55, lipGloss: 68, shirt: 4,
  },
  Nia: {
    lipNatural: 3, upperLip: 68, lowerLip: 62, cupidBow: 52, lipDepth: 54, lipSides: 58, lipPads: 60, lipTwoTone: 58, lipWarmth: 60, lipBorder: 48, philtrum: 56,
    smileWidth: 70, smileCurve: 48, teethSize: 56, teethShape: 44, teethEven: 52, lipLines: 46, lipEdge: 54, lipTone: 52, teethLength: 56, gums: 46, lowerTeeth: 58, teethGap: 28, enamel: 54,
    noseWidth: 58, noseSize: 48, bridgeWidth: 50, bridge: 52, noseProfile: 60, tipSize: 50, tipAngle: 46, tipDepth: 48, nostrils: 58, noseWings: 58,
    age: 35, skin: 8, under: 66, blush: 38, complexion: 85, stylize: 28,
    hair: 36, hairColor: 11, highlight: 10, edges: 55, brow: 1, browHeight: 60, browThick: 52,
    width: 55, length: 50, jaw: 40, jawAngle: 36, chin: 44, cheeks: 66, ridge: 34,
    eyeColor: 0, eyeSize: 56, eyeShape: 2, iris: 46, liner: 74, mascara: 50,
    lips: 62, lipColor: 1, lipCoverage: 52, lipGloss: 66, mouthWidth: 68, shirt: 2,
  },
  Amara: {
    lipNatural: 7, upperLip: 78, lowerLip: 72, cupidBow: 68, lipDepth: 60, lipSides: 60, lipPads: 76, lipTwoTone: 64, lipWarmth: 48, lipBorder: 52, philtrum: 44,
    smileWidth: 50, smileCurve: 62, teethSize: 50, teethShape: 54, teethEven: 62, lipLines: 44, lipEdge: 60, lipTone: 54, teethLength: 46, gums: 52, lowerTeeth: 44, enamel: 60,
    noseWidth: 62, noseSize: 34, bridgeWidth: 44, bridge: 36, noseProfile: 30, tipSize: 64, tipAngle: 74, tipDepth: 36, nostrils: 60, noseWings: 42,
    age: 29, skin: 9, under: 50, blush: 48, complexion: 78, stylize: 34,
    hair: 32, hairColor: 21, hairVolume: 58, browColor: 11, brow: 4, browHeight: 64, browThick: 44,
    width: 58, length: 44, jaw: 30, jawAngle: 30, chin: 40, cheeks: 78, ridge: 26,
    eyeColor: 1, eyeSize: 64, eyeShape: 1, iris: 50, liner: 80, mascara: 60,
    lips: 66, lipColor: 6, lipCoverage: 66, lipGloss: 72, mouthWidth: 58, shirt: 5,
  },
  Zola: {
    lipNatural: 5, upperLip: 72, lowerLip: 58, cupidBow: 56, lipDepth: 52, lipSides: 70, lipPads: 56, lipTwoTone: 80, lipWarmth: 56, lipBorder: 38, philtrum: 58,
    smileWidth: 46, smileCurve: 40, teethSize: 58, teethShape: 60, teethEven: 74, lipLines: 56, lipEdge: 48, lipTone: 62, teethLength: 52, gums: 26, lowerTeeth: 52, enamel: 62,
    noseWidth: 70, noseSize: 44, bridgeWidth: 70, bridge: 44, noseProfile: 50, tipSize: 60, tipAngle: 54, tipDepth: 58, nostrils: 76, noseWings: 66,
    age: 34, skin: 9, under: 72, blush: 30, complexion: 76, stylize: 26,
    hair: 30, hairColor: 8, hairRoots: 38, lineUp: 72, browColor: 13, brow: 1, browHeight: 56, browThick: 36,
    width: 47, length: 60, jaw: 46, jawAngle: 52, chin: 54, cheeks: 70, ridge: 40,
    eyeColor: 1, eyeSize: 54, eyeShape: 1, iris: 45, liner: 82, mascara: 62,
    lips: 72, lipColor: 2, lipCoverage: 58, lipGloss: 78, mouthWidth: 63, shirt: 0,
  },
  Cora: {
    upperLip: 60, lowerLip: 58, cupidBow: 48, lipDepth: 52, lipSides: 60, lipPads: 62, lipTwoTone: 26, lipWarmth: 46, lipBorder: 36, philtrum: 40,
    smileWidth: 40, smileCurve: 60, teethSize: 44, teethShape: 38, teethEven: 46, lipLines: 38, lipEdge: 42, lipTone: 40, teethLength: 48, gums: 40, lowerTeeth: 44, enamel: 52,
    noseWidth: 46, noseSize: 38, bridgeWidth: 46, bridge: 52, noseProfile: 30, tipSize: 58, tipAngle: 72, tipDepth: 50, nostrils: 50, noseWings: 44,
    age: 36, skin: 3, under: 35, blush: 52, complexion: 81, stylize: 34,
    hair: 13, hairColor: 1, highlight: 10, browColor: 2, brow: 1, browThick: 50, browHeight: 66,
    width: 57, length: 42, jaw: 30, jawAngle: 37, chin: 41, cheeks: 82, ridge: 36,
    eyeColor: 8, eyeShape: 2, eyeSize: 62, iris: 44, liner: 69, mascara: 45,
    lips: 35, mouthWidth: 78, lipColor: 1, lipCoverage: 62, lipGloss: 74, shirt: 2,
  },
  Sylvie: {
    upperLip: 46, lowerLip: 44, cupidBow: 56, lipDepth: 42, lipSides: 42, lipPads: 34, lipTwoTone: 20, lipWarmth: 42, lipBorder: 34, philtrum: 60,
    smileWidth: 54, smileCurve: 38, teethSize: 50, teethShape: 64, teethEven: 72, lipLines: 72, lipEdge: 60, lipTone: 50, teethLength: 54, gums: 30, lowerTeeth: 38, enamel: 38,
    noseWidth: 36, noseSize: 66, bridgeWidth: 38, bridge: 70, noseProfile: 76, tipSize: 36, tipAngle: 34, tipDepth: 66, nostrils: 38, noseWings: 70,
    age: 69, skin: 1, under: 50, blush: 26, complexion: 84, stylize: 20,
    hair: 14, hairColor: 9, highlight: 3, browColor: 4, brow: 1, browThick: 38, browHeight: 67,
    width: 48, length: 62, jaw: 39, jawAngle: 41, cheeks: 61, ridge: 58,
    eyeColor: 6, eyeShape: 1, eyeSpacing: 54, iris: 38, liner: 52, mascara: 30,
    glasses: 5, frame: 0, tint: 0, lips: 25, mouthWidth: 62, lipColor: 2, lipCoverage: 56, lipGloss: 37, shirt: 1,
  },
  Nola: {
    upperLip: 74, lowerLip: 60, cupidBow: 62, lipDepth: 56, lipSides: 64, lipPads: 68, lipTwoTone: 52, lipWarmth: 56, lipBorder: 52, philtrum: 46,
    smileWidth: 58, smileCurve: 52, teethSize: 53, teethShape: 48, teethEven: 62, lipLines: 48, lipEdge: 56, lipTone: 60, teethLength: 47, gums: 58, lowerTeeth: 50,
    noseWidth: 62, noseSize: 40, bridgeWidth: 62, bridge: 38, noseProfile: 40, tipSize: 60, tipAngle: 60, tipDepth: 42, nostrils: 64, noseWings: 52,
    age: 33, skin: 5, under: 63, blush: 41, complexion: 88, stylize: 29,
    hair: 16, hairColor: 3, highlight: 1, browColor: 2, brow: 4, browHeight: 62, browThick: 56,
    width: 59, length: 43, jaw: 29, jawAngle: 23, chin: 39, cheeks: 71, ridge: 37,
    eyeShape: 1, eyeSize: 52, eyeSpacing: 57, iris: 43, liner: 78, mascara: 50,
    mouthWidth: 71, lips: 55, lipColor: 9, lipCoverage: 74, lipGloss: 76, enamel: 69, shirt: 2,
  },
  Inez: {
    upperLip: 70, lowerLip: 62, cupidBow: 50, lipDepth: 56, lipSides: 56, lipPads: 58, lipTwoTone: 44, lipWarmth: 60, lipBorder: 42, philtrum: 44,
    smileWidth: 48, smileCurve: 56, teethSize: 47, teethShape: 42, teethEven: 40, lipLines: 52, lipEdge: 46, lipTone: 54, teethLength: 43, gums: 34, lowerTeeth: 62, enamel: 46,
    noseWidth: 60, noseSize: 46, bridgeWidth: 54, bridge: 42, noseProfile: 66, tipSize: 58, tipAngle: 40, tipDepth: 58, nostrils: 58, noseWings: 66,
    age: 40, skin: 6, under: 54, blush: 43, complexion: 77, stylize: 28,
    hair: 13, hairColor: 3, highlight: 1, brow: 1, browColor: 2, browThick: 57, browHeight: 60,
    width: 51, length: 55, chin: 52, jaw: 31, jawAngle: 46, cheeks: 78, ridge: 28,
    eyeColor: 2, eyeShape: 2, eyeSize: 60, iris: 50, liner: 77, mascara: 50,
    lips: 65, lipColor: 8, lipCoverage: 64, lipGloss: 84, mouthWidth: 65, shirt: 2,
  },
  June: {
    upperLip: 48, lowerLip: 46, cupidBow: 44, lipDepth: 44, lipSides: 48, lipPads: 30, lipTwoTone: 24, lipWarmth: 44, lipBorder: 28, philtrum: 52,
    smileWidth: 42, smileCurve: 48, teethSize: 41, teethShape: 60, teethEven: 34, lipLines: 74, lipEdge: 36, lipTone: 42, teethLength: 39, gums: 18, lowerTeeth: 66, teeth: 2, enamel: 34,
    noseWidth: 38, noseSize: 58, bridgeWidth: 56, bridge: 72, noseProfile: 70, tipSize: 52, tipAngle: 36, tipDepth: 62, nostrils: 42, noseWings: 58,
    age: 62, skin: 2, under: 58, complexion: 92, blush: 28, stylize: 19,
    hair: 14, hairColor: 8, highlight: 9, glasses: 4, frame: 0, tint: 1, brow: 4, browColor: 3,
    width: 52, length: 56, jaw: 49, jawAngle: 53, chin: 46, cheeks: 47,
    eyeShape: 1, eyeColor: 8, lips: 32, mouthWidth: 54, lipColor: 10, lipCoverage: 50, lipGloss: 61, shirt: 2,
  },
  Darius: {
    lipNatural: 6, beardCurl: 62, beardFullness: 72,
    upperLip: 74, lowerLip: 58, cupidBow: 46, lipDepth: 54, lipSides: 68, lipPads: 46, lipTwoTone: 76, lipWarmth: 46, lipBorder: 30, philtrum: 54,
    smileWidth: 60, smileCurve: 40, teethSize: 54, teethShape: 66, teethEven: 56, lipLines: 64, lipEdge: 48, lipTone: 66, teethLength: 51, gums: 28, lowerTeeth: 58, enamel: 47,
    noseWidth: 72, noseSize: 58, bridgeWidth: 78, bridge: 46, noseProfile: 58, tipSize: 70, tipAngle: 42, tipDepth: 50, nostrils: 70, noseWings: 72,
    age: 51, skin: 9, under: 43, blush: 21, complexion: 95, stylize: 21,
    hair: 9, hairColor: 0, highlight: 9, beard: 3, beardLength: 7, stubble: 31,
    width: 61, length: 65, jaw: 73, chin: 64, jawAngle: 67, cheeks: 43, ridge: 83,
    brow: 2, browThick: 81, browHeight: 27, eyeColor: 1, eyeShape: 1, eyeSize: 44, iris: 42,
    lips: 52, lipGloss: 24, mouthWidth: 69, shoulders: 81, shirt: 2,
  },
  Theo: {
    lipNatural: 8, beardCurl: 82, beardFullness: 68, upperLip: 76, lowerLip: 66, cupidBow: 48, lipDepth: 56, lipSides: 64, lipPads: 60, lipTwoTone: 72, lipWarmth: 48, lipBorder: 34, philtrum: 54,
    smileWidth: 66, smileCurve: 54, teethSize: 60, teethShape: 56, teethEven: 48, lipLines: 54, lipEdge: 46, lipTone: 58, teethLength: 57, gums: 34, lowerTeeth: 46, enamel: 56,
    noseWidth: 74, noseSize: 48, bridgeWidth: 64, bridge: 38, noseProfile: 62, tipSize: 68, tipAngle: 58, tipDepth: 46, nostrils: 66, noseWings: 52,
    age: 30, skin: 10, under: 56, complexion: 82, stylize: 30, hair: 23, hairColor: 10, hairVolume: 56,
    beard: 4, beardLength: 36, brow: 0, browThick: 68, browHeight: 42, width: 52, length: 58, jaw: 58, jawAngle: 56, chin: 56, cheeks: 52, ridge: 56,
    eyeColor: 1, eyeSize: 50, eyeShape: 1, iris: 45, lips: 60, lipGloss: 28, mouthWidth: 66, shoulders: 70, shirt: 1,
  },
  Kofi: {
    lipNatural: 6, beardCurl: 88, beardFullness: 78, upperLip: 80, lowerLip: 62, cupidBow: 42, lipDepth: 58, lipSides: 72, lipPads: 52, lipTwoTone: 78, lipWarmth: 52, lipBorder: 30, philtrum: 46,
    smileWidth: 54, smileCurve: 34, teethSize: 52, teethShape: 64, teethEven: 42, lipLines: 66, lipEdge: 42, lipTone: 64, teethLength: 48, gums: 22, lowerTeeth: 62, enamel: 44,
    noseWidth: 84, noseSize: 62, bridgeWidth: 66, bridge: 42, noseProfile: 66, tipSize: 80, tipAngle: 30, tipDepth: 64, nostrils: 78, noseWings: 54,
    age: 41, skin: 11, under: 48, complexion: 90, stylize: 24, hair: 37, hairColor: 11,
    beard: 3, beardLength: 62, brow: 2, browThick: 78, browHeight: 32, width: 56, length: 60, jaw: 66, jawAngle: 62, chin: 60, cheeks: 48, ridge: 72,
    eyeColor: 1, eyeSize: 44, eyeShape: 2, iris: 44, lips: 62, lipGloss: 22, mouthWidth: 68, shoulders: 80, shirt: 6,
  },
  Miles: {
    lipNatural: 4, beardCurl: 70, beardFullness: 88, upperLip: 70, lowerLip: 58, cupidBow: 54, lipDepth: 50, lipSides: 62, lipPads: 48, lipTwoTone: 56, lipWarmth: 56, lipBorder: 36, philtrum: 56,
    smileWidth: 58, smileCurve: 52, teethSize: 49, teethShape: 50, teethEven: 66, lipLines: 48, lipEdge: 50, lipTone: 52, teethLength: 52, gums: 32, lowerTeeth: 50, enamel: 60,
    noseWidth: 64, noseSize: 52, bridgeWidth: 60, bridge: 54, noseProfile: 46, tipSize: 56, tipAngle: 48, tipDepth: 60, nostrils: 56, noseWings: 60,
    age: 31, skin: 8, under: 62, complexion: 82, stylize: 30, hair: 31, hairColor: 10, lineUp: 92, fade: 58, hairShine: 66,
    beard: 6, beardLength: 24, brow: 0, browThick: 72, browHeight: 38, width: 55, length: 54, jaw: 64, jawAngle: 70, chin: 58, cheeks: 50, ridge: 62,
    eyeColor: 0, eyeSize: 48, eyeShape: 1, iris: 45, lips: 56, lipGloss: 30, mouthWidth: 62, shoulders: 78, shirt: 7,
  },
  Leon: {
    lipNatural: 9, beardCurl: 55, beardFullness: 58,
    upperLip: 82, lowerLip: 66, cupidBow: 40, lipDepth: 58, lipSides: 74, lipPads: 58, lipTwoTone: 70, lipWarmth: 54, lipBorder: 34, philtrum: 50,
    smileWidth: 56, smileCurve: 50, teethSize: 57, teethShape: 58, teethEven: 44, lipLines: 56, lipEdge: 40, lipTone: 56, teethLength: 55, gums: 36, lowerTeeth: 48, teethGap: 26,
    noseWidth: 86, noseSize: 50, bridgeWidth: 82, bridge: 28, noseProfile: 42, tipSize: 84, tipAngle: 46, tipDepth: 38, nostrils: 80, noseWings: 62,
    age: 63, skin: 8, under: 64, blush: 28, complexion: 87, stylize: 28,
    hair: 1, hairColor: 0, highlight: 9, beard: 2, beardLength: 19, stubble: 18,
    width: 62, length: 44, jaw: 48, chin: 48, jawAngle: 39, cheeks: 68, ridge: 67,
    brow: 2, browThick: 73, browHeight: 30, eyeColor: 1, eyeShape: 2, eyeSize: 38, iris: 43,
    mouthWidth: 74, lipGloss: 33, lips: 64, enamel: 64, shoulders: 76, shirt: 3,
  },
  Ezra: {
    lipNatural: 2, beardCurl: 58, beardFullness: 66,
    upperLip: 80, lowerLip: 64, cupidBow: 44, lipDepth: 56, lipSides: 62, lipPads: 54, lipTwoTone: 90, lipWarmth: 44, lipBorder: 32, philtrum: 44,
    smileWidth: 44, smileCurve: 36, teethSize: 46, teethShape: 68, teethEven: 30, lipLines: 62, lipEdge: 34, lipTone: 44, teethLength: 44, gums: 24, lowerTeeth: 70, teeth: 2, enamel: 40,
    noseWidth: 76, noseSize: 46, bridgeWidth: 60, bridge: 44, noseProfile: 48, tipSize: 62, tipAngle: 50, tipDepth: 54, nostrils: 72, noseWings: 80,
    age: 32, skin: 10, under: 51, blush: 17, complexion: 78, stylize: 26,
    hair: 35, hairColor: 0, beard: 1, beardLength: 68, stubble: 66,
    width: 53, length: 53, jaw: 68, jawAngle: 61, cheeks: 40, chin: 71, ridge: 71,
    brow: 0, browThick: 83, browHeight: 35, eyeShape: 1, eyeColor: 1, iris: 46, eyeSpacing: 55,
    mouthWidth: 58, lipGloss: 21, lips: 66, shoulders: 88, shirt: 0,
  },
  Andre: {
    lipNatural: 4, beardCurl: 78, beardFullness: 80,
    upperLip: 72, lowerLip: 60, cupidBow: 56, lipDepth: 52, lipSides: 64, lipPads: 56, lipTwoTone: 62, lipWarmth: 52, lipBorder: 36, philtrum: 48,
    smileWidth: 62, smileCurve: 46, teethSize: 51, teethShape: 52, teethEven: 60, lipLines: 50, lipEdge: 52, lipTone: 58, teethLength: 50, gums: 38, lowerTeeth: 40, teeth: 1, enamel: 52,
    noseWidth: 70, noseSize: 54, bridgeWidth: 72, bridge: 50, noseProfile: 72, tipSize: 58, tipAngle: 38, tipDepth: 62, nostrils: 60, noseWings: 64,
    age: 35, skin: 8, under: 58, complexion: 84, stylize: 36, hair: 9, hairColor: 0,
    beard: 3, beardLength: 68, jawAngle: 83, ridge: 81, jaw: 72, chin: 65,
    width: 63, length: 52, eyeShape: 1, eyeSize: 41, iris: 43, eyeColor: 1, brow: 0,
    browThick: 74, browHeight: 39, cheeks: 44, lips: 58, lipGloss: 29, mouthWidth: 64, shoulders: 78, shirt: 0,
  },
  Malik: {
    lipNatural: 5, beardCurl: 74, beardFullness: 64,
    upperLip: 86, lowerLip: 70, cupidBow: 58, lipDepth: 62, lipSides: 70, lipPads: 72, lipTwoTone: 84, lipWarmth: 50, lipBorder: 42, philtrum: 52,
    smileWidth: 52, smileCurve: 42, teethSize: 58, teethShape: 62, teethEven: 38, lipLines: 60, lipEdge: 44, lipTone: 64, teethLength: 54, gums: 30, lowerTeeth: 54, enamel: 45,
    noseWidth: 82, noseSize: 54, bridgeWidth: 68, bridge: 32, noseProfile: 34, tipSize: 76, tipAngle: 54, tipDepth: 40, nostrils: 84, noseWings: 56,
    age: 28, skin: 9, under: 46, complexion: 91, stylize: 32, hair: 10, hairColor: 0,
    beard: 2, beardLength: 54, jawAngle: 72, ridge: 74, jaw: 61, chin: 58,
    width: 53, length: 60, eyeColor: 0, iris: 44, eyeShape: 2,
    browThick: 69, browHeight: 43, lips: 69, lipGloss: 35, mouthWidth: 61, shoulders: 68, shirt: 7,
  },
  Iris: {
    upperLip: 58, lowerLip: 56, cupidBow: 66, lipDepth: 50, lipSides: 38, lipPads: 60, lipTwoTone: 18, lipWarmth: 48, lipBorder: 48, philtrum: 58, lipsApart: 24,
    smileWidth: 38, smileCurve: 62, teethSize: 40, teethShape: 34, teethEven: 52, lipLines: 40, lipEdge: 48, lipTone: 38, teethLength: 46, gums: 62, lowerTeeth: 34, teeth: 1, enamel: 56,
    noseWidth: 36, noseSize: 40, bridgeWidth: 34, bridge: 58, noseProfile: 24, tipSize: 40, tipAngle: 80, tipDepth: 56, nostrils: 44, noseWings: 40,
    age: 30, skin: 1, under: 51, blush: 43, complexion: 75, freckles: 53, hair: 11, hairColor: 5,
    highlight: 10, browColor: 4, brow: 2, browThick: 32, eyeColor: 8, iris: 42, liner: 62, mascara: 40,
    jawAngle: 33, ridge: 46, length: 53, jaw: 30, chin: 37, cheeks: 62,
    lips: 44, lipColor: 4, lipCoverage: 53, lipGloss: 62, mouthWidth: 63, shirt: 0,
  },
  Tess: {
    upperLip: 62, lowerLip: 58, cupidBow: 54, lipDepth: 52, lipSides: 56, lipPads: 64, lipTwoTone: 30, lipWarmth: 50, lipBorder: 46, philtrum: 50,
    smileWidth: 58, smileCurve: 54, teethSize: 50, teethShape: 46, teethEven: 68, lipLines: 46, lipEdge: 60, lipTone: 48, teethLength: 51, gums: 44, lowerTeeth: 42, enamel: 58,
    noseWidth: 40, noseSize: 52, bridgeWidth: 60, bridge: 64, noseProfile: 62, tipSize: 46, tipAngle: 48, tipDepth: 66, nostrils: 40, noseWings: 56,
    age: 39, skin: 2, under: 43, complexion: 87, blush: 54, hair: 12, hairColor: 1, highlight: 10,
    brow: 1, browThick: 58, eyeColor: 4, iris: 48, liner: 72, mascara: 45, eyeSize: 56, eyeShape: 1,
    jawAngle: 59, ridge: 61, jaw: 52, cheeks: 71, width: 60, chin: 41,
    lips: 51, lipColor: 1, lipCoverage: 61, lipGloss: 78, mouthWidth: 62, shirt: 0,
  },
  Noa: {
    upperLip: 64, lowerLip: 62, cupidBow: 42, lipDepth: 54, lipSides: 58, lipPads: 66, lipTwoTone: 28, lipWarmth: 56, lipBorder: 38, philtrum: 42,
    smileWidth: 50, smileCurve: 60, teethSize: 54, teethShape: 40, teethEven: 28, lipLines: 44, lipEdge: 34, lipTone: 40, teethLength: 55, gums: 40, lowerTeeth: 52, teethGap: 22, enamel: 50,
    noseWidth: 58, noseSize: 46, bridgeWidth: 48, bridge: 44, noseProfile: 44, tipSize: 70, tipAngle: 62, tipDepth: 44, nostrils: 56, noseWings: 48,
    age: 36, skin: 3, under: 44, blush: 61, freckles: 62, complexion: 91, stylize: 31,
    hair: 0, hairColor: 1, width: 54, length: 40, jaw: 37, chin: 39, cheeks: 57,
    brow: 3, browThick: 49, browHeight: 46, eyeColor: 1, iris: 43, eyeSize: 52,
    eyeShape: 1, liner: 49, mascara: 30, mouthWidth: 66, lipGloss: 54, lips: 36, shirt: 3,
  },
  Simone: {
    lipNatural: 4, upperLip: 66, lowerLip: 56, cupidBow: 46, lipDepth: 50, lipSides: 58, lipPads: 48, lipTwoTone: 60, lipWarmth: 50, lipBorder: 36, philtrum: 50,
    smileWidth: 52, smileCurve: 58, teethSize: 45, teethShape: 58, teethEven: 50, lipLines: 72, lipEdge: 48, lipTone: 50, teethLength: 42, gums: 30, lowerTeeth: 64, enamel: 40,
    noseWidth: 72, noseSize: 52, bridgeWidth: 56, bridge: 46, noseProfile: 68, tipSize: 66, tipAngle: 44, tipDepth: 42, nostrils: 62, noseWings: 74,
    age: 66, skin: 8, under: 58, blush: 32, complexion: 88, stylize: 24,
    hair: 21, hairColor: 9, hairVolume: 60, browColor: 12, brow: 4, browHeight: 56, browThick: 40,
    width: 54, length: 52, jaw: 44, jawAngle: 42, chin: 46, cheeks: 64, ridge: 38,
    eyeColor: 0, eyeSize: 50, eyeShape: 1, iris: 42, liner: 48, mascara: 35, glasses: 5, frame: 2,
    lips: 58, lipColor: 7, lipCoverage: 60, lipGloss: 40, mouthWidth: 62, shirt: 5,
  },
  Dev: {
    lipNatural: 9, beardCurl: 40, beardFullness: 62, upperLip: 54, lowerLip: 60, cupidBow: 50, lipDepth: 50, lipSides: 48, lipPads: 54, lipTwoTone: 44, lipWarmth: 54, lipBorder: 34, philtrum: 54,
    smileWidth: 48, smileCurve: 46, teethSize: 51, teethShape: 46, teethEven: 54, lipLines: 46, lipEdge: 44, lipTone: 48, teethLength: 49, gums: 36, lowerTeeth: 48, enamel: 52,
    noseWidth: 52, noseSize: 60, bridgeWidth: 54, bridge: 66, noseProfile: 72, tipSize: 50, tipAngle: 42, tipDepth: 64, nostrils: 50, noseWings: 54,
    age: 33, skin: 7, under: 64, complexion: 84, stylize: 30, hair: 7, hairColor: 12, curlSize: 66, hairVolume: 54,
    beard: 8, beardLength: 30, brow: 2, browThick: 78, browHeight: 40, width: 52, length: 57, jaw: 56, jawAngle: 58, chin: 54, cheeks: 54, ridge: 58,
    eyeColor: 0, eyeSize: 54, eyeShape: 1, iris: 46, lips: 44, lipGloss: 26, mouthWidth: 58, shoulders: 68, shirt: 3,
  },
  Mina: { upperLip: 54, lowerLip: 60, cupidBow: 70, lipDepth: 50, lipSides: 30, lipPads: 68, lipTwoTone: 20, lipWarmth: 52, lipBorder: 44, philtrum: 46, smileWidth: 36, smileCurve: 52, teethSize: 43, teethShape: 44, teethEven: 58, lipLines: 36, lipEdge: 50, lipTone: 36, teethLength: 41, gums: 56, lowerTeeth: 38, enamel: 60, noseWidth: 34, noseSize: 38, bridgeWidth: 42, bridge: 46, noseProfile: 34, tipSize: 44, tipAngle: 66, tipDepth: 42, nostrils: 38, noseWings: 46, age: 31, skin: 2, under: 39, blush: 48, complexion: 63, hair: 3, hairColor: 1, width: 56, length: 42, jaw: 27, cheeks: 64, lips: 30, lipColor: 7, lipCoverage: 58, lipGloss: 72, brow: 2, browThick: 60, eyeSize: 54, iris: 41, eyeShape: 2, eyeColor: 1, liner: 56, mascara: 35, shirt: 0 },
  Mara: { upperLip: 66, lowerLip: 54, cupidBow: 52, lipDepth: 52, lipSides: 60, lipPads: 54, lipTwoTone: 48, lipWarmth: 58, lipBorder: 40, philtrum: 48, smileWidth: 56, smileCurve: 40, teethSize: 48, teethShape: 60, teethEven: 48, lipLines: 68, lipEdge: 54, lipTone: 56, teethLength: 47, gums: 26, lowerTeeth: 58, enamel: 42, noseWidth: 54, noseSize: 50, bridgeWidth: 58, bridge: 56, noseProfile: 68, tipSize: 54, tipAngle: 38, tipDepth: 56, nostrils: 52, noseWings: 66, complexion: 100, age: 42, skin: 6, under: 46, hair: 6, hairColor: 1, width: 59, length: 42, jaw: 45, cheeks: 57, lips: 46, lipGloss: 49, eyeSize: 42, iris: 37, eyeShape: 2, brow: 2, browColor: 2, browThick: 62, liner: 30, shirt: 3 },
  Jade: { upperLip: 70, lowerLip: 64, cupidBow: 60, lipDepth: 56, lipSides: 50, lipPads: 74, lipTwoTone: 40, lipWarmth: 54, lipBorder: 50, philtrum: 44, smileWidth: 48, smileCurve: 58, teethSize: 46, teethShape: 42, teethEven: 64, lipLines: 42, lipEdge: 58, lipTone: 52, teethLength: 44, gums: 52, lowerTeeth: 46, teeth: 1, enamel: 57, noseWidth: 48, noseSize: 42, bridgeWidth: 56, bridge: 40, noseProfile: 38, tipSize: 62, tipAngle: 56, tipDepth: 38, nostrils: 54, noseWings: 42, skin: 6, hair: 8, hairColor: 1, eyeShape: 1, jaw: 31, cheeks: 62, lipColor: 1, lipCoverage: 57, lipGloss: 73, liner: 48, mascara: 30, shirt: 6, age: 32 },
  Ellis: { lipNatural: 8, upperLip: 76, lowerLip: 62, cupidBow: 46, lipDepth: 54, lipSides: 66, lipPads: 52, lipTwoTone: 72, lipWarmth: 50, lipBorder: 32, philtrum: 50, smileWidth: 54, smileCurve: 46, teethSize: 53, teethShape: 64, teethEven: 36, lipLines: 58, lipEdge: 42, lipTone: 60, teethLength: 53, gums: 32, lowerTeeth: 60, enamel: 48, noseWidth: 66, noseSize: 44, bridgeWidth: 48, bridge: 60, noseProfile: 34, tipSize: 56, tipAngle: 62, tipDepth: 60, nostrils: 58, noseWings: 54, skin: 8, hair: 7, hairColor: 0, eyeColor: 1, browThick: 63, width: 56, jaw: 68, stubble: 64, lipGloss: 25, shirt: 0, age: 43 },
  Robin: { upperLip: 56, lowerLip: 66, cupidBow: 74, lipDepth: 54, lipSides: 34, lipPads: 76, lipTwoTone: 16, lipWarmth: 56, lipBorder: 40, philtrum: 60, lipsApart: 34, smileWidth: 44, smileCurve: 64, teethSize: 55, teethShape: 36, teethEven: 26, lipLines: 48, lipEdge: 32, lipTone: 38, teethLength: 57, gums: 46, lowerTeeth: 48, teethGap: 40, enamel: 50, noseWidth: 40, noseSize: 34, bridgeWidth: 48, bridge: 48, noseProfile: 22, tipSize: 64, tipAngle: 78, tipDepth: 46, nostrils: 48, noseWings: 34, skin: 2, hair: 3, hairColor: 4, freckles: 64, eyeColor: 4, cheeks: 57, lipGloss: 59, shirt: 3, age: 27 },
  Sam: { upperLip: 44, lowerLip: 46, cupidBow: 38, lipDepth: 42, lipSides: 52, lipPads: 28, lipTwoTone: 38, lipWarmth: 58, lipBorder: 22, philtrum: 40, smileWidth: 52, smileCurve: 38, teethSize: 47, teethShape: 70, teethEven: 32, lipLines: 70, lipEdge: 30, lipTone: 48, teethLength: 46, gums: 20, lowerTeeth: 72, teeth: 2, enamel: 38, noseWidth: 56, noseSize: 64, bridgeWidth: 64, bridge: 62, noseProfile: 78, tipSize: 66, tipAngle: 32, tipDepth: 64, nostrils: 56, noseWings: 62, skin: 5, hair: 2, hairColor: 9, eyeColor: 2, glasses: 1, tint: 0, stubble: 46, length: 56, lipGloss: 22, shirt: 2, age: 64 },
  Hana: {
    lipDepth: 50, lipSides: 34, lipPads: 74, lipTwoTone: 14, lipWarmth: 40, lipBorder: 46, philtrum: 50,
    smileWidth: 34, smileCurve: 40, teethSize: 39, teethShape: 40, teethEven: 62, lipLines: 30, lipEdge: 52, lipTone: 34, teethLength: 43, gums: 60, lowerTeeth: 30, enamel: 62,
    noseWidth: 30, noseSize: 28, bridgeWidth: 38, bridge: 40, noseProfile: 32, tipSize: 34, tipAngle: 68, tipDepth: 36, nostrils: 32, noseWings: 38,
    age: 26, skin: 0, under: 37, blush: 58, complexion: 24, stylize: 68,
    hair: 18, hairColor: 0, width: 57, length: 39, jaw: 18, chin: 34, cheeks: 68,
    brow: 2, browThick: 42, eyeSize: 76, eyeShape: 1, iris: 77, eyeColor: 1, liner: 74, mascara: 45,
    mouthWidth: 47, lips: 19, lipColor: 11, lipCoverage: 62,
    upperLip: 44, lowerLip: 50, cupidBow: 64, lipGloss: 86, mouthCorners: 82, shirt: 0,
  },
  Mei: {
    lipDepth: 50, lipSides: 44, lipPads: 56, lipTwoTone: 26, lipWarmth: 46, lipBorder: 40, philtrum: 46,
    smileWidth: 46, smileCurve: 44, teethSize: 44, teethShape: 50, teethEven: 64, lipLines: 42, lipEdge: 54, lipTone: 44, teethLength: 47, gums: 42, lowerTeeth: 46, enamel: 52,
    noseWidth: 40, noseSize: 40, bridgeWidth: 46, bridge: 40, noseProfile: 40, tipSize: 42, tipAngle: 54, tipDepth: 40, nostrils: 42, noseWings: 52,
    age: 30, skin: 2, under: 58, blush: 40, complexion: 32, stylize: 27,
    hair: 20, hairColor: 0, width: 52, length: 52, jaw: 33, jawAngle: 38, chin: 42, cheeks: 60,
    brow: 1, browThick: 52, browHeight: 42, eyeSize: 31, eyeShape: 1, iris: 44, eyeColor: 0, liner: 55, mascara: 35,
    mouthWidth: 42, lips: 34, lipColor: 10, lipCoverage: 46,
    upperLip: 52, lowerLip: 56, cupidBow: 56, lipGloss: 30, mouthCorners: 46, shirt: 4,
  },
  John: {
    ...JOHN_AGES[42], skin: 3, under: 53, blush: 29, stylize: 21, complexion: 80,
    width: 59, length: 51, jaw: 78, jawAngle: 73, chin: 67, cheeks: 48, ears: 48,
    hairRoots: 18, hairShine: 46, beardCurl: 22, brow: 0, browThick: 72, browColor: 3, browHeight: 34, ridge: 78,
    eyeColor: CUSTOM_EYE, eyeRed: 92, eyeGreen: 129, eyeBlue: 150, eyeSize: 37, eyeSpacing: 49, eyeShape: 1, iris: 41,
    lashLength: 34, lashVolume: 32, eyeShine: 58, noseSize: 56, noseWidth: 47, bridge: 66, bridgeWidth: 51,
    noseProfile: 56, tipAngle: 43, tipDepth: 55, tipSize: 51, nostrils: 50, noseWings: 53,
    mouthWidth: 70, lips: 44, lipNatural: 14, upperLip: 42, lowerLip: 60, cupidBow: 43, mouthCorners: 54, lipGloss: 21,
    lipTone: 49, lipWarmth: 38, lipLines: 54, smileWidth: 63, smileCurve: 46, shoulders: 85, shirt: 2, shirtStyle: 2,
  },
};

// Saved links have no name. These measurements distinguish all the portraits
// without depending on age, skin tone, clothing, hair or makeup.
const FACE_KEYS = ["jaw", "chin", "ridge", "noseProfile", "jawAngle", "width", "length", "cheeks"] as const;
const baseFace = defaultPerson();
const faces = Object.entries(portraits);
export function portraitName(p: PersonParams): string | undefined {
  return faces.find(([, face]) => FACE_KEYS.every(k => p[k] === (face[k] ?? baseFace[k])))?.[0];
}

// Keep link decoding and other presets independent of the opening portrait.
export const STARTING_PORTRAIT = "Iris";
export function startingPerson(): PersonParams {
  return { ...defaultPerson(), ...portraits[STARTING_PORTRAIT] };
}
