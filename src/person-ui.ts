// 1.25.0 Person creator (Wayne, pt53u): category tabs, sliders, swatches and choices on a Liquid Glass sheet. Live preview, no Apply.
// Randomize (with Undo), Reset (tap twice), 3 saved looks in localStorage, a share link (base64url in the URL hash), and one-tap
// camera focus (Full, Face, Eyes, Mouth). On a phone it is a bottom sheet and the avatar is framed in the space above it.
import { syncRange } from "./range";
import type { BroskiScene, MouthView } from "./engine";
import { compactPicker } from "./inspector";
import { toast } from "./modes";
import * as P from "./person-params";
import type { PKey, PersonParams } from "./person-params";

/** A palette with one extra place for a color of your own, saved as red, green and blue. */
type Mix = { k: PKey; at: number; rgb: [PKey, PKey, PKey]; hex: (p: PersonParams) => string };
const HAIR_MIX: Mix = { k: "hairColor", at: P.CUSTOM_HAIR, rgb: ["hairRed", "hairGreen", "hairBlue"], hex: p => P.hairHex(p) };
const SHIRT_MIX: Mix = { k: "shirt", at: P.CUSTOM_SHIRT, rgb: ["shirtRed", "shirtGreen", "shirtBlue"], hex: P.shirtHex };
const EYE_MIX: Mix = { k: "eyeColor", at: P.CUSTOM_EYE, rgb: ["eyeRed", "eyeGreen", "eyeBlue"], hex: P.eyeHex };
type Ctl =
  | { t: "slider"; k: PKey; label: string; ends?: [string, string] }
  | { t: "swatch"; k: PKey; label: string; colors: string[]; names: string[]; lower?: string[]; offset?: number; none?: string; tones?: { label: string; shades: number[] }[] }
  | { t: "choice"; k: PKey; label: string; names: string[]; groups?: { label: string; styles: number[] }[] }
  | { t: "custom"; label: string; mix: Mix }
  | { t: "looks"; label: string; looks: Record<string, Partial<PersonParams>> }
  | { t: "group"; label: string };
