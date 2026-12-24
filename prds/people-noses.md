# People noses

2026-12-22

Every People portrait had the same nose. Wayne sent four close-ups to compare and asked for a width control and more variety.

## What was wrong

- Nose width and size sat at the bottom of the Mouth tab, and the bridge slider was under Face.
- All three stretched one scanned nose, so the tip, bridge and nostril shapes never changed.
- The nostrils in the scan close about a millimeter in. They read as skin, not openings.

## What the photos showed

1. A slim, tapered bridge with a rounded tip and a clear crease around each wing.
2. A low, broad bridge with a soft tip and open nostrils.
3. A straight bridge into a small tip that sits below the wings.
4. A wide bridge with a full, slightly raised tip.

## What changed

- A Nose tab holds ten sliders: Nose width, Nose length, Bridge width, Bridge height, Profile, Tip size, Tip angle, Tip projection, Nostrils and Nostril wings. Nose length was called Nose size.
- Nose view has Front, Left, Right and Below. Profile and tip changes barely show from the front.
- Age moved to the top of Face, so the tabs still fill two rows of five.
- `src/person-nose.ts` measures each shape on the scanned head. Nostrils are deeper, and the shader darkens them and the wing creases on the same tissue.
- Sliders limit each other near their ends. Width and length at zero used to fold the nose.
- All 23 starting looks have their own nose. Shuffle varies all ten settings.

Seven keys are added at the end of the saved look. Older links open with 50 for each. They keep their settings and gain the deeper nostrils. Links with both a very narrow and very short nose open slightly wider.

## Checks

- `node scripts/people-nose-test.mjs <port>` measures 22 extremes on the mesh, checks that no two portraits share a nose, reads an old link and uses the tab at 320, 390 and 1280 px.
- `node scripts/people-nose-closeup.mjs <port> <out> [name ...]` saves matched views of each portrait, slider and pose.
- Editor, eye, mouth, smile, speech, portrait and glasses tests pass. Render time is unchanged within the noise of the measurement.

## Limits

- `alloy-test.mjs` still looks for controls the site no longer has. Alloy was compared by eye and does not use the nose code.
- Wayne checked the sliders on an iPhone on 2026-12-23: looks great.

## Release

2026-12-22 17:55 UTC. Live in static release `737d260d-23cb-457f-982f-0f08e60f20ac`. It adds the noses to `8a8d50d4`. All 67 files plus `/` and `/admin` matched the build, and the nose test passed on mybot.wtf. The portrait sheet moved to `?v=27`.
