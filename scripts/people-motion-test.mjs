// Run with Node 24. No camera or voice service needed.
import assert from "node:assert/strict";
import { shoulderPose, ShoulderTracker } from "../src/shoulders.ts";
import { estimateCues, timedCues, lipsAt, lipTrack, exampleSpeech } from "../src/speech-shapes.ts";
import { clampPerson, decodePerson, encodePerson, defaultPerson, portraits, P_KEYS } from "../src/person-params.ts";
import { steadyJaw } from "../src/mouth.ts";

// Hold a vowel with a small camera wobble, then open and close quickly.
for (const fps of [15, 30, 60]) {
  const ms = 1000 / fps;
  let previous = 0.5, motion = 0, filtered = 0;
  for (let i = 0; i < 2 * fps; i++) {
    const current = 0.5 + 0.01 * Math.sin(2 * Math.PI * 6.25 * i / fps);
    const jaw = steadyJaw(current, previous, ms);
    motion += (current - 0.5) ** 2;
    filtered += (jaw - 0.5) ** 2;
    previous = jaw;
  }
  assert.ok(filtered < motion * 0.7, `Unsteady jaw at ${fps} fps`);
  for (const [v, last] of [[0.1, 0.12], [0.97, 0.95], [0.55, 0], [0.3, 1], [0, 1], [1, 0]]) {
    assert.equal(steadyJaw(v, last, ms), v);
  }
}
for (const ms of [0, -1, 100, 950]) assert.equal(steadyJaw(0.5, 0.49, ms), 0.5);
console.log("Copy face jaw holds, quick syllables and tracking gaps passed");

const points = Array(11).fill(null).concat({ x: .75, y: .6, visibility: 1 }, { x: .25, y: .4, visibility: 1 });
assert.equal(shoulderPose(points, 2).roll, Math.atan2(.6 - .4, 1));
assert.equal(shoulderPose(points, 1).roll, .32);
points[11].y = .1;
assert.equal(shoulderPose(points, 1).roll, -.32);
assert.equal(shoulderPose([], 1), null);
assert.equal(shoulderPose(points, NaN), null);
const tracker = new ShoulderTracker();
tracker.detector = { detectForVideo: () => ({ landmarks: [points] }), close() {} };
const camera = { videoWidth: 640, videoHeight: 480 };
assert.equal(tracker.sample(camera, 1000).x, 0);
points[11].x -= .1;
points[12].x -= .1;
assert.ok(tracker.sample(camera, 1120).x > 0);
points[11].visibility = .2;
assert.equal(shoulderPose(points, 1), null);
assert.ok(tracker.sample(camera, 1250));
assert.equal(tracker.sample(camera, 1500), null);
tracker.stop();

