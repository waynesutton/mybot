# Aumi

2026-12-24 21:44 UTC

Wayne wants a robot portrait based on six photos. Aumi gets its own entry in Pick and the homepage cards. Lumi keeps its name and links.

## Portrait

Build the tapered yellow shell around two recessed camera eyes. Each eye has a light ring, dark lens and shutter. Keep the six speaker slots and skip the mouth. Show the joint, cables and shoulder caps down to the top of the breastplate. Keep the reference photos outside the app.

## Behavior

Use the shared pose, gaze, blink and expression controls so Act, Moods and Copy face reach the same rig. Carry speech through the lights. Preserve the existing rules for actions that need arms or a human face. Support links, embeds, Duo and the private Memory profile list. Adding the face to the validator requires a backend update before release.

## Checks

Compare the front and turned views with the photos. Verify every shared mood and action, speech response, the picker, the 13 angles of the new card and the wrap back to Iris. Check desktop and phone sizes with the shipped controls.

## Local results

2026-12-24 22:02 UTC

Aumi is the third of 14 cards. Iris opens the ring, and at least two bots separate each pair of People cards. The opening turn advances at most one card per frame so a slow frame can’t skip a name. On phones the Edit button sits below the two rows of tiles.

All 194 Aumi checks passed at 390 and 1280 pixels. They cover 23 moods, 18 shared gestures, three breathing levels, speech lights, Copy face, Pick, Cards and a saved link. Speech and camera inputs were simulated. All 355 homepage checks passed across five browser sizes. This first test preceded the Auto and Mouth release.

The separate [moods update](copy-face-and-moods.md) adds ten expressions. With that draft in place Aumi passed all 234 checks across 33 moods at the same two sizes.

## Release scope

2026-12-24 23:19 UTC

Keep the 23 mood IDs and the features on mybot.wtf at release fd0c7d9c. Only Aumi and its integration ship in this change. The ten extra moods, wider tracking, People age changes and planned removals stay separate.

## Release

2026-12-24 23:23 UTC

[Aumi](https://mybot.wtf/?style=aumi) went live in static release `743a45ad` from commit `0adeef3` after the backend accepted the new style. The editor kept all 23 mood IDs in order. The 194 Aumi checks passed on both the release build and the live site at browser widths of 390 and 1280 pixels. The release build passed 385 homepage checks across five sizes. All 20 changed files matched on mybot.wtf and the Convex origin.
