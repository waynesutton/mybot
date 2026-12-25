# Puff cheeks and hair

2026-12-25 UTC

Wayne's screenshot of Puff cheeks with Heavy breathing showed the cheek coming through the bob, and a bulge at the jaw instead of a round cheek.

## Cause

Only the skin knew about the air. The hair kept its resting shape, so the skin pushed through it. The bulge was centered too close to the jaw.

## Fix

`src/person-cheek-shader.ts` describes the push once, by angle around the head and height. The skin, loose hair, curls, braids and locs all use it. Skin and hair at the same angle move out together. Outer layers move less, so a cut keeps its outline. Hair below the cheek stays out where it rests on it. The corners of the mouth stay anchored, and heavy breathing no longer pulls a full cheek inward.

Puff cheeks and the tongue actions now release a lip bite during the switch.

## Checks

`node scripts/people-cheeks-test.mjs <port>` compares 16 cuts from two angles with full and resting cheeks. It switches both ways between Puff cheeks and Bite lip, Pout, Pucker, Tongue out and Playful tongue, then checks all three breathing levels, speech and Copy face. The hair check fails on release `0a530c9f`. At rest and during the other actions tested, the picture did not change.

`people-textured-hair-test.mjs` reports no hair on Cropped coils. It does the same on `0a530c9f`.

## Release

Live on mybot.wtf in static release `ea41a3c3` (2026-12-25 UTC).
