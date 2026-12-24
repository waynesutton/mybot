# Quiff, earrings and Romy

2026-12-23

Wayne sent a photo of a woman with a swept-up blonde quiff, clipped sides, matte red lips and gold earrings, and asked for a new example like it.

Romy is an original character with that styling. Her face isn't copied from the photo, and the photo stays off GitHub.

2026-12-24 07:01 UTC. Live on mybot.wtf in static release `1e0af068`, with the warmer Delighted and Smile. No Convex change. Wayne asked for no commit, so the source is only in the working folder, with voices and the new People hair. A deploy from GitHub main would remove all three.

## What you get

- **Quiff**, a new cut under Hair → Straight and wavy. The top stands up off the forehead, rolls back and falls to one side. The sides are clipped short and combed over the ears.
- **Volume** changes how high the top stands. **Dark roots** colors the clipped sides too, since hair that short is all new growth. Set it to None for one color all over.
- **Earrings** in the Glasses tab: Pearl studs, Gold hoops, Drops or Jeweled. Hoops and drops keep hanging straight as the head tilts.
- **Romy**, first in the full portrait list. She uses both and speaks with the Sarah voice.

Shuffle can pick the quiff, and adds earrings to about three in ten looks.

## How it works

- `quiffGuides` in `src/person-hair.ts` places the top. It measures each head's own hairline first, so the roots meet the skin on long and wide heads.
- `combSides` in `src/person-real.ts` lays the short strands over the clipped layer that Buzz uses.
- Any hat presses the top flat. The flight cap also hides the earrings, and the control says so.
- `src/person-earrings.ts` builds the earrings and `src/person-earring-shader.ts` lights them. They're pinned to one point on each lobe, so Ears and Width move them too.

`hair` gained number 38 and `earrings` is a new last key. Older links open as they did, with no earrings.

## Checks

`node scripts/people-quiff-test.mjs <port>` covers old links, the roots on extreme heads, every hat, the four earring styles and the Earrings control at three widths.
