// Only use settings the selected renderer displays. A previous look can still be
// present in the editor when someone switches from a portrait to a bot.
const colors = ["head", "eyes", "body", "mouth", "palette", "neck", "glow", "haze"] as const;
const common = ["mood", "voice", "background"] as const;
const looks = {
  person: ["People", "Human portrait", ["portrait", "ageSetting", "skinTone", "hair", "eyes", "lips", "shirt", "glasses", "hat", "earrings", "facialHair"]],
  broski: ["Gloss", "Glossy bot with glowing eyes", colors],
  joystick: ["Flat", "Gloss bot with a flat finish and glowing eyes", colors],
  clay: ["Clay", "Matte clay bot", colors],
  feelings: ["Feelings", "Expressive bot that can melt into a ball", colors],
  orb: ["Orb", "Feelings bot in charcoal with pink highlights and a dither pattern", ["mouth"]],
  alloy: ["Alloy", "Silver face and shoulders, blue optical eyes and a jointed neck", []],
  baymax: ["Baymax", "Soft white robot with two connected eyes and a chest light, no mouth", []],
  orrivu: ["Orrivu", "Robot with a black visor and a light around the head", ["body", "glow", "eyes", "mouth"]],
  aumi: ["Aumi", "Yellow robot with camera eyes and six speaker slots that light up, no mouth", []],
  visor: ["Visor", "Curved black glass face with twin lenses and a light display", ["eyes", "mouth"]],
  lumi: ["Lumi", "Floating jelly head", ["shape", "color", "glow", "mouth"]],
  sila: ["Sila", "Voice visualized as spikes of light, no face or body", ["palette", "chamber", "spikes", "waves", "mirror"]],
  "2x": ["2x", "Robot in a knit suit with two camera eyes and illuminated ear rings, no mouth", ["knit", "front", "earLights"]],
  visi: ["Visi", "Modular character", ["character", "form", "head", "body", "tint", "palette", "hue"]],
} as const;
type Style = keyof typeof looks;
type Field = typeof common[number] | typeof looks[Style][2][number];
export type AvatarFacts = Partial<Record<Field, string>> & { variant?: "joystick" | "orb" };

// Keep client data in the user turn. The system prompt never contains these values.
export function currentAvatar(style: string, raw: unknown) {
  if (!Object.hasOwn(looks, style) || !raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const input = raw as Record<string, unknown>;
  const id = style === "broski" && input.variant === "joystick" ? "joystick"
    : style === "feelings" && input.variant === "orb" ? "orb" : style as Style;
  const [model, appearance, fields] = looks[id];
  const facts: AvatarFacts = {};
  for (const key of [...common, ...fields]) {
    const value = input[key];
    if (typeof value === "string" && value.length <= 80 && /^[\p{L}\p{N} #(),.'’+-]+$/u.test(value)) facts[key] = value;
  }
  return { model, appearance, ...facts };
}

// A model can describe a custom palette correctly and still skip the name
// in a multi-part question. Fill in only an explicitly requested identity.
export function includeSelectedName(question: string, avatar: ReturnType<typeof currentAvatar>, reply: string): string {
  if (!avatar || !/\b(?:(?:which|what) (?:visi )?(?:bot|avatar|character|portrait) (?:are you|you are|is selected|did i (?:choose|pick|select))|identify the selected (?:bot|avatar|character|portrait))\b/i.test(question)) return reply;
  const choice = avatar.portrait ?? avatar.character;
  const name = choice && /^[a-z]{1,24}$/i.test(choice) ? choice[0].toUpperCase() + choice.slice(1) : avatar.model;
  if (reply.toLowerCase().split(/[^a-z0-9]+/).includes(name.toLowerCase())) return reply;
  const label = choice === "custom People portrait" ? "a custom People portrait"
    : choice === "custom" ? "a custom Visi character" : name;
  return "I'm using " + label + ". " + reply;
}
