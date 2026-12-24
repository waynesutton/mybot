// node scripts/lean-reply-test.mjs <local preview url>
// A reply in Talk can lean the bot in by itself. Replies and speech are stubbed, so nothing is sent or heard.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 60000 })).stdout.trim();
const origin = new URL(process.argv[2] ?? "http://127.0.0.1:4173").origin;

async function talk(cases) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const b = window.broski, results = [];
  const realFetch = window.fetch, realPerform = b.perform, still = b.still;
  let brain = null, played = [];
  window.fetch = async (input, init) => {
    const url = String(input?.url ?? input);
    if (!url.includes("/api/")) return realFetch(input, init);
    if (url.includes("/api/chat") && brain) return Response.json(brain);
    // Not a 503: that pauses the model for a minute and later cases would get built-in replies.
    return Response.json({ error: "test" }, { status: 500 });
  };
  speechSynthesis.speak = line => {
    setTimeout(() => line.dispatchEvent(new Event("start")), 20);
    setTimeout(() => line.dispatchEvent(new Event("end")), 900);
  };
  b.perform = function (gesture) { played.push(gesture); return realPerform.call(this, gesture); };
  try {
    for (const c of cases) {
      played = [];
      b.still = c.still;
      brain = c.gesture ? { reply: "Reply for " + c.name + ".", feeling: "warm", gesture: c.gesture, pad: null } : null;
      document.getElementById("sayin").value = c.text;
      document.getElementById("saybox").dispatchEvent(new Event("submit", { cancelable: true }));
      let lean = 0;
      for (let i = 0; i < 60; i++) { await wait(50); lean = Math.max(lean, b.pose.lean); }
      results.push({ name: c.name, played, lean: +(lean * 180 / Math.PI).toFixed(1), shown: document.getElementById("livebar").innerText });
      await wait(400);
    }
  } finally { window.fetch = realFetch; delete speechSynthesis.speak; delete b.perform; b.still = still; }
  return JSON.stringify(results);
}

const cases = [
  { name: "model picks Lean in", text: "it rained on the walk", gesture: "leanIn", still: false, leans: true },
  { name: "model picks Nod", text: "it rained on the walk", gesture: "nod", still: false, leans: false },
  { name: "built-in reply", text: "it rained on the walk", still: false, leans: true },
  { name: "Still blocks the bot's own choice", text: "it rained on the walk", gesture: "leanIn", still: true, leans: false },
  { name: "Still keeps a smile", text: "it rained on the walk", gesture: "smile", still: true, leans: false, plays: "smile" },
  { name: "Still allows a lean you ask for", text: "lean in", still: true, leans: true },
];
async function one(style) {
  const id = await bear("open", origin + "/?style=" + style, "--id");
  try {
    await bear("eval", id, "(async()=>{for(let i=0;i<120&&!(window.broskiLive&&(!broski.isPortrait||broski.realActive()));i++)await new Promise(r=>setTimeout(r,80))})()");
    // One case per call keeps each inside the browser's time limit.
    for (const c of cases) {
      const [r] = JSON.parse(await bear("eval", id, "(" + talk + ")(" + JSON.stringify([c]) + ")"));
      console.log(style.padEnd(8), c.name.padEnd(34), "lean", r.lean, r.played.join(","));
      assert.equal(r.played.includes("leanIn"), c.leans, style + ": " + c.name);
      if (c.gesture) assert.ok(r.shown.includes("Reply for " + c.name), style + ": " + c.name + " never got its reply");
      if (c.leans) assert.ok(r.lean > 5, style + ": " + c.name + " did not move the head");
      if (c.plays) assert.ok(r.played.includes(c.plays), style + ": " + c.name);
    }
  } finally { await bear("close", id); }
}
await Promise.all(["clay", "person", "visor"].map(one));
console.log("Lean in from Talk replies passed");
