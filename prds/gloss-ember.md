# Gloss Ember

2026-12-23

Wayne asked for a Gloss colour that looks like his reference picture: a hand drawn in glowing orange dots on black, with the wrist breaking into dashes. The orange also matches [cosmic](https://cosmic.customer0.dev/#docs).

## What changed

- Ember is the fifth button under Edit → Look → Colour. Only Gloss shows it.
- The avatar becomes a mesh of lit dots. They follow the head as it turns, brighten at the outline and break into dashes across the chest.
- Shading, Gloss and Eye glow still work. Flat gives every dot the same light.
- Change any colour and the dots stay. Pick another swatch to go back to a solid surface.
- Copy look link and Copy embed code keep Ember. A recoloured version adds `dots=on` to the link.

Like the other Gloss swatches, Ember resets on reload unless you open a link.

## How it works

`surfaceGrid` in `src/engine.ts` measures real distances over the head and body, so dots stay evenly spaced at the crown and across the shoulders. `pointMesh` draws them in the existing shaders. Dots too small for the screen blend to an even tone.

## Checks

- 18 checks on switching, recolouring, links and the melt passed in Chrome at 60 frames a second.
- The existing Gloss, Flat, Clay, Feelings, Orb and Visor looks match the previous commit pixel for pixel in the poses compared.
- Looked at desktop, a 390 px frame and two embeds. A physical phone is untested.

## Release

2026-12-23 21:02 UTC. Live in static release `8154aa52-73e2-48a7-8394-26d3fdaa72da`, from commit `2110ad2`. It replaces `95d9ebd4`. All 67 files plus `/` and `/admin` match the build on the server. Cloudflare still serves an older `apple-touch-icon.png` on mybot.wtf. The 18 checks passed on the live site.