const timing = { characters: ["M","o","e"], character_start_times_seconds: [0,.3,.6], character_end_times_seconds: [.3,.6,.9] };
assert.deepEqual(timedCues({ ...timing, character_end_times_seconds: [.1] }), []);
for (const cues of [timedCues(timing), estimateCues("moe", .9)]) {
  assert.equal(lipsAt(cues, .05, 1).press, 1);
  assert.ok(lipsAt(cues, .35, 1).round > .8);
  assert.ok(lipsAt(cues, .7, 1).stretch > .7);
  assert.equal(lipsAt(cues, .35, 0).jaw, 0);
  assert.equal(lipsAt(cues, 1, 1), undefined);
}
const phrase = timedCues({ characters: ["p","h","o","t","h"], character_start_times_seconds:[0,.1,.2,.3,.4], character_end_times_seconds:[.1,.2,.3,.4,.5] });
assert.deepEqual(phrase.map(c=>c.sound), ["ph","o","th"]);
assert.ok(lipsAt(phrase,.04,1).bite>.85 && lipsAt(phrase,.35,1).tongue>.9);
assert.equal(lipsAt(phrase,.35,0).tongue,0);
// Check the same movements with service timing and the device-voice fallback.
const sounds = "oh oo we sh ch j r k i ee m";
const letters = Array.from(sounds);
const aligned = timedCues({
  characters: letters,
  character_start_times_seconds: letters.map((_, i) => i * .1),
  character_end_times_seconds: letters.map((_, i) => (i + 1) * .1),
});
for (const cues of [aligned, estimateCues(sounds, 3)]) {
  assert.equal(cues.map(c => c.sound).join(""), sounds, "retain caption offsets");
  const at = sound => {
    const c = cues.find(c => c.sound === sound);
    assert.ok(c, "Missing sound " + sound);
    return lipsAt(cues, c.start, 1);
  };
  const oh = at("oh"), oo = at("oo"), w = at("w"), sh = at("sh");
  assert.ok(oh.jaw > oo.jaw + .15 && oo.jaw > w.jaw + .10);
  assert.ok(w.round > .88 && oo.round > oh.round && oh.round > sh.round);
  assert.deepEqual(sh, at("ch"));
  assert.deepEqual(sh, at("j"));
  assert.ok(at("r").round < sh.round && at("r").round > 0 && at("k").round === 0);
  assert.ok(at("i").stretch < at("ee").stretch && at("m").press === 1);
}
const we = timedCues({characters:["w","e"],character_start_times_seconds:[0,.12],character_end_times_seconds:[.1,.23]});
assert.ok(lipsAt(we,.025,1).stretch > 0, "w starts releasing into the vowel early");
for (const fps of [15,30,60]) {
  let round = 1;
  for (let frame = 0; frame / fps < .2; frame++) {
    const pose = lipsAt(we, frame / fps, 1);
    assert.ok(pose && pose.round <= round && pose.round + pose.stretch > .7, "continuous w to e");
    round = pose.round;
  }
}
assert.deepEqual(lipsAt(we,.085,1), lipsAt(we,.11,1), "bridge a 20 ms alignment gap");
assert.equal(lipsAt([we[0],{...we[1],start:.2}],.12,1), undefined, "keep a real pause");
assert.ok(Object.values(exampleSpeech(4.1)).every(v => v === 0), "silent preview ends at rest");
console.log("Aligned and estimated speech poses, transitions, pauses and release passed");

