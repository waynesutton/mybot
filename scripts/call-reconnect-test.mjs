// Breaks real calls on purpose and checks they recover. Needs a site whose /api/call routes work:
//   npm run dev            (proxies to the deployment in .env.local)
//   node scripts/call-reconnect-test.mjs http://localhost:5173
import dgram from "node:dgram";
import os from "node:os";
import { chromium } from "playwright-core";

const base = (process.argv[2] ?? "http://localhost:5173").replace(/\/$/, "");
const only = process.argv[3];
let failed = 0;
const check = (ok, msg) => { console.log(ok ? "PASS:" : "FAIL:", msg); if (!ok) failed++; };

// Chrome's own throttling ignores call traffic. Relay it through here instead, so the link can be cut.
const lan = Object.values(os.networkInterfaces()).flat().find((i) => i.family === "IPv4" && !i.internal)?.address;
let linkUp = true;
const flows = new Map(), dead = new Set();
const proxy = dgram.createSocket("udp4");
proxy.on("message", (msg, from) => {
  const key = from.address + ":" + from.port;
  if (!linkUp || dead.has(key)) return;
  let out = flows.get(key);
  if (!out) {
    out = dgram.createSocket("udp4");
    out.on("message", (reply) => { if (linkUp && !dead.has(key)) proxy.send(reply, from.port, from.address); });
    flows.set(key, out);
  }
  out.send(msg, 3478, "turn.cloudflare.com");
});
await new Promise((r) => proxy.bind(0, r));
const proxyUrl = `turn:${lan}:${proxy.address().port}?transport=udp`;

