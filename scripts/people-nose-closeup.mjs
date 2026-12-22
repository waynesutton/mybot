// Node 24. Saves matched People nose close-ups through a disposable
// BrowserBear tab, so two builds or two settings compare frame for frame.
//   node scripts/people-nose-closeup.mjs <port|url> <out dir> [--size=560] [view ...]
// Names are <look>-<angle>. Give part of a name to draw only those views.
import { captureAll } from "./people-eye-closeup.mjs";
import { defaultPerson, portraits } from "../src/person-params.ts";

const angles = {
  front: { zoom: 3.6 },
  turn: { zoom: 3.6, yaw: .62 },
  profile: { zoom: 3.2, yaw: 1.5 },
  below: { zoom: 3.6, pitch: -.55 },
};
// One slider at a time on a bare face, from end to end.
const bare = { ...defaultPerson(), ...portraits.Mei, hair: 0, skin: 3 };
const sliders = ["noseWidth", "noseSize", "bridgeWidth", "bridge", "noseProfile", "tipSize", "tipAngle", "tipDepth", "nostrils", "noseWings"];
const [base = "5173", out = "nose-closeups", ...rest] = process.argv.slice(2);
const only = rest.filter(arg => !arg.startsWith("--"));
const size = Number(rest.find(arg => arg.startsWith("--size="))?.slice(7)) || 560;
const url = new URL("/?style=person", /^\d+$/.test(base) ? "http://127.0.0.1:" + base : base);
const views = {};
for (const [name, look] of Object.entries(portraits)) for (const [angle, view] of Object.entries(angles))
  views[name.toLowerCase() + "-" + angle] = { person: { ...defaultPerson(), ...look, glasses: 0 }, eye: 0, mouth: 30, ...view };
for (const key of sliders) for (const end of [0, 100]) for (const [angle, view] of Object.entries(angles))
  views["slider-" + key + "-" + end + "-" + angle] = { person: { ...bare, [key]: end }, eye: 0, mouth: 30, ...view };
// Four broad types, then every slider at one end together, then moving faces.
const nose = (noseWidth, noseSize, bridgeWidth, bridge, noseProfile, tipSize, tipAngle, tipDepth, nostrils, noseWings) =>
  ({ noseWidth, noseSize, bridgeWidth, bridge, noseProfile, tipSize, tipAngle, tipDepth, nostrils, noseWings });
const types = {
  tapered: { ...nose(48, 58, 34, 56, 50, 44, 40, 56, 40, 74), skin: 3 },
  soft: { ...nose(62, 40, 78, 38, 40, 68, 62, 40, 72, 44), skin: 4 },
  straight: { ...nose(46, 56, 40, 62, 48, 36, 36, 52, 36, 66), skin: 0 },
  rounded: { ...nose(60, 50, 80, 58, 40, 76, 72, 62, 58, 58), skin: 1 },
  "old-least": nose(0, 0, 50, 0, 50, 50, 50, 50, 50, 50), low: nose(...Array(10).fill(22)), high: nose(...Array(10).fill(78)),
  least: nose(...Array(10).fill(0)), most: nose(...Array(10).fill(100)),
};
for (const [name, look] of Object.entries(types)) for (const [angle, view] of Object.entries(angles))
  views["type-" + name + "-" + angle] = { person: { ...bare, ...look }, eye: 0, mouth: 30, ...view };
for (const [name, extra] of Object.entries({
  smile: { mood: "delighted" }, angry: { mood: "angry" }, sneer: { weights: { noseSneerLeft: 1, noseSneerRight: 1, jawOpen: .5 } },
  glasses: { glasses: 1 },
})) for (const end of ["least", "most"]) {
  const { glasses = 0, ...view } = extra;
  views["pose-" + end + "-" + name] = { person: { ...bare, ...types[end], glasses }, eye: 0, mouth: 30, zoom: 3.6, yaw: .35, ...view };
}
await captureAll(url, out, Object.fromEntries(Object.entries(views).filter(([name]) => !only.length || only.some(part => name.includes(part)))), size);
