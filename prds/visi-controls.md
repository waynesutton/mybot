# Visi controls

2026-12-21 08:43 UTC

Release the Look and Stage tools changes. Retire Material breakdown and its guide, preserving the source for later. Keep Studio light and portrait editing.

Use the shared mood and assistant state for Visi. Keep Visi’s extra expressions and colour options. Show activity as feedback. Silent accent previews must yield to motion, camera, calls, speech and assistant states. Saved characters must never resume a past activity. Validate the desktop and phone controls, sharing and production files.

## Release 18b9fbf7

2026-12-21 08:50 UTC

The 67 files and two entry routes matched mybot.wtf. BrowserBear passed 75 Visi checks at 320, 390 and 1280 px locally and live. Calls and chat used simulated session classes. People opened Studio light and Customize your bot. Both clipboard fallbacks worked.

The local embed test restored the chroma background after Sila intentionally turned it off. All 11 variants passed. The 522 phone and 156 desktop mood and action checks passed across separate runs. The desktop pinch timing check needed a rerun at its original tolerance.

The [restore patch](material-breakdown.restore.patch) applies to this source and keeps the original Material breakdown controls and guide. The screenshots remain under public/docs/img for restoration and were excluded from the deployed build.

## Look, Mood and Act

2026-12-24

Wayne asked for the Visi options above Mood in Look, and whether some should merge with Mood or Act. Each setting now has one home:

- Look holds how Visi looks: Character, Colours and Saved characters. They sit under the style picker, followed by Copy look link, the same place other styles show it.
- Mood holds how Visi feels. The separate Feeling menu is gone because it repeated the Mood buttons. Resting mood, Hold and Transition fold under them and apply to moods picked in Edit or the dock. Replies, voice commands and Copy face keep their own timing.
- Act holds how Visi moves: Follow pointer, Ball while working and Speech accents, with the activity label. Still moved up to a switch that works for [every bot](shared-movement.md).

Edit colours opens on the current mood and follows each new pick. Neutral, Docile and Disdainful stay available under Resting mood, and Bashful still shows Docile. Old links and saved slots that use them still load. Choosing a resting mood clears an expression that has no Mood button.

Known limit: Squint in Act turns Visi's head but does not narrow the eyes. The squint value is shared with the moods, so using it would change how they look.
