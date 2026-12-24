// node scripts/voice-picker-test.mjs http://127.0.0.1:47431/ [phone|small|desktop]   BrowserBear, a silent fake mic and stubbed voice and chat. Spends nothing.
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { createServer } from "node:http";
const run = promisify(execFile);
const base = new URL(process.argv[2] || "http://127.0.0.1:47431/");
if (!["localhost", "127.0.0.1"].includes(base.hostname)) throw Error("Local preview only");
const out = resolve(process.env.SHOTS || "/tmp/voice-picker");
await mkdir(out, { recursive: true });
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"], { timeout: 40000 })).stdout.trim();

function setup() {
  window.el = id => document.getElementById(id);
  window.asked = []; window.errors = [];
  addEventListener("error", e => errors.push(e.message));
  addEventListener("unhandledrejection", e => errors.push(String(e.reason)));
  navigator.mediaDevices.getUserMedia = async () => (window.source ??= new AudioContext()).createMediaStreamDestination().stream;
  const tone = new DataView(new ArrayBuffer(44 + 32000));
  [0x52494646, , 0x57415645, 0x666d7420].forEach((x, i) => tone.setUint32(i * 4, x));
  tone.setUint32(4, 32036, true); tone.setUint32(16, 16, true); tone.setUint16(20, 1, true); tone.setUint16(22, 1, true);
  tone.setUint32(24, 16000, true); tone.setUint32(28, 32000, true); tone.setUint16(32, 2, true); tone.setUint16(34, 16, true);
  tone.setUint32(36, 0x64617461); tone.setUint32(40, 32000, true);
  const original = fetch;
  window.fetch = async (url, opt) => {
    if (url === "/api/tts") { asked.push(JSON.parse(opt.body)); return new Response(tone.buffer.slice(0), { headers: { "content-type": "audio/wav" } }); }
    if (url === "/api/chat") return Response.json({ reply: "I can hear you.", feeling: "warm", sources: [] });
    if (String(url).startsWith("/api/")) return Response.json({});
    return original(url, opt);
  };
}
// Serve the build through a page sized like a phone or a desktop.
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  if (url.pathname === "/suite") return res.writeHead(200, { "content-type": "text/html" }).end('<body style="margin:0"><iframe id="app" allow="autoplay; microphone" style="display:block;border:0;transform-origin:top left"></iframe>');
  if (url.pathname.startsWith("/api/")) return res.writeHead(404).end();
  const from = await fetch(url), type = from.headers.get("content-type") ?? "";
  const body = url.pathname === "/" ? (await from.text()).replace("<head>", "<head><script>(" + setup + ")()</script>") : Buffer.from(await from.arrayBuffer());
  res.writeHead(from.status, { "content-type": type }).end(body);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));

