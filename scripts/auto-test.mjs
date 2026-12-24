// node scripts/auto-test.mjs <preview url>
// Auto, end to end: the shared list, Talk with a stubbed model, and a real call between two pages.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { choices, findMove, heardMove, moodChoices, MOODS, MOVES, movesFor, namedMove } from "../shared/moves.ts";
import { parseVoiceCommands } from "../src/voicecmd.ts";

const base = process.argv[2] ?? "http://127.0.0.1:4173/";
const browser = await chromium.launch({ channel: "chrome", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
const open = async (ctx, query) => {
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(query + ": " + e.message));
  await page.goto(base + query);
  await page.waitForFunction(() => window.broskiCall && window.broskiLive);
  await page.evaluate(() => {
    window.played = [];
    const b = window.broski, perform = b.perform, breath = b.setBreath;
    b.perform = function (g, auto, hold) { if (!auto) window.played.push(g + (hold ? ":" + hold : "")); return perform.call(this, g, auto, hold); };
    b.setBreath = function (l, hold) { if (l) window.played.push("breath-" + l + (hold ? ":" + hold : "")); return breath.call(this, l, hold); };
  });
  return page;
};
const played = page => page.evaluate(() => window.played.splice(0));

function list() {
  for (const all of [MOODS, MOVES]) assert.equal(new Set(all.map(m => m.id)).size, all.length, "ids are unique");
  for (const m of MOVES) {
    const style = m.only ?? "clay";
    assert.ok(m.hint, m.id + " tells the model when to use it");
    for (const name of [m.label, ...(m.say ?? [])]) {
      assert.ok(namedMove(name, style), name);
      const cmd = parseVoiceCommands(name, [], style).cmds[0];
      assert.ok(cmd, "saying " + name + " does something");
      if (m.say?.includes(name)) assert.equal(cmd.g, m.id, name);
    }
    if (m.only) { assert.ok(!findMove(m.id, "clay")); assert.ok(!choices("clay", true).some(x => x.id === m.id)); }
  }
  for (const id of ["cry", "bashful", "flirty", "smitten", "amazed", "indignant"]) assert.ok(!moodChoices(true).some(m => m.id === id), id + " is only for asking");
  assert.ok(!choices("person", true).some(m => m.id === "sleep"));
  assert.equal(choices("person", false).length, 13);
  assert.equal(moodChoices(false).length, 10);
  assert.equal(heardMove("Hi there!", "baymax")?.id, "wave");
  assert.equal(heardMove("Hi there!", "person"), undefined);
  assert.equal(parseVoiceCommands("can you dance", [], "clay").cmds[0]?.g, "headBob");
  for (const text of ["I have to sway the committee", "it was a light breath of wind", "she can bounce back from this"]) assert.equal(parseVoiceCommands(text, [], "clay").cmds.length, 0, text);
  return MOVES.length + " moves and " + MOODS.length + " moods, " + movesFor("person").length + " moves for People";
}

async function talk() {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
  let brain, body;
  await ctx.route("**/api/**", route => {
    if (!route.request().url().includes("/api/chat")) return route.fulfill({ status: 500, json: { error: "test" } });
    body = route.request().postDataJSON();
    return route.fulfill({ json: brain });
  });
  const page = await open(ctx, "?style=people");
  await page.evaluate(() => { speechSynthesis.speak = line => { setTimeout(() => line.dispatchEvent(new Event("start")), 20); setTimeout(() => line.dispatchEvent(new Event("end")), 500); }; });
  let n = 0;
  const say = async (text, feeling, gesture) => {
    brain = { reply: "Reply number " + ++n + ".", feeling, gesture, pad: null }; body = null;
    await played(page);
    await page.evaluate(t => { document.getElementById("sayin").value = t; document.getElementById("saybox").dispatchEvent(new Event("submit", { cancelable: true })); }, text);
    await page.waitForFunction(k => document.getElementById("livebar").innerText.includes("Reply number " + k), n, { timeout: 15000 });
    const mood = await page.evaluate(() => window.broski.selectedMood);
    return { body, mood, played: await played(page) };
  };
  let r = await say("it rained on the walk", "smirk", "headBob");
  assert.deepEqual([r.body.style, r.body.auto, r.mood], ["person", true, "smirk"]);
  assert.ok(r.played.includes("headBob:8"), "a dance the bot picks ends by itself: " + r.played);
  await page.waitForFunction(() => window.broski.selectedMood !== "smirk", null, { timeout: 15000 });
  r = await say("it rained on the walk", "warm", "breathMid"); assert.ok(r.played.includes("breath-mid:8"), String(r.played));
  r = await say("it rained on the walk", "warm", "wave"); assert.ok(!r.played.includes("wave"), "People has no arms");
  r = await say("it rained on the walk", "cry", "sleep"); assert.notEqual(r.mood, "cry");
  await page.evaluate(() => window.broski.setStill(true));
  r = await say("it rained on the walk", "warm", "headBob"); assert.deepEqual(r.played, [], "Still holds the bot's own moves");
  r = await say("it rained on the walk", "warm", "smile"); assert.ok(r.played.includes("smile"));
  await page.evaluate(() => { window.broski.setStill(false); document.getElementById("autobtn").click(); });
  r = await say("it rained on the walk", "smirk", "nod");
  assert.equal(r.body.auto, false); assert.notEqual(r.mood, "smirk", "off keeps to the everyday moods");
  assert.equal(await page.evaluate(() => localStorage.getItem("avatar.auto")), "off");
  await page.reload(); await page.waitForFunction(() => window.broskiCall);
  assert.deepEqual(await page.$$eval("[data-auto]", all => all.map(b => b.ariaPressed)), ["false", "false", "false"], "off survives a reload on every switch");
  // A held loop and breath end on the engine's own clock.
  const after = await page.evaluate(() => {
    const b = window.broski; b.debugFreeze = true;
    b.perform("sway", false, 8); b.setBreath("mid", 8); b.debugAdvance(7);
    const during = [b.activeGestures(false).includes("sway"), b.breath]; b.debugAdvance(1.5);
    const ended = [b.activeGestures(false).includes("sway"), b.breath];
    b.perform("sway"); b.setBreath("mid"); b.debugAdvance(30);
    return [during, ended, [b.activeGestures(false).includes("sway"), b.breath]];
  });
  assert.deepEqual(after, [[true, "mid"], [false, null], [true, "mid"]]);
  await ctx.close();
  return "Talk on, off, Still, reload and timed loops";
}

async function call() {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, permissions: ["microphone"] });
  const host = await open(ctx, "?style=baymax"), guest = await open(ctx, "?style=clay");
  const room = await host.evaluate(() => window.broskiCall.startRoom({ local: true }));
  await guest.evaluate(id => window.broskiCall.joinRoom(id), room);
  for (const p of [host, guest]) await p.waitForFunction(() => window.broskiCall.state().phase === "live" && window.broskiCall.state().viewTarget === "peer", null, { timeout: 20000 });
  const says = async text => {
    await played(guest);
    await host.evaluate(t => window.broskiCall.hear(t), text);
    await guest.waitForTimeout(400);
    return played(guest);
  };
  assert.deepEqual(await says("Hi, how are you?"), ["wave"], "the friend sees Baymax wave");
  assert.deepEqual(await says("I love this song"), [], "it rests between moves");
  assert.deepEqual(await says("do a head bob"), ["headBob:8"], "asking always works");
  assert.deepEqual(await says("stick your tongue out"), [], "only People has a tongue");
  // Rhythm, with made-up loudness: the friend talks for 2 s and pauses.
  // Chrome's fake mic beeps, so mute the real friend first.
  await host.click("#call-spk"); await host.waitForTimeout(1200);
  const listen = (seconds, from) => host.evaluate(([s, t0]) => {
    for (let t = 0; t < s * 1000; t += 16) window.broskiCall.levels(t0 + t, 0, .5);
    for (let t = 0; t < 700; t += 16) window.broskiCall.levels(t0 + s * 1000 + t, 0, 0);
  }, [seconds, from]);
  const hears = async (seconds, from) => { await played(guest); await listen(seconds, from); await guest.waitForTimeout(400); return played(guest); };
  const t = 1e7;
  assert.deepEqual(await hears(2, t), ["nod"]);
  assert.deepEqual(await hears(2, t + 3000), [], "not a nod for every pause");
  assert.deepEqual(await hears(.5, t + 20000), [], "a short sound is not a sentence");
  assert.deepEqual(await hears(10, t + 40000), ["leanIn"], "a long story");
  // The drawer lists this style's moves and the switch stops the reactions.
  await host.click("#call-drawer-btn");
  const buttons = await host.$$eval("#call-reacts button", all => all.map(b => b.dataset.callGesture));
  assert.deepEqual(buttons.slice(0, 6), ["smile", "nod", "winkRight", "wave", "fistBump", "hug"]); assert.ok(!buttons.includes("tongueOut") && !buttons.includes("sleep"));
  assert.equal(buttons.length, movesFor("baymax").filter(m => !m.hidden && !m.ask).length);
  await played(guest); await host.click("#call-reacts [data-call-gesture=hug]"); await guest.waitForTimeout(400);
  assert.deepEqual(await played(guest), ["hug"]);
  await host.click("#call-auto");
  assert.deepEqual(await says("do a head bob"), [], "off means off");
  await host.screenshot({ path: "/tmp/auto/call-off.png" });
  await host.click("#call-auto"); await host.screenshot({ path: "/tmp/auto/call-on.png" });
  await host.evaluate(() => window.broskiCall.endCall());
  await guest.waitForFunction(() => window.broskiCall.state().phase === "idle");
  await ctx.close();
  return "Words, rhythm, reactions and the switch on a real call";
}

