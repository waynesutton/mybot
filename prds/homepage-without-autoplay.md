# Open the homepage on the bot cards

2026-12-25 08:11 UTC

Wayne wants the launch video off the startup path. On a first visit, open the cards on Iris without requesting a video or poster. Keep the existing visit flag so returning visitors go straight to their avatar. Shared looks, calls and embeds still open directly.

Keep the 34-second film in Getting started. Only the explicit `/?intro=1` link opens the homepage player. Consume the replay parameter so refreshing does not play it again. Keep Skip, reduced motion and mobile playback.

## Release checks

1. Agent: Check first visits, return visits, campaign links, direct links and replay with BrowserBear. Check the picker on phones and desktop.
2. Agent: Build the site, check the API guides and compare the release with the live site before uploading. Keep other threads’ work intact.
3. Agent: Verify the homepage and the optional replay on mybot.wtf.

## Live on mybot.wtf

2026-12-25 08:17 UTC. Static release `5b8a5165-f714-4d2b-9198-d4406a869a6e` replaced `db4d61d9`. It kept all 35 moods, the People speech fixes and both tour formats. The homepage script, its reference and the guide text changed. The backend stayed the same.

The production build, type check, API guide and eight social cards passed. BrowserBear passed 390 card checks across five viewport sizes, 130 playback and startup checks, and 11 checks without the local video files.

All nine live browser checks passed. A fresh visit showed Iris and requested neither the film nor a poster. Closing the cards returned focus to Pick. The guide replay played once and Skip stopped it. A refresh reopened the editor.

All 91 files and four entry URLs matched at the origin. The public site served the correct linked Apple icon. The bare icon URL still had an older cached image.
