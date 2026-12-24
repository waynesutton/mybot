# Textured hair on People

2026-12-24 05:40 UTC

Wayne sent 18 photos of Black hair up close and asked for realistic options on the head and face, more hair colors and plenty of afros. Our four textured cuts were built from flat ribbons, so curls read as leaves and fades as felt. The photos stay off GitHub, and no portrait copies a person in them.

## Release

2026-12-24 06:17 UTC. [People](https://mybot.wtf/?style=person) is live in static release `c4b4f42f-1976-4506-b566-29c5687ccc08`. Wayne requested deployment only. The build includes the hair changes on top of `aebe1b0` and excludes the separate voice picker work. The source remains uncommitted.

All 67 files matched the production origin. The custom domain served the updated portraits and all hair assets. The previously cached home screen icon still differs at its unversioned URL. BrowserBear checked 71 looks from two angles and 85 sliders at five screen sizes. Five close-ups matched the local renders exactly. Curly had small pixel differences on the first frame and the same visible taper.

## Hairline review

Wayne chose the low taper (B) for Curly, Cropped coils and Buzz. He chose laid edges (C) for Picked-out afro. Keep the curls full above the taper. Show individual hairs at the transition on the forehead, around both ears and at the neck. Check the other cuts at these same angles, including the square roots on tied hair. Keep Baby hairs adjustable down to None.

Move Afros and curls to the end of the menu. Keep the saved style numbers and Shuffle distribution. Check the four picks against the review at matching angles, then check motion, hats, color, the phone layout and existing portrait links. The review used up to 165,000 strands for a still. The app needs to draw the same detail while the avatar moves.

### Local changes, 2026-12-24 05:57 UTC

The cut follows a rounded path over each ear and down the neck. The Line-up slider shapes the forehead and temples. Short hairs take over where the thick curls end. Buzz and Low fade use small curls with less shine. A cornrow now starts narrow, and the short strips that fill gaps in a ponytail or bun stay inside the hairline.

Picking Picked-out afro with Baby hairs at zero sets it to 77. Choosing another style restores zero unless you adjusted the slider. Loading a saved look preserves its value, including zero. The menu starts with Close cuts and ends with Afros and curls. All 38 style numbers and 1,200 seeded Shuffle results matched the previous local build.

## What the photos show

- An afro is thousands of small coils. The outline is soft, a few hairs stray out and single curls catch the light.
- Close cuts have a sharp line across the forehead and a square corner at the temple. The fade underneath goes to skin over about two fingers.
- 360 waves are ridges that circle the crown.
- Dyed hair often has dark roots, and brows and beards keep their own color.
- Gray comes in at the temples first and stays sparse on top.

## What changed

Edit → Hair now lists 38 styles in five groups. Seventeen are new.

| Group | Styles |
|---|---|
| Close cuts | Bald, Buzz, Low fade, 360 waves, Cropped coils, High-top fade |
| Straight and wavy | Silk press and the 12 existing cuts |
| Tied back | Ponytail, Low ponytail, Bun, Low bun |
| Braids and locs | Cornrows, Box braids, Locs |
| Afros and curls | Short afro, Afro, Round afro, Picked-out afro, Side-part afro, Cornrows and afro, Afro puff, Curly, Coil fade, Tapered curls, Twist-out, Blowout |

**Shape** has Volume, Curl size, Line-up, Fade height, Part and Baby hairs. The editor shows only the ones that change the style you picked.

**Hair color** has 32 named shades, up from 10, plus a custom color, Dark roots and Shine. Bright dye leaves the brows closer to their natural color. On close cuts, Silver highlights gray the temples and the other highlights frost the top.

**Facial hair** adds Goatee, Chin patch, Boxed beard, Chin strap and Light scruff, with its own color row that starts on Match hair.

Nine new portraits use these styles: Imani, Nia, Amara, Zola, Theo, Kofi, Miles, Simone and Dev. Zuri has baby hairs and Ezra has cornrows. Shuffle picks textured hair more often on deeper skin and bright dye about one time in eight.

## How it is drawn

- `src/person-curl-paint.ts` draws strands into small pictures once per style: tufts, ringlets, braids and locs. Each pixel stores the hair's direction, height and coverage.
- `src/person-coils.ts` grows the hair. It measures the scalp, places thousands of those pictures over a dark core and adds loose hairs in 3D. Cornrows follow slices through the head, so partings stay even.
- `src/person-coil-shader.ts` lights each hair along its own direction. It also draws close cuts as eight thin layers over the scalp.
- `src/person-groom.ts` holds the hairline and the shaped beards. The hairline has a twin in `src/person-real-shaders.ts`, so change both together.

## Saved links

The new settings are at the end of `P_DEFS` in `src/person-params.ts`, so older links still open. An older look with Curly, Coil fade, Fade or Buzz gets the new hair at the default settings. The shared hairline changes how the other cuts meet the skin too. The selected hairstyle and color stay the same.

## Checks

- `node scripts/people-textured-hair-test.mjs <port>` grows 80 heads of hair, looks for gaps and draws 71 looks: every style and facial hair shape, plus hats and colors. It fails if a style draws no hair or a fade turns flat gray on top.
- `node scripts/people-feature-test.mjs <port>` moves all 112 settings. It checks the menu order and how the editor handles saved and adjusted baby hairs.
- `node scripts/mobile-editor-test.mjs http://127.0.0.1:<port>` checks 85 sliders at five sizes.
- `scripts/people-hair-test.mjs` passes again. Its bridge check used Andre, whose nose changed in an earlier release.
- Use `node scripts/people-hair-closeup.mjs <port> <out> --size=450 curly-ear picked-out-forehead cropped-coils-nape buzz-nape low-fade-temple bun-temple` to repeat the six close-ups.

## Speed

On 2026-12-24, the four 900 px portraits ran at 26–30 frames per second during a short turn in BrowserBear on this Mac. The previous local build ran at 28–29. Each measurement used 60 animation frames. These timings include browser scheduling and vary between runs. The close-up script's `--time` option also waits for a GPU readback, so its times differ.

## Limits

- Not checked on a phone.
- Not checked in Copy face with a live camera.
- Browsers that can't run the full renderer show the nearest older shape for each new style.
