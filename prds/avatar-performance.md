# Avatar performance and regression checks

2026-12-25 09:15 UTC. The comparison uses the 09:20 UTC production build b40fcd53. Keep selected look support and the listening expression intact.

## What a person should notice

Changing the jaw should show the final shape promptly on release. Continuous drags must still combine edits. Keep the same geometry, shaders, saved looks, camera behavior, speech timing and Stop control. No new runtime, agent privileges or dependencies.

## How to decide

1. Agent: Measure type checking and bundling separately. Record first rendered portrait, last edit to frame, rebuild time, simulated Copy face frame intervals and Talk playback at phone width. Distinguish simulated inputs and observed service times.
2. Agent: Change only measured delays. Compare identical input and output with the current release on the same machine. Reject a change that adds rebuilds during a drag or produces a different final portrait.
3. Agent: Give agents repeatable cases for Stop and late replies. Select focused offline tests from changed files. Keep the full release checks.
4. Agent: Build and test the candidate. Verify the existing public site and unrelated release files before shipping, then repeat the browser checks on production. Report physical device gaps.

## Repeat the checks

Use Node 24, the repo dependencies and BrowserBear with the agent profile.

1. Agent: Run `npm run test:changed -- src/voice.ts` to check voice changes. Leave out the paths to read the working tree. Add `--list` after `--` for JSON. An unknown path or empty diff runs every suite in this selection.
2. Agent: Run `npm run test:changed -- --all`, `npm run build` and `node scripts/api-docs-test.mjs` before shipping. The TypeScript cache lives in `.cache/avatar.tsbuildinfo`. Vite still bundles the whole app.
3. Agent: Start `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. In another shell run `npm run test:perf -- http://127.0.0.1:4173 3 --verify`. Omit `--verify` for the earlier build. Alternate the order when comparing releases on the same machine.
4. Agent: For a real device check, use the same saved portrait, orientation and network on both builds. Measure on the phone separately. Talk requires microphone permission and uses hosted services. Copy face requires camera permission. Stop ends speech and leaves edits alone.

## Behavior cases

| Input | Expected result | Failure |
| --- | --- | --- |
| Drag Face → Jaw through four values before a frame and release | The next rendered frame has the last value. Returning to the original value restores the mesh. | Intermediate builds, a delayed duplicate or a changed mesh after returning |
| Press Stop while a reply decodes, then start another reply | The new reply can play regardless of decode order. | The stopped clip plays or ends the current clip |
| Press Stop twice during unlock or playback | Playback ends and the next reply can start. | A stale callback starts audio or leaves the player busy |

The browser test uses a 390 × 844 frame. It times the first rendered portrait, the release event through the frame callback, CPU rebuilds and 120 intervals with synthetic tracking data per run. Intervals over 16.67 ms indicate missed 60 Hz budgets. The test does not measure screen presentation, phone performance, camera inference or microphone latency.

## Measurements

On the release Mac, a full TypeScript check took 5.29 s. Repeated checks with an incremental cache took 1.68 s and 1.27 s. A deliberate type mismatch in a disposable copy still failed with TS2322. This cache benefits repeat checks. It does not speed up the initial build.

The original renderer waited for five shader programs before starting asset requests. The new renderer starts requests for the existing head and two textures first. In six alternating local loads per build on one origin, the median delay between receiving the renderer module and requesting the head fell from 559 ms to 21 ms. First portrait time went from 1,998 ms to 1,942 ms at the median and 2,122 ms to 2,040 ms at p95. Six loads make p95 the slowest observation. Use these timings as a local check only.

During a drag, the 140 ms delay still combines rapid changes. On release the renderer cancels the timer and uses the final shape immediately. With the same camera, lighting and pose, the old and new renders matched byte for byte at 2,560 × 1,626. Changing the shape and returning to it also produced identical pixels.

In two final passes of six edits per build, release to frame measured 497 and 515 ms at the median on the previous build, 188 and 190 ms on the new build. The corresponding p95 values were 529 and 552 ms before, 214 and 241 ms after. The median went from three rendered frames to one. All 12 final edits took one frame with one rebuild each.

The Mac was under load. Simulated tracking missed the 60 Hz budget in all 240 intervals per build. The old medians were 146 and 158 ms, and both new medians were 157 ms. The change removes a wait after editing. It does not make the mesh calculation or the steady animation faster.

## Sharpness at rest

Released to mybot.wtf on 2026-12-25 in static release `a8a8acb7`. Task #121.

A slow device drew fewer pixels after one second of frames over 45 ms, then went back to full size as soon as frames got faster. That made them slow again. `src/render-scale.ts` now tries a smaller picture, keeps it only if frames get at least 12% faster and waits before trying a sharper one. The wait doubles from 8 seconds up to 2 minutes each time a sharper picture is too slow.

The real renderer ran on a simulated clock for 20 seconds at 390 × 844 and three pixels per point. Frame cost was set by hand, so these numbers show the rule at work. They are not phone measurements.

| Pretend device | Before | After |
|---|---|---|
| 60 ms a frame at full size | 28 changes, 18 fps | 5 changes, 28 fps |
| 48 ms a frame | 30 changes, 21 fps | 5 changes, 29 fps |
| 31 ms a frame | Sharp, 30 fps | 4 changes, 54 fps |
| Battery saver, 30 fps limit | Sharp | Tries smaller for 2 seconds, then stays sharp |
| Busy processor, 50 ms | Stays soft with no gain | Tries smaller for 2 seconds, then stays sharp |
| Fast device | Sharp, 60 fps | Sharp, 60 fps |

A display with one pixel per point stays sharp unless frames take over 45 ms. A drag or pinch keeps its own quick rule. A new avatar starts sharp. `scripts/render-scale-test.mjs` covers each case. A physical phone is still untested.

## Production check

2026-12-25 09:51 UTC. Static release `773e8310` matched all 91 origin files and 22 public URLs, including the launch films. The live guide covers the [slider and Stop behavior](https://mybot.wtf/docs/api.html#talk-look). Six live releases took one rendered frame each, with a median of 202 ms and p95 of 213 ms. Both local builds passed the twelve offline suites. The Alloy and Orb test checked all twelve styles and passed 81 checks at each of two widths.

Three timed Talk runs used a synthetic question in the 390 × 844 editor, real transcription, a model reply and muted ElevenLabs playback. From the last voiced sample to playback start, the waits were 4.10, 4.86 and 4.94 seconds. The median was 4.86 s and p95 was the slowest run. Stop ended playback in all three. These are baseline observations for Talk. The release changes no speech timing. Physical phone, microphone and camera performance remain unmeasured.
