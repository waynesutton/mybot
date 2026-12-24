import { limitsFor } from "./limits";
import { v } from "convex/values";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { noCalls, type CallTotals } from "../shared/limits";

// Ephemeral WebRTC room signaling for Avatar calls.
// Rooms hold only SDP/ICE handshake data and the current serialized avatar look.
// Live voice audio and face pose travel peer-to-peer over WebRTC, through a TURN relay when a network blocks the direct route.
export const CALL_LIMITS = {
  createWindowMs: 10 * 60 * 1000,
  maxSdpChars: 24_000,
  maxIceChars: 2_000,
  maxIceCount: 64,
  maxLookChars: 1_500,
  maxReconnects: 100,
} as const;

const ROOM_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function randomToken(len: number, alphabet = ROOM_ALPHABET): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

const HEX = "0123456789abcdef";
const randomSecret = (): string => randomToken(32, HEX);

// One row per UTC day, added to in the same write as the call it counts.
async function count(ctx: MutationCtx, now: number, added: Partial<CallTotals>): Promise<void> {
  const day = new Date(now).toISOString().slice(0, 10);
  const row = await ctx.db.query("callDaily").withIndex("by_day", (q) => q.eq("day", day)).unique();
  const next = { ...noCalls };
  for (const key of Object.keys(noCalls) as (keyof CallTotals)[]) next[key] = (row?.[key] ?? 0) + (added[key] ?? 0);
  if (row) await ctx.db.patch(row._id, next);
  else await ctx.db.insert("callDaily", { day, ...next });
}

export const createRoom = internalMutation({
  args: {
    client: v.string(),
    now: v.number(),
    look: v.optional(v.string()),
  },
  handler: async (ctx, { client, now, look }) => {
    const limits = await limitsFor(ctx);
    const windowStart = now - CALL_LIMITS.createWindowMs;
    const recent = await ctx.db
      .query("callHits")
      .withIndex("by_client_ts", (q) => q.eq("client", client).gte("ts", windowStart))
      .take(limits.callRate + 1);
    if (recent.length >= limits.callRate) {
      return { ok: false as const, error: "rate_limited" };
    }
    await ctx.db.insert("callHits", { client, ts: now });

    // Clean a small bounded batch of old hits and expired rooms.
    const oldHits = await ctx.db
      .query("callHits")
      .withIndex("by_ts", (q) => q.lt("ts", windowStart))
      .take(25);
    for (const h of oldHits) await ctx.db.delete(h._id);

    const expired = await ctx.db
      .query("callRooms")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", now))
      .take(25);
    for (const r of expired) await ctx.db.delete(r._id);

    // Pick a fresh 8-character room code.
    let roomId = randomToken(8);
    for (let i = 0; i < 4; i++) {
      const existing = await ctx.db
        .query("callRooms")
        .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
        .unique();
      if (!existing) break;
      roomId = randomToken(8);
    }

    const hostId = "h_" + randomToken(10, HEX);
    const hostSecret = randomSecret();
    const expiresAt = now + limits.callHours * 3600000;
    await ctx.db.insert("callRooms", {
      roomId,
      createdAt: now,
      updatedAt: now,
      expiresAt,
      hostId,
      hostSecret,
      hostLook: look ? look.slice(0, CALL_LIMITS.maxLookChars) : undefined,
      hostIce: [],
      guestIce: [],
      ended: false,
    });
    await count(ctx, now, { created: 1 });

    return {
      ok: true as const,
      roomId,
      peerId: hostId,
      secret: hostSecret,
      role: "host" as const,
      expiresAt,
    };
  },
});

