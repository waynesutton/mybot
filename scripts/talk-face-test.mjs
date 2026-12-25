// node scripts/talk-face-test.mjs [port]
// Check the brows, blinks, glances, pauses and lip shapes planned for a spoken reply. With a port, also check them on the real renderer.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";

const bundle = await build({
  stdin: { contents: `export * from "./src/speech-shapes"; export * from "./src/talk-face";`, resolveDir: new URL("..", import.meta.url).pathname, loader: "ts" },
  bundle: true, format: "esm", write: false,
});
const { estimateCues, lipsAt, lipTrack, planTalk, talkAt, exampleTalk } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

// A reply with a flat voice and real silence in the pauses between sentences.
function reply(...lines) {
  const cues = []; let at = 0;
  for (const [text, seconds, pause] of lines) {
    cues.push(...estimateCues(text, seconds).map(c => ({ ...c, start: c.start + at, end: c.end + at })), { sound: " ", start: at + seconds, end: at + seconds + pause });
    at += seconds + pause;
  }
  const step = .02, n = Math.round(at / step), env = { step, v: new Float32Array(n), bands: new Float32Array(n * 4).fill(.5) };
  let from = 0;
  for (const [, seconds, pause] of lines) { env.v.fill(.7, Math.round(from / step), Math.round((from + seconds) / step)); from += seconds + pause; }
  return { cues, env, length: at };
}
const talk = reply(["Did you sleep well?", 1.4, .5], ["I made some coffee for us.", 1.8, .6], ["No, that is not right.", 1.6, .6], ["We could walk to the park.", 1.9, .6], ["It is lovely there today!", 1.8, .4]);
const plan = planTalk(talk.cues, talk.env), at = t => talkAt(plan, t);

