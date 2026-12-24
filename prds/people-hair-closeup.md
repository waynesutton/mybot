# People hair at full zoom

2026-12-19 22:37 UTC

Wayne's Chrome screenshot of the live site at full zoom shows Hana's copper hair as flat boards with square ends. He asked for one more attempt at hair that looks real zoomed in, only if it can be improved.

## Cause

At 16× a single hair is about one pixel wide on a desktop canvas. The smallest thing the shader can draw there is one split of a ribbon, about 0.27 mm. Each ribbon carried one tone, one bevel and one gloss level, so a ribbon read as a painted board. Where two nearly opaque ribbons swapped depth order, the crossing showed as a straight line.

## Implementation

The changes are in `HAIR_VS` and `HAIR_FS` in `src/person-real-shaders.ts` and in `card()` in `src/person-real.ts`. Ribbon geometry and triangle counts are unchanged. Everything is tied to the on-screen spacing of the strands, so it fades in with zoom and is off at portrait size.

- Strands get thinner close up, so the ribbons behind show between them. Two crossing ribbons now blend strand by strand.
- Each strand is shaded as a round fibre with its own tone and highlight. Inner and outer ribbons share more of one tonal range.
- Strands wander a fraction of a millimetre along their length. Each one shifts within its own space and 13% are left out, which stops two layers of evenly spaced lines forming a moire.
- A drawn strand stays at least a pixel and a half wide. Narrower lines broke into dashes.
- Locks a few millimetres wide are shaded in the space of the resting head, so the shading carries across overlapping ribbons.
- The strand atlas is far below this resolution, so its stretched streaks fade to their mean.
- On dense screens, such as a phone at full zoom, each strand divides into three hairs.
- A new vertex attribute, `aBend`, stores how far the curve through a ribbon's midpoints passes inside each joint. The shader bends the strands inside each straight quad along that curve, which removes the kinks at turns such as the ear tuck. The hair vertex grows from 76 to 88 bytes.

Tone and highlight work runs after the discard, so empty fragments skip it. The reorder left five of six test views unchanged, apart from five pixels that moved by one level. The sixth is the first view of a run, which also varies between two runs of the same code.

Two options were rejected. Writing a depth per strand would turn off the early depth test, so hidden layers of hair would be shaded on every frame. Finer ribbons would break the 80,000 triangle limit and the pinned counts in `scripts/people-hair-test.mjs`.

## Verification

Compared the new build with unchanged `8bb6bb1` on two local Vite servers, using `scripts/people-hair-closeup.mjs` to capture 22 matched views at 1024 px in Chrome through BrowserBear.

- `npm run build` passed.
- `scripts/people-hair-test.mjs` passed. `scripts/people-hair-motion-test.mjs` passed for 19 cuts on the fitted mesh and 8 fallback cuts.
- Normal size is unchanged. Long fringe at 1× has 0 of 1,048,576 pixels different. Bob at 1× has one pixel different by one level. The 2× back view differs by a mean of 0.059 levels and the 3× view by 1.4.
- Average colour in every close-up stays within 12 levels per channel. The largest shift is the crown, from 186, 89, 55 to 174, 81, 51.
- `scripts/people-outline-test.mjs` measured 45 poses and 21,150 outline samples with no movement between builds. Its final assertion expects a beard change from an earlier release, so the script exits with an error on unchanged code too.
- Frame cost on the Mac, measured in alternating bursts at 2200 px: 9% to 15% more at 16×, 1% more at 6× and no measurable change at 1×.
- Two views captured at 2560 px, the density of a phone at full zoom, showed no artifacts.
- `scripts/zoom-test.mjs` stopped at "390 / person / 4x pinch without orbit" on both the new build and unchanged `8bb6bb1`. The zoom was correct. The test read the camera after a fixed delay, and slow People frames left it still moving. The test now waits for the camera to settle and passes on both.
- A physical iPhone remains untested.

The matched pairs are in `../broski-3d-site-shots/2026-12-19-hair-closeup/` relative to the project root.

## Production verification

2026-12-19 22:53 UTC. [Commit 677902b](https://github.com/waynesutton/mybot/commit/677902b) is live as Convex static release aa88a326. The backend was unchanged. Before publishing, all 40 files on the live site matched a build of `8bb6bb1`.

- All 40 built files and 17 page and embed URLs matched production byte for byte. The [health endpoint](https://secret-bass-765.convex.site/api/health) returned success.
- Seven close-ups captured on the live site matched the tested local build pixel for pixel in six views. The seventh is the first view of a run, which varies between runs.
- `scripts/people-hair-motion-test.mjs` passed on the live site for 19 cuts and 8 fallback cuts.

The first release, 2e2a969e from `ad34f04`, was broken for 145 seconds at one CDN location. A comparison run before the upload had requested the new script file names. The site answered 404 with a four-hour cache lifetime, and the CDN kept serving those answers for six script files after the upload. `677902b` changes a comment inside the hair shader so the bundles get new names. Before a deploy, compare the live site with a build of the commit it already runs. Never request the new build's file names until the upload has finished.

## Known limits

- Ponytail showed square ends at the hairline in this release. The [local hairline update](people-textured-hair.md#hairline-review) softens them and keeps the strips under the hair.
- Where an under layer ends at the shoulder, its hem is still a straight line.
- Two swept Pixie ribbons that overlap at a slight angle show a faint crosshatch.
