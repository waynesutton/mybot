// Checks which phrases and sounds cue a reaction, and that it lets go.
import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({
  stdin: {
    contents: 'export * from "./src/reaction";export {CallReactions} from "./src/call-auto"',
    resolveDir: process.cwd(),
  },
  bundle: true, format: "esm", write: false,
});
const { CallReactions, reactionAt, wordReaction, isReaction } =
  await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
for (const [text, id] of [["Whaaasssuuup!", "greet"], ["True. True.", "agree"], ["Haha!", "laugh"], ["Yo, who’s that?", "amused"], ["What's up with you?", null], ["She said whassup at the game", null]]) {
  assert.equal(wordReaction(text), id);
}
assert.equal(isReaction("tongueOut"), false);
assert.equal(wordReaction("Wazzup!"), "greet");
assert.equal(wordReaction("What's up?"), null);
assert.equal(isReaction({ id: "notice" }), false);
assert.equal(isReaction("notice"), true);
assert.ok(reactionAt("laugh", .5).smile > .5);
assert.equal(reactionAt("laugh", 1.5).smile, 0);
let camera = false;
const log = [];
const call = new CallReactions({ style: () => "person", camera: () => camera,
  play: (id, asked) => log.push([id, asked]), react: id => log.push(id) });
function voice(at, mine, levels) {
  levels.forEach((v, i) => call.step(at + 25 * i, mine, v));
  call.step(at + 750, 0, 0);
}
const burst = [.18,.33,.44,.54,.66,.7,.68,.61,.46];
voice(1000, 0, [.55, 0]);
voice(2000, .5, burst);
camera = true;
voice(3000, 0, burst);
call.words("Haha!", 3200);
assert.deepEqual(log, []);
camera = false;
voice(4000, 0, burst);
voice(5000, 0, burst);
assert.deepEqual(log, ["notice"]);
call.reset();
call.words("Whassup!", 6100);
call.words("true true", 6200);
call.words("nod", 6300);
assert.deepEqual(log, ["notice", "greet", ["nod", true]]);
console.log("Word cues, loud onset, camera priority, reset and explicit commands passed");