assert.deepEqual(plan, planTalk(talk.cues, talk.env), "a recording and a live reply plan the same face");
const [ask, plain, firm] = plan.phrases;
const held = p => at((p.start + p.end) / 2);
assert.ok(held(ask).up > .9 && held(plain).up > 0 && held(plain).up < held(ask).up, "questions raise the brows most");
assert.ok(held(firm).down > .6 && held(firm).up < .05, "a serious line lowers them");
assert.notEqual(Math.sign(held(ask).lead), Math.sign(held(plain).lead), "the leading side changes");
for (const p of plan.phrases) {
  const poses = [.3, .5, .7].map(f => at(p.start + f * (p.end - p.start)));
  assert.ok(poses.every(v => Math.abs(v.up - poses[0].up) < .02 && Math.abs(v.down - poses[0].down) < .02), "one pose for the whole phrase");
}
// The head keeps one angle for a phrase and takes another with the next thought.
for (const [i, p] of plan.phrases.entries()) {
  const angles = [.1, .5, .95].map(f => { const v = at(p.start + f * (p.end - p.start)); return [v.side * v.turn, v.side * v.tilt]; });
  assert.deepEqual(angles[0], angles[2], "one angle for the whole phrase"); assert.deepEqual(angles[1], angles[2]);
  assert.ok(p.turn >= 1 && p.tilt >= 1 && p.turn < 6 && p.tilt < 4.5, "wider than the everyday sway, within reach of the neck");
  if (i) assert.notEqual(plan.phrases[i - 1].lead * plan.phrases[i - 1].turn, p.lead * p.turn, "the next thought moves the head");
}
assert.ok(ask.tilt > 2 * firm.tilt && ask.tilt > ask.turn && firm.turn < plain.turn, "a question tips the head and a firm line faces the viewer");
// Quick words do not wag the head.
const quick = planTalk(estimateCues("Yes, well, okay, sure, fine", 2)).phrases;
assert.ok(quick.every(p => p.lead === quick[0].lead && p.turn === quick[0].turn));
// A pause holds the look on closed lips, then changes it just before the next words.
for (const [i, p] of plan.phrases.slice(0, -1).entries()) {
  const next = plan.phrases[i + 1], early = at(p.end + .15), ready = at(next.start);
  assert.ok(Math.abs(early.up - held(p).up) < .02 && Math.abs(early.down - held(p).down) < .02 && early.side === held(p).side, "the look holds into the pause");
  assert.ok(early.press > .9 * p.press && early.smile >= .9 * p.smile && ready.press < .02 && ready.smile < .02, "the lips close for the pause and part before the word");
  assert.ok(Math.abs(ready.up - next.up) < .02 && Math.abs(ready.down - next.down) < .02, "the new look arrives before the word");
  assert.ok(plan.blinks.some(b => (b >= p.end && b < next.start) || (b < p.end && p.end - b < 1.1)), "a blink covers the change unless one just happened");
}
assert.ok(plan.phrases.every(p => [.2, .5, .8].every(f => at(p.start + f * (p.end - p.start)).press === 0)), "words never press the lips");
const final = plan.phrases.at(-1);
assert.ok(at(final.end + .4).up > .9 * final.up && at(final.end + .4).smile > .25 && at(final.end + .4).side && at(final.end + .85).up === 0 && !at(final.end + .85).side, "the last look lingers, then lets go");
// A comma without a real pause passes straight to the next pose and keeps the head where it is.
const run2 = planTalk(...Object.values(reply(["I made some coffee, and then we went out", 2.6, .3])).slice(0, 2));
assert.equal(run2.phrases.length, 2);
assert.ok(Array.from({ length: 60 }, (_, i) => talkAt(run2, run2.phrases[0].end - .3 + i / 100)).every(v => v.press === 0 && v.up > .05 && v.side === 1), "no acting without a pause");
assert.ok(plan.blinks.every((b, i) => !i || b - plan.blinks[i - 1] > 1.1), "blinks keep their distance");
assert.ok(plan.glances.length >= 2 && plan.glances[0].start === 0 && plan.glances[0].end < 1, "a longer reply starts with a glance away");
for (const g of plan.glances) {
  assert.ok(g.end - g.start < 1.3, "glances stay brief");
  assert.ok(plan.blinks.some(b => b > g.start - .3 && b < g.end + .05), "a blink covers the move");
}
assert.equal(planTalk(...Object.values(reply(["Sure, on it.", 1.1, .2])).slice(0, 2)).glances.length, 0, "a short reply keeps eye contact");
for (const [text, count] of [["It costs 3.5 dollars at mybot.wtf today", 1], ["What?! Really", 2], ["Don't stop", 1], ["", 0], ["...", 0]])
  assert.equal(planTalk(estimateCues(text, 2)).phrases.length, count, text);
assert.ok(planTalk(estimateCues("I don’t agree", 2)).phrases[0].down > .5, "a curly apostrophe still reads as don't");
for (let t = -1; t < talk.length + 1; t += .01) {
  const a = at(t), b = at(t + .01);
  for (const k of ["up", "down", "press", "smile", "away", "blink"]) assert.ok(a[k] >= 0 && a[k] <= 1 && Math.abs(a[k] - b[k]) < .27, `${k} jumps at ${t}`);
}
assert.ok(at(talk.length + 1).next === Infinity && at(talk.length + 1).up === 0);
assert.ok(Array.from({ length: 42 }, (_, i) => exampleTalk(i / 10).up).some(v => v > .9), "the silent preview raises its brows");
console.log("Phrase brows, blinks, glances and held pauses passed");

