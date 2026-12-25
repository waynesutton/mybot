import type { BroskiScene, ColorKey } from "./engine";
import type { AvatarFacts } from "../shared/avatar-context";
import { TABS } from "./person-ui";
import * as P from "./person-params";
import type { PKey, PersonParams } from "./person-params";

type Colors = Partial<Record<ColorKey, string>>;
export interface LookEditor {
  visi(): URLSearchParams;
  person(p: Partial<PersonParams>): void;
  colors(values: Colors, mood: boolean): void;
}

const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[-,!?\.]+/g, " ")
    .replace(/\bcolour/g, "color")
    .replace(/\bgray\b/g, "grey")
    .replace(/\bblond\b/g, "blonde")
    .replace(/\s+/g, " ")
    .trim();
const words = (key: string) => clean(key.replace(/([A-Z])/g, " $1"));
const shades: Record<string, string> = {
  black: "#101010",
  white: "#ffffff",
  grey: "#808080",
  red: "#ff0000",
  orange: "#ff8000",
  yellow: "#ffff00",
  green: "#008000",
  lime: "#00ff00",
  teal: "#008080",
  blue: "#0000ff",
  navy: "#000080",
  pink: "#ff69b4",
  brown: "#804020",
  gold: "#ffd700",
  silver: "#c0c0c0",
  cyan: "#00ffff",
  "light blue": "#87ceeb",
  "dark blue": "#00008b",
  "dark brown": "#402010",
  "dark green": "#004020",
  purple: "#800080",
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function colorName(hex: string) {
  const channels = rgb(hex);
  const distance = (name: string) => rgb(shades[name]).reduce((d, n, i) => d + (channels[i] - n) ** 2, 0);
  const name = Object.keys(shades).reduce((a, b) => (distance(a) < distance(b) ? a : b));
  return name + (distance(name) ? " (" + hex + ")" : "");
}

// Derive choices and ranges from the editor so new controls are readable by default.
const fields = TABS.flatMap((t) => t.ctl.flatMap((c) => ("k" in c ? [c] : [])));
const aliases: Partial<Record<PKey, string[]>> = {
  skin: ["skin tone", "skin color", "face color", "complexion color"],
  hair: ["hair style", "hairstyle", "haircut"],
  eyeColor: ["eyes", "eye", "irises"],
  lipColor: ["lips", "lipstick", "mouth color", "lipstick color"],
  lips: ["lip fullness", "lip size"],
  shirt: ["shirt color", "top", "clothes"],
  brow: ["eyebrows", "brows", "brow style"],
  browColor: ["eyebrow color", "eyebrows color", "brows color"],
  enamel: ["teeth color"],
  lipGloss: ["glossiness"],
  noseWidth: ["nostril width"],
  lashLength: ["eyelashes", "lashes"],
  noseSize: ["nose"],
  beard: ["facial hair"],
  hat: ["headwear"],
  frame: ["glasses color", "frame color"],
  tint: ["lens tint"],
  hairColor: ["hair"],
  hairVolume: ["hair thickness"],
  lipFinish: ["lipstick finish"],
  lashVolume: ["lash thickness"],
  mouthWidth: ["mouth size"],
  teethGap: ["tooth gap"],
  lipNatural: ["natural lips"],
  hairPart: ["part"],
};
function findField(name: string) {
  return (
    fields.find((c) => aliases[c.k]?.includes(name)) ??
    fields.find((c) => words(c.k) === name) ??
    fields.find((c) => !/^(color|style|shape|size|width|length|height|finish|tone)$/.test(name) && clean(c.label) === name)
  );
}
function value(p: PersonParams, key: PKey): string {
  const field = fields.find((c) => c.k === key);
  const n = p[key];
  if (key === "eyeColor" && n === P.CUSTOM_EYE) return colorName(P.eyeHex(p));
  if (key === "shirt" && n === P.CUSTOM_SHIRT) return colorName(P.shirtHex(p));
  if (key === "hairColor" && n === P.CUSTOM_HAIR) return colorName(P.hairHex(p));
  if (key === "lipColor" && !n) return p.lipNatural ? P.BARE_LIP_NAMES[p.lipNatural] : "natural, matched to my skin";
  if ((key === "browColor" || key === "beardColor") && !n) return value(p, "hairColor");
  if (field && "names" in field) return field.names[n]?.toLowerCase() ?? String(n);
  if (key === "age") return String(n);
  const ends = field && "ends" in field && field.ends;
  const hint = ends && (n < 35 || n > 65) ? " (" + ends[Number(n > 65)].toLowerCase() + ")" : "";
  return n + " out of 100" + hint;
}
function personFacts(p: PersonParams): AvatarFacts {
  const v = (key: PKey) => value(p, key);
  const highlights = p.highlight ? " with " + v("highlight") + " highlights" : "";
  return {
    portrait: P.portraitName(p) ?? "custom People portrait",
    ageSetting: v("age"),
    skinTone: v("skin"),
    hair: p.hair ? v("hairColor") + " " + v("hair") + highlights : "bald",
    eyes: v("eyeColor"),
    lips: v("lipColor") + (p.lipColor ? " " + v("lipFinish") : ""),
    shirt: v("shirt") + " " + v("shirtStyle"),
    glasses: p.glasses ? v("frame") + " " + v("glasses") + " with " + v("tint") + " lenses" : "none",
    hat: p.hat ? v("hatColor") + " " + v("hat") + (p.hat === 1 ? " worn " + v("hatTurn") : "") : "none",
    earrings: v("earrings"),
    facialHair: p.beard ? v("beardColor") + " " + v("beard") : p.stubble ? "stubble" : "none",
  };
}

function personAnswer(p: PersonParams, name: string): string | undefined {
  const v = (k: PKey) => value(p, k);
  const hair = p.hair ? v("hairColor") + " " + v("hair") + " hair" : "no hair";
  if (name === "nose") return "My nose length is " + p.noseSize + " and width is " + p.noseWidth + " out of 100.";
  if (name === "teeth color") return "My teeth brightness is " + v("enamel") + ".";
  if (name === "lip style")
    return (
      Object.entries(P.LIP_LOOKS).find(([, look]) => P.P_KEYS.every((k) => look[k] === undefined || look[k] === p[k]))?.[0] ??
      "I'm using a custom lip style."
    );
  if (name === "freckles" && !p.freckles) return "I don't have freckles.";
  if (name === "look")
    return "I have " + v("skin") + " skin, " + v("eyeColor") + " eyes and " + hair + ". My shirt is " + v("shirt") + ".";
  if (name === "outfit")
    return (
      "I'm wearing a " +
      v("shirt") +
      " " +
      v("shirtStyle") +
      " shirt" +
      (p.glasses ? " with " + v("frame") + " " + v("glasses") + " glasses" : "") +
      (p.hat ? " and a " + v("hatColor") + " " + v("hat") : "") +
      "."
    );
  if (name === "mouth" || name === "lips")
    return (
      "My lips are " +
      v("lipColor") +
      (p.lipColor ? " with a " + v("lipFinish") + " finish" : "") +
      ". Lip fullness is " +
      p.lips +
      " out of 100, and mouth width is " +
      p.mouthWidth +
      "."
    );
  if (name === "face")
    return "My skin tone is " + v("skin") + ". My face width is " + p.width + " and length is " + p.length + " out of 100.";
  if (name === "hair" || name === "hair color") return p.hair ? "I have " + hair + "." : "I'm bald.";
  if (name === "tongue") return "My tongue length is " + p.tongueLength + " and width is " + p.tongueWidth + " out of 100.";
  if (name === "eyebrows color" || name === "brows color") return "My eyebrows are " + v("browColor") + ".";
  if (name === "age") return "My age is set to " + p.age + ".";
  const field = findField(name);
  if (!field) return;
  if (["frame", "tint", "glasses"].includes(field.k) && !p.glasses) return "I'm not wearing glasses.";
  if (["hatColor", "hatTurn", "hat"].includes(field.k) && !p.hat) return "I'm not wearing a hat.";
  if (field.k.startsWith("beard") && !p.beard) return "I don't have a beard.";
  if (field.k === "eyeColor") return "My eyes are " + v(field.k) + ".";
  if (field.k === "lipColor") return "My lips are " + v(field.k) + ".";
  if (field.k === "shirt") return "My shirt is " + v(field.k) + ".";
  return "My " + name + " " + (/[^s]s$/.test(name) ? "are " : "is ") + v(field.k) + ".";
}

function change(p: PersonParams, name: string, arg: string): Partial<PersonParams> | undefined {
  const more = /^(?:bigger|larger|wider|fuller|thicker|longer|higher|more|smaller|narrower|thinner|shorter|lower|less|glossier)$/;
  const numeric = more.test(arg) || /^\d+%?$/.test(arg);
  const sizes: Record<string, string> = {
    lips: "lip fullness",
    mouth: "mouth width",
    eyes: "eye size",
    nose: "nose size",
    hair: "hair volume",
    teeth: "teeth size",
    tongue: "tongue length",
  };
  if (arg === "glossier" && name === "lips") name = "lip gloss";
  if (numeric && Object.hasOwn(sizes, name)) name = sizes[name];
  if (name === "hair" && P.HAIR_STYLES.some((n) => clean(n) === arg)) name = "hair style";
  if (name === "shirt" && P.SHIRT_STYLES.some((n) => clean(n) === arg)) name = "shirt style";
  if (name === "lip style") return Object.entries(P.LIP_LOOKS).find(([k]) => clean(k) === arg)?.[1];
  const c = findField(name);
  if (!c) return;
  const k = c.k;
  if (c.t === "slider") {
    const delta = /^(smaller|narrower|thinner|shorter|lower|less)$/.test(arg) ? -10 : 10;
    const n = more.test(arg) ? p[k] + delta : Number(arg.replace(/%$/, ""));
    if (!Number.isInteger(n) || n < P.pMin(k) || n > P.pMax(k)) return;
    return { [k]: n };
  }
  const index = c.names.findIndex((n) => clean(n) === arg);
  if (index >= 0) return { [k]: index, ...(k === "lipNatural" && { lipColor: 0 }) };
  const hex = (Object.hasOwn(shades, arg) ? shades[arg] : undefined) ?? (/^#[a-f0-9]{6}$/.test(arg) ? arg : undefined);
  if (!hex) return;
  const [r, g, b] = rgb(hex);
  if (k === "shirt") return { shirt: P.CUSTOM_SHIRT, shirtRed: r, shirtGreen: g, shirtBlue: b };
  if (k === "eyeColor") return { eyeColor: P.CUSTOM_EYE, eyeRed: r, eyeGreen: g, eyeBlue: b };
  if (k === "hairColor") return { hairColor: P.CUSTOM_HAIR, hairRed: r, hairGreen: g, hairBlue: b };
}

function question(s: string): string | undefined {
  if (/^(?:which|what) (?:bot|avatar|character|portrait) (?:are you|is selected|did i (?:choose|pick|select))$/.test(s)) return "portrait";
  // Spoken questions often put the garment before the verb, with no "your".
  s = s
    .replace(/^(?:which color|what colors|what(?:s| is) the color of) /, "what color ")
    .replace(
      /^what color (?:(?:is|are) )?(?:the )?(.+?) (?:that )?(?:(?:do )?you have on|have you got on|are you wearing|youre wearing|you are wearing)$/,
      "what color is your $1",
    )
    .replace(/^what color is your (?:t shirt|top)$/, "what color is your shirt");
  const about = s.match(
    /^(?:what (?:do|does) your (.+) look like|(?:do you have|are you wearing) (?:a |any )?(.+)|what (?:kind|type|style) of (.+) (?:do you have|are you wearing))$/,
  );
  if (about) return about[1] ?? about[2] ?? about[3];
  const dimension = s.match(/^how (big|wide|full|long|thick|large) (?:is|are) your (.+)$/);
  if (dimension) {
    const [, adjective, part] = dimension;
    if (part === "lips") return "lip fullness";
    if (part === "mouth") return "mouth width";
    if (part === "eyes") return "eye size";
    if (part === "nose") return adjective === "wide" ? "nose width" : "nose length";
    if (part === "tongue") return adjective === "wide" ? "tongue width" : "tongue length";
    return part;
  }
  if (/^(?:describe yourself|what do you look like|describe your (?:look|appearance)|what color are you)$/.test(s)) return "look";
  if (/^(?:what are you wearing|what do you have on|describe your outfit)$/.test(s)) return "outfit";
  if (s === "how old are you") return "age";
  if (/^what (?:mood|style) are you (?:in|using)$/.test(s)) return s.split(" ")[1];
  if (/^what voice are you using$/.test(s)) return "voice";
  const m = s.match(
    /^(?:what(?:s| is| are| was| were)?(?: the)?(?: (color|shade|style|shape|size))?(?: is| are| was| were| of)?|describe|tell me about) your (.+?)(?: like| before| set to)?$/,
  );
  if (!m) return;
  if (m[2].includes(" and ")) return m[2];
  const feature = m[2].replace(/^(?:eyes|lips)$/, (n) => (m[1] ? n.slice(0, -1) : n));
  const detail = m[1] === "shade" ? "color" : m[1];
  if (detail === "color" && feature === "glasses") return "frame color";
  return detail ? feature + " " + detail : feature;
}

const botParts: Record<string, ColorKey> = {
  face: "headMid",
  head: "headMid",
  skin: "headMid",
  body: "body",
  neck: "neck",
  eye: "eye",
  eyes: "eye",
  glow: "glow",
  background: "bg",
  "head start": "headStart",
  "head end": "headEnd",
  haze: "haze",
};
function botKey(scene: BroskiScene, name: string) {
  const part = name.replace(/ color$/, "");
  if (scene.styleId === "orrivu" && part === "head line") return "glow";
  if (!Object.hasOwn(botParts, part)) return;
  const key = botParts[part];
  if (scene.styleId === "orrivu" && (key === "body" || key === "glow")) return key;
  if (key === "bg" || (key === "eye" && scene.styleId === "visor")) return key;
  if (!scene.orbOn && ["clay", "broski", "feelings"].includes(scene.styleId)) return key;
}
function botAnswer(scene: BroskiScene, name: string) {
  const style = scene.styleDef.name;
  if (scene.styleId === "2x" && /^(outfit|shirt|shirt color)$/.test(name))
    return "My knit suit is " + scene.twoxOptions.knit + ".";
  if (name === "mouth" || name === "lips" || name === "lip color")
    return scene.mouthOn ? "My mouth is visible. Lip settings are available in People." : "My mouth isn't visible in this look.";
  const part = name === "look" ? "face" : name;
  const key = botKey(scene, part);
  if (key) {
    const c = scene.getColors();
    if (scene.styleId === "orrivu" && key === "glow") return "My head line is " + colorName(scene.orrivuLine) + ".";
    if (key === "headMid" && /^(face|head|skin)/.test(part)) {
      const colors = [...new Set([c.headStart, c.headMid, c.headEnd].map(colorName))];
      return "My face uses " + colors.join(", ") + ".";
    }
    return "My " + part + (part === "eyes" ? " are " : " is ") + colorName(c[key]) + ".";
  }
  if (/^(look|face|body|head|skin|eyes?)( color)?$/.test(name)) {
    if (["alloy", "baymax", "aumi", "visor"].includes(scene.styleId))
      return scene.styleDef.blurb.split(". ")[0].replace(/\.$/, "") + ".";
    if (scene.orbOn) return "I'm using the Orb palette.";
    if (scene.styleId === "lumi") return "My Lumi shape is " + scene.lumiOptions.shape + " in " + scene.lumiOptions.colour + ".";
    if (scene.styleId === "2x")
      return "I'm wearing " + scene.twoxOptions.knit + " knit with " + scene.twoxOptions.front + " on the front.";
    if (scene.styleId === "sila") return "My palette is " + scene.silaOptions.palette + ".";
    return "I'm using " + (scene.orbOn ? "Orb" : style) + ". I don't have a separate face color control.";
  }
  if (findField(name) || name === "outfit" || name === "tongue") return "I don't have that People setting in " + style + ".";
}

// Use the same style-specific choices and persistence handlers as Customize.
function optionGroup(scene: BroskiScene, name: string) {
  const id = scene.styleId;
  const color = /^(?:face|head|body|skin|knit|palette|color)(?: color)?$/.test(name);
  const key =
    id === "lumi"
      ? color
        ? "colour"
        : name === "shape"
          ? name
          : null
      : id === "sila"
        ? color
          ? "palette"
          : ["spikes", "chamber"].includes(name)
            ? name
            : null
        : id === "2x"
          ? color
            ? "knit"
            : ["front", "ears"].includes(name)
              ? name
              : null
          : null;
  if (!key) return;
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("#" + (id === "2x" ? "twox" : id) + "-options [data-" + key + "]")];
  const current = buttons.find((b) => b.getAttribute("aria-pressed") === "true");
  return current && { key, buttons, current };
}

type Entry = { style: string; valid(): boolean; undo(): void; previous?: PersonParams };
export function talkLook(scene: BroskiScene, editor: LookEditor, voice: () => string) {
  const history: Entry[] = [];
  const visiCharacter = () => document.querySelector<HTMLSelectElement>("#visi-character")?.value;
  // Read at send time. Pick, shared links and Customize can all change the look between turns.
  function context(copyFaceOn = false): AvatarFacts {
    // Copy face can drive both the selected mood and the Feelings palette.
    // Only the existing face-sharing control may send a camera-derived hint.
    const tracking = copyFaceOn || !!scene.feelingMix();
    const base = {
      mood: tracking ? undefined : scene.selectedMood ?? "neutral",
      voice: voice(),
      background: document.getElementById("bgname")?.textContent ?? undefined,
    };
    if (base.background === "Off") base.background = colorName(scene.getColors().bg);
    const mouth = scene.mouthOn ? "on" : "off";
    switch (scene.styleId) {
      case "orrivu": {
        const c = scene.getColors();
        return { ...base, body: colorName(c.body), glow: tracking ? undefined : colorName(scene.orrivuLine), eyes: scene.orrivuEyes ? "on" : "off", mouth };
      }
      case "person": return { ...base, ...personFacts(scene.getPerson()) };
      case "visi": {
        const parts = editor.visi();
        const tint = parts.get("tint");
        const palette = !tracking && parts.get("palette");
        if (!parts.has("head")) return base;
        return {
          ...base, character: visiCharacter() || "custom", form: parts.get("form") ?? "figure",
          head: parts.get("head") ?? undefined, body: parts.get("body") ?? undefined,
          tint: tint ? colorName("#" + tint) : "none",
          palette: palette ? palette.split(",").map(colorName).join(", ") : "follows mood",
          hue: parts.get("hue") ?? undefined,
        };
      }
      case "lumi": {
        const { shape, colour, glow } = scene.lumiOptions;
        return { ...base, shape, color: colour, glow: glow ? "on" : "off", mouth };
      }
      case "sila": {
        const { palette, chamber, spikes, waves, mirror } = scene.silaOptions;
        return { ...base, palette, chamber, spikes, waves: waves ? "on" : "off", mirror: mirror ? "on" : "off" };
      }
      case "2x": {
        const { knit, front, ears } = scene.twoxOptions;
        return { ...base, knit, front, earLights: ears };
      }
      case "visor": return { ...base, eyes: colorName(scene.getColors().eye), mouth };
      case "broski":
      case "feelings":
      case "clay": {
        if (scene.orbOn) return { ...base, variant: "orb", mouth };
        if (tracking && scene.moodColoursOn) return { ...base, mouth, palette: "follows mood" };
        const c = scene.getColors();
        return {
          ...base, variant: scene.flatOn ? "joystick" : undefined, mouth,
          head: [...new Set([c.headStart, c.headMid, c.headEnd].map(colorName))].join(", "),
          neck: colorName(c.neck), glow: colorName(c.glow), haze: colorName(c.haze),
          eyes: colorName(c.eye), body: colorName(c.body), palette: scene.moodColoursOn ? "follows mood" : "fixed",
        };
      }
      default: return base;
    }
  }
  function push(entry: Omit<Entry, "style">) {
    history.push({ ...entry, style: scene.savedStyle });
    if (history.length > 20) history.shift();
  }
  function framing(s: string) {
    const reset =
      /^(reset (?:the |your )?(?:view|zoom|camera|framing)|go back to normal|full view|zoom (?:all the way )?out completely|zoom all the way out)$/.test(
        s,
      );
    const move = s.match(
      /^(?:move|shift|slide|pan)(?: yourself| the camera| the frame)?(?: a little)?(?: to the)? (left|right|up|down)(?: a little)?$/,
    );
    const center = /^(?:center|recenter)(?: yourself| the camera| the frame)?$/.test(s);
    const zoom = s.match(
      /^(?:zoom(?: (?:in|out))?|come closer|move closer|back up|move back|focus|show me|let me see|get)(?: (?:a little|a bit|closer|in|out|all the way|super close|really close|very close|as close as possible|maximum|[1-9]\d?x|on|to|into|of|up close|a close up|your|the))*?(?: (face|eyes?|nose|mouth|lips?|upper lip|lower lip|teeth|tongue))?(?: (?:super close|up close))?$/,
    );
    if (!reset && !move && !center && !zoom) return;
    if (zoom && !zoom[1] && /^(show|let|focus|get)/.test(s) && !s.includes("close")) return;
    if (/^(?:show me|let me see) your (?:tongue|teeth)$/.test(s)) return;
    const before = scene.talkView();
    const target = zoom?.[1];
    const focus = !target ? null : target === "face" || target === "nose" ? target : target.startsWith("eye") ? "eyes" : "mouth";
    const max = /super close|really close|very close|as close as possible|all the way|maximum/.test(s);
    const out = /\bout\b|back up|move back/.test(s);
    const factor = /a little|a bit/.test(s) ? 1.15 : 1.5;
    const times = Number(s.match(/\b(\d+)x\b/)?.[1]);
    const dx = move?.[1] === "left" ? -1 : move?.[1] === "right" ? 1 : 0;
    const dy = move?.[1] === "down" ? -1 : move?.[1] === "up" ? 1 : 0;
    if (before.duo && focus) return "Leave Duo to use a feature close-up. I can still zoom the whole view.";
    if (focus && !scene.isPortrait && focus !== "face") return "Feature close-ups are available in People.";
    if (before.duo && !focus) {
      const d = before.duo;
      scene.duo?.setPlacement?.({
        size: reset ? 100 : !zoom ? d.size : max ? 200 : times ? times * 100 : d.size * (out ? 1 / factor : factor),
        shift: reset || center ? 0 : d.shift + dx * 10,
        rise: reset || center ? 0 : d.rise + dy * 10,
        auto: false,
      });
    } else if (reset) scene.recenterView();
    else if (move || center) {
      const step = s.includes("little") ? 0.08 : 0.18;
      scene.moveFrame(dx * step, dy * step);
    } else {
      if (focus && scene.isPortrait) scene.focus(focus);
      const current = 5.2 / scene.cameraState().dist;
      if (max || times) scene.zoom(current / Math.min(16, times || 16));
      else if (!focus || !scene.isPortrait) scene.zoom(out ? factor : 1 / factor);
    }
    const after = JSON.stringify(scene.talkView());
    if (after === JSON.stringify(before)) return "I'm already at that view or its limit.";
    push({
      valid: () => JSON.stringify(scene.talkView()) === after,
      undo: () => {
        scene.restoreTalkView(before);
        scene.canvas.dispatchEvent(new Event("talk-frame"));
      },
    });
    scene.canvas.dispatchEvent(new Event("talk-frame"));
    return reset
      ? "Back to the full view."
      : center
        ? "Centered."
        : move
          ? "Moved " + move[1] + "."
          : (focus === "eyes" ? "Here are my eyes. " : focus ? "Here's my " + focus + ". " : "") + zoomLevel();
  }
  function zoomLevel() {
    const d = scene.talkView().duo;
    return d ? "Duo size is " + d.size + " percent." : "Zoom is " + Number((5.2 / scene.cameraState().dist).toFixed(2)) + " times.";
  }
  function respond(raw: string): string | undefined {
    const s = clean(raw)
      .replace(/\bso (?:i|we) can see (?:your |the )?/, "on ")
      .replace(/^zoom in close to /, "zoom in on ")
      .replace(/^zoom super close up /, "zoom super close ")
      .replace(/^zoom (?:way|really far) in/, "zoom in super close")
      .replace(/^zoom in on (.+) all the way$/, "zoom in super close on $1")
      .replace(/^(?:show me|give me) (?:a )?super close up of/, "zoom super close on")
      .replace(/^zoom (?:in )?as close as (?:you can|possible)/, "zoom super close")
      .replace(/^zoom (?:back )?out all the way$/, "zoom all the way out")
      .replace(/^go (closer|back a little)$/, "move $1")
      .replace(/^make (?:your )?(.+) (?:a little|a bit) /, "make $1 ")
      .replace(/\b(?:sixteen times|16 times|sixteen x)\b/g, "16x")
      .replace(/\b(?:in as far as (?:you can|possible)|as far in as (?:you can|possible))\b/, "in all the way")
      .replace(/^zoom out all the way$/, "zoom all the way out")
      .replace(
        /^(?:(?:hey|hi|okay|ok|all right|alright) (?:[\w]+ )?(?=what|how|zoom|move|make|set|change|can |could |please|describe)|avatar )/,
        "",
      )
      .replace(/^(?:(?:can|could|would|will) you )?(?:please )?(?:tell me (?=what|how))?/, "")
      .replace(/ please$/, "");
    const last = history.at(-1);
    if (/^(?:undo|undo that|undo last change|undo the last change|put it back)$/.test(s)) {
      if (!last || last.style !== scene.savedStyle || !last.valid()) return "There's no matching Talk change to undo.";
      history.pop();
      last.undo();
      return "Undone.";
    }
    if (/^(?:how far are you zoomed in|what(?:s| is) (?:the |your )?zoom(?: level)?)$/.test(s)) return zoomLevel();
    const view = framing(s);
    if (view) return view;
    const name = question(s);
    if (name?.includes(" and ")) {
      const parts = name.split(/ and (?:your )?/);
      const answers = parts.map((part) =>
        scene.styleId === "person" ? personAnswer(scene.getPerson(), part) : botAnswer(scene, part),
      );
      if (answers.every(Boolean)) return answers.join(" ");
    }
    if (name) {
      if (name === "position" || name === "framing") {
        const v = scene.talkView();
        const x = v.duo?.shift ?? v.panX,
          y = v.duo?.rise ?? -v.panY;
        return (
          "I'm " +
          (x < 0 ? "left of center" : x > 0 ? "right of center" : "centered horizontally") +
          (y > 0 ? " and above center" : y < 0 ? " and below center" : "") +
          ". " +
          zoomLevel()
        );
      }
      if (name === "name" || name === "portrait") {
        if (scene.styleId === "person") return "I'm using " + (P.portraitName(scene.getPerson()) ?? "a custom People portrait") + ".";
        if (scene.styleId === "visi") return "I'm using Visi " + (visiCharacter() || "custom character") + ".";
        return "I'm using " + (scene.orbOn ? "Orb" : scene.styleDef.name) + ".";
      }
      if (name === "finish" && scene.styleId === "broski") return scene.flatOn ? "I'm using Flat." : "I'm using Gloss.";
      if (name === "voice") return "My voice is " + voice() + ".";
      if (name === "mood") return "My selected mood is " + (scene.selectedMood ?? "neutral") + ".";
      if (name === "style") return "I'm using " + (scene.orbOn ? "Orb" : scene.styleDef.name) + ".";
      if (name === "background") return "My background is " + document.getElementById("bgname")?.textContent + ".";
      if (scene.styleId === "visi" && /^(look|head|body|face|form|tint)( color)?$/.test(name)) {
        const params = editor.visi();
        const tint = params.get("tint");
        if (!params.has("head")) return "Visi is still loading.";
        return (
          "My Visi head is " +
          params.get("head") +
          " and my body is " +
          params.get("body") +
          (tint ? ". My tint is " + colorName("#" + tint) : ". My colors follow my mood") +
          "."
        );
      }
      const option = optionGroup(scene, name);
      if (option) return "My " + option.key + " is " + option.current.textContent + ".";
      if (scene.styleId !== "person") return botAnswer(scene, name);
      if (/\b(was|were|before)\b/.test(s)) {
        const old = history
          .slice()
          .reverse()
          .find((e) => e.previous && e.style === scene.savedStyle);
        if (!old?.previous || !old.valid()) return "I don't have a previous look for that.";
        const answer = personAnswer(old.previous, name);
        return (
          answer && "Before that change, " + answer.replace("I have", "I had").replace(" are ", " were ").replace(" is ", " was ")
        );
      }
      return personAnswer(scene.getPerson(), name);
    }
    const wear = s.match(/^(?:wear|put on|add) (?:a |an |some )?(.+?) (glasses|earrings|hat|shirt)$/);
    const edit = s.match(/^(?:make|set|change|dye|turn|paint|adjust|color) (?:your |the )?(.+)$/);
    const remove = s.match(/^(?:remove|take off) (?:your )?(glasses|hat|earrings|beard|lipstick)$/);
    if (!edit && !remove && !wear) return;
    const parts = (
      wear ? wear[2] + " " + wear[1] : (edit?.[1] ?? remove![1] + (remove![1] === "lipstick" ? " natural" : " none"))
    ).split(" ");
    for (let i = parts.length - 1; i > 0; i--) {
      const part = parts.slice(0, i).join(" ");
      const arg = parts.slice(i).join(" ").replace(/^to /, "");
      if (scene.styleId === "person") {
        const p = scene.getPerson();
        const patch = change(p, part, arg);
        if (patch && p.hair === 0 && patch.hairColor !== undefined) return "I'm bald. Choose a hairstyle first.";
        if (!patch) {
          if (findField(part) || part === "mouth" || part === "lip style")
            return "I couldn't match that " + part + " setting. Try a choice from Customize.";
          continue;
        }
        const before = P.encodePerson(p);
        editor.person(patch);
        const after = P.encodePerson(scene.getPerson());
        if (before === after) return "That setting is already selected.";
        push({ previous: p, valid: () => P.encodePerson(scene.getPerson()) === after, undo: () => editor.person(p) });
        const key = Object.keys(patch)[0] as PKey;
        if (fields.some((c) => c.k === key && c.t === "slider"))
          return "I set my " + (key === "lips" ? "lip fullness" : words(key)) + " to " + scene.getPerson()[key] + ".";
        return personAnswer(scene.getPerson(), part) ?? "Updated my " + part + ".";
      }
      const group = optionGroup(scene, part);
      if (group) {
        const button = group.buttons.find((b) => clean(b.textContent ?? "") === arg);
        if (!button || button.disabled) return "Try a " + group.key + " from Customize.";
        button.click();
        push({ valid: () => button.getAttribute("aria-pressed") === "true", undo: () => group.current.click() });
        return "My " + group.key + " is now " + button.textContent + ".";
      }
      const key = botKey(scene, part);
      const hex = (Object.hasOwn(shades, arg) ? shades[arg] : undefined) ?? (/^#[0-9a-f]{6}$/.test(arg) ? arg : undefined);
      if (!key || !hex) {
        if (findField(part) || Object.hasOwn(botParts, part)) return "I can't apply that setting to this look.";
        continue;
      }
      const mood = scene.moodColoursOn && key === "headMid";
      const restoreLine = key === "glow" && !!scene.orrivuAccent;
      if (restoreLine) scene.orrivuMoodLine = false;
      const previous = scene.getColors();
      const patch: Colors = key === "headMid" ? { headStart: hex, headMid: hex, headEnd: hex } : { [key]: hex };
      const keys = Object.keys(patch) as ColorKey[];
      editor.colors(patch, false);
      const after = scene.getColors();
      push({
        valid: () => keys.every((k) => scene.getColors()[k] === after[k]),
        undo: () => {
          if (restoreLine) scene.orrivuMoodLine = true;
          editor.colors(mood ? {} : Object.fromEntries(keys.map((k) => [k, previous[k]])), mood);
        },
      });
      return botAnswer(scene, part) ?? "I updated my color.";
    }
  }
  return {
    respond,
    context,
    clear: () => {
      history.length = 0;
    },
  };
}
