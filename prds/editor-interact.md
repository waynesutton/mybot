# Editor placement and Interact

2026-12-20 09:36 UTC

Drag the Avatar header to dock the editor on either side. Allow a click or arrow keys for the same action. Keep the avatar and dock in the free space. Keep the vertical sheet on narrow screens.

Move Call room and Duo view to Edit → Interact. Preserve active controls, dock shortcuts and Settings preferences. Check both sides, keyboard navigation, phone layout and Duo preview locally.

2026-12-20 09:47 UTC

Drag the inside edge to resize either side panel. Keep the selected width when switching sides and clamp it to leave space for the dock. Support arrow keys and double-click to reset. Keep the phone sheet full width.

2026-12-23 21:55 UTC

Add Duo view to Edit → Look as a switch. Turning it on opens the controls. Adjust Duo view folds them away. Keep Interact unchanged. Both tabs share one set of controls, which moves to the open tab. A Duo link starts with the controls folded in Look. Live in static release `d4aeeead`.

2026-12-24

Move Background from Settings to Look, folded above Camera view. Include its switch, backdrops, options and seed, which was a separate row in Settings. The folded row names the current background. It starts folded on every visit. On styles without Camera view it sits above Duo view.

Wayne tried the folded row and asked for one switch instead. Turning Background on shows the backdrops, options and seed. Turning it off hides them. A line and more space separate it from Mood.

Customize shows the same control above its own Camera view while it is open. It has the switch, backdrops and options in a compact grid. Seed stays in Look.

Move Mouth from Settings to Look, between Mood and Background. Show it on Gloss, Clay, Visor, Visi, Lumi and Orb. Hide it on People, Alloy, Baymax, Sila and 2x, where the mouth can't change. Voice commands still explain why. Tilt joins Stage tools in Settings on touch screens. Live in static release `fd0c7d9c`.