export const joinRoom = internalMutation({
  args: {
    roomId: v.string(),
    now: v.number(),
    look: v.optional(v.string()),
    peerId: v.optional(v.string()),
    secret: v.optional(v.string()),
  },
  handler: async (ctx, { roomId, now, look, peerId, secret }) => {
    const room = await ctx.db
      .query("callRooms")
      .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
      .unique();
    if (!room || room.expiresAt < now) return { ok: false as const, error: "not_found" };
    if (room.ended) return { ok: false as const, error: "ended" };

    const safeLook = look ? look.slice(0, CALL_LIMITS.maxLookChars) : undefined;

    // Allow the original host or guest to rejoin with their secret.
    if (peerId && secret && peerId === room.hostId && secret === room.hostSecret) {
      await ctx.db.patch(room._id, {
        updatedAt: now,
        ...(safeLook ? { hostLook: safeLook } : {}),
      });
      return {
        ok: true as const,
        roomId: room.roomId,
        peerId: room.hostId,
        secret: room.hostSecret,
        role: "host" as const,
        expiresAt: room.expiresAt,
        gen: room.gen ?? 0,
        peerJoined: !!room.guestId,
        peerLook: room.guestLook ?? null,
        offer: null,
        answer: room.answer ?? null,
        peerIce: room.guestIce,
      };
    }
    if (peerId && secret && room.guestId && peerId === room.guestId && secret === room.guestSecret) {
      await ctx.db.patch(room._id, {
        updatedAt: now,
        ...(safeLook ? { guestLook: safeLook } : {}),
      });
      return {
        ok: true as const,
        roomId: room.roomId,
        peerId: room.guestId,
        secret: room.guestSecret,
        role: "guest" as const,
        expiresAt: room.expiresAt,
        gen: room.gen ?? 0,
        peerJoined: true,
        peerLook: room.hostLook ?? null,
        offer: room.offer ?? null,
        answer: null,
        peerIce: room.hostIce,
      };
    }

    if (room.guestId) {
      return { ok: false as const, error: "room_full" };
    }

    const guestId = "g_" + randomToken(10, HEX);
    const guestSecret = randomSecret();
    await ctx.db.patch(room._id, {
      guestId,
      guestSecret,
      guestLook: safeLook,
      updatedAt: now,
    });

    return {
      ok: true as const,
      roomId: room.roomId,
      peerId: guestId,
      secret: guestSecret,
      role: "guest" as const,
      expiresAt: room.expiresAt,
      gen: room.gen ?? 0,
      peerJoined: true,
      peerLook: room.hostLook ?? null,
      offer: room.offer ?? null,
      answer: null,
      peerIce: room.hostIce,
    };
  },
});

export const postSignal = internalMutation({
  args: {
    roomId: v.string(),
    peerId: v.string(),
    secret: v.string(),
    now: v.number(),
    offer: v.optional(v.string()),
    answer: v.optional(v.string()),
    ice: v.optional(v.array(v.string())),
    look: v.optional(v.string()),
    ended: v.optional(v.boolean()),
    gen: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db
      .query("callRooms")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .unique();
    if (!room || room.expiresAt < args.now) return { ok: false as const, error: "not_found" };

    const isHost = args.peerId === room.hostId && args.secret === room.hostSecret;
    const isGuest = !!room.guestId && args.peerId === room.guestId && args.secret === room.guestSecret;
    if (!isHost && !isGuest) return { ok: false as const, error: "unauthorized" };

    const patch: Partial<{
      updatedAt: number;
      offer: string;
      answer: string;
      hostIce: string[];
      guestIce: string[];
      hostLook: string;
      guestLook: string;
      ended: boolean;
      gen: number;
    }> = { updatedAt: args.now };

    if (args.ended) patch.ended = true;
    if (args.look) {
      const safe = args.look.slice(0, CALL_LIMITS.maxLookChars);
      if (isHost) patch.hostLook = safe;
      else patch.guestLook = safe;
    }
    // A new offer starts a fresh attempt, so the last attempt's answer and candidates must go.
    const current = room.gen ?? 0;
    const restart = isHost && !!args.offer && args.gen !== undefined && args.gen > current;
    const gen = restart ? args.gen! : current;
    // Pages loaded before gen existed send none. Treat them as current.
    const fresh = args.gen === undefined || args.gen === gen;
    if (args.offer && isHost && fresh) {
      patch.offer = args.offer.slice(0, CALL_LIMITS.maxSdpChars);
      if (restart) {
        patch.gen = gen;
        patch.answer = undefined;
        patch.hostIce = [];
        patch.guestIce = [];
      }
    }
    if (args.answer && isGuest && fresh) {
      patch.answer = args.answer.slice(0, CALL_LIMITS.maxSdpChars);
    }
    if (args.ice && args.ice.length && fresh) {
      const held = restart ? [] : isHost ? room.hostIce : room.guestIce;
      const roomLeft = Math.max(0, CALL_LIMITS.maxIceCount - held.length);
      if (roomLeft > 0) {
        const added = args.ice
          .slice(0, roomLeft)
          .map((c) => c.slice(0, CALL_LIMITS.maxIceChars));
        if (isHost) patch.hostIce = [...held, ...added];
        else patch.guestIce = [...held, ...added];
      }
    }

    await ctx.db.patch(room._id, patch);
    return { ok: true as const };
  },
});

