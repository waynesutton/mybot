// node scripts/still-talk-test.mjs <url>
// Still, voice-led head movement and Lean in on every bot, on the real renderer with a stepped clock.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { parseVoiceCommands } from "../src/voicecmd.ts";

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 60000 })).stdout.trim();
const origin = new URL(process.argv[2] ?? "http://127.0.0.1:4173").origin;

assert.equal(parseVoiceCommands("lean in", [], "clay").cmds[0]?.g, "leanIn");
assert.equal(parseVoiceCommands("lean your head", [], "clay").cmds[0]?.g, "tilt");

async function check() {
  const b = window.broski, id = b.styleId, out = {}, D = 180 / Math.PI;
  b.debugFreeze = b.blinkHold = true; b.clearPreview(); b.setFeeling(null); b.setAssist(null);
  const keys = ["yaw", "pitch", "roll", "lift", "lean", "near"];
  const run = (seconds, each) => { const all = []; for (let t = 0; t < seconds; t += 1 / 60) { each?.(t); b.stepEngine(1 / 60); all.push({ t, open: b.fx.mouthOpen, ...Object.fromEntries(keys.map(k => [k, b.pose[k] * (k.length > 4 || k === "yaw" || k === "roll" ? D : 100)])) }); } return all; };
  const span = (list, k) => Math.max(...list.map(p => p[k])) - Math.min(...list.map(p => p[k]));
  const most = list => Math.max(...keys.map(k => span(list, k)));
  // Two phrases of four words with a pause after each.
  const voice = t => { const p = t % 3.2; return p < 2.1 ? Math.max(0, Math.sin(p / .52 * Math.PI * 2 - Math.PI / 2)) ** .6 * .85 : 0; };

  b.setStill(false); run(2); out.idle = most(run(8));
  b.setStill(true); run(4); out.still = most(run(6));
  out.states = {};
  for (const s of ["loading", "searching", "thinking", "enter", "listening", "speaking", "typing", "reading", "done", "error", "waiting", "offline"]) { b.setAssist(s); run(3); out.states[s] = most(run(4)); }
  b.setAssist(null); b.setFeeling("delighted"); run(3); out.states.delighted = most(run(3)); b.setFeeling(null); run(2);
  b.toggleGesture("nod"); out.stillNod = span(run(1.4), "pitch"); run(2);
  b.setAssist("speaking"); let spoken = run(6.4, t => b.setVoiceLevel(voice(t))); out.stillTalk = most(spoken.slice(120)); out.stillMouth = span(spoken, "open");
  b.setVoiceLevel(null); b.setAssist(null); run(2);

  // Hold the idle movement so only the voice moves the head.
  b.setStill(false); b.debugStill = true; run(2);
  b.setAssist("speaking"); spoken = run(12.8, t => b.setVoiceLevel(voice(t)));
  const mean = l => l.reduce((a, c) => a + c, 0) / l.length;
  const match = lag => { const x = [], y = []; spoken.forEach((p, i) => { const q = spoken[i + lag]; if (q && p.t % 3.2 < 2.1) { x.push(voice(p.t)); y.push(-q.pitch); } }); const mx = mean(x), my = mean(y); return mean(x.map((v, i) => (v - mx) * (y[i] - my))) / Math.sqrt(mean(x.map(v => (v - mx) ** 2)) * mean(y.map(v => (v - my) ** 2))); };
  out.talk = { pitch: span(spoken, "pitch"), roll: span(spoken, "roll"), follow: Math.max(...[0, 3, 6, 9, 12, 15].map(match)), lag: [0, 3, 6, 9, 12, 15].map(match).map(v => +v.toFixed(2)) };
  out.talk.sides = [1, 4.2, 7.4, 10.6].map(t => Math.sign(spoken.find(p => p.t >= t).roll));
  b.setVoiceLevel(0); run(2.5); out.pause = most(run(3, () => b.setVoiceLevel(0)));
  b.setVoiceLevel(null); b.setAssist("speaking"); const preview = run(6); out.preview = { pitch: span(preview, "pitch"), mouth: span(preview, "open") };
  b.setAssist(null); run(2);
  b.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 }); run(3); out.tracked = most(run(4, t => b.setVoiceLevel(voice(t)))); b.setVoiceLevel(null); b.setTracking(null); run(3);

  const rest = run(.2).at(-1); b.toggleGesture("leanIn"); const lean = run(2.2); run(2); const after = run(.2).at(-1);
  out.lean = { by: Math.max(...lean.map(p => p.lean)) - rest.lean, near: Math.max(...lean.map(p => p.near)), back: Math.abs(after.lean - rest.lean), active: b.activeGestures(false).length };
  b.debugStill = b.debugFreeze = b.blinkHold = false; b.setFeeling(null);
  out.gl = b.gl.getError();
  return JSON.stringify({ id, ...out });
}

const styles = ["broski", "visi", "clay", "feelings", "alloy", "joystick", "person", "visor", "baymax", "lumi", "sila", "2x", "aumi"];
const failed = [];
async function one(style) {
  const id = await bear("open", origin + "/?style=" + style, "--id");
  try {
    const r = JSON.parse(await bear("eval", id, `(async()=>{for(let i=0;i<150&&!(window.broski&&(!broski.isPortrait||broski.realActive()));i++)await new Promise(r=>setTimeout(r,80));await new Promise(r=>setTimeout(r,300));return (${check})()})()`));
    const portrait = style === "person" || style === "alloy", ok = (name, pass) => { if (!pass) failed.push(style + ": " + name); };
    ok("moves on its own", r.idle > 1); ok("still holds", r.still < .05);
    for (const [s, v] of Object.entries(r.states)) ok("still in " + s, v < .1);
    ok("nod works in Still", r.stillNod > 4); ok("still while talking", r.stillTalk < .1); ok("mouth moves in Still", portrait || r.stillMouth > .2);
    ok("follows the voice", r.talk.follow > .8); ok("visible dips", r.talk.pitch > (portrait ? 2.5 : 5) && r.talk.pitch < 16); ok("phrases tip each way", r.talk.sides.every((v, i, a) => v && (!i || v === -a[i - 1])));
    ok("settles in a pause", r.pause < .3); ok("preview", r.preview.pitch > 1.5 && r.preview.mouth > .2);
    ok("Copy face keeps the head", r.tracked < 1);
    ok("lean in", r.lean.by > 9 && r.lean.near > 6 && r.lean.back < 1 && !r.lean.active); ok("WebGL", !r.gl);
    console.log(style.padEnd(9), "idle", r.idle.toFixed(1), "still", Math.max(r.still, r.stillTalk, ...Object.values(r.states)).toFixed(3), "| talk dips", r.talk.pitch.toFixed(1) + "°", "match", r.talk.follow.toFixed(2), "pause", r.pause.toFixed(2), "| lean", r.lean.by.toFixed(0));
  } finally { await bear("close", id); }
}
for (let i = 0; i < styles.length; i += 3) await Promise.all(styles.slice(i, i + 3).map(one));
console.log(failed.length ? "FAILED\n" + failed.join("\n") : "All " + styles.length + " styles passed");
process.exitCode = failed.length ? 1 : 0;
