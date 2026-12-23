// Node 24. Saves matched People mouth and tongue close-ups from a local dev or preview server.
//   node scripts/people-tongue-closeup.mjs <port|url> <out dir> [--size=700] [view ...]
// Keep the output outside the repo. prds/people-tongue.md says what each pose should show.
import { captureAll } from "./people-eye-closeup.mjs";
import { defaultPerson, portraits } from "../src/person-params.ts";

const look = (name, extra) => ({ ...defaultPerson(), ...portraits[name], ...extra });
const mouth = { zoom: 5.4, mouth: 72 }, face = { zoom: 2.4, eye: 0 };
const out = { jawOpen: .62, tongueOut: 1 };
const wide = { ...out, mouthSmileLeft: .5, mouthSmileRight: .5 };
export const views = {
  "rest": { person: look("Mei"), ...mouth },
  "open": { person: look("Mei"), ...mouth, weights: { jawOpen: .75 } },
  "open-smile": { person: look("Nola"), ...mouth, weights: { jawOpen: .5, mouthSmileLeft: .8, mouthSmileRight: .8 } },
  "smile": { person: look("Hana", { smile: 2 }), mood: "delighted", ...mouth },
  "ah": { person: look("Mei"), ...mouth, weights: { jawOpen: .5 } },
  "th": { person: look("Mei"), ...mouth, weights: { jawOpen: .18, mouthStretch: .23, tongueUp: 1 } },
  ...Object.fromEntries(["Mei", "Zuri", "Nola", "Sam", "Darius", "Hana"].map(n => [n.toLowerCase() + "-out", { person: look(n), ...mouth, weights: out }])),
  "out-smile": { person: look("Nola"), ...mouth, weights: wide },
  "out-half": { person: look("Mei"), ...mouth, weights: { jawOpen: .4, tongueOut: .5 } },
  "out-quarter": { person: look("Mei"), ...mouth, weights: { jawOpen: .25, tongueOut: .25 } },
  "out-34": { person: look("Mei"), ...mouth, yaw: .7, weights: out },
  "out-side": { person: look("Mei"), ...mouth, yaw: 1.35, weights: out },
  "out-below": { person: look("Mei"), ...mouth, pitch: -.45, weights: out },
  "out-above": { person: look("Mei"), ...mouth, pitch: .55, weights: out },
  "playful": { person: look("Mei"), ...mouth, weights: { jawOpen: .3, tongueOut: .8, tongueSide: .8, mouthSmileLeft: .7, mouthSmileRight: .7 } },
  "playful-34": { person: look("Mina"), ...mouth, yaw: -.6, weights: { jawOpen: .3, tongueOut: .8, tongueSide: .8, mouthSmileLeft: .7, mouthSmileRight: .7 } },
  "low-sliders": { person: look("Mei", { tongueLength: 0, tongueWidth: 0, tongueTip: 0, tongueColor: 0, mouthShine: 0 }), ...mouth, weights: out },
  "high-sliders": { person: look("Mei", { tongueLength: 100, tongueWidth: 100, tongueTip: 100, tongueColor: 100, mouthShine: 100 }), ...mouth, weights: out },
  "full-lips": { person: look("Zuri", { lips: 100, upperLip: 100, lowerLip: 100, lipDepth: 100, mouthWidth: 100 }), ...mouth, weights: out },
  "thin-lips": { person: look("Mei", { lips: 0, upperLip: 0, lowerLip: 0, lipDepth: 0, mouthWidth: 0 }), ...mouth, weights: out },
  "beard": { person: look("Andre"), ...mouth, weights: out },
  "beard-side": { person: look("Andre"), ...mouth, yaw: 1, weights: out },
  "open-side": { person: look("Hana"), ...mouth, yaw: .8, weights: { jawOpen: .6 } },
  "open-below": { person: look("Mei"), ...mouth, pitch: -.4, weights: { jawOpen: .7 } },
  "side-profile": { person: look("Noa"), ...mouth, yaw: 1.45, weights: out },
  "face-out": { person: look("Mei"), ...face, weights: out },
  "face-playful": { person: look("Nola"), ...face, weights: { jawOpen: .3, tongueOut: .8, tongueSide: .8, mouthSmileLeft: .7, mouthSmileRight: .7, eyeBlinkRight: 1 } },
  ...Object.fromEntries([.25, .5, 1.3, 2.2, 2.45, 2.8].map(at => ["basic-" + at, { person: look("Mei"), ...face, gesture: "tongueOut", at }])),
  ...Object.fromEntries([.3, .75, 1.05, 1.35, 2.1, 2.9].map(at => ["play-" + at, { person: look("Nola"), ...face, gesture: "tonguePlayful", at }])),
};

if (import.meta.url === new URL(process.argv[1], "file://").href) {
  const [base = "5173", dir = "/tmp/tongue-closeups", ...rest] = process.argv.slice(2);
  const only = rest.filter(arg => !arg.startsWith("--"));
  const size = Number(rest.find(arg => arg.startsWith("--size="))?.slice(7)) || 700;
  await captureAll(new URL("/?style=person", /^\d+$/.test(base) ? "http://127.0.0.1:" + base : base), dir,
    Object.fromEntries(Object.entries(views).filter(([name]) => !only.length || only.includes(name))), size);
}
