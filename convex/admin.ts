import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, env, internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import { limitValues, messages as messageFields } from "./schema";
import { requireAdmin } from "./adminAccess";
import { limitsFor, settingsRow } from "./limits";
import { defaults, defaultMessages, noCalls, validate, validateMessages, type Balance, type Dashboard, type Day } from "../shared/limits";

async function totals(ctx: QueryCtx, day: string, callsSince: string | undefined): Promise<Day> {
  const [site, input, output, chat, call] = await Promise.all([
    ctx.db.query("siteDaily").withIndex("by_day", q => q.eq("day", day)).unique(),
    ctx.db.query("ttsDaily").withIndex("by_day", q => q.eq("day", "stt/" + day)).unique(),
    ctx.db.query("ttsDaily").withIndex("by_day", q => q.eq("day", day)).unique(),
    ctx.db.query("chatDaily").withIndex("by_day", q => q.eq("day", day)).unique(),
    ctx.db.query("callDaily").withIndex("by_day", q => q.eq("day", day)).unique(),
  ]);
  const incidents = { elevenlabs: site?.elevenlabs, firecrawl: site?.firecrawl, gemini: site?.gemini, supermemory: site?.supermemory };
  const calls = call ? { created: call.created, connected: call.connected, failed: call.failed,
    reconnects: call.reconnects, relayed: call.relayed, seconds: call.seconds } : callsSince && day > callsSince ? noCalls : null;
  return { day, calls, views: site?.views ?? null, incidents,
    seconds: input?.chars ?? 0, recordings: input?.calls ?? 0, characters: output?.chars ?? 0,
    replies: output?.calls ?? 0, chats: chat?.calls ?? 0, milliUsd: chat?.webMilliUsd ?? 0, credits: chat?.fireCredits ?? 0 };
}

export const overview = query({
  args: {},
  handler: async (ctx): Promise<Dashboard> => {
    const username = await requireAdmin(ctx);
    const now = Date.now();
    // A quiet day after tracking began is a zero. An earlier day has no data.
    const callsSince = (await ctx.db.query("callDaily").withIndex("by_day").first())?.day;
    const history = await Promise.all(Array.from({ length: 7 }, (_, i) =>
      totals(ctx, new Date(now - (6 - i) * 86400000).toISOString().slice(0, 10), callsSince)));
    const row = await settingsRow(ctx);
    const voice = Boolean(process.env.ELEVENLABS_API_KEY);
    const outputEnabled = voice && process.env.TTS_DISABLED !== "1";
    return {
      // Keep an already-open admin tab working during the static rollout.
      usage: history[6],
      username, day: history[6].day, history, revision: row?.revision ?? 0, limits: await limitsFor(ctx),
      messages: { ...defaultMessages, ...row?.messages },
      updated: row ? { by: row.changedBy, at: row.changedAt } : null,
      providers: { voice, firecrawl: Boolean(env.FIRECRAWL_API_KEY), chat: process.env.CHAT_DISABLED !== "1",
        input: outputEnabled && process.env.STT_DISABLED !== "1", output: outputEnabled },
    };
  },
});

export const save = mutation({
  args: { revision: v.number(), limits: limitValues, messages: v.optional(messageFields) },
  returns: v.null(),
  handler: async (ctx, { revision, limits: sent, messages }) => {
    const changedBy = await requireAdmin(ctx);
    const limits = { ...defaults, ...sent };
    const error = validate(limits) ?? (messages && validateMessages({ ...defaultMessages, ...messages }));
    if (error) throw new ConvexError(error);
    const row = await settingsRow(ctx);
    if ((row?.revision ?? 0) !== revision) throw new ConvexError("Settings changed. Reload before saving.");
    const values = { limits, ...(messages && { messages }), revision: revision + 1, changedBy, changedAt: Date.now() };
    if (row) await ctx.db.patch("adminSettings", row._id, values);
    else await ctx.db.insert("adminSettings", values);
    return null;
  },
});

export const authorizeBalances = internalQuery({
  args: {}, returns: v.null(),
  handler: async ctx => { await requireAdmin(ctx); return null; },
});

// Fetch only on demand. Never expose provider responses, keys or account details.
async function balance(provider: "elevenlabs" | "firecrawl"): Promise<Balance> {
  const voice = provider === "elevenlabs";
  const key = voice ? process.env.ELEVENLABS_API_KEY : env.FIRECRAWL_API_KEY;
  if (!key) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(voice ? "https://api.elevenlabs.io/v1/user/subscription" : "https://api.firecrawl.dev/v2/team/credit-usage", {
      headers: voice ? { "xi-api-key": key } : { Authorization: "Bearer " + key },
      redirect: "error", signal: controller.signal,
    });
    if (!response.ok) return null;
    const body = await response.json() as { character_count: number; character_limit: number;
      data: { remainingCredits: number; planCredits: number } };
    const total = voice ? body.character_limit : body.data.planCredits;
    const remaining = voice ? total - body.character_count : body.data.remainingCredits;
    return Number.isFinite(total) && Number.isFinite(remaining) && (!voice || Number.isFinite(body.character_count))
      ? { total, remaining } : null;
  } catch { return null; }
  finally { clearTimeout(timer); }
}
const creditBalance = v.union(v.null(), v.object({ remaining: v.number(), total: v.number() }));
export const balances = action({
  args: {}, returns: v.object({ elevenlabs: creditBalance, firecrawl: creditBalance }),
  handler: async ctx => {
    await ctx.runQuery(internal.admin.authorizeBalances, {});
    const [elevenlabs, firecrawl] = await Promise.all([balance("elevenlabs"), balance("firecrawl")]);
    return { elevenlabs, firecrawl };
  },
});
