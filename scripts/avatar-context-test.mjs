// Exercise the actual Talk reader and Convex HTTP action with no network or account.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { defaultPerson, clampPerson, portraits } from "../src/person-params.ts";
import { currentAvatar, includeSelectedName } from "../shared/avatar-context.ts";

const { outputFiles } = await build({
  stdin: {
    contents: 'export {talkLook} from "./src/talk-look"; export {default as http} from "./convex/http";',
    resolveDir: process.cwd(),
  },
  platform: "node", format: "esm", bundle: true, write: false,
});
const origin = "http://localhost";
process.env.CONVEX_SITE_URL = origin;
const { talkLook, http } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
const [action] = http.lookup("/api/chat", "POST");
let messages;
globalThis.Convex = { asyncSyscall: async (method) => {
  assert.equal(method, "1.0/createServiceToken");
  return "null";
} };
globalThis.fetch = async (_url, init) => {
  messages = JSON.parse(init.body).messages;
  return Response.json({ choices: [{ message: { content: JSON.stringify({ reply: "Received" }) } }] });
};
const ctx = {
  runMutation: async () => ({ ok: true, searchEnabled: true }),
  runQuery: async () => ({ name: "Scout", facts: [{ text: "I like blue." }] }),
};
async function chat(style, avatar, text, withMemory = false) {
  messages = undefined;
  const headers = { "content-type": "application/json", origin };
  if (withMemory) headers.cookie = "__Host-avatar=" + crypto.randomUUID().replaceAll("-", "").padEnd(48, "0");
  const turns = [
    { role: "user", text: "What was your old outfit?" },
    { role: "assistant", text: "My shirt was yellow." },
    { role: "user", text },
  ];
  const res = await action._handler(ctx, new Request(origin + "/api/chat", {
    method: "POST", headers, body: JSON.stringify({ messages: turns, style, avatar }),
  }));
  assert.equal(res.status, 200);
  if (!messages) return;
  assert.equal(messages[0].role, "system");
  assert.deepEqual(messages.slice(1, -1), turns.slice(0, -1).map(t => ({ role: t.role, content: t.text })));
  assert.equal(messages.at(-1).role, "user");
  return messages.at(-1).content;
}

