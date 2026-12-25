<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

## Keep the client API guide current

For each user-visible feature, update the API section in `src/about.html` in the same change. Cover the human control, agent access, IDs, permissions, stop behavior and native client gaps. Keep proposals and local work separate from verified releases. Recheck production before changing the dated baseline or released mood IDs in `scripts/api-docs.ts`. Keep `/docs/api.html` and `/docs/api.md` stable. Run `npm run build` and `node scripts/api-docs-test.mjs` before release.

## Script a performance

Read [the performance guide](research/performance-direction.md) before scripting Demo, Record, a Type replay or a promo video. Look in [outside ideas](prds/outside-ideas.md) before evaluating another tool or demo.

## Check changes in Avatar

1. Agent: Run `npm run test:changed` on Node 24 for focused offline checks. Pass paths after `--` to check a committed change. Use `npm run --silent test:changed -- --list src/voice.ts` for a JSON list. Unmapped paths run the full offline selection.
2. Agent: Before a release run `npm run test:changed -- --all`, `npm run build` and `node scripts/api-docs-test.mjs`. The offline selection covers portrait editing, movement, voice and Duo math. Other features still need their own checks.
3. Agent: For portrait changes run `npm run test:perf -- http://127.0.0.1:4173 3 --verify` against a local preview. See [performance checks](prds/avatar-performance.md) for the input, expected behavior and limits.
