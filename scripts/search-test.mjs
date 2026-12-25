// Run with Node 24. No network or account required.
import assert from "node:assert/strict";
import { answerWeb, dailyBudget, formatAnswer, GATEWAY, lookup, searchHits, WEB_RESERVE } from "../convex/search.ts";
import { webQuery, routeSearch } from "../shared/search-route.ts";

for (const text of ["Can you access the internet?", "Can you search the web?", "What did I tell you today?", "I had a really hard day.", "Look up", "How are you today?", "What is my current mood?", "How do you feel?", "What is a star?"]) {
  assert.equal(webQuery(text), null, text);
}
for (const text of ["I heard the news.", "What did I tell you about the news?"]) assert.equal(webQuery(text), null, text);
for (const text of ["Weather in Tokyo", "What's the latest news?", "What's the news?", "Tell me the news", "Who won last night?", "What is the price of gold?", "Hey Avatar, tell me today's forecast", "Search the web for live scores"]) {
  assert.equal(webQuery(text)?.kind, "current", text);
}
for (const prefix of ["Search for", "Please look up", "Can you search online for", "Google", "Hey Avatar, check the web for"]) {
  assert.deepEqual(webQuery(prefix + " moons of Mars"), { kind: "lookup", query: "moons of Mars" });
}
assert.equal(dailyBudget(undefined), 5000);
assert.equal(dailyBudget("100") / WEB_RESERVE, 1000);
assert.equal(dailyBudget("4"), 40);
const route = (...texts) => routeSearch(texts.map((text, i) => ({ role: i % 2 ? "assistant" : "user", text })), true);
for (const q of ["Do you have access to the internet?", "Can you search the web?", "Are you connected to the internet right now?"]) {
  assert.match(route(q).reply, /I can search/);
  assert.match(routeSearch([{role:"user", text:q}], false).reply, /off/);
}
const spoken = "All right, Temu, what's the weather in San Francisco today?";
for (const text of [spoken, "hey temu whats the weather in San Francisco today", "Temu, do you know what the weather is in San Francisco today?"]) {
  assert.equal(route(text)?.query, "San Francisco weather forecast today", text);
}
assert.equal(route(spoken, "Result", "Okay, Temu, how about tomorrow?").query, "San Francisco weather forecast tomorrow");
assert.equal(route("Hey Iris, could you search for the moons of Mars?").query, "the moons of Mars?");
assert.equal(route("So, do you know what the score is for the Warriors?").kind, "current");
assert.equal(route("Hey Temu, any news about San Francisco?").kind, "current");
assert.equal(route("All right, Temu, what is Apple trading at?").kind, "current");
assert.match(route("Hey Robin, can you search the web?").reply, /I can search/);
for (const text of ["Hey Temu, how are you today?", "Okay, what did I tell you about the weather?", "Hey, don't search for this", "I wonder what my plans are today", "Hey Iris, look up"]) {
  assert.equal(route(text), null, text);
}
const rain = "Can you tell me if it will rain in San Francisco tomorrow?";
assert.equal(route(rain).query, "San Francisco weather forecast tomorrow rain");
const ask = route("What is the weather near me?").reply;
assert.match(ask, /city/);
assert.equal(route("Weather near me?", ask, "New York", "Result", "What about tomorrow?").query, "New York weather forecast tomorrow");
assert.equal(route(rain, "Result", "How about London?").query, "London weather forecast tomorrow rain");
assert.equal(route(rain, "Result", "Tell me a joke", "Ok", "Tomorrow?"), null);
assert.equal(route("My secret is Paris", "Ok", "Will it rain tomorrow?").reply, ask);
assert.equal(route("What is the weather in Tokyo?", "Result", "And tonight?").query, "Tokyo weather forecast tonight");
assert.equal(route("How are you today?"), null);
assert.equal(route("What did I tell you about the weather?"), null);
for (const value of ["0", "-1", "1.5", "", "NaN", "5c", "999999"]) assert.equal(dailyBudget(value), 0);
assert.equal(route("Search for weather in London").query, "London weather forecast today");
assert.equal(route("San Francisco weather tomorrow").query, "San Francisco weather forecast tomorrow");
assert.equal(route("What is the weather in my city?").reply, ask);
assert.equal(route("Will it rain tomorrow?", ask, "Seattle").query, "Seattle weather forecast tomorrow rain");
assert.equal(route("What is rain?"), null);
assert.equal(route("Weather near me?", ask, "Tell me a joke"), null);
const mars = { title: "Mars", url: "https://science.nasa.gov/mars/", description: "  Has two  moons. " };
const other = { title: "Planets", url: "https://www.esa.int/", description: "A planet." };
for (const url of ["javascript:alert(1)", "data:text/html,a", "http://news.org", "https://user@example.org", "https://x.local", "https://127.0.0.1", "https://[::1]", "https://news.org:8443/"]) {
  assert.deepEqual(searchHits([{ ...mars, url }]), []);
}
const hits = searchHits([null, {}, mars, mars, other, { ...other, description: false }]);
assert.equal(hits.length, 2);
assert.equal(hits[0].description, "Has two moons.");
assert.deepEqual(formatAnswer("**Two moons** [2, 3][2].", [null, ...hits], "test"), {
  reply: "Two moons.", sources: hits.map(({ title, url }) => ({ title, url })), model: "test",
});
assert.equal(formatAnswer("Fact A [1]. Fact B [2].", [mars, { url: "javascript:alert(1)" }], "test"), null);
for (const reply of ["No evidence", "Unknown [9]", "Fact A [1]. Fact B [99].", "Fact [1, 0]", "https://fake.org [1]", "[1]", "See [site](http://fake.org) [1]"]) {
  assert.equal(formatAnswer(reply, hits, "test"), null);
}
const realFetch = globalThis.fetch;
const signal = new AbortController().signal;
try {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    requests.push(body);
    assert.equal(options.signal, signal);
    if (url === "https://api.firecrawl.dev/v2/search") {
      assert.equal(options.headers.authorization, undefined);
      assert.equal(body.query, "Mars");
      return Response.json({ data: { web: [mars] } });
    }
    assert.equal(url, GATEWAY);
    assert.equal(body.max_tokens, 140);
    assert.equal(body.messages.length, 2);
    return Response.json({ choices: [{ message: { content: "Two moons.[1]", annotations: [] } }], citations: [other.url] });
  };
  const result = await lookup("Mars", signal);
  assert.equal((await answerWeb("test", "Mars", result, signal)).sources[0].url, mars.url);
  assert.equal(await answerWeb("test", "Mars", [], signal), null);
  assert.equal(requests[1].provider.max_price.request, 0);
  assert.equal(requests[1].model, "google/gemini-2.5-flash-lite");
  assert.equal(requests[1].web_search_options, undefined);
  assert.equal(await answerWeb("test", "x".repeat(6501), result, signal), null);
  assert.equal(requests.length, 2);
  globalThis.fetch = async () => new Response("", { status: 429 });
  await assert.rejects(lookup("Mars", signal), { service: "firecrawl", kind: "rate" });
  await assert.rejects(answerWeb("test", "Mars", result, signal), { service: "gemini", kind: "rate" });
} finally { globalThis.fetch = realFetch; }
console.log("Search routing, caps, source validation, speech cleanup and provider requests passed.");