// The host's page sends running totals for its call. Only the increase is added, so a retry or a late copy never counts twice.
export const report = internalMutation({
  args: {
    roomId: v.string(),
    peerId: v.string(),
    secret: v.string(),
    now: v.number(),
    seconds: v.number(),
    reconnects: v.number(),
    relayed: v.boolean(),
    failed: v.boolean(),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db
      .query("callRooms")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .unique();
    // A live call can outlast its room, so an expired room still counts until it is cleaned up.
    if (!room) return { ok: false as const, error: "not_found" };
    const isHost = args.peerId === room.hostId && args.secret === room.hostSecret;
    const isGuest = !!room.guestId && args.peerId === room.guestId && args.secret === room.guestSecret;
    if (!isHost && !isGuest) return { ok: false as const, error: "unauthorized" };

    if (args.failed) {
      // Either side can give up. Count the call once, and never one that connected.
      if (!room.guestId || room.tally || room.failed) return { ok: true as const };
      await ctx.db.patch(room._id, { failed: true });
      await count(ctx, args.now, { failed: 1 });
      return { ok: true as const };
    }
    if (!isHost || !room.guestId) return { ok: true as const };

    const before = room.tally ?? { seconds: 0, reconnects: 0, relayed: false };
    const age = Math.max(0, Math.floor((args.now - room.createdAt) / 1000));
    const tally = {
      seconds: Math.max(before.seconds, Math.min(args.seconds, age)),
      reconnects: Math.max(before.reconnects, Math.min(args.reconnects, CALL_LIMITS.maxReconnects)),
      relayed: before.relayed || args.relayed,
    };
    await ctx.db.patch(room._id, { tally });
    await count(ctx, args.now, {
      connected: room.tally ? 0 : 1,
      seconds: tally.seconds - before.seconds,
      reconnects: tally.reconnects - before.reconnects,
      relayed: tally.relayed && !before.relayed ? 1 : 0,
    });
    return { ok: true as const };
  },
});

export const pollRoom = internalQuery({
  args: {
    roomId: v.string(),
    peerId: v.string(),
    secret: v.string(),
    now: v.number(),
    afterIce: v.optional(v.number()),
  },
  handler: async (ctx, { roomId, peerId, secret, now, afterIce }) => {
    const room = await ctx.db
      .query("callRooms")
      .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
      .unique();
    if (!room || room.expiresAt < now) return { ok: false as const, error: "not_found" };

    const isHost = peerId === room.hostId && secret === room.hostSecret;
    const isGuest = !!room.guestId && peerId === room.guestId && secret === room.guestSecret;
    if (!isHost && !isGuest) return { ok: false as const, error: "unauthorized" };

    const peerIceAll = isHost ? room.guestIce : room.hostIce;
    const from = Math.max(0, Math.min(peerIceAll.length, afterIce ?? 0));

    return {
      ok: true as const,
      ended: room.ended,
      gen: room.gen ?? 0,
      peerJoined: isHost ? !!room.guestId : true,
      offer: isGuest ? (room.offer ?? null) : null,
      answer: isHost ? (room.answer ?? null) : null,
      peerLook: isHost ? (room.guestLook ?? null) : (room.hostLook ?? null),
      ice: peerIceAll.slice(from),
      nextIce: peerIceAll.length,
    };
  },
});
