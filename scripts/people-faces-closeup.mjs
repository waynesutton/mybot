// Node 24. Saves matched pictures of Amazed, Indignant, Puff cheeks and Wink from a local dev or preview server.
//   node scripts/people-faces-closeup.mjs <port|url> <out dir> [--size=700] [view ...]
import { captureAll } from "./people-eye-closeup.mjs";
import { defaultPerson, portraits } from "../src/person-params.ts";

const look = name => ({ ...defaultPerson(), ...portraits[name] });
const poses = {
  amazed: { mood: "amazed" }, indignant: { mood: "indignant" },
  puff: { gesture: "puffCheeks", at: 1.3 }, wink: { gesture: "winkRight", at: .62 },
};
export const views = {
  ...Object.fromEntries(["Robin", "Mei", "Zuri", "Sam", "Darius"].flatMap(name => Object.entries(poses).map(([id, pose]) =>
    [name.toLowerCase() + "-" + id, { person: look(name), zoom: 2.1, eye: 0, mouth: 28, ...pose }]))),
  ...Object.fromEntries(Object.entries(poses).map(([id, pose]) => ["side-" + id, { person: look("Mei"), zoom: 2.1, mouth: 28, yaw: .7, ...pose }])),
};

if (import.meta.url === new URL(process.argv[1], "file://").href) {
  const [base = "5173", out = "face-closeups", ...rest] = process.argv.slice(2);
  const only = rest.filter(arg => !arg.startsWith("--"));
  const size = Number(rest.find(arg => arg.startsWith("--size="))?.slice(7)) || 700;
  await captureAll(new URL("/?style=person", /^\d+$/.test(base) ? "http://127.0.0.1:" + base : base), out,
    Object.fromEntries(Object.entries(views).filter(([name]) => !only.length || only.includes(name))), size);
}
