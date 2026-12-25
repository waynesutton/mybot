// Exercise the same local handler used by microphone transcripts and Type.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { startingPerson, clampPerson, encodePerson, decodePerson, eyeHex, shirtHex } from "../src/person-params.ts";
const bundle = await build({
  stdin: { contents: 'export {talkLook} from "./src/talk-look";export {TABS} from "./src/person-ui"', resolveDir: process.cwd() },
  bundle: true,
  format: "esm",
  write: false,
});
const { talkLook, TABS } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
let person = startingPerson();
let view = { zoom: 1, focus: "full", x: 0, y: 0 };
const scene = {
  styleId: "person",
  savedStyle: "person",
  isPortrait: true,
  getPerson: () => ({ ...person }),
  canvas: new EventTarget(),
  talkView: () => ({ ...view }),
  cameraState: () => ({ dist: 5.2 / view.zoom }),
  restoreTalkView: (v) => {
    view = { ...v };
  },
  zoom: (f) => {
    view.zoom = Math.min(16, view.zoom / f);
  },
  focus: (id) => {
    view.focus = id;
    view.zoom = 4;
  },
  moveFrame: (x, y) => {
    view.x += x;
    view.y += y;
  },
  recenterView: () => {
    view = { zoom: 1, focus: "full", x: 0, y: 0 };
  },
};
const talk = talkLook(
  scene,
  {
    person: (patch) => {
      person = clampPerson({ ...person, ...patch });
    },
  },
  () => "Laura",
);
const ask = talk.respond;
for (const q of [
  "How are you today?",
  "What color are my eyes?",
  "What color shirt do I have on?",
  "What color shirt is she wearing?",
  "What color shirt should I wear?",
  "What color shirt do you have on sale?",
  "What is the weather today?",
  "Look left",
  "Don't zoom in",
  "Look up the price of gold",
  "Smile",
  "Bite your lip",
])
  assert.equal(ask(q), undefined, q);
const start = encodePerson(person);
const shirtQuestion = "What color shirt do you have on?";
assert.match(ask("Set your shirt to red"), /red/);
for (const q of [
  shirtQuestion,
  "What color shirt are you wearing?",
  "Which color shirt have you got on?",
  "What's the color of the shirt that you are wearing?",
  "What color is the shirt you have on?",
  "What colour is the T-shirt you're wearing?",
  "Hey Iris, can you tell me what color top you have on?",
  "What color is your shirt?",
]) assert.equal(ask(q), "My shirt is red.", q);
assert.match(ask("What do you have on?"), /red crew neck/);
assert.equal(ask("undo"), "Undone.");
assert.equal(encodePerson(person), start);
for (const [q, reply] of [
  ["Hey Iris, could you make your hair blonde?", /blonde/],
  ["Make your eyes blue", /blue/],
  ["Change your shirt to navy", /navy/],
  [shirtQuestion, /navy/],
  ["Make your lips red", /red/],
  ["Set your upper lip to 70", /70/],
  ["Set your lower lip to 80", /80/],
  ["What color are your lips?", /red/],
  ["What are you wearing?", /navy/],
  ["What do your eyes look like?", /blue/],
  ["Describe your mouth", /red/],
  ["What is your lower lip set to?", /80/],
  ["Set your tongue length to 67", /67/],
  ["Make your shirt #123456", /#123456/],
  [shirtQuestion, /#123456/],
])
  assert.match(ask(q), reply, q);
assert.equal(shirtHex(decodePerson(encodePerson(person))), "#123456");
assert.equal(eyeHex(person), "#3f74c4");
for (let i = 0; i < 8; i++) assert.equal(ask("undo"), "Undone.");
assert.equal(encodePerson(person), start);
scene.styleId = "visor";
scene.styleDef = { name: "Visor" };
assert.match(ask(shirtQuestion), /don't have that People setting in Visor/);
scene.styleId = "person";
ask("Make your hair blonde");
assert.match(ask("What color was your hair before?"), /ginger/i);
person.eyeColor = 3;
assert.match(ask("undo"), /no matching/i);
assert.equal(person.eyeColor, 3);
talk.clear();
assert.match(ask("Zoom in super close to your lips"), /16 times/);
assert.equal(view.focus, "mouth");
ask("Move left");
assert.ok(view.x < 0);
ask("Undo that");
assert.equal(view.x, 0);
ask("zoom out a little");
assert.ok(view.zoom < 16);
ask("reset view");
assert.equal(view.zoom, 1);
const controls = TABS.flatMap((t) => t.ctl.filter((c) => "k" in c));
for (const c of controls) {
  const key = c.k.replace(/([A-Z])/g, " $1").toLowerCase();
  assert.ok(ask("Describe your " + key), key);
}
console.log("Talk appearance, edits, link round trip, undo, framing and", controls.length, "People controls passed");
