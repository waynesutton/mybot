// node scripts/voice-match-test.mjs   Portrait matching, then the real /api/tts action against a stubbed ElevenLabs.
import assert from "node:assert/strict";
import { build } from "esbuild";
const load = async entry => import("data:text/javascript;base64," + Buffer.from((await build({
  entryPoints: [entry], bundle: true, platform: "node", format: "esm", write: false,
})).outputFiles[0].text).toString("base64"));
const P = await load("src/person-params.ts"), { matchVoice, nearestPortrait } = await load("src/voice-match.ts");
const { VOICES } = await load("shared/voices.ts");
const look = name => ({ ...P.defaultPerson(), ...P.portraits[name] });
const men = VOICES.filter(v => v.group === "Men").map(v => v.id);
let checks = 0;
const same = (a, b, note) => { assert.deepEqual(a, b, note); checks++; };
for (const name of Object.keys(P.portraits)) {
  const p = look(name), voice = matchVoice("person", p);
  same(nearestPortrait(p), name);
  for (const age of [21, ...P.PORTRAIT_AGES, 100]) {
    const changed = { ...p, age, ageLines: 21, greyHair: 80, shirtStyle: 3, zip: 42 };
    same(nearestPortrait(P.decodePerson(P.encodePerson(changed))), name, name + " at " + age);
  }
  // Links carry a rounded copy of the look and no name.
  same(matchVoice("person", P.decodePerson(P.encodePerson(p))), voice, name + " link");
  same(matchVoice("person", { ...p, hair: 0, hairColor: 5, shirt: 3, glasses: 2, lipColor: 4 }), voice, name + " restyled");
  if (p.beard || p.stubble) {
    same(men.includes(voice), true, name);
    same(matchVoice("person", { ...p, beard: 0, stubble: 0 }), voice, name + " shaved");
  } else same(men.includes(voice), false, name);
}
same(matchVoice("person", { ...look("Mina"), beard: 3 }), "will");
same(matchVoice("person", look("Mei")), "jessica");
same(matchVoice("person", look("Darius")), "brian");
same(matchVoice("person", look("Leon")), "bill");
same(matchVoice("baymax", look("Darius")), "jessica");
same(new Set(VOICES.map(v => v.key)).size, VOICES.length);

const origin = "https://avatar-test.convex.site";
Object.assign(process.env, { CONVEX_SITE_URL: origin, ELEVENLABS_API_KEY: "fixture" });
const handler = (await load("convex/http.ts")).default.lookup("/api/tts", "POST")[0]._handler;
const ctx = { runMutation: async () => ({ ok: true, hitId: null, day: "" }), runQuery: async () => "" };
let asked = "";
globalThis.fetch = async url => { asked = new URL(url).pathname.split("/")[3]; return new Response(new ArrayBuffer(8)); };
async function voiceFor(voice) {
  const res = await handler(ctx, new Request(origin + "/api/tts", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ text: "Hello", voice }),
  }));
  same(res.status, 200);
  return asked;
}
for (const v of VOICES) same(await voiceFor(v.id), v.key);
for (const bad of [undefined, null, 7, "__proto__", "../user", VOICES[5].key]) same(await voiceFor(bad), VOICES[0].key);
process.env.ELEVENLABS_VOICE_ID = "custom";
same(await voiceFor(undefined), "custom");
same(await voiceFor("brian"), VOICES.find(v => v.id === "brian").key);
console.log(checks + " voice checks passed");