// A real reply assigned the end of "blue" to the following space. Keep the
// round vowel through the voiced part of that space and close for the B.
const blue = timedCues({
  characters: [..."blue boat."],
  character_start_times_seconds: [0,.04,.08,.12,.16,.24,.34,.44,.54,.64],
  character_end_times_seconds: [.04,.08,.12,.16,.24,.34,.44,.54,.64,.96],
});
const original = structuredClone(blue);
const env = {step:.02, v:new Float32Array(48).fill(.9), bands:new Float32Array(48*4).fill(.75)};
env.v.fill(0,32);
env.bands[13*4+2] = 0;
const at = lipTrack(blue,env);
assert.deepEqual(blue,original,"caption offsets stay intact");
assert.ok(at(.15).jaw>.3 && at(.15).round>.45 && at(.15).stretch===0);
assert.equal(at(.245).press,1,"stop at the quiet part of B");
assert.equal(at(.245).jaw,0);
assert.ok(at(.37).round>.55 && at(.46).round>.55,"one rounded vowel in boat");
for(const t of [-.05,.72,.96,2]) assert.ok(Object.values(at(t)).every(v=>v===0),"silent at "+t);
const quiet = lipTrack(blue,{...env,v:new Float32Array(48)});
assert.equal(quiet(.15).jaw,0,"an actual pause at the same word break");
assert.equal(quiet(.15).round,0);
const onset = lipTrack([{sound:"m",start:0,end:.16},{sound:"a",start:.16,end:.3}],env);
assert.equal(onset(.015).jaw,0,"stay closed from the first frame of an initial M");
for(const sound of ["m","b","p"]) {
  const short = [{sound:"e", start:0,end:.2},{sound,start:.2,end:.22},{sound:"a",start:.22,end:.48}];
  const track = lipTrack(short,env);
  for(const fps of [30,60]) {
    const samples = Array.from({length:Math.floor(.45*fps)},(_,i)=>track(i/fps));
    assert.ok(samples.some(p=>p.press===1 && p.jaw===0),sound+" seals at "+fps+" fps");
    assert.ok(samples.at(-1).jaw>.5);
    assert.ok(samples.every(p=>Object.values(p).every(x=>x>=0 && x<=1)));
  }
}
// Both voices timed the silent B in “doubt” and the spoken B in “buy” at 27 ms.
// Check the whole blend, including the frame before the letter arrives.
for (const text of ["debt", "doubt", "subtle", "receipt", "‘DEBTS!’", "receipts", "doubted",
  "undoubtedly", "doubtful", "subtly", "subtleties", "indebted", "debt-free"]) {
  const letters = Array.from(text);
  const start = letters.map((_,i) => .08 + i * .05);
  const aligned = timedCues({ characters: letters, character_start_times_seconds: start,
    character_end_times_seconds: start.map((t,i) => t + (/[bp]/i.test(letters[i]) ? .027 : .05)) });
  const zeroLength = aligned.map(c => /^[bp]$/.test(c.sound) ? {...c, end:c.start} : c);
  for (const cues of [aligned, zeroLength, estimateCues(text,.75)]) {
    const original = structuredClone(cues);
    const track = lipTrack(cues,env);
    for (let ms = 0; ms < 800; ms += 5) {
      assert.equal(track(ms/1000).press,0,text+" in Talk and Record");
      assert.equal(lipsAt(cues,ms/1000,1)?.press ?? 0,0,text+" in the fallback");
    }
    assert.deepEqual(cues,original);
    assert.equal(cues.map(c=>c.sound).join(""),text.toLowerCase());
  }
}
const mixed = timedCues({
  characters: [..."doubt buy"],
  character_start_times_seconds: [0,.04,.08,.12,.147,.2,.3,.327,.4],
  character_end_times_seconds: [.04,.08,.12,.147,.2,.3,.327,.4,.5],
});
const mixedTrack = lipTrack(mixed,{...env,bands:new Float32Array(env.bands.length).fill(.75)});
for (const sample of [mixedTrack, t=>lipsAt(mixed,t,1)]) {
  assert.equal(sample(.11).press,0,"no seal on a 27 ms silent B");
  assert.ok(sample(.11).jaw>0,"keep the vowel open");
  assert.equal(sample(.28).press,1,"keep a 27 ms spoken B in the same reply");
}
for (const text of ["buy", "maybe", "debit", "repeat", "obtain", "subtitle", "subtlety's best", "kept", "apt", "debt paid"]) {
  const cues=estimateCues(text,.55), track=lipTrack(cues,env);
  const samples=Array.from({length:120},(_,i)=>i*.005);
  assert.ok(samples.some(t=>track(t).press===1 && track(t).jaw===0),text+" keeps a spoken closure");
  assert.ok(samples.some(t=>lipsAt(cues,t,1)?.press===1),text+" keeps a spoken closure in the fallback");
}
console.log("Silent letters, spoken stops and unchanged caption cues passed");

// Lips keep a vowel's shape through the consonants beside it, up to the next real stop.
const spoken = (text, seconds = .065 * text.length) => {
  const cues = estimateCues(text, seconds), kept = structuredClone(cues), n = Math.ceil(seconds / .02) + 10;
  const track = lipTrack(cues, { step: .02, v: new Float32Array(n).fill(.8), bands: new Float32Array(n * 4).fill(.5) });
  // Sample both the audio track and the fallback in the middle of the nth cue with this sound.
  const at = (sound, nth = 0) => { const c = cues.filter(c => c.sound === sound)[nth], t = (c.start + c.end) / 2 - .025; return [track(t), lipsAt(cues, t, .8)]; };
  assert.ok(track(.1).jaw >= 0 && lipsAt(cues, .1, .8)); assert.deepEqual(cues, kept, "captions keep their cues");
  return at;
};
for (const p of spoken("cool moon")("l")) assert.ok(p.round > .5, "L stays round between two OO sounds " + p.round);
for (const p of spoken("two shoes")("t")) assert.ok(p.round > .4, "T rounds before OO " + p.round);
for (const p of spoken("see green trees")("t")) assert.ok(p.stretch > .5 && p.round < .05, "T stays wide between two EE sounds " + p.stretch);
for (const p of spoken("choose")("e")) assert.ok(p.stretch < .4 && p.round > .2, "the silent E in choose does not pull wide " + p.stretch);
for (const word of ["the", "me", "maybe", "recipe"]) for (const p of spoken(word)("e", word === "recipe" ? 1 : 0)) assert.ok(p.stretch > .4, "the last E in " + word + " is spoken " + p.stretch);
for (const p of spoken("room move", 1.4)("m")) assert.ok(p.press > .98 && p.jaw < .01, "a seal keeps its shape " + p.press);
for (const p of spoken("too few", 1.2)("f")) assert.ok(p.bite > .5, "F keeps its bite");
const apart = [{ sound: "oo", start: 0, end: .2 }, { sound: "t", start: .6, end: .8 }];
assert.ok(lipsAt(apart, .67, 1).round < .01, "nothing carries across a stop");
console.log("Carried lip shapes, silent E and closures passed");