// Exercise the registered HTTP route with provider traffic captured in memory.
const { build } = await import("esbuild");
const origin = "https://avatar-test.convex.site";
process.env.CONVEX_SITE_URL = origin;
process.env.WEB_SEARCH_DAILY_CENTS = "100";
const bundle = await build({ entryPoints: ["convex/http.ts"], bundle: true, platform: "node", format: "esm", write: false });
const router = (await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"))).default;
const chat = router.lookup("/api/chat", "POST")[0]._handler;
const calls = [];
let budget = true;
let available = true;
let enabled = true;
const ctx = { runQuery: async (_, { service }) => service + " notice", runMutation: async (_, args) => "client" in args ? { ok: true, searchEnabled: enabled } : budget };
async function askChat(...texts) {
  const messages = texts.map((text, i) => ({ role: i % 2 ? "assistant" : "user", text }));
  const response = await chat(ctx, new Request(origin + "/api/chat", {
    method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ messages, userFace: "private" }),
  }));
  assert.equal(response.status, available && budget === true ? 200 : 429);
  return response.json();
}
globalThis.Convex = { asyncSyscall: async () => JSON.stringify("") };
globalThis.fetch = async (url, options) => {
  calls.push([url, JSON.parse(options.body)]);
  if (!available) return new Response("", { status: 429 });
  return url === GATEWAY
    ? Response.json({ choices: [{ message: { content: "Rain tomorrow.[1]" } }] })
    : Response.json({ data: { web: [{ title: "Forecast", url: "https://weather.gov/", description: "Rain tomorrow" }] } });
};
try {
  assert.match((await askChat("Can you access the internet?")).reply, /I can search/);
  enabled = false;
  assert.match((await askChat(spoken)).reply, /search is off/);
  enabled = true;
  const clarification = await askChat("Will it rain tomorrow?");
  assert.equal(clarification.reply, ask);
  assert.equal(calls.length, 0);
  const result = await askChat("Will it rain tomorrow?", clarification.reply, "Seattle");
  assert.equal(result.sources[0].url, "https://weather.gov/");
  assert.equal(result.model, "google/gemini-2.5-flash-lite");
  assert.deepEqual(calls.map(([url]) => url), ["https://api.firecrawl.dev/v2/search", GATEWAY]);
  assert.equal(calls[0][1].query, "Seattle weather forecast tomorrow rain");
  assert.ok(!JSON.stringify(calls).includes("private"));
  calls.length = 0;
  assert.equal((await askChat(spoken)).sources.length, 1);
  assert.equal(calls[0][1].query, "San Francisco weather forecast today");
  assert.ok(!JSON.stringify(calls).includes("Temu"));
  available = false;
  assert.deepEqual(await askChat(rain), { error: "search", message: "firecrawl notice" });
  assert.equal(calls.length, 3);
  available = true;
  for (budget of ["firecrawl", "gemini"]) {
    assert.deepEqual(await askChat(rain), { error: "search", message: budget + " notice" });
  }
  assert.equal(calls.length, 3);
} finally {
  globalThis.fetch = realFetch;
  delete globalThis.Convex;
}
console.log("Chat HTTP route passed for access, city clarification, citations, outage and budget.");
