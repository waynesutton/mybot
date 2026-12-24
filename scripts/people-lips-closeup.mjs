// Node 24. Saves matched close-ups of People lips from a local dev or preview server.
//   node scripts/people-lips-closeup.mjs <port|url> <out dir> [--size=700] [view ...]
import { captureAll } from "./people-eye-closeup.mjs";
import { BARE_LIPS, BARE_LIP_NAMES, LIP_TONES, LIP_FINISHES, LIP_LOOKS, LIP_NAMES, defaultPerson, portraits } from "../src/person-params.ts";

const look = (name, extra) => ({ ...defaultPerson(), ...portraits[name], ...extra });
const mouth = { zoom: 7.5, mouth: 62 }, apart = { jawOpen: .11 };
const plain = { beard: 0, stubble: 0 };
export const views = {
  ...Object.fromEntries(Object.keys(portraits).map(n => [n.toLowerCase(), { person: look(n), ...mouth }])),
  ...Object.fromEntries(["Zuri", "Malik", "Mara", "Tess", "Hana"].flatMap(n => [
    [n.toLowerCase() + "-apart", { person: look(n, plain), ...mouth, weights: apart }],
    [n.toLowerCase() + "-bare", { person: look(n, { ...plain, lipColor: 0 }), ...mouth }],
    [n.toLowerCase() + "-side", { person: look(n, plain), ...mouth, zoom: 7, yaw: .75, weights: apart }],
    [n.toLowerCase() + "-face", { person: look(n), zoom: 2.4, eye: 0 }],
  ])),
  // Both ends of every lip slider on one bare face.
  ...Object.fromEntries(["lipLines","lipEdge","lipTone","lipTwoTone","lipWarmth","lipPads","lipBorder","lipSides","philtrum","lipLiner","lipGloss","lipsApart","upperLip","lowerLip","cupidBow","lips"].flatMap(k => [0, 100].map(v =>
    [k + "-" + v, { person: look("Mara", { ...plain, lipColor: 0, upperLip: 62, [k]: v }), ...mouth }]))),
  ...Object.fromEntries(LIP_FINISHES.flatMap((name, i) => [["tess", 18], ["zuri", 19]].map(([who, c]) =>
    [who + "-" + name.toLowerCase().replace("é", "e"), { person: look(who === "tess" ? "Tess" : "Zuri", { lipColor: c, lipCoverage: 92, lipFinish: i, lipGloss: 50, upperLip: 75, lowerLip: 65 }), ...mouth }]))),
  ...Object.fromEntries(LIP_NAMES.map((name, i) => ["shade-" + i, { person: look("Tess", { lipColor: i, lipCoverage: 92, lipFinish: 1, upperLip: 85, lowerLip: 70, lipsApart: 40 }), ...mouth }])),
  ...Object.fromEntries(Object.entries(LIP_LOOKS).flatMap(([name, set]) => ["Mara", "Zuri", "Tess"].map(who =>
    [who.toLowerCase() + "-look-" + name.split(" ")[0].toLowerCase(), { person: look(who, { lipColor: 0, lipsApart: 0, ...set }), ...mouth }]))),
  ...Object.fromEntries(BARE_LIPS.map((_, i) => ["bare-" + i, { person: look(i < 9 ? "Zuri" : "Nola", { lipNatural: i, lipColor: 0, lipsApart: 0 }), ...mouth }])),
  // Each family on skin it is meant for.
  ...Object.fromEntries(LIP_TONES.flatMap((tone, t) => tone.shades.map(i =>
    [["light", "medium", "deep"][t] + "-" + BARE_LIP_NAMES[i].toLowerCase().replaceAll(" ", "-"), { person: look("Mara", { ...plain, skin: [1, 5, 10][t], lipNatural: i, lipColor: 0, lipsApart: 0 }), ...mouth }]))),
  ...Object.fromEntries(["Length", "Curl", "Fullness"].flatMap(k => [0, 100].map(v =>
    ["beard-" + k.toLowerCase() + "-" + v, { person: look("Andre", { ["beard" + k]: v }), ...mouth, zoom: 5 }]))),
  "zuri-gap": { person: look("Zuri", { lipsApart: 60 }), ...mouth },
  "tess-gap": { person: look("Tess", { lipsApart: 100 }), ...mouth },
  "mara-gap": { person: look("Mara", { lipsApart: 60 }), ...mouth },
};

if (import.meta.url === new URL(process.argv[1], "file://").href) {
  const [base = "5173", out = "lip-closeups", ...rest] = process.argv.slice(2);
  const only = rest.filter(arg => !arg.startsWith("--"));
  const size = Number(rest.find(arg => arg.startsWith("--size="))?.slice(7)) || 700;
  await captureAll(new URL("/?style=person", /^\d+$/.test(base) ? "http://127.0.0.1:" + base : base), out,
    Object.fromEntries(Object.entries(views).filter(([name]) => !only.length || only.includes(name))), size);
}