const instrument = ({ relay, via, deadFirst, burst, noMic }) => {
  const Native = window.RTCPeerConnection;
  window.__pcs = [];
  window.RTCPeerConnection = class extends Native {
    constructor(config = {}) {
      if (via) config = { ...config, iceServers: (config.iceServers ?? []).filter((s) => s.credential).map((s) => ({ ...s, urls: via })) };
      super({ ...config, ...(relay ? { iceTransportPolicy: "relay" } : {}) });
      this.first = window.__pcs.length === 0;
      window.__pcs.push(this);
    }
    set onicecandidate(fn) {
      super.onicecandidate = (e) => {
        if (deadFirst && this.first) return;
        // Junk first, so the one that works sits past the first batch of 16.
        if (burst && e.candidate) for (let i = 0; i < 20; i++) fn({ candidate: { toJSON: () => ({ candidate: "candidate:1 1 udp 1 192.0.2.1 " + (1000 + i) + " typ host", sdpMid: "0", sdpMLineIndex: 0 }) } });
        fn(e);
      };
    }
  };
  if (noMic) {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let blocked = true;
    window.__allowMic = () => { blocked = false; };
    navigator.mediaDevices.getUserMedia = (c) => c.audio && blocked ? Promise.reject(new Error("denied")) : real(c);
  }
};

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
});
const errors = [];
async function peer(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 700 }, permissions: ["microphone", "camera"] });
  await ctx.addInitScript(instrument, opts);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.cdp = await ctx.newCDPSession(page);
  await page.cdp.send("Network.enable");
  return page;
}
const state = (p) => p.evaluate(() => ({ ...window.broskiCall.state(), label: document.getElementById("call-status").textContent }));
const live = (p, ms = 30000) => p.waitForFunction(() => window.broskiCall.state().phase === "live", null, { timeout: ms });
const ready = (p) => p.waitForFunction(() => Boolean(window.broskiCall));
const packets = (p) => p.evaluate(async () => [...(await window.__pcs.at(-1).getStats()).values()].find((s) => s.type === "inbound-rtp" && s.kind === "audio")?.packetsReceived ?? 0);
const hears = async (p, ms = 2000) => { const a = await packets(p); await p.waitForTimeout(ms); return (await packets(p)) - a; };
// Cuts both the call and the signaling requests.
const network = async (pages, up) => {
  linkUp = up;
  for (const p of pages) await p.cdp.send("Network.emulateNetworkConditions", { offline: !up, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
};

async function call(hostOpts = {}, guestOpts = {}) {
  const [host, guest] = [await peer(hostOpts), await peer(guestOpts)];
  await host.goto(base + "/?style=baymax", { waitUntil: "domcontentloaded" }); await ready(host);
  const room = await host.evaluate(() => window.broskiCall.startRoom());
  await guest.goto(`${base}/?call=${room}&style=visor`, { waitUntil: "domcontentloaded" }); await ready(guest);
  const t = Date.now();
  await guest.evaluate((id) => window.broskiCall.joinRoom(id), room);
  return { host, guest, room, since: () => Date.now() - t };
}
async function hangUp({ host, guest }) {
  await host.evaluate(() => window.broskiCall.endCall()).catch(() => {});
  await guest.waitForFunction(() => window.broskiCall.state().phase === "idle", null, { timeout: 9000 }).then(() => check(true, "Hanging up ends it for both"), () => check(false, "Hanging up ends it for both"));
  await host.context().close(); await guest.context().close();
}

const tests = {
  async drop() {
    const c = await call({ relay: true, via: proxyUrl }, { relay: true, via: proxyUrl });
    await Promise.all([live(c.host), live(c.guest)]);
    check(true, `Relayed call connected in ${c.since()} ms`);
    check(await hears(c.guest) > 50, "Guest hears the host");
    await c.guest.evaluate(() => window.broskiCall.setViewTarget("split"));
    await network([c.host, c.guest], false);
    const down = Date.now();
    await c.host.waitForFunction(() => window.broskiCall.state().phase === "connecting", null, { timeout: 15000 }).catch(() => {});
    const s = await state(c.host);
    check(s.phase === "connecting", `Host noticed after ${Date.now() - down} ms and shows "${s.label}"`);
    await c.host.waitForTimeout(6000);
    await network([c.host, c.guest], true);
    const up = Date.now();
    await Promise.all([live(c.host, 60000), live(c.guest, 60000)]);
    const h = await state(c.host), g = await state(c.guest);
    check(true, `Both live again ${Date.now() - up} ms after the network came back (attempt ${h.attempt})`);
    check(await hears(c.guest) > 50 && await hears(c.host) > 50, "Audio flows both ways again");
    check(g.viewTarget === "split", "Guest kept the view they had chosen");
    await hangUp(c);
  },
  // Wi-Fi to cellular: the old route never comes back, a new one works.
  async switch() {
    const c = await call({ relay: true, via: proxyUrl }, { relay: true, via: proxyUrl });
    await Promise.all([live(c.host), live(c.guest)]);
    for (const key of flows.keys()) dead.add(key);
    const cut = Date.now();
    await c.host.waitForFunction(() => window.broskiCall.state().phase !== "live", null, { timeout: 15000 });
    console.log("host shows:", (await state(c.host)).label);
    const back = await Promise.all([live(c.host, 35000), live(c.guest, 35000)]).then(() => true, () => false);
    const h = await state(c.host);
    check(back, back ? `Reconnected ${Date.now() - cut} ms after the old route died (attempt ${h.attempt})` : `Still "${h.label}" after ${Date.now() - cut} ms`);
    if (back) check(await hears(c.guest) > 50 && await hears(c.host) > 50, "Audio flows both ways again");
    await hangUp(c);
  },
  async stale() {
    const c = await call({ deadFirst: true }, { deadFirst: true });
    await Promise.all([live(c.host, 45000), live(c.guest, 45000)]);
    const s = await state(c.host);
    check(s.attempt > 1, `A dead first attempt was replaced (attempt ${s.attempt}, ${c.since()} ms)`);
    check(await hears(c.guest) > 50, "Audio works on the new attempt");
    await hangUp(c);
  },
  async burst() {
    const c = await call({ burst: true, relay: true }, { burst: true, relay: true });
    await Promise.all([live(c.host, 11000), live(c.guest, 11000)]).then(() => check(true, "Connects when the working route is the 21st one"), () => check(false, "Connects when the working route is the 21st one"));
    check((await state(c.host)).attempt === 1, "No retry was needed");
    await hangUp(c);
  },
  async latemic() {
    for (const who of ["host", "guest"]) {
      const c = await call({ noMic: who === "host" }, { noMic: who === "guest" });
      await Promise.all([live(c.host), live(c.guest)]);
      const other = who === "host" ? c.guest : c.host;
      const before = await hears(other);
      await c[who].evaluate(() => window.__allowMic());
      await c[who].evaluate(() => document.getElementById("call-mic").click());
      await c[who].waitForTimeout(1000);
      const after = await hears(other);
      check(before === 0 && after > 50, `Mic allowed mid-call by the ${who} reaches the other side (${before} then ${after} packets)`);
      await hangUp(c);
    }
  },
};
try {
  for (const [name, run] of Object.entries(tests)) if (!only || only === name) {
    console.log("\n" + name);
    await run().catch((e) => check(false, name + ": " + e.message.split("\n")[0]));
  }
  check(errors.length === 0, `No page errors ${errors.join("; ")}`);
} finally {
  await browser.close();
  proxy.close();
  for (const f of flows.values()) f.close();
}
process.exit(failed ? 1 : 0);
