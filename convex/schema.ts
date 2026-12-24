import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const face = v.union(v.literal("auto"), v.literal("feelings"), v.literal("alloy"), v.literal("person"),
  v.literal("visor"), v.literal("broski"), v.literal("clay"), v.literal("lumi"), v.literal("visi"), v.literal("sila"), v.literal("2x"), v.literal("aumi"));
export const personal = {
  revision: v.number(), expires: v.number(), active: v.string(), enabled: v.boolean(), semantic: v.boolean(),
  profiles: v.array(v.object({ id: v.string(), name: v.string(), face })),
  facts: v.array(v.object({ id: v.string(), profile: v.string(), text: v.string(), updated: v.number() })),
};

// Legacy data stays valid until the expiry job clears it.
const cues = ["calm", "nod", "shake", "curious", "think", "smile", "surprise", "skeptical", "wink", "sympathy"] as const;
const cue = v.optional(v.union(...cues.map(value => v.literal(value))));
const speaker = v.union(v.literal("mina"), v.literal("guest"));
const stage = {
  replayId: v.optional(v.string()), id: v.string(), topic: v.string(), name: v.string(), face,
  mode: v.union(v.literal("house"), v.literal("external"), v.literal("demo")),
  expires: v.number(), turn: v.number(), speaker, paused: v.boolean(), pauseNotice: v.optional(v.string()), audience: v.number(),
  lines: v.array(v.object({ by: v.union(speaker, v.literal("human")), text: v.string(), cue, audience: v.boolean() })),
  questions: v.array(v.string()),
};

// 1.19.0: usage counters for POST /api/tts (the ElevenLabs voice). Only counts and timestamps, never text or audio.
export const limitValues = v.object({
  inputRate: v.number(), inputClient: v.number(), inputSite: v.number(),
  outputRate: v.number(), outputClient: v.number(), outputSite: v.number(),
  chatRate: v.number(), chatClient: v.number(), chatSite: v.number(),
  searchCents: v.number(), credits: v.number(), callRate: v.number(), callHours: v.number(),
  deviceVoice: v.optional(v.number()),   // optional: rows saved before this setting existed still validate
});
export const messages = v.object({ all: v.string(), elevenlabs: v.string(), firecrawl: v.string(), gemini: v.string(), supermemory: v.optional(v.string()) });
export const service = v.union(v.literal("elevenlabs"), v.literal("firecrawl"), v.literal("gemini"), v.literal("supermemory"));
export const issue = v.union(v.literal("quota"), v.literal("rate"), v.literal("access"));
const incident = v.optional(v.object({ kind: issue, at: v.number(), count: v.number() }));
export default defineSchema({
  siteDaily: defineTable({
    day: v.string(), views: v.number(), elevenlabs: incident, firecrawl: incident, gemini: incident, supermemory: incident,
  }).index("by_day", ["day"]),
  users: defineTable({}),
  adminInvites: defineTable({
    username: v.string(), hash: v.string(), expiresAt: v.number(), registering: v.optional(v.boolean()),
  }).index("by_username", ["username"]).index("by_registering", ["registering"]),
  adminSettings: defineTable({ messages: v.optional(messages), limits: limitValues, revision: v.number(), changedAt: v.number(), changedBy: v.string() }),
  replays: defineTable({ id: v.string(), topic: stage.topic, name: stage.name, face, lines: stage.lines, expires: v.number() })
    .index("by_link", ["id"]).index("by_expires", ["expires"]),
  stages: defineTable({ ...stage, host: v.id("guests"), seat: v.optional(v.string()), connection: v.optional(v.string()),
    lock: v.number(), nextAt: v.number(), lastQuestion: v.number(), actions: v.number() })
    .index("by_replay", ["replayId"]).index("by_watch", ["id"]).index("by_host", ["host"]).index("by_seat", ["seat"]).index("by_expires", ["expires"]),
  // One bounded collection per guest keeps permission checks and erasure atomic.
  guests: defineTable({ ...personal, lastRoom: v.optional(v.number()), space: v.optional(v.string()), key: v.string(), created: v.number(), source: v.string(),
    window: v.number(), writes: v.number() })
    .index("by_key", ["key"]).index("by_expires", ["expires"]).index("by_source_created", ["source", "created"]),
  // One row per allowed request, kept for 24 hours: per-client rate limit and per-client daily character cap.
  ttsHits: defineTable({ client: v.string(), ts: v.number(), chars: v.number() })
    .index("by_client_ts", ["client", "ts"])
    .index("by_ts", ["ts"]),
  // One row per UTC day: the site-wide daily character cap.
  ttsDaily: defineTable({ day: v.string(), chars: v.number(), calls: v.number() }).index("by_day", ["day"]),
  // 1.25.6: counters for POST /api/chat (Convex AI Gateway). Counts and timestamps only, never text.
  chatHits: defineTable({ client: v.string(), ts: v.number() }).index("by_client_ts", ["client", "ts"]).index("by_ts", ["ts"]),
  chatDaily: defineTable({ day: v.string(), calls: v.number(), webMilliUsd: v.optional(v.number()), fireCredits: v.optional(v.number()) }).index("by_day", ["day"]),
  // 1.27.0: ephemeral WebRTC call rooms (signaling + look snapshots only; audio and live face pose travel peer-to-peer).
  callRooms: defineTable({
    roomId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    expiresAt: v.number(),
    hostId: v.string(),
    hostSecret: v.string(),
    guestId: v.optional(v.string()),
    guestSecret: v.optional(v.string()),
    hostLook: v.optional(v.string()),
    guestLook: v.optional(v.string()),
    offer: v.optional(v.string()),
    answer: v.optional(v.string()),
    hostIce: v.array(v.string()),
    guestIce: v.array(v.string()),
    // Goes up each time the host rebuilds the connection. The answer and candidates belong to this attempt.
    gen: v.optional(v.number()),
    // What this call has already added to callDaily.
    tally: v.optional(v.object({ seconds: v.number(), reconnects: v.number(), relayed: v.boolean() })),
    failed: v.optional(v.boolean()),
    ended: v.boolean(),
  })
    .index("by_roomId", ["roomId"])
    .index("by_expiresAt", ["expiresAt"]),
  // Call totals per UTC day for /admin. No room codes, looks or addresses.
  callDaily: defineTable({
    day: v.string(), created: v.number(), connected: v.number(), failed: v.number(),
    reconnects: v.number(), relayed: v.number(), seconds: v.number(),
  }).index("by_day", ["day"]),
  callHits: defineTable({ client: v.string(), ts: v.number() })
    .index("by_client_ts", ["client", "ts"])
    .index("by_ts", ["ts"]),
});
