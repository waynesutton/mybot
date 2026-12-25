import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { defaults, defaultMessages, validate } from "../shared/limits.ts";
import { lookup } from "../convex/search.ts";

async function load(name) {
  const result = await build({ entryPoints:["convex/" + name + ".ts"], bundle:true, platform:"node", format:"esm", write:false });
  return import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].text).toString("base64"));
}
const { reserve } = await load("tts");
const { reserveWeb } = await load("chat");
const { overview, save } = await load("admin");
const { allowed } = await load("adminAccess");
delete process.env.ADMIN_EMAILS;
assert.ok(!allowed("admin@example.com"));
process.env.ADMIN_EMAILS = " admin@example.com, owner@example.org ,";
for (const name of ["admin@example.com", "owner@example.org"]) assert.ok(allowed(name));
for (const name of [null, "", "other@example.com", "admin@example.com.evil", "Admin@example.com"]) assert.ok(!allowed(name));
const visitor = { auth: { getUserIdentity: async () => null } };
await assert.rejects(overview._handler(visitor, {}));
await assert.rejects(save._handler(visitor, { limits: defaults, revision: 0 }));
assert.equal(validate(defaults), undefined);
for (const value of [0, NaN, 1.5, 301]) assert.ok(validate({ ...defaults, inputRate: value }));
const now = Date.now();
let mine = [], site = 0, settings, chat, calls = new Map();
const db = {
  query(table) {
    let index, key;
    return {
      withIndex(name, range) { index = name; range?.({ eq(_, value) { key = value; return this; }, gte() { return this; }, lt() { return this; } }); return this; },
      first() { return table === "callDaily" ? calls.get([...calls.keys()].sort()[0]) ?? null : null; },
      order(direction) { assert.equal(direction, "desc"); return this; },
      take(n) { return index === "by_ts" ? [] : mine.slice(0,n); },
      unique() {
        if (table === "adminSettings") return settings;
        if (table === "chatDaily") return chat;
        if (table === "callDaily") return calls.get(key);
        return { calls: 1, chars: site };
      },
    };
  },
  patch(table, _, data) { if (table === "chatDaily") chat = { ...chat, ...data }; },
  insert(table, data) { if (table === "chatDaily") chat = data; return table; },
};
const clip = () => reserve._handler({db}, {client:"local", now, chars:2, speechInput:true});
mine = Array.from({length:99}, () => ({ts:now-1000,chars:2}));
assert.equal((await clip()).ok,true);
mine.push(mine[0]);
assert.equal((await clip()).reason,"rate");
mine = Array.from({length:599}, () => ({ts:now-120000,chars:2}));
assert.equal((await clip()).ok,true);
mine.push(mine[0]);
assert.equal((await clip()).reason,"client_daily");
mine = [];
site = 5999;
assert.equal((await clip()).reason,"daily");
site = 5998;
assert.equal((await clip()).ok,true);
settings = { limits: { ...defaults, inputSite: 1, credits: 2 } };
assert.equal((await clip()).reason,"daily");
const previous = globalThis.fetch;
try {
  process.env.FIRECRAWL_API_KEY = crypto.randomUUID();
  assert.equal(await reserveWeb._handler({db},{}),true);
  assert.equal(chat.fireCredits,2);
  assert.equal(await reserveWeb._handler({db},{}),"firecrawl");
  globalThis.fetch = async (url, options) => {
    assert.equal(url,"https://api.firecrawl.dev/v2/search");
    assert.equal(options.headers.Authorization,"Bearer " + process.env.FIRECRAWL_API_KEY);
    assert.equal(options.redirect,"error");
    assert.ok(!options.body.includes(process.env.FIRECRAWL_API_KEY));
    return Response.json({data:{web:[]}});
  };
  await lookup("Seattle",AbortSignal.timeout(3000),process.env.FIRECRAWL_API_KEY);
} finally { globalThis.fetch = previous; }
console.log("Admin denial, allowlist, limits, 100th clip, 20 minutes per visitor, site minutes and Firecrawl credit checks passed.");