export const TABS: { id: string; label: string; ctl: Ctl[] }[] = [
  { id: "skin", label: "Skin", ctl: [
    { t: "swatch", k: "skin", label: "Tone", colors: P.SKIN, names: P.SKIN_NAMES },
    { t: "slider", k: "under", label: "Undertone", ends: ["Cool", "Warm"] },
    { t: "slider", k: "complexion", label: "Skin detail" }, { t: "slider", k: "blush", label: "Blush" }, { t: "slider", k: "freckles", label: "Freckles" }] },
  { id: "face", label: "Face", ctl: [
    { t: "slider", k: "age", label: "Age", ends: [String(P.MIN_AGE), "100"] },
    { t: "slider", k: "ageLines", label: "Age lines" },
    { t: "slider", k: "greyHair", label: "Grey hair" },
    { t: "slider", k: "stylize", label: "Skin finish", ends: ["Textured", "Smooth"] },
    { t: "slider", k: "ridge", label: "Brow depth" },
    { t: "slider", k: "jawAngle", label: "Jaw angle", ends: ["Tapered", "Square"] },
    { t: "slider", k: "head", label: "Head size" }, { t: "slider", k: "width", label: "Face width" }, { t: "slider", k: "length", label: "Face length" },
    { t: "slider", k: "jaw", label: "Jaw" }, { t: "slider", k: "chin", label: "Chin" }, { t: "slider", k: "cheeks", label: "Cheeks" }, { t: "slider", k: "ears", label: "Ears" }] },
  { id: "eyes", label: "Eyes", ctl: [
    { t: "swatch", k: "eyeColor", label: "Color", colors: P.EYES, names: P.EYE_NAMES },
    { t: "custom", label: "Custom color", mix: EYE_MIX },
    { t: "choice", k: "eyeShape", label: "Shape", names: P.EYE_SHAPES },
    { t: "slider", k: "liner", label: "Eyeliner" },
    { t: "slider", k: "eyeSize", label: "Size" }, { t: "slider", k: "eyeSpacing", label: "Spacing" }, { t: "slider", k: "iris", label: "Iris" },
    { t: "slider", k: "pupil", label: "Pupil", ends: ["Small", "Wide"] },
    { t: "slider", k: "eyeWhite", label: "White of the eye", ends: ["Natural", "Bright"] },
    { t: "slider", k: "eyeShine", label: "Eye shine", ends: ["Soft", "Wet"] },
    { t: "slider", k: "lashLength", label: "Lash length", ends: ["Short", "Long"] },
    { t: "slider", k: "lashVolume", label: "Lash fullness", ends: ["Sparse", "Full"] },
    { t: "slider", k: "lashCurl", label: "Lash curl", ends: ["Straight", "Lifted"] },
    { t: "slider", k: "mascara", label: "Mascara" }] },
  { id: "brows", label: "Brows", ctl: [
    { t: "choice", k: "brow", label: "Style", names: P.BROW_STYLES },
    { t: "swatch", k: "browColor", label: "Color", colors: ["", ...P.HAIR], names: ["Match hair", ...P.HAIR_NAMES], none: "Match hair" },
    { t: "slider", k: "browThick", label: "Thickness" }, { t: "slider", k: "browHeight", label: "Height" }] },
  { id: "nose", label: "Nose", ctl: [
    { t: "slider", k: "noseWidth", label: "Nose width", ends: ["Narrow", "Wide"] },
    { t: "slider", k: "noseSize", label: "Nose length", ends: ["Short", "Long"] },
    { t: "slider", k: "bridgeWidth", label: "Bridge width", ends: ["Slim", "Broad"] },
    { t: "slider", k: "bridge", label: "Bridge height", ends: ["Low", "High"] },
    { t: "slider", k: "noseProfile", label: "Profile", ends: ["Scooped", "Curved"] },
    { t: "slider", k: "tipSize", label: "Tip size", ends: ["Fine", "Full"] },
    { t: "slider", k: "tipAngle", label: "Tip angle", ends: ["Down", "Up"] },
    { t: "slider", k: "tipDepth", label: "Tip projection", ends: ["Flat", "Forward"] },
    { t: "slider", k: "nostrils", label: "Nostrils", ends: ["Small", "Flared"] },
    { t: "slider", k: "noseWings", label: "Nostril wings", ends: ["Soft", "Defined"] }] },
  { id: "mouth", label: "Mouth", ctl: [
    { t: "group", label: "Lips" },
    { t: "looks", label: "Lip style", looks: P.LIP_LOOKS },
    { t: "swatch", k: "lipNatural", label: "Natural lip shade", colors: P.BARE_LIPS.map(pair => pair[0]), lower: P.BARE_LIPS.map(pair => pair[1]), names: P.BARE_LIP_NAMES, none: "Match skin", tones: P.LIP_TONES },
    { t: "slider", k: "mouthWidth", label: "Mouth width" }, { t: "slider", k: "lips", label: "Lip fullness" },
    { t: "slider", k: "upperLip", label: "Upper lip", ends: ["Thin", "Full"] },
    { t: "slider", k: "lowerLip", label: "Lower lip", ends: ["Thin", "Full"] },
    { t: "slider", k: "cupidBow", label: "Cupid’s bow", ends: ["Soft", "Defined"] },
    { t: "slider", k: "lipDepth", label: "Lip projection", ends: ["Back", "Forward"] },
    { t: "slider", k: "mouthCorners", label: "Mouth corners", ends: ["Down", "Up"] },
    { t: "slider", k: "lipSides", label: "Side fullness", ends: ["Tapered", "Full"] },
    { t: "slider", k: "lipPads", label: "Lip cushion", ends: ["Flat", "Pillowy"] },
    { t: "slider", k: "philtrum", label: "Groove above lips", ends: ["Smooth", "Deep"] },
    { t: "slider", k: "lipsApart", label: "Resting lips", ends: ["Closed", "Apart"] },
    { t: "slider", k: "lipLines", label: "Lip lines", ends: ["Smooth", "Lined"] },
    { t: "slider", k: "lipEdge", label: "Lip edge", ends: ["Soft", "Defined"] },
    { t: "slider", k: "lipBorder", label: "Border light", ends: ["None", "Bright"] },
    { t: "slider", k: "lipTone", label: "Lip tone", ends: ["Light", "Deep"] },
    { t: "slider", k: "lipTwoTone", label: "Two-tone", ends: ["Even", "Two-tone"] },
    { t: "slider", k: "lipWarmth", label: "Lip warmth", ends: ["Cool", "Warm"] },
    { t: "slider", k: "lipGloss", label: "Lip gloss", ends: ["Matte", "Glossy"] },
    { t: "group", label: "Lipstick" },
    { t: "swatch", k: "lipColor", label: "Lip color", colors: P.LIPS, names: P.LIP_NAMES, none: "Natural" },
    { t: "choice", k: "lipFinish", label: "Finish", names: P.LIP_FINISHES },
    { t: "slider", k: "lipCoverage", label: "Lipstick coverage", ends: ["Sheer", "Full"] },
    { t: "slider", k: "lipLiner", label: "Lip liner", ends: ["None", "Bold"] },
    { t: "group", label: "Smile and teeth" },
    { t: "choice", k: "smile", label: "Smile", names: ["Closed", "Natural", "Broad"] },
    { t: "slider", k: "smileWidth", label: "Smile width", ends: ["Narrow", "Wide"] },
    { t: "slider", k: "smileCurve", label: "Smile curve", ends: ["Level", "Lifted"] },
    { t: "choice", k: "teeth", label: "Teeth", names: ["Natural", "Veneers", "Worn", "Braces"] },
    { t: "slider", k: "enamel", label: "Teeth brightness" },
    { t: "slider", k: "teethSize", label: "Teeth size", ends: ["Small", "Large"] },
    { t: "slider", k: "teethLength", label: "Teeth length", ends: ["Short", "Long"] },
    { t: "slider", k: "teethShape", label: "Teeth shape", ends: ["Round", "Square"] },
    { t: "slider", k: "teethEven", label: "Teeth alignment", ends: ["Natural", "Even"] },
    { t: "slider", k: "teethGap", label: "Front gap", ends: ["Closed", "Wide"] },
    { t: "slider", k: "gums", label: "Gums", ends: ["Hidden", "Showing"] },
    { t: "slider", k: "lowerTeeth", label: "Lower teeth", ends: ["Hidden", "Showing"] },
    { t: "group", label: "Tongue" },
    { t: "slider", k: "mouthShine", label: "Mouth shine", ends: ["Dry", "Wet"] },
    { t: "slider", k: "tongueLength", label: "Tongue length", ends: ["Short", "Long"] },
    { t: "slider", k: "tongueWidth", label: "Tongue width", ends: ["Narrow", "Wide"] },
    { t: "slider", k: "tongueTip", label: "Tongue tip", ends: ["Pointed", "Round"] },
    { t: "slider", k: "tongueColor", label: "Tongue color", ends: ["Pale", "Deep"] },
    { t: "group", label: "Speech" },
    { t: "choice", k: "speech", label: "Speaking style", names: ["Soft", "Natural", "Expressive"] }] },
  { id: "hair", label: "Hair", ctl: [
    { t: "choice", k: "hair", label: "Style", names: P.HAIR_STYLES, groups: P.HAIR_GROUPS },
    { t: "group", label: "Shape" },
    { t: "slider", k: "hairVolume", label: "Volume", ends: ["Close", "Big"] },
    { t: "slider", k: "curlSize", label: "Curl size", ends: ["Tight", "Loose"] },
    { t: "slider", k: "lineUp", label: "Line-up", ends: ["Natural", "Sharp"] },
    { t: "slider", k: "fade", label: "Fade height", ends: ["Low", "High"] },
    { t: "choice", k: "hairPart", label: "Part", names: P.PARTS },
    { t: "slider", k: "edges", label: "Baby hairs", ends: ["None", "Laid"] },
    { t: "group", label: "Hair color" },
    { t: "swatch", k: "hairColor", label: "Color", colors: P.HAIR, names: P.HAIR_NAMES },
    { t: "custom", label: "Custom color", mix: HAIR_MIX },
    { t: "slider", k: "hairRoots", label: "Dark roots", ends: ["None", "Grown in"] },
    { t: "swatch", k: "highlight", label: "Highlights", colors: P.HIGHLIGHT, names: P.HIGHLIGHT_NAMES, none: "None" },
    { t: "slider", k: "hairShine", label: "Shine", ends: ["Matte", "Glossy"] },
    { t: "group", label: "Facial hair" },
    { t: "choice", k: "beard", label: "Shape", names: P.FACIAL_HAIR },
    { t: "slider", k: "stubble", label: "Stubble" },
    { t: "swatch", k: "beardColor", label: "Facial hair color", colors: ["", ...P.HAIR], names: ["Match hair", ...P.HAIR_NAMES], none: "Match hair" },
    { t: "slider", k: "beardLength", label: "Facial hair length", ends: ["Short", "Long"] },
    { t: "slider", k: "beardCurl", label: "Facial hair curl", ends: ["Straight", "Coily"] },
    { t: "slider", k: "beardFullness", label: "Facial hair fullness", ends: ["Patchy", "Full"] }] },
  { id: "glasses", label: "Glasses", ctl: [
    { t: "choice", k: "glasses", label: "Style", names: P.GLASSES },
    { t: "swatch", k: "frame", label: "Frame", colors: P.FRAMES, names: P.FRAME_NAMES },
    { t: "swatch", k: "tint", label: "Lens tint", colors: P.TINTS, names: P.TINT_NAMES },
    { t: "group", label: "Earrings" },
    { t: "choice", k: "earrings", label: "Earrings", names: P.EARRINGS }] },
  { id: "hat", label: "Hat", ctl: [
    { t: "choice", k: "hat", label: "Style", names: P.HATS },
    { t: "choice", k: "hatTurn", label: "Cap direction", names: ["Forward", "Backward"] },
    { t: "swatch", k: "hatColor", label: "Color", colors: P.HATC, names: P.HATC_NAMES }] },
  { id: "body", label: "Body", ctl: [
    { t: "choice", k: "shirtStyle", label: "Shirt style", names: P.SHIRT_STYLES },
    { t: "slider", k: "zip", label: "Zipper", ends: ["Open", "Closed"] },
    { t: "swatch", k: "shirt", label: "Shirt color", colors: P.SHIRT, names: P.SHIRT_NAMES },
    { t: "custom", label: "Custom color", mix: SHIRT_MIX },
    { t: "slider", k: "shoulders", label: "Shoulders", ends: ["Narrow", "Broad"] }] },
];
const SHAPE = new Set<PKey>(["head", "width", "length", "jaw", "chin", "cheeks", "ears", "stylize", "eyeSize", "eyeSpacing", "noseSize", "noseWidth", "mouthWidth", "lips", "upperLip", "lowerLip", "cupidBow", "lipDepth", "mouthCorners", "age", "shoulders", "ridge", "bridge", "jawAngle", "bridgeWidth", "noseProfile", "tipSize", "tipAngle", "tipDepth", "nostrils", "noseWings"]);
/** These only show with the mouth open, so moving one puts the tongue out. */
const TONGUE = new Set<PKey>(["mouthShine", "tongueLength", "tongueWidth", "tongueTip", "tongueColor"]);
/** These only show in a smile, so moving one holds it. */
const SMILE = new Set<PKey>(["smileWidth", "smileCurve"]);
const TEETH = new Set<PKey>(["enamel", "teethSize", "teethShape", "teethEven", "teethLength", "teethGap", "gums", "lowerTeeth"]);
const K_CUR = P.currentPersonKey, K_SLOTS = "broski-person-slots";
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export interface PersonDebug { edit(p: Partial<PersonParams>): void; get(): PersonParams; set(p: Partial<PersonParams>): void; link(): string; open(): void; close(): void; isOpen(): boolean; slots(): (string | null)[]; tab(id: string): void; wear(name: string, changes?: Partial<PersonParams>): void; wears(name: string, changes?: Partial<PersonParams>): boolean; edited(): boolean }

