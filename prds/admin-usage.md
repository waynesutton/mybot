# Site usage and limit messages

2026-12-21 02:35 UTC

Wayne needs to see which site limits are close and whether a provider needs attention. Visitors should know what still works.

Use seven UTC days of the existing voice and chat counters. Add a daily aggregate for app and room page loads and provider refusals, with no identifiers or request content. Compare history with the current settings and preview edits before saving. Flag 80% and 100%. Keep provider balances separate from site reservations. Only a signed-in admin can request balances or change settings.

Add optional plain text messages to the settings row. Use one default with overrides for ElevenLabs, Firecrawl, Gemini and Supermemory. Keep personal throttles, network failures and disabled features separate. Preserve captions, local replies and room pause. Keep notices out of model history, speech and replays.

Verify authorization, saved messages, caps, retries, provider responses, UTC rollover, mobile layout and draft preservation locally. No change to billing or production settings.

## How to read the dashboard

An open admin tab refreshes site usage once a minute. Refresh usage also keeps drafts. The chart compares seven UTC days against the selected daily limit. The dotted line moves as the limit changes. For low volumes the chart scales to the busiest day and the meter still shows the daily limit. Earlier days use the current cap, so a red bar can reflect a newly lowered limit.

App page loads include repeat opens of the main app and Agent Rooms. Missing data shows a dash. There is no visitor identifier. Voice and chat counters come from request reservations. A $1 Gemini allowance covers 1,000 reservations at the current rate. Firecrawl reserves two credits for each keyed search. These totals can differ from invoices. Per-network limits use rolling windows and stay separate from daily site charts.

Account balances refresh on sign-in and on Check balances. The admin action reads ElevenLabs subscription usage and Firecrawl team credits. A balance at or below 20% prompts a plan review. A provider rate limit can occur with credits left. The dashboard shows how many requests the provider blocked today and when it last happened.

Messages are public plain text. A blank override uses the shared text. Supermemory applies to a reported rate or quota error while ranking saved facts. Background sync continues through the existing component. A room pause notice clears on resume or interruption and never enters the saved lines.

## Local verification

2026-12-21 02:48 UTC. An isolated Convex instance accepted the schema and blocked anonymous reads, writes and balance checks. BrowserBear verified the saved cap, override, draft refresh, expired session recovery, fallback captions and five browser widths from 320 to 1,200 pixels. The room test confirmed watchers see the pause reason and resume clears it. Provider failures were simulated. Read-only production balance checks succeeded. No production changes.

## Production release

2026-12-21 03:02 UTC. Deployed the Convex functions and siteDaily.by_day index to secret-bass-765. Published static release 9f707628-945e-459d-ab19-d70eeeb43715 on mybot.wtf. The isolated release used b6b40dc4 as its base and preserved the existing dashboard response for already-open tabs. The separate room audio changes stayed local.

All 77 files plus / and /admin matched the build. The main app and Agent Rooms each recorded one page load. The deployed message lookup returned the default for all four services. The live UI handled simulated 429s for search, speech and chat without repeating the message or adding it to chat history. Anonymous dashboard and balance requests were denied. The production browser had no signed-in admin session, so authenticated editing was verified on isolated Convex. Settings remained at revision 2, including the shared daily cap of 12,000 messages.

## Per-visitor limits

2026-12-24 07:37 UTC. Visitors are anonymous, so limits count IP addresses. Two gaps closed and deployed to secret-bass-765:

- One visitor could record 100 minutes, the whole site's daily allowance. The limit is now 20 minutes per IP in 24 hours, both as the default and in the saved production settings (revision 3).
- Each IPv6 address counted as a new visitor. `convex/client.ts` now counts the whole /64 block as one across voice, chat, call links, Agent Rooms and guest sessions. IPv4 stays exact. People on one network share a limit.

A live guest session was stored under its /64 block. Speech and chat answered on mybot.wtf. A made-up `x-forwarded-for` value was ignored in an earlier check. The backend was built from the live voices release, not GitHub, which does not have the voice picker yet.
