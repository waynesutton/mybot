# Duo view

Touch, Auto, stages, fold poses and the settings changed on 2026-12-24. See [Duo settings](duo-settings.md). This page keeps the original design.

## Problem

A half-folded iPhone Duo on a desk has an upright screen and a flat one. With the right perspective the avatar can look like it is standing where they meet, and keep its place as you move your head. The stage had one camera that orbits the avatar, so moving your head changed nothing.

## What it does

Duo view is a section in **Edit → Settings**. It is off by default.

| Control | What it does |
| --- | --- |
| Eye tracking | **Camera** follows your eyes. **Drag or Mouse** is the default and never asks for the camera. Arrow keys work too. |
| Posture | **Auto** reads the browser. **Half-folded** gives Laptop. **Flat** gives Window. |
| Fold angle | 90 to 180 degrees, 105 to start. |
| Read fold from motion | Takes the angle from the phone's sensor after you allow it. Moving the slider corrects the reading. |
| Hologram look | Black stage, floor light, contact shadow and reflection. Off keeps your current background. |
| Preview iPhone Duo | Draws the phone on the page so you can try every posture on a laptop. |

### Sharing · 2026-12-19 23:04 UTC

Turning Duo on sets `?duo=1`. Preview uses `?duo=preview`. Closing it restores the previous mode. Keep other parameters, the portrait fragment and browser history intact. Copy look link includes the mode with the avatar. Embeds stay unchanged. Recipients start without camera or motion access.

### Laptop and Window

- **Laptop:** the top half is the back wall and the bottom half is the floor. Each half has its own projection, and the avatar stands on the line between them.
- **Window:** one projection, with the avatar standing just behind the glass. A flat Duo, the outer screen, other phones and desktops use this.

## How it works

- `src/duo-math.ts` holds the geometry. Each piece of glass is three corners in space, and the projection runs from the viewer's eye through them (Kooima, 2008). The eye and the corners move. The avatar does not, so no style shader changed.
- `src/duo-stage.ts` draws each half with its own viewport and scissor on the one canvas, then the light, shadow and reflection.
- `src/duo.ts` owns the controls, eye input, fold position and preview.
- `src/engine.ts` wraps its existing draw code in one function and calls it once normally, or once per half in Duo view.
- The camera goes through the shared `CamHub`, so Copy face and Duo view use one stream and one face tracker. Frames stay on the device.

## Decisions

- Controls use the neutral colours in [DESIGN.md](../DESIGN.md). The request asked for sage, which that design replaced.
- The first eight camera readings set the resting position. Every later move is measured from there. **Recenter** starts again.
- Moods, gestures, Copy face, Tilt and the joystick override the glance toward the viewer.
- Editor close-ups such as Eyes and Mouth use the normal camera until you return to Full.
- With reduced motion, the stage moves only when you drag it or use the keys.

## Limits

- Safari 27.1 ships Viewport Segments and Device Posture as previews that are off by default. On most iPhone Duos **Auto** will show Window, so choose **Half-folded**.
- A browser tab cannot see where its page sits on the screen. The fold line is an estimate there and exact from the Home Screen.
- Visi is a flat picture in this app, so it stands as a cutout that turns to face you. The other eight styles are real models.
- The motion reading assumes the lower half is flat on a desk.
- Distance uses an average 63 mm between the eyes and a typical front camera lens.

## Checks

- `node scripts/duo-math-test.mjs` checks 405 fold and eye positions, the sight lines and the fold join.
- `node scripts/duo-test.mjs http://127.0.0.1:4173/` runs seven parts in Chrome covering styles, input, placement, sharing, preview, sizes and reduced motion. It replaces the camera and tracker, so it never opens a real one.
- Not yet checked on a real iPhone Duo, in Safari or with a real camera.

## Avatar placement · 2026-12-20 02:34 UTC

In [Wayne’s recording](https://x.com/waynesutton/status/2134476009340874977), the fold crosses the shoulders. Let users adjust vertical position and size independently of eye tracking in Settings and Preview. Keep the two projections joined, correct the estimated fold locally and offer a one-tap reset. Share the avatar framing without copying browser-specific fold calibration. Check rendered movement, link round trips, tracking and the original geometry.
