# Age in People

2026-12-24 21:26 UTC

Wayne wants the same person to remain recognizable across decades. Use the five reference grids to judge the progression, keeping the existing 21 to 100 range. The labels in those grids vary, so use them as visual examples. Keep the images off GitHub.

Give the face, skin and hair separate curves. Look for changes in cheek fullness, the lower face, folds around the eyes and mouth, the neck and the mix of silver hair. People of the same age and complexion can look different. Let someone change visible lines and silver independently without changing the age, the underlying skin color or the haircut.

Compare the same portraits in the same light from 21 through 100. Check a range of complexions and hairstyles, old and new links, saved looks, John’s age buttons, clothing and expression. The effect should reverse cleanly as the slider moves back.

## Portrait shortcuts

2026-12-24 21:45 UTC

Wayne wants the same 26, 42 and 62 shortcuts shown for John under every portrait. Show the selected name in Look, the editor gallery and Face. A custom face can use those ages too. Keep John's original grooming shortcuts. Elsewhere, change only the year, preserving the outfit, hair, skin and personal age settings. When a saved link changes age, keep the portrait's identity for the picker and voice match.

## Local results

2026-12-24 21:50 UTC

All 33 visible portraits have three shortcuts in Look, the editor gallery and Face. A custom sculpt keeps the buttons under Age. Matching a named portrait uses its shape, so switching age or outfit keeps the name. John’s shortcuts keep their original grooming changes. Other portraits keep their styling, including a deliberately selected silver color or highlight.

Ages 21 through 100 follow separate curves for facial shape, fine lines and silver. Age lines and Grey hair default to 50% on old links. Their positions follow the custom shirt bytes in saved looks. Skin tone does not set either curve. These are visual controls and an artistic baseline. They do not predict how a real person will age.

- Run `node scripts/person-age-test.mjs` for the 35 saved portrait definitions, 80 years, 12 skin swatches and independent controls.
- Run `node scripts/people-timeline-test.mjs <port>` on a local build. At 21, 35, 50, 65, 80 and 100, John, Darius, Mei, Imani, Dev and Iris produced different images at each step. With pose and lighting held still, all six returned to 21 with zero pixels over the difference threshold.
- Both portrait pickers passed all 99 age shortcuts. Checked touch targets at 320, 390, 440 and 1280 pixels. All 87 sliders passed five editor sizes. The rendering suite passed 393 comparisons across 123 settings. Voice matching passed 371 checks.
- A local two-browser call with a silent test microphone preserved John’s outfit and age settings. A physical phone call was outside these checks.

## Release

Live on mybot.wtf in static release `25373914` (2026-12-25 UTC) from commit `de62931`. All 99 portrait and age pairs worked on the live site at 390 and 1280 pixels.