// The sound picks the shape. Loudness adjusts it, and silence still closes the mouth.
const say = (sound, level, seconds = .4) => {
  const env = { step: .02, v: new Float32Array(40).fill(level), bands: new Float32Array(160).fill(.5) };
  return lipTrack([{ sound, start: .1, end: .1 + seconds }], env);
};
const soft = say("a", .3)(.3).jaw, loud = say("a", 1)(.3).jaw;
assert.ok(soft > .6 * loud && soft < loud, `soft ${soft} loud ${loud}`);
assert.ok(say("a", .3)(.3).jaw > say("s", 1)(.3).jaw + .2, "a soft A opens wider than a loud S");
assert.equal(say("a", 0)(.3).jaw, 0);
for (const s of ["f", "s", "sh", "ee"]) assert.ok(say(s, .9)(.3).upper > .45, s + " lifts the upper lip");
for (const s of ["m", "b", "p", "w"]) { const p = say(s, 1)(.3); assert.ok(p.upper < .02 && p.lower < .02, s + " keeps the lips together"); }
assert.ok(say("s", 1)(.3).upper > say("s", .2)(.3).upper, "strong words pull further");
// An A after an S begins 60 to 80 ms before its letter. An M holds until its own release.
const run = first => lipTrack([{ sound: first, start: 0, end: .3 }, { sound: "a", start: .3, end: .7 }], { step: .02, v: new Float32Array(40).fill(1), bands: new Float32Array(160).fill(.5) });
const s = run("s"), low = s(.1).jaw, high = s(.5).jaw;
const half = Array.from({ length: 400 }, (_, i) => i / 1000).find(t => s(t).jaw > (low + high) / 2);
assert.ok(half > .3 - .085 && half < .3 - .055, "vowel lead " + half);
assert.equal(run("m")(.15).press, 1);
assert.equal(run("m")(.15).jaw, 0);
assert.ok(lipsAt([{ sound: "m", start: 0, end: .3 }, { sound: "a", start: .3, end: .7 }], .22, 1).press === 1, "the seal keeps its time");
console.log("Lip lift, vowel lead, seals and silence passed");

