// Checks the daily call totals: each call counts once, retries add nothing, and only its own host or guest can report.
import assert from "node:assert/strict";
import { build } from "esbuild";

const bundle = await build({ entryPoints: ["convex/calls.ts"], bundle: true, platform: "node", format: "esm", write: false });
const { report } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));
const start = Date.parse("2026-12-24T23:59:00Z");
let room, days;
const db = {
  query: table => ({
    withIndex(_, range) { range({ eq: (_field, value) => { this.key = value; } }); return this; },
    unique() { return table === "callRooms" ? (this.key === room?.roomId ? structuredClone(room) : null) : structuredClone(days.get(this.key) ?? null); },
  }),
  patch(id, data) { Object.assign(id === "room" ? room : days.get(id), data); },
  insert(_, data) { days.set(data.day, { _id: data.day, ...data }); },
};
const reset = guest => {
  days = new Map();
  room = { _id: "room", roomId: "abcdefgh", createdAt: start, hostId: "h", hostSecret: "hs", ...(guest && { guestId: "g", guestSecret: "gs" }) };
};
const send = (at, data = {}, who = ["h", "hs"]) => report._handler({ db }, { roomId: "abcdefgh", peerId: who[0], secret: who[1],
  now: start + at * 1000, seconds: 0, reconnects: 0, relayed: false, failed: false, ...data });
const day = name => { const { _id, day: _day, ...totals } = days.get(name) ?? {}; return totals; };
const row = totals => ({ created: 0, connected: 0, failed: 0, reconnects: 0, relayed: 0, seconds: 0, ...totals });

reset(true);
await send(10, { seconds: 5 });
await send(10, { seconds: 5 });
assert.deepEqual(day("2026-12-24"), row({ connected: 1, seconds: 5 }), "a retry adds nothing");
await send(50, { seconds: 45, reconnects: 1, relayed: true });
await send(51, { seconds: 20 });
assert.deepEqual(day("2026-12-24"), row({ connected: 1, seconds: 45, reconnects: 1, relayed: 1 }), "a late copy takes nothing back");
await send(90, { seconds: 80, reconnects: 1, relayed: true });
assert.deepEqual(day("2026-12-25"), row({ seconds: 35 }), "time after midnight UTC goes to the new day");
await send(100, { seconds: 9e9, reconnects: 9e9 });
assert.equal(room.tally.seconds, 100, "a call cannot be longer than its room is old");
assert.equal(room.tally.reconnects, 100);
await send(101, { failed: true });
assert.equal(day("2026-12-25").failed, 0, "a connected call never counts as failed");

reset(true);
await send(20, { failed: true }, ["g", "gs"]);
await send(21, { failed: true });
assert.deepEqual(day("2026-12-24"), row({ failed: 1 }), "both sides giving up is one failed call");
await send(22, { seconds: 5 }, ["g", "gs"]);
assert.equal(day("2026-12-24").connected, 0, "the guest does not report time");

assert.equal((await send(5, {}, ["h", "wrong"])).error, "unauthorized");
assert.equal((await send(5, {}, ["g", "hs"])).error, "unauthorized");
reset(false);
await send(5, { seconds: 5 });
await send(20, { failed: true });
assert.equal(days.size, 0, "a link nobody joined is not a call");
room = null;
assert.equal((await send(5)).error, "not_found");
console.log("Call totals: retries, late copies, midnight, caps, failed calls and access checks passed.");
