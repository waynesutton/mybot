// Proves a call works when both people can only use the Cloudflare TURN relay.
// Runs two separate Chrome contexts against a deployed site with direct connections blocked.
//   node scripts/call-relay-test.mjs https://mybot.wtf
import { chromium } from "playwright-core";

const base = (process.argv[2] ?? "https://mybot.wtf").replace(/\/$/, "");
const assert = (ok, msg) => { if (!ok) throw new Error("FAIL: " + msg); console.log("PASS:", msg); };

// "relay" makes the browser drop every direct route, like a network that blocks peer-to-peer.
const forceRelay = () => {
  const Native = window.RTCPeerConnection;
  window.__pcs = [];
  window.RTCPeerConnection = class extends Native {
    constructor(config = {}) {
      super({ ...config, iceTransportPolicy: "relay" });
      this.urls = (config.iceServers ?? []).flatMap((s) => s.urls);
      window.__pcs.push(this);
    }
  };
};

const route = async (page) => page.evaluate(async () => {
  const pc = window.__pcs.at(-1);
  const stats = [...(await pc.getStats()).values()];
  const transport = stats.find((s) => s.type === "transport" && s.selectedCandidatePairId);
  const pair = stats.find((s) => s.id === transport?.selectedCandidatePairId);
  const local = stats.find((s) => s.id === pair?.localCandidateId);
  const remote = stats.find((s) => s.id === pair?.remoteCandidateId);
  const audio = stats.find((s) => s.type === "inbound-rtp" && s.kind === "audio");
  return {
    turn: pc.urls.some((u) => u.startsWith("turn")),
    local: local?.candidateType, remote: remote?.candidateType, via: local?.relayProtocol,
    rttMs: Math.round((pair?.currentRoundTripTime ?? 0) * 1000),
    audioPackets: audio?.packetsReceived ?? 0, lost: audio?.packetsLost ?? 0,
    sent: pair?.bytesSent ?? 0, received: pair?.bytesReceived ?? 0,
  };
});

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
});
let host;
try {
  const open = async () => {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 800 }, permissions: ["microphone", "camera"] });
    await ctx.addInitScript(forceRelay);
    return ctx.newPage();
  };
  host = await open();
  const guest = await open();
  const live = (p) => p.waitForFunction(() => window.broskiCall.state().phase === "live" && window.broskiCall.state().peerConnected, null, { timeout: 30000 });

  await host.goto(base + "/?style=baymax", { waitUntil: "domcontentloaded" });
  await host.waitForFunction(() => Boolean(window.broskiCall));
  const room = await host.evaluate(() => window.broskiCall.startRoom());
  const kind = await host.evaluate(() => window.broskiCall.state().transport);
  assert(room && kind === "convex", "Host opened a room through Convex");

  await guest.goto(`${base}/?call=${room}&style=visor`, { waitUntil: "domcontentloaded" });
  await guest.waitForFunction(() => Boolean(window.broskiCall));
  const t0 = Date.now();
  assert(await guest.evaluate((id) => window.broskiCall.joinRoom(id), room), "Guest joined");
  await Promise.all([live(host), live(guest)]);
  console.log("connected in", Date.now() - t0, "ms");

  await host.waitForTimeout(4000);
  for (const [name, page] of [["Host", host], ["Guest", guest]]) {
    const r = await route(page);
    console.log(name, JSON.stringify(r));
    assert(r.turn, `${name} received TURN servers`);
    assert(r.local === "relay" && r.remote === "relay", `${name} is connected through the relay`);
    assert(r.audioPackets > 50, `${name} hears audio through the relay`);
  }
  await guest.waitForFunction(() => window.broski.styleId === "baymax", null, { timeout: 8000 });
  assert(true, "Guest sees the host's avatar");
} finally {
  await host?.evaluate(() => window.broskiCall?.endCall()).catch(() => {});
  await host?.waitForTimeout(500).catch(() => {});
  await browser.close();
}
