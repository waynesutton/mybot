# files.md
- [Orrivu mood colors](prds/orrivu-mood-line.md) maps moods in `src/engine.ts`, keeps the base color in `src/share-look.ts` and checks display and privacy in `scripts/ring-test.mjs` and `scripts/avatar-context-test.mjs`.
- [Orrivu and Clay](prds/orrivu-robot.md) covers the robot mesh in `src/orrivu.ts`, visor and shell in `src/orrivu.frag.glsl`, shared drawing in `src/aumi.ts` and the homepage and finish checks in `scripts/ring-test.mjs`.
- [Copy face tracking](prds/copy-face-tracking.md) covers camera controls in `src/live.ts`, mouth sampling in `src/tongue-cue.ts`, movement in `src/mimic.ts` and offline checks in `scripts/copy-details-test.mjs` and `scripts/lip-motion-test.mjs`.
- [Avatar performance](prds/avatar-performance.md) covers slider release in `src/engine.ts`, portrait loading and rebuilds in `src/person-real.ts`, browser measurements in `scripts/avatar-perf.mjs`, offline test selection in `scripts/test-changed.mjs` and playback interruption in `scripts/voice-order-test.mjs`.
- [Selected avatar in chat](prds/selected-avatar-awareness.md) uses `src/talk-look.ts` and `src/live.ts` to read the current selection. `src/main.ts` requests the active Visi colors from `src/visi-ui.ts`. `shared/avatar-context.ts` limits the fields `convex/http.ts` passes to the model and supplies missing character names on request. `scripts/avatar-context-test.mjs` checks this offline.
- [Typing in Talk](prds/mobile-talk-typing.md) uses `src/live.ts` for keyboard detection and `src/studio.ts` and `src/studio.css` for the visible face and controls. `scripts/mobile-talk-typing-test.mjs` checks keyboard pans and local shirt answers in BrowserBear.
- [WebView chat](prds/native-conversation.md) uses the Talk controller in `src/live.ts` and mode conflicts in `src/modes.ts`. `scripts/api-docs-changes.mjs` detects source changes when daily reviews are enabled.
- [Real happy and Happy +](prds/real-happy.md) use `shared/moves.ts` for names and IDs. `scripts/mood-poses.mjs` checks selection, speech and Copy face.
- [Film face study](prds/face-and-talk-study.md) compares talking faces in three film clips with Talk, Copy face and the client API, and ranks the proposed changes.
- `src/talk-face.ts` plans brows, blinks, glances and held pauses for each People reply in Talk and Record. `src/speech-shapes.ts` adds the lip lift. `scripts/talk-face-test.mjs` checks both. See [the build notes](prds/face-and-talk-study.md#first-batch-is-live).
- `src/listen-face.ts` gives People a faint smile, slow blinks and brow shifts while you talk in voice Talk. `scripts/listen-face-test.mjs` checks it.
- `src/render-scale.ts` picks how sharp to draw a resting avatar on a slow device. `scripts/render-scale-test.mjs` checks it. See [Sharpness at rest](prds/avatar-performance.md#sharpness-at-rest).
- [Performance guide](research/performance-direction.md) covers beats, review and lip sync checks for scripted clips. [Outside ideas](prds/outside-ideas.md) lists what we took from other projects and what we left.
- `src/mood-order.ts` sets when the eyes, mouth, brows and head take up a new mood on People. `scripts/mood-order-test.mjs` checks the order, and all 35 moods when given a port.
- `src/talk-motion.ts` moves the head while an avatar talks. `src/talk-face.ts` picks the turn and tilt for each phrase in a People reply.
- `src/reaction.ts` times glances, nods and smiles in Talk, Type and Call. `scripts/reaction-test.mjs` checks phrase matching, voice activity and manual control.
- [Talk appearance](prds/talk-appearance.md) uses `src/talk-look.ts` to read and edit the current look and view. `scripts/talk-look-test.mjs` checks answers, edits, framing and undo.
- `src/adminStats.ts` formats search reservations in dollars for `src/adminDashboard.ts` and `src/adminView.ts`. `shared/limits.ts` stores the budget in cents.
- [Conversational search](prds/conversational-search.md) shares request matching in `shared/search-route.ts` between `src/live.ts` and `convex/http.ts`. `scripts/search-test.mjs` checks routing, limits and sources.
- `index.html` and `src/studio.css` define the Pick row in Look. `src/studio.ts` shares the picker with the dock.
- [Client API guide](prds/client-api-docs.md) covers the web, GPUI and mobile clients. `scripts/api-docs.ts` renders moods and acts from `shared/moves.ts`. `scripts/about-docs.ts` builds the HTML and Markdown from `src/about.html`. `scripts/api-docs-test.mjs` checks IDs and links.
- [Puff cheeks](prds/puff-cheeks.md) shares one push between skin and hair in `src/person-cheek-shader.ts`. `scripts/people-cheeks-test.mjs` checks cuts and action changes.
- [Copy face and ten moods](prds/copy-face-and-moods.md) covers camera calibration in `src/mimic.ts`, local tongue and front teeth checks in `src/tongue-cue.ts` and the camera stream in `src/live.ts`. `src/engine.ts` blends the poses from `shared/moves.ts` and sorts the mood labels for `src/main.ts` and `src/duo.ts`. `src/studio.css` sizes the mood buttons. `src/person-real.ts` and `src/person-real-shaders.ts` move the nose. `src/person-mouth-shader.ts` shades the teeth while `src/person-real-shaders.ts` shapes the bite and pout. `scripts/lip-motion-test.mjs` checks lower lip movement against a resting face. `scripts/copy-details-test.mjs`, `scripts/mimic-mouth-test.mjs`, `scripts/people-faces-test.mjs` and `scripts/mood-poses.mjs` check the camera signals, actions and rendered expressions.
- [Interview Scope removal](prds/park-scope.md) links to the archived feature and records which controls and tests were retired.
- [Age in People](prds/people-age.md) covers the 21–100 range. `src/person-age.ts` controls shape, lines and silver. `src/person-groom.ts`, `src/person-real.ts`, `src/person-real-shaders.ts` and `src/person-gl.ts` render the changes. `src/person-ui.ts` shows the age buttons and `src/voice-match.ts` keeps portrait identity across ages. `scripts/person-age-test.mjs` checks age curves and older links. `scripts/people-timeline-test.mjs` compares six faces across six ages. `scripts/people-portrait-test.mjs` and `scripts/people-john-test.mjs` check the shortcuts and saved settings.
- [Aumi](prds/aumi.md) covers the robot mesh in `src/aumi.ts`, the joint movement and lights in `src/aumi.*.glsl`, and the Pick and homepage pictures in `public/styles` and `public/ring`. `scripts/aumi-test.mjs` checks the controls and rendered expressions.
- [John and shirt styles](prds/people-john.md) covers John's ages in `src/person-params.ts`, the Curtains cut in `src/person-hair.ts` and the shared collar and zipper shaders in `src/person-shirt.ts`. `src/person-ui.ts` handles the age and Body controls. `scripts/people-john-test.mjs` checks them at phone and desktop widths, including saved looks and older links.
- [Homepage portraits](prds/homepage-portraits.md) covers the starting look in `src/person-params.ts`, the People tile in `public/styles/person.webp` and the Iris and Imani cards in `public/ring/`.
- [2x](prds/2x.md) covers the knit robot. `src/twox.ts` holds its options, colors, motion and meshes, and the `src/twox-*.glsl` shaders draw the knit, glass, lenses and ear rings. `scripts/twox-test.mjs` checks it on desktop and phone sizes.
- [Sienna](prds/people-sienna.md) covers the portrait in `src/person-params.ts`, layered curls in `src/person-coils.ts` and oval frames and reflections in `src/person-geo.ts` and `src/person-gl.ts`. `scripts/people-portrait-test.mjs` checks her resting mouth before and after speech.
- [Homepage ring](prds/homepage-ring.md) covers the bot cards on first visit and in Pick → Cards, in `src/ring.ts`. `scripts/ring-cards.mjs` renders the pictures in `public/ring` and `scripts/ring-test.mjs` checks the ring at five screen sizes.
- [Homepage without autoplay](prds/homepage-without-autoplay.md) covers the replay check in `src/intro.ts`. `scripts/launch-film-test.mjs` verifies that ordinary visits skip both the film and its poster.
- [Breathing in Act](prds/breathing.md) covers the Light, Mid and Heavy breathing model in `src/breath.ts`, engine layering in `src/engine.ts`, chest/shoulder/nostril deformation in `src/person-real-shaders.ts` and `src/person-real.ts`, and the Act controls in `src/main.ts` and `src/studio.css`. Checks live in `scripts/breath-test.mjs`.
- [Quiff, earrings and Romy](prds/people-quiff-and-earrings.md) covers the swept-up cut in `src/person-hair.ts` and `src/person-real.ts`, and the earrings in `src/person-earrings.ts`. `scripts/people-quiff-test.mjs` checks both.
- [Voices](prds/voices.md) covers the list in `shared/voices.ts`, portrait matching in `src/voice-match.ts` and the picker in `src/voice-picker.ts`. `convex/http.ts` accepts only listed voices. Checks live in `scripts/voice-match-test.mjs` and `scripts/voice-picker-test.mjs`.
- [Textured hair](prds/people-textured-hair.md) covers afros, curls, braids, locs and close cuts. `src/person-coils.ts` grows the hair, `src/person-curl-paint.ts` draws the curls once and `src/person-coil-shader.ts` lights them. Styles, groups and colors live in `src/person-params.ts`. `scripts/people-textured-hair-test.mjs` checks every style. The hairline in `src/person-groom.ts` and `src/person-real-shaders.ts` controls where hair meets skin. `scripts/people-hair-closeup.mjs` reproduces the ear, forehead, temple and nape views.
- [Natural shades and beards](prds/people-natural-shades-and-beards.md) covers the bare lip colors in `src/person-params.ts` and `src/person-lip-shader.ts`, where facial hair grows in `src/person-groom.ts`, and how each strand curls in `src/person-real-shaders.ts`.
- [People lip detail and lipstick](prds/people-lips-detail.md) covers `src/person-lip-shader.ts`, which draws creases, color, liner and finishes. Lip styles and shades live in `src/person-params.ts`. `scripts/people-lips-test.mjs` checks the controls and `scripts/people-lips-closeup.mjs` saves close-ups.
- [Gloss Ember](prds/gloss-ember.md) covers the dot mesh in `src/engine.ts`, its swatch in `src/main.ts` and `src/studio.css`, and the `dots` link setting in `src/share-look.ts`.
- [You up?](prds/you-up.md) covers the private short. In `launch/night/`, `score.mjs` times the dialogue, `mix.mjs` mixes the call, `camera.js` directs People, `capture.mjs` saves frames, `plates.mjs` assembles the four-way shot and `index.tsx` renders the captioned edit.
- [Mobile editor labels](prds/mobile-editor-labels.md) covers the People and Visi styles in `src/studio.css`. `scripts/mobile-editor-test.mjs` checks label visibility, slider spacing and access above the dock.
- [Auto and the list of moves](prds/auto-moves.md) covers `shared/moves.ts`, the one list of moods and moves that Act, spoken commands, chat and calls read. `src/moves.ts` plays them and holds the Auto setting. `src/call-auto.ts` reacts on calls. Checks live in `scripts/auto-test.mjs`.
- [Shared movement](prds/shared-movement.md) covers Still, heads that follow the voice in `src/talk-motion.ts` and Lean in, with `src/engine.ts` applying them to every bot. Checks live in `scripts/still-talk-test.mjs` and `scripts/lean-reply-test.mjs`.
- [Visi controls](prds/visi-controls.md) explains how `src/visi-ui.ts` splits Visi's settings across Look, Mood and Act and follows the shared mood. Browser checks live in `scripts/visi-controls-test.mjs`.
- [Pick builds](prds/pick-and-film.md) use `scripts/about-docs.ts` and `vite.config.ts` to detect local film assets. `scripts/social-card.ts` and `scripts/social-card-test.mjs` generate and check Open Graph and X previews from `public/og.png`.
- `index.html` places Copy look link below the style picker. Visi options come first when Visi is selected.
- [Visi controls](prds/visi-controls.md) covers activity and gesture handling in `src/visi-ui.ts`, panel styles in `src/studio.css`, and browser checks in `scripts/visi-controls-test.mjs`. [Material breakdown restoration patch](prds/material-breakdown.restore.patch) keeps the retired editor and guide outside the app.
- The Look and Settings tabs in `index.html` use `src/share-look.ts` for [Copy look link confirmation](prds/copy-look-confirmation.md), embed messages and manual selection.
- [First picks](prds/pick-first-visit.md) covers the people icon and per-style editor history in `src/studio.ts`.
- [Move and desktop trays](prds/move-and-trays.md) covers the Settings button in `index.html`, joystick focus in `src/studio.ts` and tray placement in `src/studio.css`.
- [Pick and homepage sound](prds/pick-and-film.md) covers portrait selection in `src/studio.css` and the audio fallback in `src/intro.ts`. The playback checks live in `scripts/launch-film-test.mjs`.

- [Moods and Act](prds/moods-and-act.md) covers the two dock trays in `index.html`, shared expression controls in `src/main.ts`, responsive framing in `src/studio.ts` and `src/studio.css`, and the BrowserBear checks in `scripts/emote-release-test.mjs`.

- [Admin design patterns](.interface-design/system.md) records the shared layout, chart selection, limit states and mobile checks for future admin screens.

- [Admin dashboard](prds/admin-dashboard.md) uses `src/adminDashboard.ts` for eight synchronized charts and five daily limits. `admin.html` links to Home and both admin views. `src/adminView.ts` switches views. Both use `src/adminStats.ts` and `src/admin.css`.


- [Site usage and notices](prds/admin-usage.md) covers the charts in `src/adminStats.ts`, anonymous load counts in `src/pageView.ts`, and service notices in `convex/limits.ts` and `src/serviceStatus.ts`. `scripts/service-limits-test.mjs` checks provider failures and fallback behavior.


- [mybot.wtf link previews](prds/avatar-share-preview.md) use `scripts/og.mjs` to draw `public/og.png` from five launch takes. `scripts/social-card.ts` generates the page metadata and versions the image for the homepage and the guide. `scripts/social-card-test.mjs` checks built pages and public crawler responses.

- [Too close!](prds/launch-film.md) lives in `launch/`. Its Remotion timeline combines Avatar performances, the editor, captions and dialogue. `launch/ui/p318.jpg` keeps Sam in the closing montage independently of the Cry shot. `src/intro.ts` selects one video from `public/demo/`, handles mobile playback and opens the homepage replay at `/?intro=1`. `scripts/launch-film-test.mjs` checks both cuts, audio, playback, retry, dismissal and repeat visits.

- `public/favicon.svg` supplies the face for `public/favicon.ico` and `public/apple-touch-icon.png`.

- `prds/avatar-search.md` describes weather follow-ups, Firecrawl, Gemini and the shared search budget.

- [Admin](prds/avatar-admin.md) covers the private settings page. `admin.html` and `src/admin*` render it. `shared/limits.ts` defines the units. `convex/admin.ts`, `convex/adminAccess.ts` and `convex/limits.ts` protect, save and apply limits. `scripts/admin-test.mjs` checks boundaries. `convex/auth.config.ts`, `convex/auth.ts` and `convex/users.ts` handle sign-in and private setup codes.

## How Avatar works

- [Developer guide](docs/how-avatar-works.md) traces a gesture, voice playback and data flow.
- [Double blink](docs/blink.html) runs offline. [The still](docs/blink.svg) captures the figure at 40 ms for the README.
- [Documentation plan](prds/avatar-docs.md) records scope and checks.

## Call invites

- [Call relay and reconnecting](prds/call-relay.md) covers Cloudflare TURN in `convex/http.ts`, attempt numbers in `convex/calls.ts` and recovery in `src/call.ts`. `scripts/call-relay-test.mjs` forces the relay. `scripts/call-reconnect-test.mjs` breaks calls on purpose. Daily totals live in `callDaily`, checked by `scripts/call-stats-test.mjs`.
- [Your avatar in a call](prds/call-relay.md#your-avatar-in-a-call-2026-12-24) covers the look each side sends in `src/share-look.ts` and a friend's Visi in `src/call-visi.ts`. `scripts/call-look-test.mjs` runs four real calls and checks both sides.
- [Mobile call controls](prds/mobile-call-controls.md) use `src/call.ts` for Call and Duo links, copy feedback and manual selection. `index.html` and `src/studio.css` keep End call visible. `scripts/mobile-call-test.mjs` checks tap targets and hangup with two local peers.

## Editor placement and Interact

- [Editor PRD](prds/editor-interact.md) covers docking and resizing in `src/studio.ts`, layout in `src/studio.css` and framing in `src/engine.ts` and `src/duo-math.ts`.

## Private memory

- [Private memory](prds/avatar-memory.md) covers guest sessions and saved facts.
- [Agent Rooms removal](prds/park-agent-rooms.md) links to the archived code. [Room notes](prds/agent-rooms.md) explain how pairing and host controls worked.
- `convex/guest.ts`, `memory.ts` and `memoryHttp.ts` issue sessions and check private ownership. `semantic.ts` syncs opt-in facts. `extensions.ts` defines the integration types.
- `convex/crons.ts` schedules guest expiry. `convex/memory.ts` also clears expired legacy rooms and replays.
- `src/memory.ts` and `src/memory.css` handle the Memory dialog in Settings. Embeds hide it.
- `scripts/memory-test.mjs` checks private memory for two guests on loopback Convex.

## Sila

- [Sila](prds/sila.md) uses [src/sila.ts](src/sila.ts) for motion and settings. [Backgrounds](src/backgrounds.ts) turns off the backdrop when you switch to Sila. The Sila shaders draw the room, beams and rings. [The browser tests](scripts/v64-test.mjs) cover voice, sharing, motion and Duo.

## People smiles

- [Smile reference](prds/people-smile-reference.md) covers the expression in [engine.ts](src/engine.ts), tooth sizing in [person-real.ts](src/person-real.ts) and lip and tooth shading in [person-real-shaders.ts](src/person-real-shaders.ts).
- The [mouth test](scripts/people-mouth-test.mjs) checks the tooth curve, shadows and eyelid movement. The [portrait test](scripts/people-portrait-test.mjs) checks smile settings and links.

## Mei

- [Mei](prds/people-mei.md) covers the first starting look, now Robin, in `src/person-params.ts` and the Blunt fringe and Sleek fringe guides in `src/person-hair.ts`.

## Voice interruptions

- [Voice tests](scripts/voice-interruptions.mjs) cover cancellation in src/live.ts and src/voice.ts. See [measurements](prds/voice-interruptions.md).

## Call preview

- [Call expressions](prds/call-expression-default.md) describes automatic tracking in src/call.ts. scripts/call-expressions-test.mjs checks host and guest defaults, camera denial and cleanup.
- [Call avatar preview](prds/call-avatar-preview.md) covers invite links and room codes. The card in index.html and src/studio.css uses src/call.ts to copy live frames from src/engine.ts. Run scripts/call-preview-test.mjs against a local preview to check the picker and join request.

## Docs pages and credits

- [Avatar research](research/person-avatar.md#resources-added-later) records which techniques to try.
- [README.md](README.md) introduces the mybot.wtf demo, lists the stack and credits, and links to the guide and launch film.
- [Docs pages](prds/docs-pages.md) covers the move from the About modal. [The guide](src/about.html) is the one source. Each top-level section is a page. Getting started links to the private GitHub repository. Keep it current when controls change and [credits and sources](src/sources.html) current when references, assets or licenses change.
- [The Vite plugin](scripts/about-docs.ts) builds `docs.html`, six pages under `docs/`, `about.md`, `llms.txt` and `llmst.txt` from that source. Add a page by adding a section and a row in `PAGES`. `src/docs.css` is inlined into every page.
- `src/about.ts` opens the docs from the three info buttons and forwards old section links.
- `public/docs/img/` holds the Layers screenshots. [The capture script](scripts/docs-shots.mjs) retakes them with BrowserBear.

## Design

- [DESIGN.md](DESIGN.md) defines the Portrait inspector colors, Figtree styles and control states. [Portrait inspector](prds/portrait-inspector.md) records responsive sizing, app integration and acceptance checks.

## src/

- [Pick on the first visit](prds/pick-first-visit.md) uses the arrow in `index.html`, layout in `src/studio.css` and the intro check in `src/intro.ts`. `scripts/launch-film-test.mjs` checks the picker, dismissal and return visits.

- [Cry](prds/cry.md) covers the shared mood in `src/engine.ts` and People eye and cheek reflections in `src/person-real-shaders.ts`.

- `index.html` defines the Edit controls and dock. `studio.ts` manages the phone sheet, dock and stage framing. `studio.css` and `portrait-light.css` style the inspector and lighting controls.
- `src/person-ui.ts` places Expression lines under Skin, builds both Portraits lists using the original thumbnail positions and copies portrait links from saved slots.
- `inspector.ts` keeps the selected item visible in the compact mood and portrait lists in `main.ts` and `person-ui.ts`.
- `about.html` holds the guide, including [Visi movement](prds/visi-drag.md) and zoom controls. `public/styles/` holds the style previews shown in Edit and the docs.
- [Edit rename](prds/edit-rename.md) covers the label, accessibility and release checks.

- `src/engine.ts` handles taps for every avatar: one tap smiles, two nod and reset the view. `scripts/double-tap-test.mjs` checks them on 12 styles.

- [People smiles](prds/people-smiles.md) covers the improved smile, Soft smile and Smirk. The poses are in `src/engine.ts`. The lips, teeth and cheek fold are in `src/person-real-shaders.ts`. `scripts/people-smile-test.mjs` checks the poses and `scripts/people-smile-closeup.mjs` saves matched close-ups.

- [People tongue and mouth](prds/people-tongue.md) covers the tongue, its two actions and the inside of the mouth. `src/person-tongue.ts` poses the mesh and `src/person-mouth-shader.ts` draws it. `scripts/people-tongue-test.mjs` checks both and `scripts/people-tongue-closeup.mjs` saves matched close-ups.
- [New expressions](prds/people-expressions.md) covers Amazed, Indignant, Puff cheeks and the People wink. The poses are in `src/engine.ts` and the cheeks are in `src/person-real-shaders.ts`. `scripts/people-faces-test.mjs` checks them and `scripts/people-faces-closeup.mjs` saves matched pictures.
- [Pucker](prds/people-pucker.md) covers the duck face in Act. `src/engine.ts` times it, `src/person-real-shaders.ts` shapes the lips and `scripts/people-pucker-test.mjs` checks it.
- [People lips, teeth and smiles](prds/people-lips-and-teeth.md) covers the shape of a smile, the teeth and the lip sliders. `src/person-teeth-shader.ts` draws the teeth and `scripts/people-smile-shape-test.mjs` measures the lips on every portrait.
- [People noses](prds/people-noses.md) covers the Nose tab. `src/person-nose.ts` shapes the nose and nostrils. `scripts/people-nose-test.mjs` checks the sliders and `scripts/people-nose-closeup.mjs` saves matched close-ups.
- [People eyes and lashes](prds/people-eyes.md) covers the eye work. `src/person-lashes.ts` fits the blink to each face, traces the lid edges and grows the lashes. `src/person-eye-shader.ts` draws the eyeball and lashes. `src/person-rim.ts` shares the lid edges with the skin shader. `scripts/people-eyes-test.mjs` checks lid contact and the sliders. `scripts/people-eye-closeup.mjs` saves matched close-ups.

- `person-hair.ts` fits curves beside the face, ears and shoulders. `person-hair-motion.ts` computes turn and dance motion for `person-real.ts` and the `person-gl.ts` fallback.
- `person-real-shaders.ts` separates fibres based on their visible width and length and bends free sections around the collar. `sources.html` lists hair references in the credits.
- [Party actions](prds/party-actions.md) describes the loops in `src/engine.ts` and the shared Act and Actions buttons in `src/main.ts`.

- [Portrait release](prds/people-portrait-release.md) covers the 22 starting looks, the refreshed picker and long hair movement. `scripts/people-hair-test.mjs` checks fit, fringe clearance and the motion of short and long sections.

- [People lipstick](prds/people-lipstick.md) covers the shade and finish controls in `person-ui.ts` and `studio.css`, pigment and gloss in `person-real-shaders.ts` and the fallback in `person-gl.ts`. `scripts/people-speech-test.mjs` checks lip contact and compression.

- [Long hair and close portraits](prds/people-fringe.md) describes Hana, the Long fringe cut and how to review the shared rendering changes.

- `person-params.ts` stores lip settings and supplies neutral values for earlier portrait links.
- `person-groom.ts` shapes the lips around the closed seam.
- `person-real.ts` applies the shape before smoothing the mesh and animating speech.

- `person-hair.ts` shapes the Bob fringe and jawline before fitting the strands to each head. The portrait picker uses the refreshed `public/person-real/portraits.webp` sheet.
- [Playful Emote moods](prds/playful-emotes.md) covers poses in `engine.ts`, controls in `main.ts` and `studio.css`, and checks in `scripts/mood-poses.mjs` and `scripts/emote-release-test.mjs`.

- `speech-shapes.ts` blends timed sounds with measured audio for [People lip sync](prds/people-talk-sync.md). `voice.ts` and `clips.ts` use that motion in Talk and Record. The silent preview uses estimated timing. `scripts/people-motion-test.mjs` checks [silent letters](prds/silent-letters.md) with both timing sources.
- `engine.ts` handles manual zoom, camera framing, gestures and automatic motion.
- `main.ts` shares mood, gesture and assistant state selections across controls.
- `studio.ts` manages the dock, panel, mobile sheet and transitions between tools.
- `modes.ts` turns off incompatible tools when another activity takes over.
- `studio.css` gives an open control tray room above the dock.
- `style.css` keeps Edit People in the main panel scroller and mobile controls accessible on phones.
- `panel.ts` handles manual control availability and material inspection.
- `portrait-light.ts` stops a moving studio light when the user leaves Look or inspects materials.
- `person-ui.ts` offers four mouth views, lip editing and silent speech playback.
- `visi-ui.ts` applies shared zoom once and manages speech accent previews and activity recovery.
- `visi/render.ts` reports and cancels queued and active speech accents.
- `emote.ts` restores the mood saved when Type opened.
- `live.ts` manages Copy face sessions, mood restoration, chat captions, the optional Space shortcut and microphone cancellation.
- `tilt.ts` cancels pending motion permission requests.
- `demo.ts` releases demo gestures before restoring the previous look.

## scripts/

- `party-release-test.mjs` uses BrowserBear to check all nine styles, both Party controls, Lumi Spin, and Gloss finishes at two viewport sizes.
- `people-hair-motion-test.mjs` compares moving and reduced-motion frames at matching poses for every People cut and the eight fallback shapes.

- `lip-views-test.mjs` checks mouth angles, speech, saved slots and share links on two screen sizes.

- `mina-replay.mjs` compares two local builds using matching camera and speech inputs, paired frames and a video.
- `people-hair-test.mjs` checks Bob coverage beside both cheeks, geometry limits, motion and settling.
- `zoom-test.mjs` checks pinch, wheel focus, 16× zoom and reset across nine styles and the Flat finish.
- `emote-release-test.mjs` checks panel scrolling, manual moods, People crops and camera recovery.

- `people-motion-test.mjs` checks speech shapes, voiced word breaks, silence and lip closure along with jaw, eye, neck and shoulder movement.
- `people-speech-test.mjs` checks a stalled playback clock, interruption and rendered mouth movements across three speaking styles.
- `controls-regression.mjs` checks voice turns, lost focus and overlapping inputs with simulated speech.
- `v61-test.mjs` checks the responsive inspector, compact pickers, Docs links, dock, camera handoffs, Type, Visi, rendering and the fallback mic shortcut.
- `v62-test.mjs` checks the listening nod, live conversation, the saved Space shortcut, repeated selections, all nine styles and interruptible previews.
- `v63-test.mjs` checks Lumi, the Gloss finishes and style order on desktop and an emulated iPhone 13. Set `OLD` to an earlier build to compare the other styles.
- `parts-test.mjs` checks Parts, blending and returning to Final on each style.
- `baymax-test.mjs` checks automatic waves, manual arm gestures and full-body controls.
- `tilt-test.mjs` simulates motion, permission changes, recentering and cancellation.

## prds/

- [Avatar SDK](prds/avatar-sdk.md) describes the proposed browser API, agent integration and pilot criteria.

- [People hair at full zoom](prds/people-hair-closeup.md) covers close-range strand shading in `src/person-real-shaders.ts`, the joint attribute in `src/person-real.ts` and the matched captures from `scripts/people-hair-closeup.mjs`.
- [Hair detail and motion](prds/people-hair-detail.md) records the phone close-ups, reference links, fitting changes and playback checks.
- [People, Party and Lumi release](prds/people-party-lumi-release.md) explains how the combined build was checked and published.

- `talk-shortcut.md` covers opting in to Space for Talk and keeping normal keyboard behavior.
- `lip-shape.md` covers the reference images, saved lip shapes and temporary mouth views.

- `panel-scroll.md` describes how to check scrolling in Edit People.

- `mina-replay.md` describes the repeatable comparison and its first results.
- `mina-bob.md` records the local haircut, sustained turn, Copy face and recording checks.
- `close-zoom.md` defines close-up framing and recovery checks.

- `speech-articulation.md` covers speech cues, pose comparisons and camera regression checks.
- `one-tap-controls.md` defines repeat taps, switching tools and facial movement checks.
- `lessons.md` records regressions and how to prevent them.

- 2026-12-19. src/about.html holds the About modal and src/sources.html its single credits list. vite.config.ts injects both into index.html. src/about.ts opens the modal and tracks sections. src/studio.ts wires the desktop info button, src/share-look.ts opens #share and #costs inside it, and src/studio.css styles it. Add new features and links to src/about.html or src/sources.html.

- 2026-12-19. public/fonts/figtree.woff2 and figtree-OFL.txt replace the Bricolage files. src/studio.css declares the font. scripts/og.mjs uses it for the next preview image.
- 2026-12-19. [prds/lumi.md](prds/lumi.md) covers Lumi. src/lumi.ts holds its options, motion and renderer. src/lumi-head.vert.glsl and src/lumi-head.frag.glsl draw the head and face, and src/lumi-glow.vert.glsl and src/lumi-glow.frag.glsl draw the glow. src/spring.ts holds the spring shared with src/engine.ts. src/main.ts and src/share-look.ts save and share the Lumi options and the Gloss finish.

## Release history

- 2026-12-19. Static release 3b8840f1 ships [People, Party and Lumi](prds/people-party-lumi-release.md) from 4abf350. The live replay matched all 344 frames.

- 2026-12-18. Static release 4c313ca8 includes the [one-tap controls](prds/one-tap-controls.md) and [speech changes](prds/speech-articulation.md) from commit 15da093. Live checks covered the dock, panel, speech and material views.

- prds/fix-1251-progress.md through prds/fix-1265-progress.md and prds/person-progress.md record earlier fixes and People development.
- 2026-12-18. README.md maps Avatar features to source files, package versions and developer resources.
- 2026-12-18. prds/avatar-chat-search.md covers search, cost estimates, sharing and portrait comparisons. convex/search.ts finds web sources. convex/http.ts handles the request and convex/chat.ts reserves the budget in convex/schema.ts. convex/convex.config.ts declares the optional cap and convex/_generated/ contains its types. src/live.ts shows links. scripts/search-test.mjs and scripts/stt-test.mjs test the provider boundary.
- 2026-12-18. index.html and src/studio.css contain sharing, costs and material controls. src/main.ts, src/share-look.ts, src/share-visi.ts, src/visi-ui.ts and src/backgrounds.ts share appearance settings. src/emote.ts shares clips on the current origin. vite.config.ts builds the editor and embed.html with src/embed.ts. scripts/embed-test.mjs checks both paths. README.md and src/sources.html cover setup and references.
- 2026-12-18. src/parts.ts provides colours for the component view across src/engine.ts, Alloy, Visor, Baymax, Visi and People shaders. src/panel.ts controls Parts and the adjustable wireframe. src/portrait-light.ts limits lighting controls to supported styles. scripts/parts-test.mjs, scripts/alloy-test.mjs, scripts/visor-test.mjs and scripts/v62-test.mjs verify style controls and chat.
- 2026-12-18. src/person-params.ts defines Zuri. src/person-real.ts, src/person-real-shaders.ts, src/person-groom.ts and src/person-gl.ts handle the nape bun, hair lighting, complexion, eyes, cheek motion and mesh. src/bg.frag.glsl adds the Umber studio backdrop. scripts/people-thumbnails.mjs renders public/person-real/portraits.webp for the gallery in src/person-ui.ts.
- 2026-12-18. src/engine.ts blends the People lip aperture and brow poses. scripts/people-portrait-test.mjs checks the jaw, gallery and handoff to speech and camera tracking.
- 2026-12-18. prds/baymax.md covers the ninth style. src/baymax.ts builds the figure, src/baymax.vert.glsl moves the head, arms and fingers, and src/baymax.frag.glsl draws the eyes, vinyl and chest light. src/engine.ts handles gestures and framing.
- 2026-12-18. src/main.ts, src/studio.ts and src/studio.css add Baymax to Look and Act. src/voicecmd.ts and src/live.ts handle spoken requests. src/demo.ts restores the view. index.html, src/sources.html and README.md cover controls and credits.
- 2026-12-18. scripts/baymax-test.mjs checks rendered poses, lighting, screen sizes and saved choices on a local port or the live site with `prod`. scripts/alloy-test.mjs, scripts/mood-poses.mjs, scripts/v42-phrases.mjs, scripts/v61-test.mjs and scripts/v62-test.mjs cover shared controls, links and voice commands.
- 2026-12-18. src/studio.css sets the local font for chat messages and typing. src/pip.ts mirrors it in picture-in-picture captions. scripts/controls-regression.mjs checks chat typography on desktop and phone layouts.
- 2026-12-18. prds/alloy-portrait.md covers the narrow faceplate and smooth shoulders. src/alloy-head.ts and src/person-real-shaders.ts shape the plate, mouth and optics. src/alloy-shaders.ts shades the silver shell and confines the supports to the sides of the jaw. src/alloy-body.ts draws the neck and shoulders. scripts/alloy-test.mjs checks all 15 moods and six viewing angles.
- 2026-12-18. prds/avatar-share-preview.md describes the share card. index.html sets the page, Open Graph and X copy. README.md links public/og.png and all eight styles to the live site. src/main.ts accepts public style names. scripts/v61-test.mjs and scripts/alloy-test.mjs check metadata and links.
- 2026-12-18. prds/alloy-and-moods.md covers Alloy, the shared moods and Orb. src/alloy-head.ts shapes the faceplate, src/alloy-shaders.ts shades the shell and src/alloy-body.ts builds the receivers, neck and torso.
- 2026-12-18. src/engine.ts selects the portrait rig and Feelings palette. src/main.ts presents the looks and mood buttons. src/mood.ts and src/voicecmd.ts handle typed and spoken expressions. src/visi/feelings.ts defines Visi's matching poses.
- 2026-12-18. scripts/alloy-test.mjs checks rendered poses, style switching, People recovery and Orb links. scripts/mood-poses.mjs checks the shared expressions and speech and tracking priority.
- 2026-12-18. prds/copy-face-lip-motion.md describes the Avatar release. src/mimic.ts tracks the lips. src/portrait-fit.ts matches 106 camera points to the People rig. src/live.ts and src/trackhud.ts manage calibration, comparison and fit diagnostics. scripts/lip-motion-test.mjs, scripts/portrait-fit-test.mjs and scripts/mimic-mouth-test.mjs test these paths.
- 2026-12-18. src/portrait-light.ts and src/portrait-light.css control studio lighting and wrinkles. src/person-real.ts and src/person-real-shaders.ts apply expression movements and skin detail. src/engine.ts and src/person-gl.ts share light direction with accessories.
- 2026-12-18. README.md, index.html, src/sources.html and convex/http.ts use Avatar for the product and chat. scripts/og.mjs captures all eight styles for public/og.png.
- 2026-12-18. prds/people-smile-and-closeups.md documents the lip correction and zoom. src/person-real-shaders.ts moves the inner lip and shades the teeth. src/person-params.ts, src/person-ui.ts and src/studio.css add smile presets. src/engine.ts handles previews and close-ups. src/live.ts and src/mimic.ts measure and apply lip movement.
- 2026-12-19. prds/duo-view.md covers Duo view. src/duo-math.ts holds the off-axis projection, src/duo-stage.ts positions and scales the avatar across both halves of the fold and src/duo.ts handles the controls, eye input and preview. index.html, src/studio.css, src/studio.ts, src/main.ts and src/engine.ts connect them. src/share-look.ts includes Duo in copied look links. scripts/duo-math-test.mjs and scripts/duo-test.mjs check geometry, controls and sharing.
- 2026-12-24. prds/duo-settings.md covers pinch, Place, Auto, stages and fold poses in Duo view, with real Safari page sizes and the Duo resources list. src/duo-stage.ts measures the avatar and solves its size. src/duo-math.ts adds the book pose. src/duo.ts owns the Duo bar, guides, fold button and the one set of settings that moves between Look, Interact and Preview.
- 2026-12-18. scripts/people-feature-test.mjs checks rendered changes across the People editor. scripts/people-mouth-test.mjs checks the lip edge and tooth visibility. scripts/people-portrait-test.mjs, scripts/mimic-mouth-test.mjs and scripts/emote-release-test.mjs cover smile previews, simulated tracking, pinch and reset.
- 2026-12-18. prds/people-mobile-and-realism.md covers the mobile and portrait release. src/tilt.ts handles opt-in orientation. src/studio.ts, src/studio.css, index.html, src/main.ts and src/visi-ui.ts coordinate layout, camera recovery and mood toggles.
- 2026-12-18. src/person-params.ts and src/person-ui.ts define portrait presets, the picker and speaking controls. scripts/people-thumbnails.mjs renders public/person-real/portraits.webp. src/person-hair.ts, src/person-geo.ts and src/person-gl.ts build hair and glasses.
- 2026-12-18. src/mimic.ts separates pucker from open vowels. src/engine.ts, src/speech-shapes.ts, src/person-real.ts and src/person-real-shaders.ts animate speech, teeth and expressions. scripts/mimic-mouth-test.mjs and scripts/tilt-test.mjs replay camera and orientation inputs. The People, Emotes and studio browser tests cover the release.
- 2026-12-18. prds/phone-emotes-glasses.md records the phone layout and Angry fixes. index.html, src/studio.css, src/studio.ts and src/main.ts handle mobile Emotes groups and framing. src/engine.ts and src/person-real-shaders.ts guide the eyes, head and brows. src/person-geo.ts, src/person-gl.ts and src/person-real.ts fit glasses. scripts/glasses-fit-test.mjs and scripts/emote-release-test.mjs check geometry, expression and touch layouts.
- 2026-12-18. prds/visor-and-emotes.md records Visor and the quick Angry fix. src/engine.ts builds the Visor mesh and manages temporary gestures. src/visor.frag.glsl and src/visor-body.frag.glsl render glass, lenses, display and shell. src/main.ts, src/studio.ts, src/panel.ts, src/studio.css and index.html connect the controls. src/voicecmd.ts names the style. scripts/visor-test.mjs and scripts/emote-release-test.mjs exercise the renderer and gesture lifecycle in BrowserBear.
- 2026-12-18. prds/people-studio-voice.md records the control audit, rendering references and production checks. src/panel.ts manages control availability and the People material viewer. index.html, src/main.ts, src/person-ui.ts, src/studio.ts and src/studio.css define the panel, editor, compact Emotes and Talk.
- 2026-12-18. src/conversation.ts owns the mic and WAV segments. src/detector.ts loads local Silero and ONNX assets prepared by vite.config.ts. src/live.ts and src/voice.ts coordinate dialogue and playback. convex/http.ts transcribes clips and convex/tts.ts limits usage. public/voice-licenses.txt and src/sources.html document the libraries.
- 2026-12-18. src/engine.ts, src/speech-shapes.ts, src/person-gl.ts, src/person-real.ts and src/person-real-shaders.ts coordinate speech, listening, face motion, hair and material passes. scripts/v62-test.mjs covers controls and hands-free dialogue. scripts/stt-test.mjs covers the route. scripts/people-speech-test.mjs, scripts/people-mouth-test.mjs and scripts/people-portrait-test.mjs check the moving mouth, jaw and portraits.
- 2026-12-17. prds/look-finishes.md records Gloss, Flat and the quiet Idle label. src/engine.ts and src/main.ts name the looks, src/style.css shows their finishes, and index.html and src/studio.css set the initial status. src/voicecmd.ts supports old and new names. scripts/v42-phrases.mjs and scripts/v61-test.mjs check voice commands, labels and status changes.
- 2026-12-17. prds/people-expression-release.md records the Humanoit reference, speech replays and live checks. src/live.ts passes the elapsed time between camera readings, src/mouth.ts steadies held vowels and src/engine.ts routes the calibrated jaw to People. scripts/people-motion-test.mjs and scripts/controls-regression.mjs check steady holds, fast closures and fallback motion.
- 2026-12-17. prds/people-groom-flow.md records the mesh-2-hair review, comparisons and production verification of 80e6e07c. src/person-hair.ts groups and tapers loose strands. src/person-groom.ts and src/person-real-shaders.ts fit moustaches and beards to the moving face. scripts/people-hair-test.mjs checks tip widths and growth across different faces.
- 2026-12-17. prds/mobile-talk-and-look.md records the phone fixes and separate People experiments. index.html, src/studio.ts and src/studio.css share the Look picker with the editor and restore the dock. src/live.ts handles the two taps on iOS. scripts/v61-test.mjs and scripts/controls-regression.mjs check pointer hits, permissions, voice turns and saved choices.
- 2026-12-17. prds/people-dock-release.md records the static release and three-view checks. index.html defines the status and Hide and Controls buttons. src/studio.ts preserves Move and keyboard focus, src/studio.css positions the dock and joystick, and scripts/v61-test.mjs checks the layouts and restore behavior.
- 2026-12-17. prds/people-hairline-motion.md records the reference review and movement comparison. src/person-groom.ts places the roots, src/person-real.ts draws the strands and src/person-real-shaders.ts shapes their tips and shades the jaw. scripts/people-hair-test.mjs checks attachment and coverage, scripts/people-outline-test.mjs compares two builds and scripts/v61-test.mjs times short microphone taps in the browser.
- 2026-12-17. prds/controls-production.md covers the public controls release. src/live.ts manages voice turns and keyboard fallback. scripts/controls-regression.mjs adds voice and rendered avatar checks to scripts/v61-test.mjs. scripts/people-portrait-test.mjs checks opacity and jaw seams. Both portrait and mouth checks accept a preview port or `prod`.
- 2026-12-17. prds/people-portrait-light.md covers People in motion. src/person-groom.ts shapes profiles, fades and beard coverage. src/person-hair.ts fits the shag and side part. src/person-real.ts and src/person-real-shaders.ts animate the face, lighting and facial hair. src/person-eyes.ts handles the eyes and brows. src/person-params.ts, src/person-ui.ts and src/style.css expose the new looks and controls. src/person-gl.ts and src/person-geo.ts fit headwear. scripts/people-portrait-test.mjs checks jaw seams, controls and links. scripts/people-hair-test.mjs and scripts/people-motion-test.mjs cover hair, profile landmarks and saved settings.
- 2026-12-17. prds/pick-a-v2.md records the guide and release boundary. index.html, src/studio.ts and src/studio.css define the dock, trays, responsive panel and status. public/fonts/ contains the Bricolage Grotesque subset and licence. src/main.ts, src/person-ui.ts, src/live.ts, src/scope.ts, src/style.css and src/tooltips.ts connect existing controls. scripts/v61-test.mjs checks the local preview with BrowserBear.
- 2026-12-17. src/neck.ts and src/engine.ts coordinate the People skull, collar and torso. src/person-real-shaders.ts blends the joint rotations. scripts/people-motion-test.mjs tests combined poses. src/visi-ui.ts and src/visi/render.ts use the same stage offsets as the other avatars.
- 2026-12-17. prds/people-hair-realism.md covers hair from multiple angles. src/person-hair.ts shapes loose locks and calculates motion. src/engine.ts and src/person-gl.ts pass camera movement to src/person-real.ts and src/person-real-shaders.ts for hair shading and drape. scripts/people-hair-test.mjs checks motion and settling.
- 2026-12-17. src/person-mouth.ts joins the mouth interior to the inner lip loop. src/person-real.ts and src/person-real-shaders.ts draw it with the face. scripts/people-mouth-test.mjs checks all skin tones in Chrome. prds/people-mouth-occlusion.md records the scope.
- 2026-12-17. src/person-hair.ts fits loose hair to the head and computes hair shadows. src/person-real.ts and src/person-real-shaders.ts draw hair, skin, eyes, mouth and clothing. src/person-gl.ts fits headwear. src/person-params.ts and src/style.css add Mina to the preset grid. scripts/people-hair-test.mjs covers fit and shadows. prds/people-multiview.md defines the visual checks.
- 2026-12-17. prds/mara.md describes the People prototype. public/person-real/mara.webp supplies synthetic skin detail. src/person-params.ts, src/person-ui.ts and src/style.css add Mara and Skin detail. src/person-real.ts and src/person-real-shaders.ts drive portrait shading and expressions. src/engine.ts adjusts framing. scripts/people-motion-test.mjs checks legacy links.
- 2026-12-17. src/clips.ts captures avatar video and speech using the audio clock for lip movement and captions. src/voice.ts exposes timing and loudness. src/main.ts, src/modes.ts, src/tooltips.ts, src/engine.ts, index.html and src/style.css connect Record. src/person-real.ts and src/person-real-shaders.ts refine portraits. prds/portrait-clips.md covers scope.
- 2026-12-17. src/person-eyes.ts handles gaze, lids and brow textures. src/engine.ts and src/person-gl.ts pass attention to src/person-real.ts and src/person-real-shaders.ts. scripts/people-motion-test.mjs checks gaze and lid movement. prds/people-eye-contact.md records scope.
- 2026-12-17. prds/people-shoulders.md covers the People update. src/shoulders.ts uses the camera shared through src/camhub.ts and src/live.ts. src/engine.ts and src/person-real*.ts apply torso motion and portrait shading. src/person-params.ts and src/person-ui.ts define starting looks and controls.
- 2026-12-17. src/mouth.ts shares mouth rendering with Visi. src/speech-shapes.ts and src/voice.ts animate speech with optional timing from convex/http.ts. scripts/people-motion-test.mjs checks motion, lip poses and saved looks. src/main.ts orders the sidebar and src/demo.ts tours all seven styles.
- 2026-12-17. src/visi/ contains the MIT Visi core with shared WebGL rendering changes. src/visi-ui.ts connects settings, motion and speech. public/visi-license.txt ships the license. src/engine.ts, src/main.ts, src/demo.ts, src/voicecmd.ts and src/pad.ts connect the style. tsconfig.json supports explicit TypeScript imports.
- 2026-12-17. src/person-ui.ts and src/person-params.ts set Person controls and age bounds. scripts/person-age-test.mjs checks age migration. src/person-gl.ts fits hats. src/person-real.ts and src/person-real-shaders.ts draw lashes and facial detail. src/live.ts handles mic sessions. index.html and src/style.css present controls. prds/realistic-visi.md records scope and references.
- 1.25.15 hair realism: src/person-real.ts (flowDir, makeClumps, makeUnder, swayUpdate, pinned tie/bun layers, window.__hairSway), src/person-real-shaders.ts (HAIR_VS sway, HAIR_FS two-lobe highlight), scripts/v60-test.mjs (new), scripts/v60-probe.mjs (scratch probe), research/astra-hair-notes.md and research/astra/ (Astra prompts and replies). Backup of 1.25.14: /workspace/bak-v12514. prds/fix-1265-progress.md tracks the work.
- 1.25.14 hold to talk: src/live.ts (ptt press/release/cancel, refused-press fallback, button labels), index.html (#livemic moved under #liverow, label + hint), src/style.css (hold-to-talk button states), scripts/v59-test.mjs (new), scripts/v59-v57recheck.mjs (new, the 3 v57 iPhone checks), scripts/v59-angryprobe.mjs (probe), scripts/v57-test.mjs (Angry weight settle), scripts/v52-test.mjs and scripts/v56-test.mjs (label reads).
- 1.25.8: index.html (About Voice (ear) chat text), src/sources.html (Convex AI Gateway credit), public/og.png (new subtitle), scripts/v54-about-shot.mjs (About screenshots).
- 1.25.7 rename to Emily 3D: index.html, src/sources.html (About reference), public/og.png (redrawn), src/live.ts, src/voice.ts, src/pip.ts, src/demo.ts, src/replay.ts, src/tooltips.ts, src/scope.ts, src/engine.ts, src/voicecmd.ts, src/style.css, src/emote.ts, src/backgrounds.ts, src/cloud-bg.ts, convex/http.ts (persona). scripts/v53-shots.mjs new.
- 1.25.4 picture in picture: src/pip.ts (feature detection, Document PiP move of #stage, video captureStream fallback, controls, P key, debug window.broskiPip), src/engine.ts (setFrameWindow, frameWindow, pump, onDrawn; the loop and devicePixelRatio follow the frame window), index.html (#pipbtn in the rail, #cleanpip in the Clean pill, #pipnote), src/style.css (1.25.4 block at the end), src/main.ts (initPip). scripts/v50-test.mjs (80 checks). Backup of 1.25.3: /workspace/bak-v1253. prds/fix-1254-progress.md.

- 1.25.6 Chat fix and AI Gateway: convex/chat.ts (limits, reserve and refund for /api/chat), convex/http.ts (POST /api/chat via getServiceToken("ai-gateway"), google/gemini-2.5-flash-lite, persona, JSON validation), convex/schema.ts (chatHits, chatDaily), src/live.ts (goTap, tapToTalk, askBrain, hist, reworded responder), index.html (#livemic), src/style.css (Your turn chip, Tap to talk button), scripts/v52-test.mjs (213 checks), scripts/v52-live.mjs and scripts/v52-live-ui.mjs (live checks).
- 1.25.5 Realistic Person look: src/person-real.ts (lazy RealisticRenderer: loads /person-real/ assets, coarse morphs + runtime Catmull-Clark, GPU expression morphs, hair/lash cards), src/person-real-shaders.ts (skin, hair, eye shaders), public/person-real/ (head.bin, skin_detail.webp, hair_strands.png; CC0 MPFB2-derived, see /workspace/broski-person-real/LICENSES.md). src/engine.ts setPersonReal/isPersonReal and lazy import on first Person draw; src/person-ui.ts Look switch (broski.personLook); src/style.css .pc-look. scripts/v51-test.mjs (24 checks). Backup of 1.25.4: /workspace/bak-v1254. prds/fix-1255-progress.md tracks the work.
- 1.25.3 neutral bust: src/person-geo.ts bodyMesh (neck, soft shoulders, bell, rounded base at BUST_BOTTOM -1.8; Shape.shoulders range +-12%), src/person-gl.ts body shader (plain jersey, no ribs or folds, base shading), src/person-ui.ts (slider label Size). scripts/v49-test.mjs (54 checks, desktop and iPhone 13, pixel measures the bust). Backup of 1.25.2: /workspace/bak-v1252. prds/fix-1253-progress.md tracks the work.

- `src/tooltips.ts` (1.22.1): custom tooltips for the icon-only top bar buttons. `scripts/v33-test.mjs` (1.22.1): tooltip checks.
- `scripts/v30-test.mjs` (1.22.0): Cloud-style checks removed; checks the rail has no Cloud, a saved or linked Cloud style opens Feelings, and still covers the Clouds background, the credits toggles and the skill download.

- 1.25.0 Person: src/person-geo.ts (SDF head recipe and mesher, hair, hat and glasses meshes), src/person-gl.ts (Person renderer, analytic shader detail with fwidth and specular AA), src/person-params.ts (37-key parameter record, palettes, style lists, base64url share encoding), src/person-ui.ts (creator: 10 tabs, Randomize/Undo, Reset, 3 saved looks, share link, focus buttons). src/engine.ts adds the Person style, shared ARKit-style face weights, focus(), renderInfo(), device-pixel backing store with pixel budget, 4x MSAA framebuffer and dynamic resolution. src/main.ts calls initPerson. src/style.css styles the creator (#person, #personedit). src/voicecmd.ts knows the "person" style. scripts/v46-test.mjs (107 checks), scripts/v46-gallery.mjs and scripts/v46-shot.mjs (screenshots). scripts/v41-test.mjs rail order now includes Person. research/person-avatar.md is the research grid. prds/person-progress.md tracks the build. Backup of 1.24.1: /workspace/bak-v1241.

- 1.24.1: src/engine.ts detects double tap / double click reset from pointer events (doubleTapReset, taps list, event timestamps) and keeps dblclick as a fallback; cameraNow() test hook. src/main.ts and src/style.css add the "View reset" cue (#resetcue). scripts/v45-test.mjs: double click / double tap reset checks, desktop and iPhone 13.

- src/demo.ts (1.22.8): Demo mode (script, speech, pause/stop, restore, exclusive mode). scripts/v40-test.mjs (1.22.8): Demo checks, desktop and iPhone 13. src/voicecmd.ts (1.22.8): spoken face-command parser for Chat (Cmd list, ACKS), run by runCmds in src/live.ts; scripts/v41-test.mjs (Feelings first view, Orb order and first pick), scripts/v42-phrases.mjs (parser table), scripts/v42-test.mjs (Chat commands with fake recognition). Also: engine.ts holdLook/setEyesClosed and the Orb dither (nums.dither, uDith), Pink Dither in src/backgrounds.ts + bg.frag.glsl (mode 12). Also touched: src/modes.ts (demo id), src/voice.ts (pause, resume), src/engine.ts (cloneHide), src/tooltips.ts, index.html (Demo button, #demobar), src/style.css (demo card, 10-column phone top bar). src/clean.ts (1.23.0): Clean view (rail tab, glass pill, minimise, drag, Esc, session memory, status). The Liquid Glass layer (--lg-* tokens) is the last block of src/style.css. scripts/v43-test.mjs (1.23.0): glass and Clean view checks, desktop and iPhone 13. scripts/shot-glass.mjs: glass and Clean view screenshots.

- scripts/v39-test.mjs (1.22.7): Chat keeps listening turn after turn. Strict fake SpeechRecognition modes (chrome, ios-dead, ios-end, silent recogniser) plus mocked /api/tts (ok, 502, slow); desktop and iPhone 13. Takes an optional base URL and --expect-fail. src/live.ts (1.22.7): startRec makes a fresh recogniser per session, one-second watchdog, recStats().
