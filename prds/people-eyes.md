# People eyes and lashes

2026-12-22 07:20 UTC

At full zoom the People eye looked drawn. Wayne sent three close-ups from the app and four photos of real eyes to match.

## What was wrong

- Each lash was one wide wedge, colored from the hair. Red hair gave red lashes.
- A blink moved the lid a fixed distance, then 1.3 times that. The lid slid several millimeters past the lower one. Halfway down, one side of the eye still showed.
- The lid shadow was painted at a fixed height on the globe, so the outer corner went black.
- Skin shading near the lashes used a zone that stretched over the whole lid when it closed.

## What changed

- `fitBlink` scales the blink along the lid for each face. At full weight the lids overlap by a quarter of a millimeter.
- The renderer finds both lid edges on every frame. Shadow, tears, eyeliner and the lash line follow them.
- Upper and lower lashes are tapered hairs with their own curve, length and lean. They roll down as the lid closes. A lash thinner than a pixel is widened and faded, so it does not flicker at portrait size.
- The iris has fine fibers, a ragged ring near the pupil, a dark rim and light gathered on the side away from the key light.
- A window reflection sits in the cornea with the lashes across its top edge. It shrinks to a glint at portrait size.
- Alloy keeps its own eye and uses the fitted blink.

## Sliders

Pupil, White of the eye, Eye shine, Lash length, Lash fullness, Lash curl and Mascara are added at the end of the saved look. Older links open with 50 for each and no mascara. Presets with eyeliner at 48 or more also wear some mascara. Lash sliders rebuild only the lashes.

## Checks

- `node scripts/people-eyes-test.mjs <port>` checks lid contact on 18 combinations of shape, size and age, old links, and the sliders at 320, 390 and 1280 px.
- `node scripts/people-eye-closeup.mjs <port> <out>` saves 30 matched views in about 20 seconds. Add `--time` for GPU cost.
- On this Mac a portrait frame went from 5.8 to 6.4 ms at 1400 px. Close-ups stayed within about 1 ms either way.
- `parts-test.mjs` and `alloy-test.mjs` fail with the same error on the previous code. They look for controls the site no longer has.

## Limits

- A full Wide expression still shows a strip of the inner lid, as before.
- Not checked on a physical iPhone.

## Release

2026-12-22 07:44 UTC. Live in static release `8dd9cb73-e63a-4ac6-bf3d-ea63b0d12a34`. It adds the eye work to `b5e95d12`. All 67 files plus `/` and `/admin` matched the build. The portrait sheet moved to `?v=26` so returning visitors get the new eyes in Pick.

## Custom eye color (2026-12-24)

**Eyes → Custom color** opens the browser's own color picker, like the one for hair. The color is saved with the look and travels in links, embeds and calls. `eyeRed`, `eyeGreen` and `eyeBlue` are at the end of `P_DEFS`, and `eyeColor` 10 means custom, so older links still open.

The iris shader mutes a color slightly, as it does for the ten named ones, so fibres and depth stay visible.
