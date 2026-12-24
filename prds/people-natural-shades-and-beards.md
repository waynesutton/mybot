# Natural lip shades and real-looking beards

2026-12-23

Wayne sent a close-up of our avatar beside five photos of Black and brown people's lips and beards. Our lower lip was a coral pink that looked like lipstick, and the beard was made of short dashes over blotchy skin. The photos stay off GitHub.

## What the photos show

- The upper lip is close to the skin color, a little darker and grayer.
- The pink sits inside the lower lip and fades to brown at the rim and corners.
- Beard hair is thin, dark and curly. Strands overlap and a few stray out.
- A small patch grows under the lower lip, with bare skin on both sides.

## What changed

**Mouth → Natural lip shade** has 11 bare shades plus Match skin: Espresso, Mahogany, Fig, Chestnut, Cocoa, Cocoa and pink, Mauve brown, Clay, Caramel, Toffee and Almond. Each swatch shows the upper lip over the lower one. The colors started from samples of the photos. Lipstick goes on top, and Two-tone, Lip tone and Lip warmth still work.

Match skin is also less pink on deep skin. Zuri, Darius, Leon, Ezra, Andre, Malik and Ellis each have a shade of their own. Shuffle picks one most of the time from Olive skin and deeper.

**Hair → Facial hair** has two new sliders, and Facial hair length now changes the mustache much more.

| New slider | From | To |
|---|---|---|
| Facial hair curl | Straight | Coily |
| Facial hair fullness | Patchy | Full |

- Strands had a minimum width that ignored zoom, so they grew into dashes up close. They now stay about half a pixel wide or their real width, whichever is larger.
- Stubble and the skin under a beard show cut hairs and pores in place of blotches.

## Saved links

`lipNatural`, `beardCurl` and `beardFullness` are at the end of `P_DEFS` in `src/person-params.ts`, so older links still open. An older look with a beard gets the new strands at the default curl and fullness.

## Checks

- `node scripts/people-lips-test.mjs <port>` covers the shades, the facial hair sliders and older links at 320, 390 and 1280 px.
- `node scripts/people-lips-closeup.mjs <port> /tmp/out bare-5 beard-curl-100` saves close-ups of the new settings.
- The mouth, smile, speech, tongue, nose, eye, portrait, outline, editor and embed tests pass.
- `scripts/people-hair-test.mjs` stops at a jaw angle check that also fails without this change. The strand checks after it pass when that line is skipped.

## Speed

At 1,400 px on Wayne's Mac, a bearded portrait takes about 5 ms a frame, the same as before. It draws 60% of the strands until you zoom in. A beard close-up went from about 9.9 to 10.4 ms.

## Limits

- Wayne confirmed the shades and beard sliders look right and move smoothly on his iPhone on 2026-12-23.
- Not checked in Copy face with a live camera.

## More shades and a skin tone switch (2026-12-24)

Wayne asked for more natural shades, sorted so people see the ones that suit their skin. There are now 30, up from 11. **Light skin**, **Medium skin** and **Deep skin** show one family at a time, and a few shades appear in two. The list opens on the shade in use, or on the family for the portrait's skin. Nothing is locked: any shade works on any skin.

Shuffle now gives lighter skin a natural shade some of the time. The first 11 shades keep their numbers, so saved looks do not change.

`node scripts/people-lips-closeup.mjs <port> /tmp/out light-soft-rose medium-sienna deep-umber` renders a shade on the skin it is meant for.

## Release

Live since 2026-12-24 01:15 UTC in static release `30eecbc0`, from commit `212d516` on GitHub main. All 67 files matched the build on the server. On mybot.wtf the home screen icon is still an older cached copy, as before this release. The lips and embed tests pass on the live site.