const estimated = lipTrack(estimateCues("oh my",.96),env);
assert.ok(estimated(.08).round>.5 && estimated(.08).jaw>.4);
console.log("Voiced word breaks, rounded vowels, brief seals and silent audio passed");
for (const [name,preset] of Object.entries(portraits)) {
  assert.ok(Number.isInteger(preset.lipGloss), name+" has a chosen finish");
  if (preset.lipColor) assert.ok(Number.isInteger(preset.lipCoverage), name+" has a chosen coverage");
  const person = { ...defaultPerson(), ...preset };
  assert.deepEqual(decodePerson(encodePerson(person)), person);
  for (const firstMissing of ["stubble", "beard", "lipGloss", "upperLip", "lipCoverage"]) {
    const offset = P_KEYS.indexOf(firstMissing);
    const old = Buffer.from(encodePerson(person), "base64url").subarray(0,offset+1);
    const known = Object.fromEntries(P_KEYS.slice(0,offset).map(k => [k,person[k]]));
    assert.deepEqual(decodePerson(old.toString("base64url")), { ...defaultPerson(), ...known });
  }
}
assert.equal(clampPerson({ liner: 101, stubble: -5 }).liner, 100);
console.log("Shoulder motion, speech and portrait compatibility passed");

import { eyeAim, followLid } from "../src/person-eyes.ts";
const origin = [0, 0, 0];
assert.deepEqual(eyeAim([0, 0, 1], origin, 1, -1, 0), { yaw: .35, pitch: -.25 });
assert.equal(eyeAim([1, 0, -1], origin, 0, 0, 1).yaw, 0);
assert.ok(eyeAim([0, 0, 1], [.03, 0, 0], 0, 0, 1).yaw < 0);
assert.ok(followLid(-.2, 0, 0).closed > 0);
assert.ok(followLid(.2, 0, 0).wide > 0);
assert.deepEqual(followLid(.2, 1, 1), { closed: 1, wide: 0 });
console.log("Eye contact, gaze and full closure passed");

// Tilting or shrugging must never stretch the segment between the two pivots.
import { neckPose, neckBase, skullBase } from "../src/neck.ts";
const length = Math.hypot(skullBase.y - neckBase.y, skullBase.z - neckBase.z);
for (const yaw of [-1.3, -.7, 0, .7, 1.3]) for (const pitch of [-.8, -.32, 0, .32, .8]) {
  for (const roll of [-.73, 0, .73]) for (const shoulder of [-.32, 0, .32]) {
    const n = neckPose({ yaw, pitch, roll, lift: .15, lean: .12 }, shoulder);
    assert.ok(Math.abs(Math.hypot(n.x, n.y, n.z) - length) < 1e-7);
    assert.ok(Math.abs(n.pitch) <= .395 && Math.abs(n.roll) <= .57);
    assert.ok(Math.abs(n.torsoYaw + n.yaw) <= .94);
    const rest = neckPose({ yaw, pitch, roll, lift: 0, lean: 0 }, shoulder);
    assert.deepEqual({ ...n, lift: 0, lean: 0 }, rest);
  }
}
assert.equal(neckPose({ yaw: 0, pitch: 0, roll: .18, lift: 0, lean: 0 }, .18).roll, 0);
const nod = { yaw: 0, pitch: -.41, roll: 0, lift: 0, lean: 0 };
assert.ok(neckPose({ ...nod, yaw: .7 }, 0).pitch > neckPose(nod, 0).pitch);
assert.equal(neckPose({ ...nod, yaw: .7, pitch: -.12 }, 0).pitch, -.12);
console.log("225 neck and shoulder combinations passed");