if (process.argv[2]) {
  const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 60000 }).trim();
  const tab = bear("open", "http://127.0.0.1:" + Number(process.argv[2]) + "/?style=person", "--id");
  try {
    const result = JSON.parse(bear("eval", tab, "(" + (async () => {
      for (let i = 0; i < 150 && !window.__personReal?.ready; i++) await new Promise(r => setTimeout(r, 60));
      const scene = window.broski, rest = { up: 0, down: 0, lead: 0, side: 0, turn: 1, tilt: 1, press: 0, smile: 0, x: 0, y: 0, away: 0, blink: 0, next: 9 };
      const lips = { jaw: .4, round: 0, stretch: .4, press: 0, bite: 0, tongue: 0, upper: .6, lower: .5 };
      scene.debugFreeze = true; scene.setAssist("speaking"); scene.setFeeling("calm");
      const src = () => .6; src.lips = lips; scene.setVoiceSource(src);
      // Step and read the weights a frame draws.
      const pose = async (face, seconds = .6) => {
        src.face = { ...rest, ...face };
        for (let t = 0; t < seconds; t += 1 / 30) scene.stepEngine(1 / 30);
        await new Promise(r => { scene.onClipFrame = () => { scene.onClipFrame = null; r(); }; });
        const w = scene.faceWeights();
        return { raise: w.browRaise, outerL: w.browOuterUpLeft, outerR: w.browOuterUpRight, down: w.browDownLeft, blink: w.eyeBlinkLeft, look: w.eyeLookX, contact: scene.eyeContact, upL: w.mouthUpperUpLeft, upR: w.mouthUpperUpRight, drop: w.mouthLowerDownLeft, press: w.mouthPressLeft ?? 0, pressR: w.mouthPressRight ?? 0, shift: w.mouthLeft ?? 0, smile: w.mouthSmileLeft, jaw: w.jawOpen, roll: scene.pose.roll, yaw: scene.pose.yaw };
      };
      // Fix the clock for each side, so the idle drift is the same in both and drops out.
      const swing = async (turn, tilt) => {
        const start = scene.time, ends = [];
        for (const side of [1, -1]) { scene.time = start; ends.push(await pose({ side, turn, tilt }, 2)); }
        return { yaw: (ends[0].yaw - ends[1].yaw) * 90 / Math.PI, roll: (ends[0].roll - ends[1].roll) * 90 / Math.PI };
      };
      const out = { calm: await pose({}), ask: await pose({ up: .95, lead: 1 }), firm: await pose({ down: .85 }), away: await pose({ away: 1, x: .5 }, .3), blink: await pose({ blink: 1 }, .1) };
      src.lips = { ...lips, press: 1 }; out.seal = await pose({});
      // Silence between sentences.
      src.lips = { jaw: 0, round: 0, stretch: 0, press: 0, bite: 0, tongue: 0, upper: 0, lower: 0 };
      out.pause = await pose({ press: .19, lead: 1, side: 1 }, 1.5); out.tilt = await pose({ side: -1 }, 1.5); out.grin = await pose({ smile: .3, lead: 1 });
      src.lips = lips; out.open = await pose({ press: .5 });
      out.sway = await swing(1, 1); out.wide = await swing(5, 3.5);
      scene.setFeeling("furious"); await pose({}, 1.5); out.glare = await swing(5, 3.5);
      scene.setFeeling("stern"); out.stern = await pose({}, 1.2); out.sternAsk = await pose({ up: .95 }); out.sternGrin = await pose({ smile: .3 });
      scene.setFeeling("calm"); scene.setStill(true); out.still = await pose({ up: .95, away: 1, x: .5 }, 1.2); scene.setStill(false);
      scene.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 }); out.copy = await pose({ up: .95 }, 1.5); scene.setTracking(null);
      scene.setVoiceSource(null); scene.setAssist(null); out.after = await pose({}, 1.2);
      return JSON.stringify({ ...out, error: scene.realR?.state.error ?? null, gl: scene.canvas.getContext("webgl2").getError() });
    }).toString() + ")()"));
    const { calm, ask, firm, away, blink, seal, stern, sternAsk, still, copy, after, pause, tilt, grin, open, sternGrin } = result;
    assert.equal(result.error, null, "the People shader compiles"); assert.equal(result.gl, 0);
    assert.ok(ask.raise > calm.raise + .3 && ask.outerL > ask.outerR + .1, "a question lifts both brows and one leads");
    assert.ok(firm.down > calm.down + .25);
    assert.ok(away.contact < .1 && away.look > .3 && calm.contact > .8, "a glance lets go of the viewer");
    assert.ok(blink.blink > .8);
    assert.ok(calm.upL > .4 && calm.drop > .35 && seal.upL === 0 && seal.drop === 0, "the lips part from the teeth and still seal");
    assert.ok(pause.press > .14 && pause.press <= .19 && pause.press === pause.pressR && pause.shift > .08 && pause.jaw < .01, "a pause presses the lips gently and draws them to one side");
    assert.ok(open.press < .02, "an open mouth never presses");
    assert.ok(Math.abs(pause.roll - tilt.roll) > .02, "the head tilt changes side with the thought");
    const { sway, wide, glare } = result;
    assert.ok(wide.yaw > 3.5 * sway.yaw && wide.yaw < 9 && wide.roll > 2.5 * sway.roll && wide.roll < 7, "a planned angle turns and tilts the head: " + JSON.stringify({ sway, wide }));
    assert.ok(glare.yaw < .6 * wide.yaw, "an angry face holds its stare " + JSON.stringify(glare));
    assert.ok(grin.smile > calm.smile + .15 && sternGrin.smile < stern.smile + .08, "a cheerful line leaves a smile, but not on a stern face");
    assert.ok(sternAsk.raise - stern.raise < .25, "a stern mood holds the brows down");
    assert.ok(Math.abs(still.raise - calm.raise) < .02 && still.contact > .8, "Still keeps the upper face still");
    assert.ok(copy.raise < .06, "Copy face owns the brows");
    assert.ok(!after.upL && after.raise < .05, "the face returns to rest");
    console.log("Talk face passed on the real renderer");
  } finally { bear("close", tab); }
}