let passed = 0, failed = 0;
for (const [tag, w, h] of [["phone", 390, 844], ["small", 320, 568], ["desktop", 1280, 800]].filter(size => !process.argv[3] || size[0] === process.argv[3])) {
  const id = await bear("open", "http://127.0.0.1:" + server.address().port + "/suite", "--id");
  const outer = expr => bear("eval", id, expr);
  const js = expr => outer("app.contentWindow.eval(" + JSON.stringify(expr) + ")");
  const act = async (expr, ms = 0) => { await js(expr + ";void 0"); await sleep(ms); };
  const check = async (label, test) => {
    const ok = await js("!!(" + test + ")") === "true";
    ok ? passed++ : failed++;
    console.log(tag, ok ? "PASS" : "FAIL", label, ok ? "" : await js("JSON.stringify([asked,errors])"));
  };
  const until = async expr => {
    for (let i = 0; i < 100; i++) { if (await js("!!(" + expr + ")") === "true") return; await sleep(100); }
    throw Error(tag + " timeout " + expr + " " + await js("JSON.stringify([asked,errors,window.broskiLive?.voiceLog().slice(-8)])"));
  };
  const size = JSON.parse(await outer("(()=>{const s=Math.min(1,innerWidth/" + w + ",innerHeight/" + h + ");app.width=" + w + ";app.height=" + h + ";app.style.transform='scale('+s+')';return [Math.round(" + w + "*s*devicePixelRatio),Math.round(" + h + "*s*devicePixelRatio)]})()"));
  const shot = async name => {
    const file = resolve(out, tag + "-" + name + ".png");
    await bear("shot", id, file);
    await run("magick", [file, "-crop", size.join("x") + "+0+0", "+repage", file]);
  };
  const load = async query => {
    await outer("app.src='/?" + query + "'");
    await until("location.search==='?" + query + "' && window.broskiLive && window.__personReal?.ready");
    await sleep(400);
  };
  const reply = async voice => {
    await act("asked.length=0;if(el('saybox').hidden)el('livekb').click();el('sayin').value='Tell me about whales';el('saybox').requestSubmit()");
    await until("asked.length");
    await check("reply speaks as " + voice, "asked[0].voice==='" + voice + "'");
    await until("el('livestop').hidden");
  };
  const portrait = name => act("document.querySelector('[data-portrait=" + name + "]').click()", 200);
  const choose = voice => act("document.querySelector('[data-voice=" + voice + "]').click()");
  try {
    await outer("localStorage.clear()");
    await load("style=person&a=" + tag);
    await portrait("Darius");
    await check("no voice button before Talk", "!el('livevoice').offsetWidth");
    // A real click, so the browser allows sound.
    await bear("click", id, "--css", "#livemic");
    await until("!el('livemute').hidden");
    await check("voice button is a full tap target", "el('livevoice').offsetWidth>=44 && el('livevoice').offsetHeight>=44");
    await shot("talk");
    await reply("brian");
    await act("el('livevoice').click()", 250);
    await check("list opens on screen", "(()=>{const b=el('voices').getBoundingClientRect();return el('voices').matches(':popover-open')&&b.top>=0&&b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight})()");
    await check("list stays above the dock", "el('voices').getBoundingClientRect().bottom<=el('dock').getBoundingClientRect().top");
    await check("Match avatar names Brian", "document.querySelector('[data-voice=match]').getAttribute('aria-pressed')==='true' && document.querySelector('[data-voice=match]').innerText.includes('Brian')");
    await check("every row is 44px", "[...document.querySelectorAll('#voices button')].every(b=>b.offsetHeight>=44)");
    await shot("voices");
    await act("asked.length=0"); await choose("george");
    await until("asked.length");
    await check("a pick says its name", "asked[0].voice==='george' && asked[0].text==='Hi, this is George.' && el('voices').matches(':popover-open')");
    await until("el('livestop').hidden");
    await check("Talk is listening again", "broskiLive.earOn() && !el('livemute').hidden && el('livebar').dataset.vstate==='listening'");
    await choose("george"); await sleep(1700);
    await check("hearing it again is free", "asked.length===1");
    await act("el('voices').hidePopover()");
    await reply("george");
    await portrait("Mei"); await reply("jessica");
    await portrait("Darius"); await reply("george");
    await act("el('livemic').click()");
    await load("style=person&b=" + tag);
    await portrait("Darius");
    await act("el('gear').click();el('tab-settings').click();el('voicetest').closest('details').open=true", 450);
    await act("asked.length=0;el('voicetest').scrollIntoView({block:'center',behavior:'instant'})", 150);
    await bear("click", id, "--css", "#voicetest"); await until("asked.length");
    await check("choice survives a reload", "asked[0].voice==='george'");
    await until("!broskiLive.voice.playing && el('livestop').hidden");
    await act("el('voicechange').click()", 200);
    await check("Settings opens the same list", "el('voices').matches(':popover-open') && document.querySelector('[data-voice=george]').getAttribute('aria-pressed')==='true'");
    await act("asked.length=0"); await choose("match"); await until("asked.length");
    await check("Match avatar restores Brian", "asked[0].voice==='brian'");
    await until("!broskiLive.voice.playing");
    await check("closing Talk leaves nothing running", "!broskiLive.earOn()");
    await check("no page errors", "!errors.length");
  } catch (e) { failed++; console.log(tag, "FAIL", e.message); await shot("error"); }
  finally { await bear("close", id).catch(() => {}); }
}
server.close();
console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
