# Calls that connect and stay connected

2026-12-24

Calls are for two people. Wayne ruled out group calls and live audiences, so there is no Cloudflare SFU here.

## Relay

Cloudflare TURN carries a call when a network blocks the direct route. The browser still tries the direct route first. Voice and face data stay encrypted between the two people, and Cloudflare can't read them.

- The key is named "mybot.wtf calls production" in Wayne's Cloudflare account. `TURN_KEY_ID` and `TURN_API_TOKEN` are set in Convex production only. Dev calls use direct routes.
- `fetchIceServers` in `convex/http.ts` creates credentials after a room is created or joined. They last as long as the room plus five minutes. If Cloudflare refuses, the call uses direct routes and the Convex log says why.
- SFU and TURN share 1,000 GB free a month, then $0.05 per GB.

## Reconnecting

The host rebuilds the connection with a new offer. `gen` on `callRooms` numbers each attempt, and the server clears the old answer and candidates when a new offer arrives. Pages loaded before this change send no `gen` and still work.

- A drop gets 4 seconds to heal by itself. Each new attempt then gets 12 seconds, or 30 after three tries.
- The label says Reconnecting… or You're offline. A message appears after 20 seconds, and the call keeps trying until someone hangs up or the room expires.
- Every network candidate is sent, in batches of 16. Before, any past the first 16 could wait forever.
- Face updates use their own channel that skips late frames. Looks, moods and gestures stay on the reliable one.
- A mic allowed after the call starts now reaches the other person.
- The screen stays awake during a call on browsers that support it.
- Reloading or closing the page still ends the call.

**Deploy the backend before the site.** The new page needs `gen` from the server.

## Call totals

Both `/admin` views show seven UTC days of links created, connected, failed, reconnects, relayed and minutes. `callDaily` holds one row per day with those six numbers and nothing about who called.

- Creating a link counts on the server. The host's page posts running totals to `/api/call/report` when a call connects or reconnects, then once a minute and at hang-up. The server adds only the increase, so a retry never counts twice.
- A failed call is one where a friend joined, someone waited over 10 seconds and then left without connecting.
- The relay is checked 1.5 seconds after connecting and once a minute. A shorter relayed call counts as connected only.
- Days before tracking show a dash. Quiet days after it show zero.
- Test calls on mybot.wtf count too.

## Checks

- `node scripts/call-stats-test.mjs` checks retries, late copies, midnight, caps, failed calls and access.

- `node scripts/call-relay-test.mjs https://mybot.wtf` blocks direct routes and checks the call uses the relay in both directions.
- `node scripts/call-reconnect-test.mjs http://localhost:5173 [drop|switch|stale|burst|latemic]` breaks calls on purpose. The dev deployment needs both TURN variables for drop, switch and burst.
- `DIST=<build> node scripts/call-test.mjs` covers the call controls.

Old route cut mid-call, as when Wi-Fi changes to cellular: the site before this change stayed on Connecting… for 40 seconds, when the test stopped. The new code was live again in 12. All of this ran in desktop Chrome. Real phones on cellular are untested.

Reconnecting went live on 2026-12-24 02:00 UTC as `c177442f`. Relay, drop, switch, stale, burst and late mic all passed on mybot.wtf. A cut route was live again in 11 seconds.

Call totals and the new Talk greeting went live on 2026-12-24 02:09 UTC as `78757812`. Three real calls on production gave 3 created, 3 connected, 3 relayed and 2 reconnects. The signed-in live admin was not opened. Both views were checked with sample data under the live security policy at 320 to 1,280 px.

## Your avatar in a call (2026-12-24)

Wayne asked that the avatar you set up is the one your friend sees. Three things got in the way:

- A People look had grown to 152 characters, and calls dropped any over 128. The friend saw their own saved portrait or the default one. Embeds had the same cap. The limit is now 1,024 and lives in `decodePerson`.
- A look lists only what differs from its style. Without a reset, a friend's default Gloss took on the viewer's colors. Each look now starts from the style's own colors.
- Visi drew the viewer's character for both people. `src/call-visi.ts` now draws the friend's.

Your own portrait, Lumi and Sila settings come back when you return to Me or end the call. Trying another style during a call and going back to People keeps your portrait.

`node scripts/call-look-test.mjs <preview url>` runs four real calls and checks both sides, during and after, plus reloads.

Colors, surface and the Visi character are now saved in the browser as you edit (`broski-finish` and `emily.visi.last`), so they are still there after a reload or when you open an invite link. A shared look keeps its own colors, and picking another style starts it fresh.
