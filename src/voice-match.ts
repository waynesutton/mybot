import type { StyleId } from "./engine";
import { P_DEFS, portraitName, clampPerson, defaultPerson, portraits, type PersonParams, type PKey } from "./person-params";
import { defaultVoice, type VoiceId } from "../shared/voices";

const men = new Set(["John", "Darius", "Theo", "Kofi", "Miles", "Leon", "Ezra", "Andre", "Malik", "Dev", "Ellis", "Sam"]);
const others: Record<string, VoiceId> = {
  Mei: "jessica", Mina: "jessica", Hana: "jessica", Imani: "jessica", Nola: "jessica",
  Iris: "laura", Amara: "laura", Jade: "laura", Robin: "laura", Sienna: "laura",
  Zuri: "sarah", Nia: "sarah", Zola: "sarah", Mara: "sarah", Romy: "sarah",
  Tess: "matilda", Cora: "matilda", Inez: "matilda", June: "matilda", Simone: "matilda",
  Vera: "alice", Sylvie: "alice",
  Noa: "river",
};

// Age can change the voice within a portrait, but never which portrait fits.
const SHAPE: PKey[] = ["skin", "head", "width", "length", "jaw", "chin", "cheeks", "ears", "eyeSize", "eyeSpacing",
  "noseSize", "noseWidth", "mouthWidth", "lips", "ridge", "bridge", "jawAngle"];
const max = Object.fromEntries(P_DEFS.map(d => [d[0], d[1]])) as Record<PKey, number>;
const examples = Object.entries(portraits).map(([name, changes]) => ({ name, look: clampPerson({ ...defaultPerson(), ...changes }) }));

/** The starting portrait a look is closest to. Links and saved looks carry no name. */
export function nearestPortrait(p: PersonParams): string {
  const exact = portraitName(p);
  if (exact) return exact;
  let best = "Mei", least = Infinity;
  for (const { name, look } of examples) {
    const distance = SHAPE.reduce((sum, k) => sum + ((p[k] - look[k]) / max[k]) ** 2, 0);
    if (distance < least) { least = distance; best = name; }
  }
  return best;
}

/** The voice an avatar gets before anyone chooses one. Only People has faces to match. */
export function matchVoice(style: StyleId, p: PersonParams): VoiceId {
  if (style !== "person") return defaultVoice.id;
  const name = nearestPortrait(p);
  if (men.has(name) || p.beard > 0 || p.stubble > 15) return p.age >= 55 ? "bill" : p.age >= 40 ? "brian" : p.age >= 32 ? "chris" : "will";
  return others[name] ?? defaultVoice.id;
}
