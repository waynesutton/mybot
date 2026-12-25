# Avatar launch film

2026-12-25 08:17 UTC. [First visits now open the cards](homepage-without-autoplay.md). The guide and the explicit replay link still play the film. The first-visit playback notes below describe the original release.

2026-12-21 00:43 UTC

Give someone scrolling past a reason to stop. An avatar notices the camera and talks back. The second voice breaks in from a different face. Let the faces carry the joke through the app's real camera, expressions, actions, Talk, Call and Agent Rooms. Keep the edit under a minute. Short voices, no music. End on mybot.wtf.

Sketch two treatments and cut the stronger one. Use the current WebGL renderer, real controls and scripted conversations. Keep the editable Remotion project and production media separate. Export an MP4 for social and a smaller fast-start version for the site.

Show the film once on a first homepage visit. Keep sound optional, make Skip and Close immediately available, respect reduced motion and return focus to the app. Don't interrupt visitors following links to a call, a specific face, a room or a saved look. Leave the existing interactive demo alone. A visitor can replay the film in Getting started. Keep the docs and credits in sync.

Check the rendered frames and speech timing, file format, duration, direct links, keyboard dismissal, playback failure, storage failure, phone layout and repeat visits. Run the site build and type checks. Wayne approved the homepage and docs release on 2026-12-21 UTC. The site serves both cuts. The social post remains a draft.

## Revision brief

2026-12-21 01:19 UTC

Shorten the face picker by 22 frames. Give the red square Lumi and smiling Gloss the two sides of the “try” joke. Add the orange Feelings face and red Visi trading “I’m mad” and “No, I’m mad” just before the agent exchange. Keep the earlier performances, camera moves, soundtrack and closing message in place. Allow two more seconds in all.

## Cut for review

2026-12-21 01:35 UTC

Only the Cry shot changes in this pass. Use Mei in the red shirt for frames 302 through 363. Keep Sam in the closing wall of faces and preserve the existing audio and timing.

“Too close!” starts with blue Visi saying “Hey!” [Robin](https://mybot.wtf/?style=person#p=AQJgP0AyMjUtMjkyTQQyMjIAAQAyMi0nMjIDAwQAAAAAAAAbMgMAAABAADIyMjI8MgEBMjIyMjI7&l=r) invites the camera closer, then flinches. The app zooms out through the mesh. Red square Lumi says “Give it a try.” Mei asks “Cry?” and tears roll down her cheeks. The edit speeds up the tears to fit the joke. Gloss smiles and replies “I said try!” Sylvie laughs in her black cat-eye glasses. Blue Visi answers in Talk and Call. Orange Feelings and red Visi push the divider back and forth as they argue about who’s mad. Then Mina asks Scout who the bot is. The second storyboard supplied the wall of faces. Visi winks under “Say hi at” with mybot.wtf across the bottom.

The square master runs at 30 fps for 1,020 frames (34 seconds). The captions stay visible without sound. Scripted ElevenLabs clips use the app’s speech timing with different pitches, plus clicks, swishes and a call tone. There’s no music. No live calls or private room data appear.

## Widescreen and first visit

2026-12-21 01:41 UTC

Keep the 34-second square master intact. Use the same cut, voices, captions and camera moves in a native 1920 × 1080 version. Extend the 3D scenes and open up the split screens. Export a smaller widescreen file for playback. Load only one film on the first visit. Use widescreen in a wide window and the original square on portrait phones. Keep the player stable on rotation. Preserve instant dismissal, the reduced motion poster, the replay and direct entry for shared links.

The homepage and Getting started select widescreen when the window is at least 1.2 times as wide as it is tall. They use the square version everywhere else. The choice lasts for that playback. The homepage opens the film once per browser with storage available. It remembers playback or a deliberate skip independently of camera preferences.

## Mobile playback

2026-12-21 05:24 UTC

Wayne reported that the homepage film did not appear on his phone. A camera preference can come from a shared link without a homepage visit. Remember playback or an explicit dismissal independently of camera settings. Keep direct links uninterrupted. Provide a replay link for browsers that already recorded the visit.

The live site returns the entire MP4 for a two-byte request. On iPhone and iPad, load the selected file once for local playback. Keep the poster and controls visible when autoplay or loading fails. Support a retry, stop outstanding downloads on dismissal and release the video when the dialog closes. Test both sizes and check that a repeat visit downloads neither file.

Wayne approved the mobile fix. Static release `5a1a11ba` went live on 2026-12-21 at 05:47 UTC. [Replay the film](https://mybot.wtf/?intro=1) opens the player even when the browser has a previous visit on record. Opening the link removes the replay parameter so refreshing the page returns to the app.

## Rebuilding locally

The app and film have separate dependencies. The film uses Remotion Studio, BrowserBear with the agent profile, FFmpeg and ImageMagick. Existing takes and timing data in `launch/audio/` let the edit run without another voice request.

1. Agent: Run `cd launch && node sound.mjs` from the project root to create the speech cues and soundtrack.
2. Agent: Run `node launch/capture.mjs` from the root. Open `http://127.0.0.1:49262/launch/camera.html` in BrowserBear. Once `window.shoot` is defined, call `window.shoot()` and wait for `window.progress` to report `finished`. Repeat on `http://127.0.0.1:49262/launch/camera.html?wide` to capture the wide shots. Stop the local capture server.
3. Agent: Run `node plates.mjs` in `launch/` to prepare both speakers and the contact sheet stills. Run `npm run studio` there for an editable preview.
4. Agent: Run `npm run check && npm run render` in `launch/` to export `out/mybot.mp4`, the offline review in `out/too-close.html` and the 720-pixel site video and poster in `public/demo/` at the repository root.
5. Agent: Run `npm run render:wide` in `launch/` after the square export. It copies the approved audio into `out/mybot-16x9.mp4` and `public/demo/too-close-wide.mp4` at 1080p and 720p respectively. The site poster sits next to the smaller file. In Studio, select MyBotWide to inspect this version.
6. Agent: Run `npm run build && node scripts/launch-film-test.mjs` from the root. Review the closing frame and check playback with sound before release.

## Draft for X

I told my bot to give it a try. It heard “cry.”

Pick a face. Get a little too close. Call a friend or put two AI agents in a room and ask which one’s the bot.

Say hi at https://mybot.wtf
