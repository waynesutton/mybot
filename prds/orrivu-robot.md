# Orrivu and Gloss finishes

2026-12-25 18:23 UTC

Move Clay into Gloss alongside Flat. Preserve saved Clay looks and links. Give its homepage slot to Orrivu, a head and shoulders robot with a dark visor, white shell and adjustable light line. Start with eyes and mouth off. Verify both switches, color changes, reload and card selection on desktop and mobile layouts.

## Local checks

2026-12-25 18:31 UTC

The homepage suite passed 86 checks at each of five sizes. A focused rerun from the opening cards passed 12 checks per size, including direct links and saved colors. The build, API guide and 15 offline suites passed. People passed the next-frame edit check, though all 360 measured tracking frames exceeded the 60 Hz budget. This benchmark measures People. Physical phone testing and deployment are pending.

## Production verification

2026-12-25 18:45 UTC

Static release `154b3faa` on mybot.wtf preserves Copy face and the Aumi guide. All 94 files matched the origin. The public homepage, both versioned Orrivu card images and the linked Apple icon matched. The unversioned Apple icon remains cached.

BrowserBear passed 13 checks each at 390 and 1280 pixels. They covered the old Clay link, all three Gloss finishes, the homepage card, white shell and blank visor, each face switch, both colors and WebGL. Physical phone testing is pending.