// A stand-in for Chrome's on-device recogniser, which revises one growing result and never marks it final.
async function words() {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, permissions: ["microphone"] });
  await ctx.addInitScript(() => {
    let pack = "downloadable";
    class Fake extends EventTarget {
      static available = async o => o.processLocally ? pack : "available";
      static install = async o => { if (!o.processLocally) return false; pack = "available"; return true; };
      get processLocally() { return this.local; } set processLocally(v) { this.local = v; }
      start(track) { window.rec = this; this.track = track; }
      abort() { this.gone = true; this.onend?.(); }
    }
    window.SpeechRecognition = window.webkitSpeechRecognition = Fake;
    window.hearWords = text => window.rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: false })] });
  });
  const host = await open(ctx, "?style=clay"), guest = await open(ctx, "?style=clay");
  const room = await host.evaluate(() => window.broskiCall.startRoom({ local: true }));
  await guest.evaluate(id => window.broskiCall.joinRoom(id), room);
  for (const p of [host, guest]) await p.waitForFunction(() => window.broskiCall.state().phase === "live", null, { timeout: 20000 });
  assert.equal(await host.evaluate(() => !!window.rec), false, "nothing listens before the tap");
  await host.click("#call-spk"); await host.click("#call-drawer-btn"); await host.click("#call-auto-words");
  await host.waitForFunction(() => window.rec);
  assert.ok(await host.evaluate(() => window.rec.processLocally && window.rec.track.kind === "audio"), "only on this device, from the call's mic");
  const says = async text => { await played(guest); await host.evaluate(t => window.hearWords(t), text); await guest.waitForTimeout(1200); return played(guest); };
  assert.deepEqual(await says("do a head"), []);
  assert.deepEqual(await says("do a head Bob"), [], "half a sentence was already used");
  assert.deepEqual(await says("do a head Bob shake your head"), ["shake"], "only the new words count");
  await host.click("#call-mic");
  assert.ok(await host.evaluate(() => window.rec.gone), "muting stops the recogniser");
  await host.click("#call-mic"); await host.waitForFunction(() => !window.rec.gone);
  await host.click("#call-auto"); assert.ok(await host.evaluate(() => window.rec.gone), "Auto off stops it too");
  await ctx.close();
  return "On-device words on a call, mute and Auto off";
}

const results = await Promise.allSettled([Promise.resolve().then(list), talk(), call(), words()]);
await browser.close();
for (const r of results) console.log(r.status === "fulfilled" ? "ok   " + r.value : "FAIL " + r.reason.message);
for (const e of errors) console.log("PAGE " + e);
process.exitCode = errors.length || results.some(r => r.status === "rejected") ? 1 : 0;
