# Copy face controls and movement

2026-12-25 18:13 UTC. Initial scope.

Keep End Copy face available during startup, tracking and Freeze. Release only this camera subscriber. In People, follow smaller sideways movements and lower lip extension while rejecting head turns. Check for sustained tongue color below the lip even with a small gap or an off-center tip. Keep frames on device and leave speech in control.

For each new Act available to People, classify the movement in the offline checks. Add a neutral, held and released replay in both tracking modes for each new camera cue. Keep scripted sequences manual. Check a phone camera before claiming real-world accuracy.

## Regression checks

1. Agent: Run `npm run test:changed -- --all` on Node 24. The People action list in `scripts/copy-details-test.mjs` must match the shared catalog. The motion checks exercise both tracking modes at 15, 30 and 60 fps.
2. Agent: Build and start a local preview on port 4173. Run `node scripts/copy-face-camera-test.mjs` to check synthetic video through the People renderer, Freeze and camera shutdown at 375 and 1280 pixels. The test replaces face landmarks, so it cannot measure camera accuracy.
3. Wayne: On an available phone build, try tongue out, lower lip forward, and sideways lip and jaw movement, then tap End Copy face.

## Production verification

2026-12-25 18:27 UTC. Static release `98dda126` on mybot.wtf preserves the live chat changes and intro videos. All 91 files matched the origin. The public unversioned Apple icon remains cached, and the linked icon matches. BrowserBear verified startup, tongue extension and release, Freeze and End with synthetic video at 375 and 1280 pixels. The three-run performance check passed next-frame edits. Tracked frames took 132.2 ms at the median on the test machine. Physical iPhone testing is pending.
