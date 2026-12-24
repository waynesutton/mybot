import { memory as semantic } from "./semantic";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { digest, randomId, readCookie, sessionCookie } from "./guest";
import { clientKey } from "./client";
import { faces, type Change } from "../shared/memory";

function parse(input: Record<string, unknown>): Change | null {
  const { op, text, id, enabled, name, profile, face } = input;
  if (op === "read" || op === "open" || op === "erase") return { op };
  if ((op === "recall" || op === "semantic") && typeof enabled === "boolean") return { op, enabled };
  if (op === "add" && typeof text === "string" && typeof profile === "string") return { op, text, profile };
  if (op === "edit" && typeof id === "string" && typeof text === "string") return { op, id, text };
  if ((op === "select" || op === "remove" || op === "drop") && typeof id === "string") return { op, id };
  const style = faces.find(f => f === face);
  if (op === "profile" && typeof name === "string" && style && (id === undefined || typeof id === "string"))
    return { op, name, face: style, id };
  return null;
}
export function memoryEndpoint(origins: string[]) {
  return httpAction(async (ctx, req) => {
    const reply = (status: number, body: unknown, token?: string) => new Response(JSON.stringify(body), {
      status, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store",
        ...(token !== undefined ? { "Set-Cookie": sessionCookie(token) } : {}) },
    });
    if (!origins.includes(req.headers.get("origin") ?? "") || req.headers.get("content-type") !== "application/json")
      return reply(403, { error: "origin" });
    const raw = await req.text();
    if (raw.length > 2048) return reply(413, { error: "size" });
    let input: unknown;
    try { input = JSON.parse(raw); } catch { return reply(400, { error: "invalid" }); }
    if (!input || typeof input !== "object") return reply(400, { error: "invalid" });
    const body = input as Record<string, unknown>;
    const change = parse(body);
    if (!change) return reply(400, { error: "invalid" });
    let token = readCookie(req);
    let key = token && await digest(token);
    if (change.op === "open" && (!key || !(await ctx.runQuery(internal.guest.current, { key, now: Date.now() })))) {
      token = randomId();
      key = await digest(token);
      const source = await digest(clientKey(req.headers));
      if (!await ctx.runMutation(internal.guest.open, { key, source })) return reply(429, { error: "limit" });
    }
    if (!key) return reply(401, { error: "expired" });
    const result = await ctx.runMutation(internal.memory.update, { key, nextId: randomId(),
      revision: typeof body.revision === "number" ? body.revision : -1,
      change: change.op === "open" ? { op: "read" } : change });
    if ("error" in result)
      return reply(result.error === "expired" ? 401 : result.error === "changed" ? 409 : 400, result);
    return reply(200, result.data && { ...result.data, available: semantic.configured() },
      !result.data ? "" : change.op === "read" ? undefined : token);
  });
}
