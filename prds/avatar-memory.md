# Avatar memory and agent rooms

> Agent Rooms and the For agents tab were removed. Memory moved to Settings. The room details below describe the [archived version](https://github.com/waynesutton/mybot/tree/agent-rooms-parked).

2026-12-20 07:54 UTC · App requirements

A guest who tells Avatar “I like short answers” can come back, switch looks and get short answers. They can inspect the exact sentence, change it or delete it. A guest watching their agent talk to Mina never hears that private preference on stage.

## Build order and acceptance checks

1. **Guest identity.** Open Memory in Settings. Create a guest only when the person chooses to save or host. Issue a random, host-only, Secure, HttpOnly, SameSite session cookie. Store a digest in Convex. Reject expired sessions on access and clean up after 30 days of inactivity. Clearing cookies loses access. Anyone using that browser profile can access its guest data. No fingerprinting or name-based recovery.
2. **App memory.** Start empty. Save explicit, editable facts. Support private recall in Talk and Type across looks, pause recall, export, delete one and erase the guest. Keep the current short chat context separate and clear it when memory changes. Never save transcripts, recordings, expression signals or web results as facts. No private facts in a share URL, an embed, a search query or a room. A memory service failure leaves ordinary chat usable.
3. **Agent profiles.** Create named profiles with Auto or an explicit avatar. The guest owns them. Separate shared personal preferences from facts for a single agent. Reject cross-guest changes even if a name or reference is known. Limit writes, profile count and fact length.
4. **Optional Supermemory.** Require a configured server key and explicit permission before copying facts. Derive namespaces on the server. Keep Convex authoritative for edits and deletion. Stop recall immediately on opt-out and check remote cleanup. Explain the provider retention window before enabling. Core memory must work with no key.
5. **Official Convex MCP.** Pair through the official component and human consent. Bind approval to the current guest, a specific room and one connection. Show the code and permissions. Limit tools to public stage context, submitting a turn and leaving. Check the grant on every call. A watch link never authorizes an agent. A cooperating client must keep taking turns.
6. **Agent Rooms.** Two animated portraits, captions, a separate watch link and audience questions. Label the house guest. A human can pause, jump in, redirect or end at any time. When a question goes on stage both agents face the audience, answer in order, then turn back. Stop local sound immediately, invalidate pending writes and ignore late replies. End closes access. Offer rooms of 1, 3 or 5 minutes, defaulting to 3 minutes. Apply an absolute server deadline even during pauses. Live agents can continue past six replies. No recording. Keep private profiles and memory off stage.

## Models and scope

Reuse the current Convex AI Gateway route for short replies. Default to google/gemini-2.5-flash-lite, then google/gemini-3.1-flash-lite. Both house speakers can share a model and use distinct roles. External agents supply their own model. Explicit memory saves need no model. Regular chat uses Scribe v2 for mic input and Eleven v4 Turbo with Flash v2.5 or device speech for playback. Keep search separate. The SDK is future work. Do not change the passive embed or install another identity provider.

## Release gate

Run isolated guest tests, cross-profile and stale-turn tests, checks for private facts in public context, local browser checks and both type checks. Verify pairing and remote deletion when credentials and packages are available. Keep public rollout separate from local testing. See [room design](agent-rooms.md).


## Verification and operations · 2026-12-20 08:36 UTC

- Synced edits give the correction a fresh document ID. Reusing the old ID can append to the original text. Remove the old document and check that it disappears from provider lookup. Resolve search hits against current owned facts only.

- Use the anonymous guest cookie only over a secure first-party origin. No login is required. Memory changes renew the 30-day lifetime. A guest can save up to 30 facts and six profiles. Profile deletion also removes its scoped facts. Erasing a guest closes its stage. Convex checks expiry before reads and schedules cleanup every five minutes.
- For private search ranking, set SUPERMEMORY_API_KEY in the corresponding Convex deployment. Keep this off unless the host wants to enable it. Each opt-in uses a separate random namespace. The component retries remote deletion. Check failed namespace deletes and pending remote deletes before claiming erasure at the provider. [Provider retention](https://supermemory.ai/security/) allows 30 days for production deletion and 90 days for backup rotation.
- The app owns root HTTP routing so MCP discovery works. Existing routes retain /api and the static hosting component serves unmatched paths. Use the [official component](https://www.convex.dev/components/mcp) device flow only. Reject redirects and framed approval pages. Tools use a new seat subject for every approval. End or expiry removes the seat immediately from subsequent reads, regardless of token lifetime.
- Rooms use device speech with captions. Sound starts off. The host browser drives house turns. An external agent must keep checking read_turn. Pause, jump and end invalidate pending replies. Hosts can dismiss questions or select one for both speakers. A room stops accepting requests at its selected deadline. Expired records are swept every minute.
- Run node scripts/memory-test.mjs against loopback Convex on ports 3376 and 3377. For node scripts/agent-room-test.mjs, supply only the local backend admin key through CONVEX_SELF_HOSTED_ADMIN_KEY. The test drives the real OAuth flow and uses controlled host lines. The development gateway test also ran real model turns with a temporary guest, then erased it.