export function initPerson(scene: BroskiScene): PersonDebug {
  const ls = { get: (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } } };
  // where the look comes from: a share link wins, then the last look on this device, then the default
  let fromLink = false;
  let cur: PersonParams = (() => {
    const m = location.hash.match(/(?:^#|&)p=([A-Za-z0-9_-]+)/); if (m) { const d = P.decodePerson(m[1]); if (d) { fromLink = true; return d; } }
    const s = ls.get(K_CUR); const d = s ? P.decodePerson(s) : null; return d ?? P.startingPerson();
  })();
  scene.setPerson(cur);
  let undo: PersonParams | null = null;

  const hud = document.getElementById("hud") ?? document.body;
  const el = document.createElement("aside"); el.id = "person"; el.hidden = true; el.setAttribute("aria-label", "Person creator");
  el.innerHTML = '<div class="pc-top"><h2>People</h2>' +
    '<button type="button" class="pc-gallery" aria-expanded="false" aria-controls="portraits">Portraits</button><div class="pc-acts">' +
    '<button type="button" data-act="done" class="pc-done">Done</button>' +
    '<button type="button" data-act="random">Shuffle</button><button type="button" data-act="undo" hidden>Undo</button>' +
    '<button type="button" data-act="reset">Reset</button><button type="button" data-act="share">Share</button>' +
    '</div></div>' +
    '<div class="pc-ch pc-portraits" id="portraits" role="group" aria-label="Starting looks" hidden></div>' +
    '<div class="pc-lab">Camera view</div><div class="pc-focus" role="radiogroup" aria-label="Camera focus"></div>' +
    '<div class="pc-lab">Edit features</div><div class="pc-tabs" role="tablist" aria-label="Categories"></div><div class="pc-pane" role="tabpanel"></div>' +
    '<div class="pc-slots" role="group" aria-label="Saved looks"></div><input class="pc-link" type="text" readonly hidden aria-label="Share link">';
  hud.appendChild(el);
  // focus rings only for the keyboard: a pointer press marks the panel, a key press clears the mark
  el.addEventListener('pointerdown', () => { el.dataset.ptr = '1'; }, true); el.addEventListener('keydown', () => { delete el.dataset.ptr; }, true);
  const edit = document.createElement("button"); edit.id = "personedit"; edit.type = "button"; edit.hidden = true; edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></svg>Customize';
  hud.appendChild(edit);
  const $ = <T extends Element>(s: string): T => el.querySelector(s) as T;
  const tabsEl = $<HTMLElement>(".pc-tabs"), pane = $<HTMLElement>(".pc-pane"), focusEl = $<HTMLElement>(".pc-focus"), slotsEl = $<HTMLElement>(".pc-slots");
  const linkEl = $<HTMLInputElement>(".pc-link");


  // Use the generated four-column sheet instead of a WebGL scene per preview.
  const gallery = $<HTMLElement>("#portraits");
  const browse = $<HTMLButtonElement>(".pc-gallery");
  const looks = Object.entries(P.portraits);
  const sheets = Math.ceil(looks.length / 4);
  gallery.style.setProperty("--portrait-rows", String(sheets));
  // Keep the original sheet indices when omitting examples from both pickers.
  const buttons = looks.flatMap(([name, changes], i) => {
    if (name === "Inez" || name === "Cora") return [];
    const preset = P.clampPerson({ ...P.defaultPerson(), ...changes });
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.dataset.portrait = name;
    button.style.backgroundPosition = ((i % 4) / 3 * 100) + "% " + (Math.floor(i / 4) / Math.max(1, sheets - 1) * 100) + "%";
    const tile = document.createElement("button");
    tile.type = "button";
    tile.dataset.model = name;
    const image = document.createElement("span");
    image.className = "portrait-image";
    image.style.backgroundPosition = button.style.backgroundPosition;
    tile.append(image, name);
    tile.onclick = button.onclick = () => wear(preset);
    gallery.append(button);
    return { name, button, tile, preset };
  });
  const portrait = (name: string, changes?: Partial<PersonParams>) => P.clampPerson({ ...P.defaultPerson(), ...P.portraits[name], ...changes });
  const same = (look: PersonParams) => P.P_KEYS.every(key => look[key] === cur[key]);
  function wear(next: PersonParams) {
    if (same(next)) return;
    undo = { ...cur };
    apply(next, null, false);
    $<HTMLButtonElement>('[data-act="undo"]').hidden = false;
    syncAll();
  }
  // Both pickers share a preset, an undo point and the sprite coordinates.
  const library = document.getElementById("portrait-grid")!;
  const featured = [P.STARTING_PORTRAIT, "Robin", "Mei", "Mina", "Darius", "Zuri", "Vera"];
  const rank = (name: string) => featured.includes(name) ? featured.indexOf(name) : featured.length;
  const tiles = [...buttons].sort((a,b) => rank(a.name) - rank(b.name)).map(item => item.tile);
  library.style.setProperty("--portrait-rows", String(sheets));
  library.append(...tiles);
  const refreshLibrary = compactPicker(document.getElementById("portrait-toggle")!, tiles, 5, "portraits");
  // Both pickers and the Face slider use the same three ages.
  function ageChoices() {
    const group = document.createElement("div");
    group.className = "portrait-ages";
    group.setAttribute("role", "group");
    group.append(document.createTextNode(""));
    for (const age of P.PORTRAIT_AGES) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = String(age);
      b.onclick = () => {
        const john = P.portraitName(cur) === "John";
        apply({ ...cur, ...(john ? P.JOHN_AGES[age] : { age }) }, "age", false);
        const row = pane.querySelector<HTMLElement>('[data-key="age"]');
        if (row) syncRow(row, "age");
        if (john && tab === "hair") renderPane();
        renderSlots();
      };
      group.append(b);
    }
    return group;
  }
  const pickerAges = ageChoices(), faceAges = ageChoices();
  library.after(pickerAges);
  function syncAges(name: string | undefined) {
    const label = name ? name + " at" : "Age";
    for (const row of [pickerAges, faceAges]) {
      if (row.firstChild!.textContent !== label) {
        row.firstChild!.textContent = label;
        row.setAttribute("aria-label", name ? name + "’s age" : "Choose an age");
        P.PORTRAIT_AGES.forEach((age, i) => row.children[i].setAttribute("aria-label", label + " " + age));
      }
      P.PORTRAIT_AGES.forEach((age, i) => row.children[i].setAttribute("aria-pressed", String(cur.age === age)));
    }
  }
  function toggleGallery(show: boolean) {
    gallery.hidden = !show;
    browse.setAttribute("aria-expanded", String(show));
    // Move one row between gallery and Face so the editor never shows it twice.
    if (show) gallery.after(faceAges);
    else if (pane.dataset.tab === "face") pane.prepend(faceAges);
    else faceAges.remove();
    if (show) syncPortraits();
  }
  function syncPortraits() {
    const name = P.portraitName(cur);
    syncAges(name);
    const matches = (preset: PersonParams) => P.P_KEYS.every(k =>
      k === "age" || k === "ageLines" || k === "greyHair" || preset[k] === cur[k]);
    let custom = true, changed = false;
    for (const { button, tile, preset } of buttons) {
      const selected = name === button.dataset.portrait;
      if (selected) {
        custom = !matches(preset) && !(name === "John" && Object.values(P.JOHN_AGES).some(v => matches({ ...preset, ...v })));
      }
      if (tile.getAttribute("aria-pressed") === String(selected)) continue;
      changed = true;
      button.setAttribute("aria-pressed", String(selected));
      tile.setAttribute("aria-pressed", String(selected));
    }
    document.getElementById("custom-portrait")!.hidden = !custom;
    if (changed) refreshLibrary();
  }
  syncPortraits();
  browse.onclick = () => toggleGallery(gallery.hidden);

  let tab = "skin";
  const tabBtns = new Map<string, HTMLButtonElement>();
  for (const t of TABS) {
    const b = document.createElement("button"); b.type = "button"; b.role = "tab"; b.textContent = t.label; b.dataset.tab = t.id;
    b.addEventListener("click", () => selectTab(t.id)); tabsEl.appendChild(b); tabBtns.set(t.id, b);
  }
  const FOCUS: ["full" | "face" | "eyes" | "mouth", string][] = [["full", "Full"], ["face", "Face"], ["eyes", "Eyes"], ["mouth", "Mouth"]];
  const focusBtns = new Map<string, HTMLButtonElement>();
  const views = document.getElementById("views")!;
  const symbols = {
    full: "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM5 20c.8-8 13.2-8 14 0",
    face: "M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3m-8 0H5q-2 0-2-2v-3m5-7v1m8-1v1m-7 5q3 3 6 0",
    eyes: "M2 12Q12-2 22 12 12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
    mouth: "M2 12q6-7 10-4 4-3 10 4-10 13-20 0ZM2 12q10 2 20 0"
  };
  for (const [id, label] of FOCUS) {
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.textContent = label; b.dataset.focus = id;
    const view = document.createElement("button");
    view.type = "button";
    view.dataset.view = id;
    view.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[id]}"/></svg>`;
    view.append(label);
    view.onclick = b.onclick = () => {
      // Full is the reset on screen, so it recenters Tilt and Duo view too.
      if (id === "full") scene.recenterView();
      else scene.focus(scene.focusId === id ? "full" : id);
      syncFocus();
    };
    views.append(view);
    focusEl.appendChild(b);
    focusBtns.set(id, b);
  }
  const mouthViews = document.createElement("div");
  mouthViews.className = "pc-focus pc-angles";
  mouthViews.setAttribute("role", "group");
  mouthViews.setAttribute("aria-label", "Mouth view");
  const angles: [MouthView, string][] = [["front","Front"],["detail","Detail"],["left","Left"],["right","Right"]];
  for (const [id,label] of angles) {
    const button = document.createElement("button");
    button.type = "button"; button.dataset.angle = id; button.textContent = label;
    button.onclick = () => {
      scene.focus(scene.focusId === "mouth" && scene.mouthView === id ? "full" : "mouth", id);
      syncFocus();
    };
    mouthViews.append(button);
  }
  const noseViews = document.createElement("div");
  noseViews.className = "pc-focus pc-angles";
  noseViews.setAttribute("role", "group");
  noseViews.setAttribute("aria-label", "Nose view");
  for (const [id, label] of [["front","Front"],["left","Left"],["right","Right"],["below","Below"]] as [MouthView, string][]) {
    const button = document.createElement("button");
    button.type = "button"; button.dataset.angle = id; button.textContent = label;
    button.onclick = () => {
      scene.focus(scene.focusId === "nose" && scene.mouthView === id ? "full" : "nose", id);
      syncFocus();
    };
    noseViews.append(button);
  }
  function syncFocus(): void {
    for (const [id, b] of focusBtns) {
      const on = scene.focusId === id;
      b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on));
    }
    for (const b of views.querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(scene.focusId === b.dataset.view));
    }
    for (const [part, row] of [["mouth", mouthViews], ["nose", noseViews]] as const) for (const b of row.querySelectorAll("button")) {
      const on = scene.focusId === part && scene.mouthView === b.dataset.angle;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    }
  }
  syncFocus();
  scene.canvas.addEventListener("talk-frame", syncFocus);
  document.getElementById("view")?.addEventListener("broski-viewreset", () => { syncFocus(); });

  function selectTab(id: string): void {
    if (id !== "mouth") scene.stopSpeechPreview();
    toggleGallery(false);
    tab = id;
    // On phones a feature tab should never pull the camera into the face.
    // The explicit Camera view controls still let people inspect any detail.
    if (["hat", "hair", "body"].includes(id)) scene.focus("full");
    else if (!matchMedia("(max-width: 899px)").matches)
      scene.focus(["eyes", "brows"].includes(id) ? "eyes" : id === "mouth" || id === "nose" ? id : "face");
    syncFocus();
    renderPane();
    const scroll = el.closest<HTMLElement>(".panel-scroll");
    if (scroll && matchMedia("(max-width:899px)").matches) {
      // Keep the feature tabs and the first controls visible above the dock.
      scroll.scrollTop += tabsEl.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 4;
    }
  }
  tabsEl.addEventListener("keydown", e => {
    const step = ({ArrowLeft:-1, ArrowRight:1, ArrowUp:-5, ArrowDown:5} as Record<string,number>)[e.key];
    if (!step) return;
    e.preventDefault();
    selectTab(TABS[(TABS.findIndex(t => t.id === tab) + step + TABS.length) % TABS.length].id);
    tabBtns.get(tab)?.focus();
  });

  function unavailable(key: PKey): string {
    if ((key === "lipCoverage" || key === "lipFinish") && !cur.lipColor) return "Pick a shade";
    if (key === "hatTurn" && cur.hat !== 1) return "Baseball cap only";
    if (key === "hatColor" && !cur.hat) return "Choose a hat first";
    if (key === "earrings" && cur.hat === 3) return "The flight cap covers them";
    if ((key === "frame" || key === "tint") && !cur.glasses) return "Choose glasses first";
    if ((key === "beardLength" || key === "beardCurl" || key === "beardFullness") && !cur.beard) return "Choose facial hair first";
    if (key === "beardColor" && !cur.beard && !cur.stubble) return "Choose facial hair or add stubble";
    if (key === "highlight" && !cur.hair) return "Choose a hairstyle first";
    if (key === "hairColor" && !cur.hair && !cur.beard && !cur.stubble && cur.browColor) return "Choose hair or facial hair";
    return "";
  }

  let saveT = 0, autoEdges = false;
  function applyChoice(k: PKey, i: number): void {
    const next = { ...cur, [k]: i } as PersonParams;
    // Only preview laid edges with this style. Leave saved looks and manual edits alone.
    if (k === "hair" && cur.hair !== i) {
      if (autoEdges) next.edges = 0;
      autoEdges = P.HAIR_KEYS[i] === "pickfro" && !cur.edges;
      if (autoEdges) next.edges = 77;
    }
    if (k === "hat" && i === 3 && cur.hat !== 3) next.hatColor = 6;      // the flight cap starts in leather
    if (k === "glasses" && i === 4 && cur.tint === 0) next.tint = 1;      // sunglasses start tinted
    if (k === "glasses" && i !== 4 && cur.glasses === 4 && cur.tint === 1) next.tint = 0;
    apply(next, k, false);
  }
  function apply(next: PersonParams, k: PKey | null, live: boolean): void {
    if (!k || k === "edges") autoEdges = false;
    cur = P.clampPerson(next); scene.setPerson(cur, live && k !== null && SHAPE.has(k));
    syncPortraits(); syncLooks();
    clearTimeout(saveT); saveT = window.setTimeout(() => ls.set(K_CUR, P.encodePerson(cur)), 250);
    if (k) { undo = null; ($<HTMLButtonElement>('[data-act="undo"]')).hidden = true; }
  }
  // The engine clock also handles pauses and interruptions by live audio.
  let previewTimer = 0;
  function syncPreview(button: HTMLButtonElement): void {
    clearTimeout(previewTimer);
    const active = scene.previewingSpeech;
    if (active) previewTimer = window.setTimeout(() => syncPreview(button), 100);
    if (button.getAttribute("aria-pressed") === String(active)) return;
    button.setAttribute("aria-pressed", String(active));
    button.textContent = active ? "Stop preview" : "Preview speech · silent";
  }
  /** Each button sets several sliders at once. Moving one of them afterwards clears the highlight. */
  function lookRow(label: string, looks: Record<string, Partial<PersonParams>>): HTMLElement {
    const row = document.createElement("div"); row.className = "pc-row pc-choice pc-looks";
    const lab = document.createElement("div"); lab.className = "pc-lab"; lab.textContent = label;
    const g = document.createElement("div"); g.className = "pc-ch"; g.setAttribute("role", "group"); g.setAttribute("aria-label", label);
    for (const [name, set] of Object.entries(looks)) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = name; b.dataset.look = name;
      b.addEventListener("click", () => {
        apply({ ...cur, ...set }, Object.keys(set)[0] as PKey, false);
        for (const r of pane.querySelectorAll<HTMLElement>("[data-key]")) if (r.dataset.key! in set) syncRow(r, r.dataset.key as PKey);
        syncLooks(); renderSlots();
      });
      g.append(b);
    }
    row.append(lab, g);
    return row;
  }
  /** Any color, mixed with the browser's own picker. It is saved with the look. */
  function customColor(label: string, mix: Mix): HTMLElement {
    const row = document.createElement("label"); row.className = "pc-row pc-custom";
    row.innerHTML = '<span class="pc-lab"></span><span class="pc-mix"><input type="color"><output></output></span>';
    row.querySelector(".pc-lab")!.textContent = label;
    const input = row.querySelector("input")!;
    const pick = (live: boolean) => {
      const next = { ...cur, [mix.k]: mix.at };
      mix.rgb.forEach((k, i) => { next[k] = parseInt(input.value.slice(1 + 2*i, 3 + 2*i), 16); });
      apply(next, mix.k, live);
      syncRow($(`[data-key="${mix.k}"]`), mix.k); syncCustom(mix, row);
      if (!live) renderSlots();
    };
    input.addEventListener("input", () => pick(true)); input.addEventListener("change", () => pick(false));
    syncCustom(mix, row);
    return row;
  }
  function syncCustom(mix: Mix, row = pane.querySelector<HTMLElement>(".pc-custom")): void {
    if (!row) return;
    const on = cur[mix.k] === mix.at, input = row.querySelector("input")!;
    // Start from the shade in use, so mixing is a small step away from it.
    input.value = mix.hex(cur);
    row.classList.toggle("on", on);
    row.querySelector("output")!.textContent = on ? input.value.toUpperCase() : "Mix your own";
  }
  /** Shows one family of a long palette at a time. It opens on the shade in use, or on the portrait's skin. */
  function toneSwitch(label: string, tones: { label: string; shades: number[] }[], swatches: HTMLElement, k: PKey): HTMLElement {
    const bar = document.createElement("div"); bar.className = "pc-ch pc-tones";
    bar.setAttribute("role", "group"); bar.setAttribute("aria-label", label + ", by skin tone");
    const all = [...swatches.children] as HTMLElement[];
    const show = (at: number) => {
      [...bar.children].forEach((b, i) => { b.classList.toggle("on", i === at); b.setAttribute("aria-pressed", String(i === at)); });
      // The first swatch follows the skin, so it belongs to every family.
      swatches.replaceChildren(all[0], ...tones[at].shades.map(i => all[i]));
    };
    tones.forEach((tone, i) => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = tone.label; b.onclick = () => show(i);
      bar.append(b);
    });
    const skin = P.lipToneFor(cur.skin);
    show(!cur[k] || tones[skin].shades.includes(cur[k]) ? skin : tones.findIndex(tone => tone.shades.includes(cur[k])));
    return bar;
  }
  function syncLooks(): void {
    for (const b of pane.querySelectorAll<HTMLButtonElement>("[data-look]")) {
      const on = Object.entries(P.LIP_LOOKS[b.dataset.look!]).every(([k, v]) => cur[k as PKey] === v);
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    }
  }
  function renderPane(): void {
    scene.editingShirt = !el.hidden && tab === "body";
    for (const [id, b] of tabBtns) { const on = id === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }
    const t = TABS.find((x) => x.id === tab)!;
    pane.replaceChildren(); pane.dataset.tab = tab;
    if (tab === "face" && gallery.hidden) pane.append(faceAges);
    if (tab === "mouth" || tab === "nose") {
      const label = document.createElement("div");
      label.className = "pc-lab"; label.textContent = tab === "nose" ? "Nose view" : "Mouth view";
      const row = document.createElement("div"); row.className = "pc-row";
      row.append(label, tab === "nose" ? noseViews : mouthViews); pane.append(row);
      syncFocus();
    }
    for (const c of t.ctl) {
      if (c.t === "group") {
        const title = document.createElement("h3");
        title.className = "pc-group"; title.textContent = c.label;
        pane.append(title);
        continue;
      }
      if (c.t === "looks") { pane.append(lookRow(c.label, c.looks)); continue; }
      if (c.t === "custom") { pane.append(customColor(c.label, c.mix)); continue; }
      const row = document.createElement("div"); row.className = "pc-row pc-" + c.t; row.dataset.key = c.k;
      const lab = document.createElement("div"); lab.className = "pc-lab"; lab.textContent = c.label; row.appendChild(lab);
      if (c.t === "slider") {
        const out = document.createElement("output"); lab.appendChild(out);
        const inp = document.createElement("input"); inp.type = "range"; inp.min = String(P.pMin(c.k)); inp.max = String(P.pMax(c.k)); inp.value = String(cur[c.k]); inp.setAttribute("aria-label", c.label);
        const show = (): void => {
          syncRange(inp);
          const v = cur[c.k];
          if (c.k === "lipCoverage" || c.k === "lipGloss" || c.k === "zip" || c.k === "ageLines" || c.k === "greyHair") {
            out.textContent = v + "%";
            inp.setAttribute("aria-valuetext", out.textContent);
          } else {
            out.textContent = c.k !== "age" && c.ends ? (v < 34 ? c.ends[0] : v > 66 ? c.ends[1] : "Middle") + " " + v : String(v);
          }
        };
        show();
        inp.addEventListener("person-sync", show);
        inp.addEventListener("input", () => { apply({ ...cur, [c.k]: +inp.value }, c.k, true); show(); if (TONGUE.has(c.k)) scene.previewTongue(); else if (SMILE.has(c.k) || TEETH.has(c.k)) scene.holdSmile(TEETH.has(c.k)); });
        inp.addEventListener("change", () => {
          apply({ ...cur, [c.k]: +inp.value }, c.k, false);
          show();
          renderSlots();
        });
        inp.addEventListener("dblclick", () => { const d = P.startingPerson()[c.k]; inp.value = String(d); apply({ ...cur, [c.k]: d }, c.k, false); show(); renderSlots(); });
        // Stubble alone is enough to color, so its color rows unlock while it moves.
        if (c.k === "stubble") for (const type of ["input", "change", "dblclick"]) inp.addEventListener(type, () => {
          for (const k of ["beardColor", "hairColor"] as const) syncRow($('[data-key="' + k + '"]'), k);
        });
        row.appendChild(inp);
        if (c.ends) { const e = document.createElement("div"); e.className = "pc-ends"; e.innerHTML = "<span>" + c.ends[0] + "</span><span>" + c.ends[1] + "</span>"; row.appendChild(e); }
      } else if (c.t === "swatch") {
        const g = document.createElement("div"); g.className = "pc-sw"; g.setAttribute("role", "radiogroup"); g.setAttribute("aria-label", c.label);
        c.colors.forEach((col, i) => {
          const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.dataset.v = String(i);
          b.setAttribute("aria-label", c.names[i]); b.title = c.names[i];
          if (col) b.style.setProperty("--c", col); else b.classList.add("none");
          b.innerHTML = col ? CHECK : '<span class="pc-x">' + (c.none === "Match hair" ? "Hair" : c.none === "Natural" ? "Bare" : c.none === "Match skin" ? "Skin" : "Off") + "</span>" + CHECK;
          // Bare lips are two shades, so the swatch shows the upper over the lower.
          if (col && c.lower) { const half = document.createElement("i"); half.style.background = c.lower[i]; b.prepend(half); }
          if (col && lum(col) > 0.72) b.classList.add("light");
          b.addEventListener("click", () => {
            apply({ ...cur, [c.k]: i }, c.k, false);
            syncRow(row, c.k);
            // Keep focus and scroll position while comparing shades.
            for (const mix of [HAIR_MIX, EYE_MIX, SHIRT_MIX]) if (c.k === mix.k) syncCustom(mix);
            if (c.k === "lipColor") for (const k of ["lipCoverage", "lipFinish"] as const) syncRow($('[data-key="' + k + '"]'), k);
            renderSlots();
          });
          g.appendChild(b);
        });
        if (c.tones) row.append(toneSwitch(c.label, c.tones, g, c.k));
        row.appendChild(g);
      } else {
        const g = document.createElement("div"); g.className = "pc-ch"; g.setAttribute("role", "radiogroup"); g.setAttribute("aria-label", c.label);
        c.names.forEach((n, i) => {
          const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.dataset.v = String(i); b.textContent = n;
          b.addEventListener("click", () => {
            applyChoice(c.k, i);
            // Keep the selected button focused while comparing expressions.
            if (c.k === "hair" || c.k === "hairPart" || c.k === "beard" || c.k === "shirtStyle") {
              for (const r of pane.querySelectorAll<HTMLElement>("[data-key]")) syncRow(r, r.dataset.key as PKey);
              syncGroups();
              renderSlots();
            } else if (c.k === "smile" || c.k === "speech" || c.k === "teeth" || c.k === "lipFinish") {
              syncRow(row, c.k);
              renderSlots();
              if (c.k === "smile") scene.previewSmile();
              if (c.k === "teeth") scene.holdSmile(true);
            } else syncAll();
          });
          g.appendChild(b);
        });
        if (c.groups) {
          // A long list folds into families. The one in use starts open.
          g.className = "pc-folds";
          const all = [...g.children];
          for (const { label, styles } of c.groups) {
            const fold = document.createElement("details"), title = document.createElement("summary"), list = document.createElement("div");
            fold.name = "pc-" + c.k; fold.open = styles.includes(cur[c.k]);
            title.textContent = label;
            list.className = "pc-ch"; list.append(...styles.map(i => all[i]));
            fold.append(title, list); g.append(fold);
          }
        }
        row.appendChild(g);
      }
      if (c.k === "speech") {
        const preview = document.createElement("button");
        preview.type = "button";
        preview.className = "pc-preview";
        syncPreview(preview);
        preview.onclick = () => {
          if (!scene.previewSpeech()) toast("Pause Talk or Copy face to preview speech.");
          syncPreview(preview);
        };
        row.appendChild(preview);
      }
      pane.appendChild(row); syncRow(row, c.k);
      // Expression lines use the session's lighting settings, outside saved portrait data.
      if (c.k === "complexion" && scene.portraitLight) {
        const light = scene.portraitLight;
        const lines = document.createElement("div");
        lines.className = "pc-row pc-slider";
        lines.innerHTML = '<div class="pc-lab">Expression lines<output></output></div><input type="range" min="0" max="100" aria-label="Expression lines">';
        const input = lines.querySelector("input")!;
        const output = lines.querySelector("output")!;
        const show = () => {
          syncRange(input);
          output.textContent = input.value + "%";
          input.setAttribute("aria-valuetext", output.textContent);
        };
        input.value = String(Math.round(light.wrinkles * 100));
        input.oninput = () => { light.wrinkles = input.valueAsNumber / 100; show(); };
        input.ondblclick = () => { input.value = "0"; light.wrinkles = 0; show(); };
        show();
        pane.append(lines);
      }
    }
    syncLooks(); syncGroups();
    pane.appendChild(slotsEl);   // saved looks sit at the end of every tab, so the sliders get the room on a phone
  }
  function syncRow(row: HTMLElement, k: PKey): void {
    const reason = unavailable(k);
    // Most cuts use only a few of these, so the others stay out of the way.
    row.hidden = k === "zip" ? cur.shirtStyle !== P.ZIP_UP : P.HAIR_USES[k]?.(P.HAIR_KEYS[cur.hair]) === false;
    const shades: Partial<Record<PKey, string>> = { shirt: P.SHIRT_NAMES[cur.shirt] ?? "Custom", lipColor: P.LIP_NAMES[cur.lipColor], lipNatural: P.BARE_LIP_NAMES[cur.lipNatural],
      hairColor: P.HAIR_NAMES[cur.hairColor] ?? "Custom", eyeColor: P.EYE_NAMES[cur.eyeColor] ?? "Custom", beardColor: P.HAIR_NAMES[cur.beardColor-1] ?? "Match hair", highlight: P.HIGHLIGHT_NAMES[cur.highlight], hair: P.HAIR_STYLES[cur.hair] };
    if (shades[k]) {
      const lab = row.querySelector(".pc-lab")!;
      const shade = lab.querySelector("output") ?? document.createElement("output");
      shade.textContent = shades[k]!;
      lab.append(shade);
    }
    row.classList.toggle("pc-inactive", !!reason);
    row.querySelector(".pc-lab small")?.remove();
    for (const ctl of row.querySelectorAll<HTMLInputElement|HTMLButtonElement>("input, button")) ctl.disabled = !!reason;
    if (reason) {
      const note = document.createElement("small"); note.textContent = reason;
      row.querySelector(".pc-lab")!.append(note);
    }
    for (const b of row.querySelectorAll<HTMLButtonElement>("[data-v]")) { const on = !reason && +b.dataset.v! === cur[k]; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); }
    const inp = row.querySelector<HTMLInputElement>("input[type=range]"); if (inp && +inp.value !== cur[k]) { inp.value = String(cur[k]); inp.dispatchEvent(new Event("person-sync")); }
  }
  /** A heading goes when everything under it is hidden. */
  function syncGroups(): void {
    for (const title of pane.querySelectorAll<HTMLElement>(".pc-group")) {
      let row = title.nextElementSibling as HTMLElement | null, shown = false;
      for (; row && !row.classList.contains("pc-group"); row = row.nextElementSibling as HTMLElement | null) shown ||= !row.hidden;
      title.hidden = !shown;
    }
  }
  function syncAll(): void { renderPane(); renderSlots(); }

  // ----- saved looks -----
  const slots = (): (string | null)[] => { try { const a = JSON.parse(ls.get(K_SLOTS) ?? "[]"); return [0, 1, 2].map((i) => (typeof a[i] === "string" && P.decodePerson(a[i]) ? a[i] : null)); } catch { return [null, null, null]; } };
  function renderSlots(): void {
    const s = slots(); slotsEl.innerHTML = '<div class="pc-lab">Saved looks</div>';
    const g = document.createElement("div"); g.className = "pc-slotg";
    s.forEach((code, i) => {
      const cell = document.createElement("div"); cell.className = "pc-slot" + (code ? " full" : "");
      const saved = code && P.decodePerson(code);
      const same = !!saved && P.encodePerson(saved) === P.encodePerson(cur);
      cell.innerHTML = '<span class="pc-sn">' + (i + 1) + "</span>";
      const sv = document.createElement("button"); sv.type = "button"; sv.textContent = "Save"; sv.dataset.slot = String(i); sv.dataset.op = "save";
      const ld = document.createElement("button"); ld.type = "button"; ld.textContent = same ? "Loaded" : "Load"; ld.disabled = !code || same; ld.dataset.slot = String(i); ld.dataset.op = "load";
      if (same) cell.classList.add("on");
      sv.addEventListener("click", () => { const a = slots(); a[i] = P.encodePerson(cur); ls.set(K_SLOTS, JSON.stringify(a)); toast("Saved to look " + (i + 1)); renderSlots(); });
      ld.addEventListener("click", () => { const c = slots()[i]; const d = c ? P.decodePerson(c) : null; if (d) { apply(d, null, false); syncAll(); toast("Look " + (i + 1) + " loaded"); } });
      const copy = document.createElement("button");
      copy.type = "button";
      copy.textContent = "Copy link";
      copy.disabled = !code;
      copy.dataset.slot = String(i);
      copy.dataset.op = "copy";
      copy.setAttribute("aria-label", "Copy link for saved look " + (i + 1));
      copy.addEventListener("click", () => {
        const stored = slots()[i];
        if (stored) void share(stored);
        else renderSlots();
      });
      cell.append(sv, ld, copy); g.appendChild(cell);
    });
    slotsEl.appendChild(g);
  }

  // ----- top actions -----
  let resetArm = 0;
  el.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-act]"); if (!b) return;
    const act = b.dataset.act;
    if (act === "random") { undo = { ...cur }; apply(P.randomPerson(), null, false); ($<HTMLButtonElement>('[data-act="undo"]')).hidden = false; syncAll(); }
    else if (act === "undo" && undo) { apply(undo, null, false); undo = null; b.hidden = true; syncAll(); }
    else if (act === "reset") {
      if (b.classList.contains("armed")) { clearTimeout(resetArm); b.classList.remove("armed"); b.textContent = "Reset"; undo = { ...cur }; apply(P.startingPerson(), null, false); ($<HTMLButtonElement>('[data-act="undo"]')).hidden = false; syncAll(); toast("Person reset"); }
      else { b.classList.add("armed"); b.textContent = "Tap again"; resetArm = window.setTimeout(() => { b.classList.remove("armed"); b.textContent = "Reset"; }, 2600); }
    }
    else if (act === "share") share();
    else if (act === "done") close();
  });
  function link(code = P.encodePerson(cur)): string { return location.origin + location.pathname + "?style=person#p=" + code + "&l=r"; }
  async function share(code?: string): Promise<void> {
    const url = link(code);
    try { await navigator.clipboard.writeText(url); linkEl.hidden = true; toast("Link copied. It opens this exact person."); }
    catch { linkEl.value = url; linkEl.hidden = false; linkEl.focus(); linkEl.select(); toast("Copy the link below to share this person."); }
  }

  // ----- open, close, framing -----
  // One Background control serves both screens: it sits above Camera view in whichever one is showing.
  const background = document.getElementById("look-background")!;
  function placeBackground(here: boolean): void {
    (here ? focusEl.previousElementSibling! : document.getElementById("look-camera")!).before(background);
  }
  function open(): void {
    if (scene.styleId !== "person") return;
    el.hidden = false; edit.hidden = true; document.body.classList.add("person-edit"); placeBackground(true); renderPane(); renderSlots(); syncFocus();
    el.dispatchEvent(new Event("editoropen"));
  }
  function close(): void {
    scene.editingShirt = false;
    scene.stopSpeechPreview();
    clearTimeout(previewTimer);
    toggleGallery(false);
    el.hidden = true; document.body.classList.remove("person-edit"); placeBackground(false); linkEl.hidden = true;
    edit.hidden = scene.styleId !== "person";
    if (scene.focusId !== "full") scene.focus("full");
    syncFocus();
    el.dispatchEvent(new Event("editorclose"));
  }
  edit.addEventListener("click", open);

  // another mode takes the screen: the creator steps aside (Edit person brings it back)
  new MutationObserver(() => {
    const b = document.body.classList;
    if (!el.hidden && (b.contains("demo-on") || b.contains("emote-on") || b.contains("typing"))) close();
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  const prev = scene.onChange;
  let lastStyle = scene.styleId;
  scene.onChange = () => {
    prev?.();
    if (scene.styleId !== lastStyle) { lastStyle = scene.styleId; syncFocus(); if (scene.styleId !== "person") { if (!el.hidden) close(); edit.hidden = true; } else if (el.hidden) edit.hidden = false; }
  };
  edit.hidden = scene.styleId !== "person";
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !el.hidden && !document.body.classList.contains("clean")) { const t = e.target as HTMLElement; if (t && t.tagName === "INPUT" && (t as HTMLInputElement).type === "text") return; close(); } });
  if (fromLink && scene.styleId !== "person") (document.querySelector('#styles button[data-style="person"]') as HTMLButtonElement | null)?.click();

  const dbg: PersonDebug = {
    edit: patch => {
      const keys = Object.keys(patch) as PKey[];
      if (keys.length === 1) applyChoice(keys[0],patch[keys[0]]!);
      else apply({ ...cur, ...patch }, keys[0], false);
      if (!el.hidden) syncAll();
    },
    get: () => ({ ...cur }), set: (p) => { apply({ ...cur, ...p } as PersonParams, null, false); if (!el.hidden) syncAll(); }, link,
    open, close, isOpen: () => !el.hidden, slots, tab: selectTab,
    wear: (name, changes) => wear(portrait(name, changes)),
    wears: (name, changes) => same(portrait(name, changes)),
    edited: () => !Object.keys(P.portraits).some(name => same(portrait(name))),
  };
  (window as unknown as { broskiPerson: PersonDebug }).broskiPerson = dbg;
  return dbg;
}
function lum(hex: string): number { const v = parseInt(hex.slice(1), 16); return (0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)) / 255; }
