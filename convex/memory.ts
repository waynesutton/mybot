import { memory as semantic } from "./semantic";
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { lifetime, owner, visible } from "./guest";
import { face, personal } from "./schema";

const change = v.union(
  v.object({ op: v.literal("read") }),
  v.object({ op: v.literal("erase") }),
  v.object({ op: v.literal("recall"), enabled: v.boolean() }),
  v.object({ op: v.literal("semantic"), enabled: v.boolean() }),
  v.object({ op: v.literal("add"), text: v.string(), profile: v.string() }),
  v.object({ op: v.literal("edit"), id: v.string(), text: v.string() }),
  v.object({ op: v.union(v.literal("remove"), v.literal("select"), v.literal("drop")), id: v.string() }),
  v.object({ op: v.literal("profile"), id: v.optional(v.string()), name: v.string(), face }),
);

const result = v.union(v.object({ data: v.union(v.object(personal), v.null()) }), v.object({ error: v.string() }));
export const update = internalMutation({
  args: { key: v.string(), revision: v.number(), nextId: v.string(), change }, returns: result,
  handler: async (ctx, { key, revision, nextId, change: c }) => {
    const now = Date.now();
    const g = await owner(ctx, key, now);
    if (!g) return { error: "expired" };
    const data = visible(g);
    if (c.op === "read") return { data };
    // Another tab may have changed profiles or erased a fact during editing.
    if (revision !== g.revision) return { error: "changed" };
    const reset = now - g.window >= 60_000;
    if (!reset && g.writes >= 40 && c.op !== "erase") return { error: "limit" };
    if (c.op === "erase") {
      if (g.space) await semantic.sync(ctx, g.space, g.facts, null);
      const stage = await ctx.db.query("stages").withIndex("by_host", q => q.eq("host", g._id)).unique();
      if (stage) await ctx.db.delete("stages", stage._id);
      await ctx.db.delete("guests", g._id);
      return { data: null };
    }
    const before = [...g.facts];
    const owns = (id: string) => data.profiles.some(p => p.id === id);
    if (c.op === "profile") {
      const name = c.name.trim();
      if (!name || name.length > 32 || /[\u0000-\u001f]/.test(name)) return { error: "name" };
      if (c.id && !owns(c.id)) return { error: "missing" };
      if (!c.id && data.profiles.length >= 6) return { error: "profiles" };
      const profile = { id: c.id || nextId, name, face: c.face };
      if (c.id) data.profiles = data.profiles.map(p => p.id === c.id ? profile : p);
      else data.profiles.push(profile);
      data.active = profile.id;
    } else if (c.op === "select" || c.op === "drop") {
      if (c.id && !owns(c.id)) return { error: "missing" };
      if (c.op === "select") data.active = c.id;
      else {
        if (!c.id) return { error: "missing" };
        data.profiles = data.profiles.filter(p => p.id !== c.id);
        data.facts = data.facts.filter(f => f.profile !== c.id);
        if (data.active === c.id) data.active = "";
      }
    } else if (c.op === "recall") data.enabled = c.enabled;
    else if (c.op === "semantic") {
      if (c.enabled && !semantic.configured()) return { error: "unavailable" };
      data.semantic = c.enabled;
    }
    else if (c.op === "add") {
      const text = c.text.trim();
      if (!text || text.length > 180) return { error: "text" };
      if (c.profile && !owns(c.profile)) return { error: "missing" };
      if (data.facts.some(f => f.profile === c.profile && f.text === text)) return { data };
      if (data.facts.length >= 30) return { error: "facts" };
      data.facts.unshift({ id: nextId, profile: c.profile, text, updated: now });
    } else if (c.op === "edit" || c.op === "remove") {
      const f = data.facts.find(f => f.id === c.id);
      if (!f) return { error: "missing" };
      data.facts = data.facts.filter(f => f.id !== c.id);
      if (c.op === "edit") {
        const text = c.text.trim();
        if (!text || text.length > 180) return { error: "text" };
        // The provider can append to an existing document ID. A correction must
        // remove the previous document and enqueue a separate replacement.
        const id = g.space && text !== f.text ? nextId : f.id;
        data.facts.unshift({ ...f, id, text, updated: now });
      }
    }
    const space = data.semantic ? g.space ?? "avatar_" + nextId : undefined;
    if (space || g.space) {
      await semantic.sync(ctx, (space ?? g.space)!, g.space ? before : [], space ? data.facts : null);
    }
    data.revision++;
    data.expires = now + lifetime;
    await ctx.db.patch("guests", g._id, { ...data, space, writes: reset ? 1 : g.writes + 1, window: reset ? now : g.window });
    return { data };
  },
});

export const recall = internalQuery({
  args: { key: v.string(), now: v.number() },
  returns: v.union(v.null(), v.object({ name: v.string(), facts: personal.facts, space: v.optional(v.string()) })),
  handler: async (ctx, { key, now }) => {
    const g = await owner(ctx, key, now);
    if (!g?.enabled) return null;
    const name = g.profiles.find(p => p.id === g.active)?.name ?? "";
    const facts = g.facts.filter(f => !f.profile || f.profile === g.active);
    return { name, facts, space: g.space };
  },
});

export const expire = internalMutation({
  args: {}, returns: v.null(),
  handler: async ctx => {
    const now = Date.now();
    // Retire existing rooms and replays on their original expiry without a separate cron.
    for (const table of ["stages", "replays"] as const) {
      const expired = await ctx.db.query(table).withIndex("by_expires", q => q.lte("expires", now)).take(100);
      for (const row of expired) await ctx.db.delete(table, row._id);
    }
    const batch = await ctx.db.query("guests").withIndex("by_expires", q => q.lte("expires", now)).take(64);
    for (const guest of batch) {
      if (guest.space) await semantic.sync(ctx, guest.space, guest.facts, null);
      await ctx.db.delete("guests", guest._id);
    }
    return null;
  },
});
