# People lip detail and lipstick

2026-12-23

Wayne sent six close-up photos of real lips and asked for lips that look that detailed, with sliders. He followed up with a board of twelve lipstick shades and asked for more lipstick options.

The reference photos and test captures stay off GitHub. Save captures to `/tmp`.

## What was wrong

Close up, our lips were one flat color with a soft smear for texture. The photos show a darker upper lip, a pinker center on the lower one, fine vertical creases, two soft cushions below the seam and a pale line around the border. Every portrait also had nearly the same lips.

## What changed

- `src/person-lip-shader.ts` draws the creases, cushions, border and natural color. It measures in millimeters from the line where the lips meet, so the detail stays in place through speech, smiles and shape changes.
- Creases smaller than a pixel are skipped. Lips stay clean at portrait distance and gain detail as you zoom in.
- The two columns between the nose and the upper lip are now a setting.
- A portrait can rest with the lips slightly apart. The gap closes for speech, smiles and Copy face.
- All 23 portraits in the code have their own lips. Shuffle varies them too.
- A gray rim below the lower lip on deep skin is gone.

## Lip controls

**Lip style** sets the whole mouth in one tap: Natural, Full two-tone, Soft, Dewy, Pillowy, Heart, Fine or Weathered. Each one moves the sliders below it, so you can keep adjusting.

| New slider | From | To |
|---|---|---|
| Side fullness | Tapered | Full |
| Lip cushion | Flat | Pillowy |
| Groove above lips | Smooth | Deep |
| Resting lips | Closed | Apart |
| Border light | None | Bright |
| Two-tone | Even | Two-tone |
| Lip warmth | Cool | Warm |

## Lipstick controls

Lipstick has its own group in the Mouth tab, with 23 shades. The twelve new ones are Scarlet, Raspberry, Blush, Dusty rose, Wine, Crimson, Papaya, Garnet, Oxblood, Guava, Terracotta and Mauve nude.

**Finish** is Satin, Matte, Metallic, Vinyl or Ombré. **Lip liner** runs from None to Bold. Finish and coverage stay off until a shade is picked.

## Saved links

Nine settings were added at the end of the `P_DEFS` list in `src/person-params.ts`, so older links still open. The lips in an older link are drawn with the new detail at its default settings.

## Checks

- `node scripts/people-lips-test.mjs <url>` covers the lip styles, shades, finishes, resting gap and older links at 320, 390 and 1280 px.
- `node scripts/people-lips-closeup.mjs <url> /tmp/out` saves close-ups of every portrait, slider, shade and finish.
- The other People mouth, smile, speech, portrait, nose, eye, tongue, Copy face, editor and embed tests pass.

## Limits

- Close-ups cost more to draw. At 1,400 px on Wayne's Mac, a mouth close-up went from about 7 to 8 ms a frame to about 9 ms. A normal portrait went up by about 0.2 ms.
- Wayne checked a lip style and a lipstick on an iPhone on 2026-12-23: looks good. Not checked in Copy face with a live camera.