// Exercise settings persistence with a test-only identity injected into the bundle.
const testBuild = await build({
  entryPoints: ["convex/admin.ts"], bundle: true, platform: "node", format: "esm", write: false,
  plugins: [{ name: "signed-in-test", setup(b) {
    b.onLoad({filter:/adminAccess\.ts$/}, () => ({ contents: 'export async function requireAdmin(){return "admin@example.com"}' }));
  } }],
});
const signed = await import("data:text/javascript;base64," + Buffer.from(testBuild.outputFiles[0].text).toString("base64"));
settings = undefined;
const capture = (_, data) => { settings = data; };
const writer = { db: { ...db, insert: capture, patch: (table, _, data) => capture(table, data) } };
await signed.save._handler(writer, {revision:0,limits:defaults});
assert.equal(settings.revision,1);
assert.equal(settings.limits.searchCents, 500);
await assert.rejects(signed.save._handler(writer, {revision:0,limits:defaults}));
await assert.rejects(signed.save._handler(writer, {revision:1,limits:{...defaults,credits:-1}}));
await signed.save._handler(writer, {revision:1, limits:{...defaults,inputRate:42}});
const result = await signed.overview._handler(writer, {});
assert.equal(result.limits.inputRate,42);
assert.equal(result.revision,2);
assert.ok(!JSON.stringify(result).includes(process.env.FIRECRAWL_API_KEY));
console.log("Simulated admin save, conflict, invalid update and secret redaction checks passed.");

const { publicMessage } = await load("limits");
assert.deepEqual(result.messages, defaultMessages);
assert.equal(result.history.length,7);
assert.deepEqual(result.usage, result.history.at(-1));
assert.equal(result.history.at(-1).day, result.day);
assert.equal(new Date(result.day) - new Date(result.history[0].day), 6 * 86400000);
const copy = { ...defaultMessages, all: "Check back later.", elevenlabs: "Voice is resting." };
for (const messages of [{ ...copy, all: "   " }, { ...copy, firecrawl: "a".repeat(241) }])
  await assert.rejects(signed.save._handler(writer, { revision: 2, limits: defaults, messages }));
await signed.save._handler(writer, { revision: 2, limits: defaults, messages: copy });
assert.equal(await publicMessage._handler(writer, { service: "elevenlabs" }), copy.elevenlabs);
assert.equal(await publicMessage._handler(writer, { service: "gemini" }), copy.all);
// Calls: no data before tracking began, then zeros on quiet days.
assert.ok(result.history.every(d => d.calls === null));
const totals = { created: 3, connected: 2, failed: 1, reconnects: 4, relayed: 1, seconds: 90 };
calls.set(result.history[3].day, { _id: "row", day: result.history[3].day, ...totals });
const tracked = (await signed.overview._handler(writer, {})).history.map(d => d.calls);
assert.deepEqual(tracked.slice(0, 3), [null, null, null]);
assert.deepEqual(tracked[3], totals);
assert.deepEqual(tracked[6], { created: 0, connected: 0, failed: 0, reconnects: 0, relayed: 0, seconds: 0 });
const { balances, authorizeBalances } = await load("admin");
await assert.rejects(authorizeBalances._handler(visitor, {}));
await assert.rejects(balances._handler({runQuery: async () => { throw Error("denied"); }}, {}));
process.env.ELEVENLABS_API_KEY = crypto.randomUUID();
try {
  const ctx = {runQuery: async () => null};
  globalThis.fetch = async (url, options) => {
    assert.equal(options.redirect, "error");
    if (url === "https://api.elevenlabs.io/v1/user/subscription") {
      assert.equal(options.headers["xi-api-key"], process.env.ELEVENLABS_API_KEY);
      return Response.json({ character_count: 20, character_limit: 80, private: true });
    }
    assert.equal(url, "https://api.firecrawl.dev/v2/team/credit-usage");
    assert.equal(options.headers.Authorization, "Bearer " + process.env.FIRECRAWL_API_KEY);
    return Response.json({ data: { remainingCredits: 110, planCredits: 100, private: true } });
  };
  assert.deepEqual(await balances._handler(ctx, {}), { elevenlabs: { remaining: 60, total: 80 }, firecrawl: { remaining: 110, total: 100 } });
  globalThis.fetch = async () => new Response("", {status: 403});
  assert.deepEqual(await balances._handler(ctx, {}), { elevenlabs: null, firecrawl: null });
} finally { globalThis.fetch = previous; }
console.log("Seven UTC days, shared copy, overrides, admin-only balances and failure handling passed.");
// The /admin CSP drops inline style attributes. Set dynamic styles through the DOM.
for (const file of ["admin.html", "src/adminDashboard.ts", "src/adminStats.ts", "src/adminView.ts", "src/admin.ts"])
  assert.doesNotMatch(readFileSync(file, "utf8"), /\sstyle=/, file + " has a style attribute the admin CSP blocks");