globalThis.document = {
  getElementById: () => ({ textContent: "Studio Cove" }),
  querySelector: () => ({ value: "visitor" }),
};
let person;
const scene = {
  orrivuLine: "#ff0000", styleId: "person", selectedMood: "warm", mouthOn: true,
  feelingMix: () => null,
  getPerson: () => ({ ...person }),
  getColors: () => ({ headStart: "#ffffff", headMid: "#ff0000", headEnd: "#ff0000", body: "#000080", eye: "#008000",
    neck: "#123456", glow: "#00ffff", haze: "#ff0000", bg: "#abcdef" }),
  lumiOptions: { shape: "square", colour: "coral", glow: false },
  twoxOptions: { knit: "ivory", front: "glass", ears: "warm" },
  silaOptions: { palette: "amber", chamber: "vault", spikes: "dense", waves: true, mirror: false },
};
const talk = talkLook(scene, {
  person: patch => { person = clampPerson({ ...person, ...patch }); },
  visi: () => new URLSearchParams("head=capsule&body=slight&tint=ff0000&frame=face&vrest=angry&palette=#008000,#000080,#ffffff&hue=10"),
}, () => "Laura");
for (const [name, preset] of Object.entries(portraits)) {
  person = clampPerson({ ...defaultPerson(), ...preset });
  const facts = talk.context();
  assert.equal(facts.portrait, name);
  assert.equal(talk.respond("Which avatar did I pick?"), "I'm using " + name + ".");
  const { model, appearance, ...filtered } = currentAvatar("person", facts);
  assert.equal(model, "People");
  assert.deepEqual(filtered, facts, name);
}
person = clampPerson({ ...defaultPerson(), ...portraits.Imani });
const question = "Would a scarf match your outfit?";
assert.equal(talk.respond(question), undefined);
const first = JSON.parse(await chat("person", talk.context(), question, true));
assert.equal(first.currentAvatar.portrait, "Imani");
assert.equal(first.currentAvatar.shirt, "red crew neck");
assert.equal(first.question, question);
assert.deepEqual(first.savedProfile, { assistantName: "Scout", userFacts: ["I like blue."] });
assert.doesNotMatch(messages[0].content, /Imani|red crew neck|Scout/);
assert.match(talk.respond("Set your shirt to navy"), /navy/);
const second = JSON.parse(await chat("person", talk.context(), "And now?"));
assert.equal(second.currentAvatar.shirt, "navy crew neck");
assert.equal(second.savedProfile, undefined);
talk.respond("Make your shirt #123456");
assert.match(talk.context().shirt, /#123456/);
person.jaw += 1;
assert.equal(talk.context().portrait, "custom People portrait");
talk.respond("Make your hair #805617");
talk.respond("Make your eyes #1683ef");
const custom = JSON.parse(await chat("person", talk.context(), "How would you describe your colors?")).currentAvatar;
assert.equal(custom.portrait, "custom People portrait");
assert.match(custom.hair, /#805617/);
assert.match(custom.eyes, /#1683ef/);
assert.match(custom.shirt, /#123456/);

const bots = [
  ["broski", "Gloss", "head", "white, red"], ["broski", "Flat", "eyes", "green"],
  ["feelings", "Feelings", "palette", "follows mood"], ["feelings", "Orb", "appearance", /pink/],
  ["orrivu", "Orrivu", "glow", "red"],
  ["clay", "Clay", "body", "navy"], ["visi", "Visi", "character", "visitor"],
  ["lumi", "Lumi", "color", "coral"], ["sila", "Sila", "palette", "amber"],
  ["visor", "Visor", "eyes", "green"], ["alloy", "Alloy", "appearance", /Silver/],
  ["baymax", "Baymax", "appearance", /white/], ["aumi", "Aumi", "appearance", /Yellow/],
  ["2x", "2x", "knit", "ivory"],
];
for (const [id, model, field, expected] of bots) {
  Object.assign(scene, { styleId: id, styleDef: { name: model }, flatOn: model === "Flat", orbOn: model === "Orb", moodColoursOn: model === "Feelings" });
  const facts = talk.context();
  assert.equal(facts.shirt, undefined);
  const { currentAvatar: avatar } = JSON.parse(await chat(id, facts, "Tell me something about how you look."));
  assert.equal(avatar.model, model);
  assert.equal(avatar.mood, "warm");
  assert.equal(avatar.voice, "Laura");
  assert.equal(avatar.background, "Studio Cove");
  if (id === "orrivu") assert.equal(talk.context(true).glow, undefined);
  if (id === "clay") {
    assert.match(avatar.neck, /#123456/);
    assert.equal(avatar.glow, "cyan");
  }
  if (id === "visi") {
    assert.equal(avatar.palette, "green, navy, white");
    assert.equal(avatar.hue, "10");
    assert.equal(talk.context(true).palette, "follows mood");
  }
  if (expected instanceof RegExp) assert.match(avatar[field], expected);
  else assert.equal(avatar[field], expected);
  assert.doesNotMatch(JSON.stringify(avatar), /Imani|shirt|frame|vrest|portrait/);
}
assert.equal(talk.respond("What are you wearing?"), "My knit suit is ivory.");
Object.assign(scene, { styleId: "feelings", moodColoursOn: true });
const tracked = { voice: "Laura", background: "Studio Cove", mouth: "on", palette: "follows mood" };
assert.deepEqual(JSON.parse(JSON.stringify(talk.context(true))), tracked);
scene.feelingMix = () => ({ warm: 0.9 });
assert.deepEqual(JSON.parse(JSON.stringify(talk.context())), tracked);
assert.equal(await chat("person", undefined, question), question);
assert.equal(await chat("person", talk.context(), "Are you online?"), undefined);
assert.equal(currentAvatar("__proto__", {}), undefined);
assert.equal(currentAvatar("person", []), undefined);
const filtered = currentAvatar("2x", { shirt: "red", variant: "orb", knit: "moss", front: "x".repeat(81), earLights: "bad\ninput", url: "private" });
assert.deepEqual(Object.keys(filtered), ["model", "appearance", "knit"]);
assert.equal(filtered.model, "2x");
const identity = "Tell me which Visi character you are and list the three colors I selected for your palette.";
const lantern = currentAvatar("visi", { character: "lantern" });
const colors = "My palette has red, yellow, and blue.";
assert.equal(includeSelectedName(identity, lantern, colors), "I'm using Lantern. " + colors);
assert.equal(includeSelectedName(identity, lantern, "I'm Lantern."), "I'm Lantern.");
assert.equal(includeSelectedName("Which bot should I pick?", lantern, colors), colors);
assert.equal(includeSelectedName("Which bot are you now, and what color is your knit?", filtered, "It's moss."), "I'm using 2x. It's moss.");
assert.equal(includeSelectedName("Which portrait did I pick?", currentAvatar("person", { portrait: "Mei" }), colors), "I'm using Mei. " + colors);
console.log("Passed", Object.keys(portraits).length, "portraits and", bots.length, "bot looks, edits, memory, Copy face privacy, search routing and the gateway request");
