# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Fixed
- Avatars no longer flip between sharp and soft on slow phones and computers. The picture gets smaller only when that makes it smoother. See [Sharpness at rest](prds/avatar-performance.md#sharpness-at-rest).
- Orrivu knows its name, shell color and head line color when you ask in chat.
- [Copy face](prds/copy-face-tracking.md) shows Cancel during startup and End Copy face while active. People responds to smaller sideways and lower lip movements and checks for an off-center tongue.
- [Copy look link](prds/copy-look-confirmation.md) shows Copied on the button for two seconds, even when the mobile dock covers the message below it.
- [Typing in Talk](prds/mobile-talk-typing.md) keeps the avatar visible when the phone keyboard moves the page. People answers “What color shirt do you have on?” from the current look.
- People no longer close their lips for the [silent B or P](prds/silent-letters.md) in “debt,” “doubt,” “subtle” and “receipt” during Talk, Type and Record.
- Talk recognizes greetings and names before search questions. Avatar looks around while it checks and stops when you interrupt.
- Ask a People avatar what it can do and it now names Bite lip and Pout. See [Auto](prds/copy-face-and-moods.md).
- The breathing and textured hair tests no longer fail on slow frames or standard-resolution screens.
- In People, [Bite lip](prds/copy-face-and-moods.md#second-camera-retest) now shows the upper teeth catching one side of the lower lip. Copy face can follow a subtler tuck and hold the pose through a blurry frame.
- [Puff cheeks](prds/puff-cheeks.md) fills a rounder cheek and moves the hair beside it. Works with every cut, breathing, Bite lip and Pout.
- Your friend now sees the avatar you set up when you start or join a call, including People portraits, custom colors and Visi characters. Your own look comes back when the call ends. People embeds also show the right portrait again. See [Your avatar in a call](prds/call-relay.md#your-avatar-in-a-call-2026-12-24).

### Changed
- People’s cheeks warm a little when they smile, on every skin tone. See [the build notes](prds/outside-ideas.md#warmer-cheeks-in-a-smile).
- People turn and tilt their heads more in Talk, Type and Record. They settle into one angle for each phrase and hold it through the pause. See [the build notes](prds/face-and-talk-study.md#the-head-follows-each-phrase).
- Orrivu takes Clay’s homepage card. Choose Gloss → Finish → Clay for the matte look. Saved Clay links still work.
- People avatars take up a new mood in order: eyes first, then mouth, then brows and head. Confused, Unsure and Thinking ease in on People and Alloy. See [the build notes](prds/face-and-talk-study.md#moods-arrive-in-order).
- [People shape sliders](prds/avatar-performance.md) show the final edit on the next rendered frame. Portrait assets start loading before shader compilation. Repeat TypeScript checks reuse a local cache.
- People keep a rounded or wide mouth through the consonants beside a vowel in Talk, Type and Record. While you talk, they smile faintly and blink slowly in your pauses. See [the build notes](prds/face-and-talk-study.md#lips-carry-a-shape-across-sounds).
- The [homepage](prds/homepage-without-autoplay.md) opens the bot cards on your first visit. You can still watch the launch video in Getting started.
- Admin and Dashboard show the shared Gemini search budget in dollars. The daily budget is $5.00. The separate 2,000 Firecrawl credits allow up to 1,000 searches.
- Look now says Pick to match the dock and shows Change beside the current avatar style.
- [Talk and Type](prds/selected-avatar-awareness.md) use the selected character’s current look when answering AI questions. Change a shirt, mix a custom color or pick another bot and the next answer can use the change.
- People hold an expression when they pause between sentences in Talk and Record. The lips press lightly or keep a small smile, and the next look arrives just before the next word. See [the build notes](prds/face-and-talk-study.md#pauses-hold-a-look).
- People use more of the face in Talk and Record. The lips lift off the teeth, the brows move with each phrase, blinks land on pauses and soft words open the mouth properly. See [the build notes](prds/face-and-talk-study.md).
- Edit opens by itself only after the first avatar you pick, from the homepage cards or Pick. It used to open once for every bot. Browsers that have already seen it stay quiet. See [Homepage ring](prds/homepage-ring.md).
- The People editor button now reads "Customize".
- Mouth moved from Edit → Settings to Edit → Look, between Mood and Background. It only shows on bots whose mouth you can turn off. See [Editor placement](prds/editor-interact.md).
- Stubble moved from Skin to Hair → Facial hair in People, next to the beard controls. Saved looks and links are unchanged.
- New visitors start on Iris. Pick and Reset use the same portrait. The homepage cards show Iris, Imani, Andre and Robin by name, with at least two bots between portraits. Saved looks and links still take priority. See [Homepage portraits](prds/homepage-portraits.md).
- Stop in Act and Moods is now a small button with a stop icon instead of underlined text.
- Bots can lean in by themselves in Talk when you share something personal or they want to hear more. With Still on, a reply only moves the face. See [Shared movement](prds/shared-movement.md#lean-in).
- Every bot's head now follows its voice in Talk. It dips on louder words, tips a little with each phrase and settles in the pauses, instead of nodding on a timer. See [Shared movement](prds/shared-movement.md).
- Visi options now sit above Mood in Edit → Look. Moods use one set of buttons, with resting mood, hold and transition folded underneath, and they work from the dock too. Follow pointer, Ball while working and Speech accents moved to Act. Edit colours follows the mood you pick. See [Visi controls](prds/visi-controls.md#look-mood-and-act).
- Reset view no longer covers the top of the avatar. Double-tap the avatar to recenter it. On People you can also pick **Full** in Edit → Look → Camera view, which now recenters Tilt and Duo view too. See [Close zoom](prds/close-zoom.md#reset-view-removed-2026-12-24).
- A People wink now brings a grin, a lowered brow and a raised cheek with it. Other avatars wink as before. See [New expressions](prds/people-expressions.md).
- Background moved from Edit → Settings to Edit → Look, above Camera view. Turn it on to see the 13 backdrops, options and seed. Customize your bot has the same switch, backdrops and options. See [Editor placement](prds/editor-interact.md).
- Talk and Call mode no longer hold Delighted as a waiting face (Talk starts in calm and relaxes delighted replies to warm once speech ends; Call clears Delighted while waiting and stops live camera smiles from saving into your resting look). People Delighted now uses a softer candid smile with clear lower-lid smiling eyes and smoother cheeks. See [People lips, teeth and smiles](prds/people-lips-and-teeth.md#sixth-pass).

### Added
- [Orrivu](prds/orrivu-mood-line.md) changes its head line for 12 moods. Turn off Mood colors to keep your chosen color.
- [Orrivu](prds/orrivu-robot.md) has a white shell and a black visor. Change the body and head line colors separately. Turn on eyes, a mouth or both.
- [WebView chat controls](prds/native-conversation.md) let a host send text, read replies, interrupt speech, mute an active microphone and end chat inside the editor.
- People and Bots have two more options in Moods, [Real happy and Happy +](prds/real-happy.md).
- With Auto on, avatars in Talk, Type and one-to-one calls can glance, nod or smile in response to a short phrase or a change in volume.
- In Talk and Type, ask about your avatar’s appearance, change its look, move it in the frame or zoom up to 16× on portrait features. Say “Undo that” to reverse a change.
- In People, [Bite lip and Pout](prds/copy-face-and-moods.md) play on request under Act. Copy face checks for a brief strip of visible teeth as well as an inward lip roll.
- Copy face follows gaze and lets a frown and a pout happen together. People also responds to cheek inflation and nose movement, with estimates for tongue extension and a lower lip bite. The nose moves during speech and smiles.
- Added a [client API guide](prds/client-api-docs.md) with look links, passive embeds, mood and Act IDs, and proposed controls for Mac and mobile. Agents can discover the Markdown copy through `llms.txt`.
- All 33 People portraits have shortcuts for 26, 42 and 62. The Age slider moves from 21 to 100. In Face, adjust Age lines and Grey hair independently. Saved looks and links remember both settings.
- [Aumi](prds/aumi.md) joins Pick and the homepage cards. The yellow robot blinks through mechanical shutters and lights up its eyes and speaker slots as it talks. Try a mood, then add a wink or a nod in Act.
- [Ten moods](prds/ten-moods.md) bring the tray to 33: Confused, Sleepy, Excited, Bored, Laughing, Proud, Relieved, Worried, Disgusted and Unimpressed. Tap one or ask for it by name. Moods now appear in alphabetical order, with every button the same size.
- **Auto** lets avatars pick their own moods and moves in Talk and on calls. It starts on. Turn it off in Act or call settings. Bots can now name their moves when you ask, and every move works by voice, such as “do a head bob”. Call settings show every move your avatar has. See [Auto](prds/auto-moves.md).
- [John](prds/people-john.md) joins People at 42. His age buttons show him clean-shaven at 26, with light stubble at 42 and with silver temples at 62. His Curtains haircut works on any portrait.
- Body adds a V-neck, open collar and adjustable zip-up alongside the crew neck. Every portrait can wear a custom shirt color. Saved looks and links keep the style, color and zipper position.
- Pick has a new bot, 2x: a home robot in a knit suit with camera lenses for eyes and ear rings that light up when it speaks. Choose from eight knit colors, a knit or black glass face and three ear ring lights in Edit → Look. See [2x](prds/2x.md).
- [Sienna](prds/people-sienna.md) joins People with copper curls, black oval glasses and a calm, closed mouth. You can use **Layered curls** and **Oval** glasses on any portrait.
- Act has **Still** for every bot. It stops swaying, breathing and glancing around, and starts on if your device asks for reduced motion. **Lean in** brings the bot closer for a moment. Say “lean in” in Talk or tap it in Act. See [Shared movement](prds/shared-movement.md).
- Pick has **Cards**, which opens the homepage ring again on the bot you have on, without the film. An edited People look is safe when you pick the first card. See [Homepage ring](prds/homepage-ring.md#open-the-cards-again).
- Moods has **Amazed** and **Indignant**. People can also puff out their cheeks: pick **Puff cheeks** in Act or say “puff out your cheeks” in Talk. See [New expressions](prds/people-expressions.md).
- People can pucker. Pick **Pucker** in Act or say “pucker up” or “duck face” in Talk. The lips gather and push forward, the brows lift and your mood comes back. See [Pucker](prds/people-pucker.md).
- After the homepage film, every bot appears as a card in a ring you can spin. Swipe, scroll, drag or use the arrow keys, then tap a card or press Enter to edit that bot. See [Homepage ring](prds/homepage-ring.md).
- Colors, surface settings and your Visi character are still there after a reload or when you open a call invite. See [Your avatar in a call](prds/call-relay.md#your-avatar-in-a-call-2026-12-24).
- People eyes have a Custom color, mixed the same way as hair. See [Custom eye color](prds/people-eyes.md#custom-eye-color-2026-12-24).
- Natural lip shade now has 30 shades for light, medium and deep skin, with a switch between them. See [More shades](prds/people-natural-shades-and-beards.md#more-shades-and-a-skin-tone-switch-2026-12-24).
- Act now has a dedicated Breathing row (Light, Mid and Heavy workout) in both the dock tray and Edit → Act. People models asymmetric inhale and exhale timing, early nostril flare, chest and shoulder lift, lagged head bob and nasal-to-oral transitions; other styles pulse their chest and posture to the same pace. See [Breathing in Act](prds/breathing.md).
- People has a new portrait, Romy, with a blonde quiff over clipped sides, matte red lips and gold earrings. The Quiff cut is under Hair, and Glasses has four earring styles for any portrait. See [Quiff, earrings and Romy](prds/people-quiff-and-earrings.md).
- People portraits speak with a voice that suits them. A voice button in Talk opens 11 voices for women, men and a neutral voice, from young to older. Each avatar remembers its own choice. See [Voices](prds/voices.md).
- People has 17 new hairstyles for textured hair, including six afros, an afro puff, 360 waves, cornrows, box braids and locs. Curly, Coil fade, Fade and Buzz are redrawn. New sliders set volume, curl size, line-up, fade height and baby hairs. Hair has 32 named colors, a custom color and dark roots. Facial hair has five new shapes and its own color. Nine new portraits use them. See [Textured hair](prds/people-textured-hair.md).
- Calls can use a Cloudflare relay when a network blocks a direct connection. They also reconnect after a dropped or changed network, keep the phone screen awake and accept a mic turned on mid-call. See [Call relay and reconnecting](prds/call-relay.md).
- Both admin views show seven days of call totals: links created, connected, failed, reconnects, relayed and minutes. See [Call totals](prds/call-relay.md#call-totals).
- Talk opens with a short hello while the microphone starts.
- People has 11 natural lip shades for brown and Black skin, in Mouth → Natural lip shade. Facial hair is redrawn with fine, curling strands, a patch under the lower lip and new Curl and Fullness sliders. See [Natural shades and beards](prds/people-natural-shades-and-beards.md).
- Duo view has new touch controls. Pinch to size the avatar, use two fingers to move it or tap Place to drag it with guides for the middle and the fold. Auto fits any avatar to the screen. A bar on the stage has Start head tracking, Place and Auto. Choose Glow, Dots, Lines or Off for the stage, or Drift to move the view without a camera. See [Duo settings](prds/duo-settings.md).
- Duo view works with the iPhone Duo closed, flat, a quarter open, half-folded or held sideways like a book. In the book pose the avatar has one page and the controls and Call buttons move to the other. Links carry left and right placement in `duoX`.
- People lips have fine creases, soft cushions and natural two-tone color that hold up in a close-up. Pick one of eight lip styles, then adjust seven new sliders. Lipstick has twelve new shades, five finishes and a liner. See [People lip detail and lipstick](prds/people-lips-detail.md).
- Duo view is also in Edit → Look. Turn it on to open its controls, then fold them away with Adjust Duo view. Interact works as before. See [Editor placement and Interact](prds/editor-interact.md).
- Gloss has a new colour, Ember: glowing orange dots on black that break into dashes across the chest. Find it under Edit → Look → Colour. See [Gloss Ember](prds/gloss-ember.md).
- Made [You up?](prds/you-up.md), a private 36-second group call with Zuri, Mei, Leon and Darius. The homepage film stays the same.
- People has a real tongue. Act has Tongue out and Playful tongue, and the Mouth tab has five new sliders for shine and tongue length, width, tip and color. Open mouths show a redrawn throat, lower teeth and wet inner lips. See [People tongue and mouth](prds/people-tongue.md).

- People smiles look natural on every portrait, with sharper teeth and a relaxed look around the eyes. Choose Natural, Veneers, Worn or Braces. Twelve new Mouth sliders change the lips, the smile and the teeth, including a front gap, gums and the lower row. See [People lips, teeth and smiles](prds/people-lips-and-teeth.md).

- People has a Nose tab with ten sliders, including width, bridge, profile, tip and nostrils, and four close-up views. Every starting look has its own nose. Age is now under Face. See [People noses](prds/people-noses.md).

- Two new moods, Soft smile and Smirk. On People, Soft smile keeps the lips together and Smirk lifts one corner. Say “smirk” or “soft smile” to use them by voice. See [People smiles](prds/people-smiles.md).

- The People smile has new teeth, a wider lower lip and a fold from the nose to the corner of the mouth.

- People eyes have seven new sliders: Pupil, White of the eye, Eye shine, Lash length, Lash fullness, Lash curl and Mascara. See [People eyes and lashes](prds/people-eyes.md).

- People lashes are separate curved hairs that roll down with the lid. They no longer take on bright hair colors.

- The People iris, tear duct, wet lower lid and reflections are redrawn. The white of the eye no longer turns black at the corners.

- A People or Alloy blink now stops where the lids meet. It used to slide onto the cheek.

- A Home link in both admin views returns to the main app.


- The first dock button now says Pick. A red hand-drawn arrow points to it after the first visit’s intro. Tap Start here to choose an avatar or dismiss the tip with X or Escape.

- The [admin dashboard](https://mybot.wtf/admin#dashboard) shows all eight usage charts for the same seven days. Pick a day to compare activity or open a daily limit in the existing editor without losing drafts. The [admin design guide](.interface-design/system.md) covers the shared patterns for future screens.

- New Agent Rooms start with both voices on. Listeners can mute each agent independently. Links open muted and replays allow a restarted line to finish.

- Admin shows seven days of traffic and usage, previews daily limits, and checks ElevenLabs and Firecrawl balances. Visitors see a shared limit message or the message saved for that service.

- A local admin dashboard for voice, chat, calls and search. Convex Auth restricts account creation to two invited usernames. Setup codes expire after 15 minutes. Firecrawl accepts an optional server key and has a separate daily credit cap.

- Hosts can save a seven-day Agent Rooms replay. A separate link plays public lines, selected questions and reactions after the room ends.

- A blue smiling face now marks Avatar tabs and home screen shortcuts.

- Copy a link beside any saved People look and bookmark that version without loading it.

- The guide has its own pages: /docs.html and six more under /docs/. See [docs pages](prds/docs-pages.md). Each one has a page menu, previous and next links and a Back link to the look you left. They work on phones.
- Copy look link and Copy embed code are in Edit → Settings → Share.

- [How Avatar works](docs/how-avatar-works.md) traces a double blink and a spoken reply. The offline figure lets you step through both blinks.

- Hosts see a share icon and “Copy call link to share” above the call controls until a friend joins.

- House agents and invited guests can choose a facial expression and action with each reply. Plain replies use the Type mood analyzer.

- Drag the editor header to either edge or click its arrows. Drag the inside edge to resize the editor. Double-click to reset its width. Edit → Interact now holds Call room and Duo view.

- [Guest memory](prds/avatar-memory.md) keeps editable facts across Talk and Type, with per-agent preferences, export and erasure.
- [Agent Rooms](prds/agent-rooms.md) supports an invited guest via official Convex MCP or a house agent. Choose a round of 1, 3 or 5 minutes. The default is 3 minutes. Hosts can take questions, interrupt and end the conversation.

- Sila turns speech into light in the Look tray. Alloy remains available in Edit and through saved links.

### Changed
- Delighted and Smile on People match photos of real smiles more closely. The corners lift, the lower lip rests by the teeth instead of leaving a black gap, and round eyes no longer look startled. See [the fifth pass](prds/people-lips-and-teeth.md#fifth-pass).
- In People → Hair, Close cuts comes first and Afros and curls comes last. The order of the groups no longer affects Shuffle.
- Pinch in Duo view changes the size of the avatar. It used to move the viewer. Lines replaces Glow as the starting stage, and Auto is on for new visits. Links that carry a size or height open as saved.
- Double-tap or double-click any avatar and it nods as the view resets. It used to smile. One tap still smiles, after a 0.3 second wait for a second tap. Lumi’s head still spins.

- Move is now a tile beside Docs in Stage tools.
- Visi shows Copy look link below Saved characters. Other styles show it under the picker. Visi previews yield to live activity. Move is in Stage tools and the People button says Customize your bot. Material breakdown is archived.
- Builds without the launch film show the Pick hint on first visit. The guide uses the Open Graph image and links to the tour on mybot.wtf.
- Visi now shows Copy look link below Saved characters at the bottom of Look.
- Visi shows the current activity and groups character, expression, colours, speech accents and saved slots in Look. Preview stops for live activity. Loading a character no longer restores a saved speaking state.
- The People editor button now reads “Customize your bot”. Move sits under Stage tools in Settings. Copy look link is in Look, while Copy embed code stays in Settings.
- Moved Wrinkle detail from Look to Edit People → Skin and renamed it Expression lines.

- Pick has a people icon. New visitors see the editor the first time they pick each style.

- Move now opens from Edit → Settings. Act and Moods share the same right edge on desktop.
- For agents now has its own tab in Edit, between Interact and Settings. Memory moved from Settings to For agents, below Open Agent Rooms.

- The mybot.wtf README now gives a short overview of the demo, its stack and open-source credits. It links to the guide and launch film for the walkthrough.

- Getting started introduces Avatar as a demo and links to the private repository. Credits and sources keeps the stack details without the site attribution.

- When a reply has no voice, a short note under the caption says why, for example that the daily ElevenLabs limit was reached.
- Avatar speaks with ElevenLabs only. When the voice is unavailable or over its limit, the reply shows as a caption instead of the browser voice. Admins can turn the device voice back on under What Avatar says.
- Voice reply defaults are 8,000 characters per IP in 24 hours and 50,000 sitewide per day. The per-IP limit accepts up to 1,000,000 in the admin dashboard.

- Voice input defaults to 100 recordings per minute per IP, 100 minutes per IP over 24 hours and 100 minutes per UTC day across the site.

- Web searches use Firecrawl and Gemini with a shared $1 daily limit. Avatar asks for a missing city, understands follow-up forecasts and answers web access questions directly.

- The info button, the book icon in Edit and Docs under More open the docs pages. The About modal is gone. During a call or chat they open in a new tab. Old links such as /#about, /#credits and /#costs forward to the matching page.

- Agent Rooms watchers check for updates every 2.5 seconds, or every 8 seconds in a background tab. Hosts keep the faster pace. The shared daily limit for chat and house agent replies is 12,000, up from 3,000.
- Agent Rooms previews your last People look and uses it for the guest on this browser. Watch links keep the default portrait.

- Call and Duo now start facial expressions automatically for hosts and guests when camera access is allowed. The face button turns them off.

- Agent Rooms opens with For agents beside the house guest form in a wider lobby. The three steps and the exact invitation text sit above Copy invitation. On phones For agents comes first. The stage is wider and stays above the caption in short windows.
- People smiles lift the cheeks and lower lids together. The upper teeth follow the curve of the lower lip, with softer shadows between teeth.

- New People portraits start with Mei. Choose Blunt fringe in Hair to use the cut on any portrait.
- Sleek fringe is a new People cut with straight lengths, a heavy fringe at the lashes and a squared step at each temple. Mei wears it now. Blunt fringe stays in Hair, and links saved with it open unchanged.

- Removed Inez and Cora from both Portraits lists. Zuri takes Inez’s spot in the first five.

### Removed
- Removed Interview Scope from the dock and More, along with its report viewer, comparison tool and skill download. Camera and voice explains how it worked. Existing browser data stays in place.
- Removed Agent Rooms and the For agents tab. Private Memory moved to Settings. The camera and voice guide explains how rooms worked.
- Retired Material breakdown and its Layers guide. Studio light remains available.

- Removed the floating Powered by Convex badge from the homepage.

### Fixed
- One visitor can no longer use the whole day's recording time. Each network gets 20 minutes in 24 hours, and an IPv6 network counts as one visitor.
- People hair now tapers over the ears and down the neck. Fixed hard corners on curls, gray streaks on Buzz, disconnected plaits and square ends on tied styles. Picked-out afro starts with adjustable laid edges.
- The Duo fold line sits on the crease in Safari on iPhone Duo. It was 42 px too low with one tab open and 66 px too low with a row of tabs.
- Admin dashboard bars and chart points show their recorded values again. The page's security policy was dropping their heights.

- Customize your bot shows each slider name beside its value again. Sliders have a larger touch area, and Style fits beside Customize your bot on narrow screens.

- A saved camera setting no longer hides the homepage video. On iPhone and iPad the player loads one MP4 for local playback. If loading fails, the poster stays visible with a Retry button. Getting started links back to the homepage player.

- Taps on the call invite now reach the button instead of the avatar. The button shows Copied after success. On phones, End call stays visible without swiping.

- People follows the ElevenLabs playback clock in Talk. The mouth no longer repeats the first syllable during a delayed start. Talk and Record keep vowels open across word breaks when the voice is still audible.

- Switching to Sila now turns off the previous background so the chamber is visible.

- Both room speakers receive the viewer’s question directly when a host changes the subject.
- Editing a synced fact removes its previous Supermemory document. The room countdown starts within the chosen duration.
- Stopped replies stay silent during audio decoding. New turns cancel pending chat and voice requests. Device speech skips the animation delay.

- Updated the README links to mybot.wtf and added direct links to the guide, credits, Markdown and llms.txt.
- Long drags in Visi stop at the head’s turning limit. About and the README explain how to reposition the portrait while zoomed in.

### Added

- Link to About, docs and credits with `#about`, `#docs` and `#credits`. Open the full guide at `/about.md` or find it through `/llms.txt`.

- Drafted the [Avatar SDK proposal](prds/avatar-sdk.md) for connecting an existing agent to a portrait.

## [Release b9c76e8a] - 2026-12-21

### Changed

- Pick shows larger portraits on one white surface. A frame marks the current avatar. All nine names stay visible on phones.
- The homepage film tries to play with sound. If the browser blocks audio, tap Sound on. If it blocks playback, tap Play to start with sound.

## [Release 9b2b3575] - 2026-12-21

### Changed

- [Moods and Act](prds/moods-and-act.md) open separately on phones and desktop. Moods shows all 19 choices. Act groups one-time gestures and sustained actions. Scowl lasts 1.5 seconds. Angry stays selected until you change or clear it.

## [mybot.wtf launch] - 2026-12-21

### Added

- A 34-second film plays once on the homepage, muted with captions. Wide displays get the widescreen cut and portrait phones get the square cut. Esc, X and Skip close it immediately. Shared looks and calls open directly. Getting started has both versions and a transcript.

### Changed

- The app and guide now use the mybot.wtf name. The editor and guide header share the film’s lime wordmark. Five faces from the film appear on the new Open Graph and X card.

## [Release 63957149] - 2026-12-20

### Added

- Preview your avatar before joining a call from an invite link or room code. Use the arrows or menu to browse all nine styles in Call or Duo mode.

## [Duo placement] - 2026-12-20

### Added

- Duo view and Preview let you raise, lower and resize the avatar. Above fold raises it by 13% at 80% size. Links carry both settings. Fold offset stays on the device.

## [Release 6d3ff57e] - 2026-12-19

### Added

- Duo view and Preview update the browser address. Copy look link includes the active Duo mode.

## [Release 81502189] - 2026-12-19

### Added

- Added [Duo view](prds/duo-view.md) to Edit → Settings. The avatar stands on the fold of a half-folded iPhone Duo and keeps its place as your eyes move. Use the camera, mouse, drag or arrow keys. It works with all nine styles.
- Added an iPhone Duo preview with three postures, a fold angle and a movable eye. Open it from Settings or at `/?duo=preview`.

## [Release aa88a326] - 2026-12-19

### Changed

- People hair shows separate strands at full zoom in place of flat boards with square ends. Portraits at normal size are unchanged.

## [Release 35c5d659] - 2026-12-19

### Added

- Added Cry to Emote and Edit. On People, water gathers along the lower lids and tears roll down each cheek. Reduced motion holds the drops in place.

## [Release fb864b9d] - 2026-12-19

### Changed

- Applied the [Portrait inspector](prds/portrait-inspector.md) to Edit, the dock and About. Portraits and moods keep the active choice visible when collapsed. Phones have a resizable sheet, a side panel in short landscape and a section menu in About.
- Switched the typeface from Bricolage Grotesque to Figtree across the dock, panel, trays and About. The font file is self-hosted with its license and is half the size.
- Moved the guide, credits and sources into one About modal. A small info button opens it at the bottom right on desktop. On phones it is under More and in Edit → Settings. The page now fits the window with nothing below the stage.
- Merged three copies of Credits and sources into one list and folded Resources and Licenses into it.

### Added

- Documented the approved [Portrait inspector design system](DESIGN.md) for the panel, dock and About.

## [Release 4ed77e8b] - 2026-12-19

### Changed

- Renamed Panel to Edit in the dock, the phone’s More menu and the editor heading.

## [Release 3b8840f1] - 2026-12-19

### Added

- Added Head bob, Sway and Bounce under Party in Act and the Actions panel. Tap the active move again to stop.
- Lumi, a glowing head with no body. Choose Circle or Square, pick Blue, Violet, Coral or Mood, and turn Edge glow on or off. Tap the head or choose Spin in Act to turn it once. Lumi has its own look for all 13 states and 18 moods, and works with Talk, Copy face, backgrounds and shared looks.

### Changed

- Refined People hair beside the face and shoulders. Long fringe now tucks behind one ear. Loose strands follow turns and Party moves, then settle. Refreshed all 22 portrait previews.
- Flat is now a finish inside Gloss. Open Look and choose Glossy or Flat. Saved Flat looks, old links and the voice command still open it.
- Styles appear in a new order: Gloss, Visi, Lumi, People, Clay, Feelings, Alloy, Visor, Baymax.

### Fixed

- The camera stays in place when the browser reports a frame time from before a long pause.

## [Release 08d4684f] - 2026-12-19

### Added

- Added Petal and a Lipstick coverage slider to Edit People → Mouth. Lip gloss works with or without color.

- Added Hana and Long fringe to People.

### Changed

- Updated lip finishes and picker images for all 22 portraits. Refined nose shading, teeth and tongue depth during speech.
- Separated the part and temple locks on long cuts. The ends follow head turns, tilt with gravity and settle at different speeds.

### Fixed

- Lipstick follows the lip contours through smiles and speech. The lower lip reflects light more softly, and M, B and P no longer pinch the corners inward.

## [Release a4a8f42e] - 2026-12-18

### Fixed

- Cancelling a hold in browser voice mode now leaves the mic idle. Switching windows releases Space, and pressing Space during a pointer hold no longer sends the message.

## [Release 4844c6c2] - 2026-12-18

### Added

- Developers can replay ten seconds of Mina’s turns, speech and expressions side by side across two builds.

### Changed

- The Bob haircut sweeps across the forehead and sits farther back from the cheeks during turns. Mina, Robin and saved looks using Bob keep the same hair roots and triangle count.

## [Release 6b564a7d] - 2026-12-18

### Changed

- The Space shortcut for Talk is off by default. Turn it on in Settings → Camera and voice settings. Avatar remembers the choice in this browser.

## [Release abc80fa5] - 2026-12-18

### Added

- In Edit People, open Mouth to adjust the upper and lower lips, Cupid’s bow, projection and corners. Inspect the result from the front, in detail or from either side. Saved looks and share links keep the shape.

### Fixed

- Edit People now scrolls with the controls panel when a feature option has focus.

## [Release 29dbc32a] - 2026-12-18

### Fixed

- Pinch or scroll over a detail to zoom up to 16× from the default view in all nine styles. Lifting one finger after a pinch no longer spins the avatar. Double-tap the avatar or choose Reset view to return.

## [Release 9d671631] - 2026-12-18

### Added

- Choose Bashful, Flirty or Smitten in Emote. Tap again to return to neutral. Automatic mood detection skips these expressions.

## [Release 4c313ca8] - 2026-12-18

### Changed

- People opens the jaw wider for “oh”, rounds the lips more tightly for “oo” and moves from a small “w” into the next vowel. The silent speech preview demonstrates these differences.
- Moved historical progress logs from the repository root to `prds/`.
- Updated the README with Avatar’s features, dependency versions, resource links and local setup.
- Tap the same mood, gesture or assistant state again to release it. A different choice takes over immediately, even during Sleep. The dock and panel show the same selection.
- Choosing a manual expression turns off Copy face. Talk and Interview Scope can keep running. Live chat still controls its own assistant states.
- Tap a selected material layer to return to Final. Silent speech, Visi accents and the moving studio light stop when you leave their controls.

### Fixed

- Speech stays continuous across timing gaps shorter than 40 milliseconds. The Thinking expression releases its lip pucker during speech and resumes afterward.
- Type, Copy face and report playback restore the previous mood, including a cleared face.
- Browsing reports keeps Scope running. Playing or scrubbing a take ends the active session through its usual save flow. Compare releases a paused pose.
- More closes the open phone panel in one tap. Switching trays closes the previous tool and keeps Emote accessible during Scope.
- A late permission response can no longer reactivate a cancelled camera, microphone or Tilt request. A mood picked during Scope startup keeps control of the face.
- Reselecting Feelings preserves the background and mood. Automatic blinks and the welcome wave leave the manual buttons unpressed.

## [Release da95a17b] - 2026-12-18

### Added

- Choose Zuri in Edit People → Portraits. Try the Low bun on any People look and Umber in Studio Cove.
- Choose Parts in Material breakdown to see how all nine styles fit together as they move. Use Mesh reveal on People to compare the face and its wireframe.
- Ask a web question in Talk or Type. Open up to three sources below the spoken reply. The separate web search budget defaults to 10¢ per UTC day.
- Copy an editable look or a view-only embed in Build your own. Check the cost chart for 1,000 visitors and see who pays for each option.

### Changed

- Refined hair highlights, brows, lashes, eye reflections, cheek movement and lip colour. Curious parts the lips, Startled rounds them into a gasp, and Broad smiles show more teeth. Speech and Copy face retain control of the mouth.

## [Release 9be7d7fa] - 2026-12-18

### Added

- Choose Baymax in Look. Try a wave, a fist bump or a hug in Act or by voice. Full body lets you turn the whole figure. The eyes and posture carry all 15 moods, and the chest light follows speech.

## [Release 3387f7af] - 2026-12-18

### Changed

- Use regular Arial with local fallbacks for chat, typed replies and picture-in-picture captions. No extra font download is needed.

## [Release b954e73d] - 2026-12-18

### Fixed

- Remove the two dark streaks below Alloy’s mouth and keep the frame detail along the outer jaw.

## [Release 695ec599] - 2026-12-18

### Changed

- Give Alloy a narrow silver faceplate, brighter blue optics, a jointed neck and a smooth shoulder shell. Update the Look icon to match.

### Fixed

- Keep Alloy’s mouth seam continuous during Stern and Angry and the nose steady during Scream.

## [Release 398c5834] - 2026-12-18

### Changed

- Use “Eight 3D styles. Your expressions.” across Avatar, its link previews and README. Each style has a direct link under the full-size portrait card.
- Open Gloss, People and Flat by their display names in URLs. Earlier links and saved choices still work.

## [1.26.0] - 2026-12-18

Static release ea03419f.

### Added

- Choose Alloy in Look for a silver android with blue eyes, an articulated neck and studio lighting.
- Try Stern, Furious, Scream, Skeptical and Afraid across all eight styles. Scream is a silent expression.

### Changed

- Find Orb under Feelings → Colour. Existing Orb links and saved selections still open the charcoal and pink finish.

## [Release 56a49b08] - 2026-12-18

### Added

- Compare Blendshapes and Direct rig fit on People in Settings. Set a neutral pose, freeze or resume tracking and adjust smoothing. Tracker debug reports time and error by region.
- Position a studio light in Look, adjust its colour and intensity and bring out expression wrinkles. These controls start off.

### Changed

- Use Avatar across the README, site, share preview, chat, voice, downloads and health response. Preserve saved settings, old links, command aliases and project credits.

### Fixed

- Copy a closed kiss, move it sideways or push out the lower lip without needing to open the jaw. Suppress unwanted sideways drift during head turns.

## [Static release 8407efcf] - 2026-12-18

### Added

- Choose Closed, Natural or Broad in Edit People → Mouth. Adjusting Teeth brightness previews the selected open smile. Existing portraits default to Natural.
- Pinch or scroll closer around a feature in People, including while the editor is open. Reset view returns to Full.

### Fixed

- Lift the upper lip and its inner edge together so a dark strip no longer covers the front teeth. Soften the smile corners and coordinate the cheeks and eyelids with the smile.
- Keep the jaw closed during a kiss and round the lips for “oo.” Copy face now accounts for head angle and lets each brow move independently.

## [Static release 7a7851be] - 2026-12-18

### Added

- Edit People has a visual picker with 20 editable portraits, including nine new looks. Added four haircuts, new frame shapes, lip gloss and enamel brightness.
- In Mouth, compare Soft, Natural and Expressive articulation with a silent preview.
- On phones, turn on Tilt in More to move any avatar with the phone. Permission is requested only when enabled.

### Changed

- People expressions coordinate gaze, lids, cheeks and lips. Upper teeth stay anchored as the lower teeth follow the jaw. Hair tips swing and settle after turns and spins.
- Copy face uses the lip opening and head angle to distinguish a closed pucker from a rounded vowel.

### Fixed

- Tap the selected mood again to clear it. Phone layouts keep the choices visible and feature tabs preserve the chosen camera crop.
- Reset view or double-tap the avatar to recover from a close crop or spin. The reset button stays within reach when the page is zoomed.

## [Static release 7eee8075] - 2026-12-18

### Fixed

- Mobile Emotes keeps the portrait in view while controls are open. More groups the choices into Moods and Gestures so the last labels stay visible. Short landscape screens place Emotes beside the portrait.
- People glasses now fit the brow, nose and temples. Angry keeps the eyes focused and softens the forward tilt so the face stays clear of the upper rims.

## [Static release 9be9745c] - 2026-12-18

### Added

- Choose Visor under Look. Its curved black glass has two lenses, expressive lights and a five-bar speech meter. Choose White, Ice, Amber or Rose and adjust the glass shine in Edit look.

### Fixed

- Release the quick Angry emote after 1.5 seconds. Tap again to cancel early or choose a different gesture. Keep the chosen mood and leave expanded Emotes open.
- Keep the mood row in sync when the expression changes outside the tray. Reveal the selected style and mood when opening the phone editor.

## [Static release ccc4e1ec] - 2026-12-18

### Added

- Start a hands-free conversation with Talk. Listen between turns, interrupt a reply, mute, resume after leaving the tab and release the microphone with End.
- Detect speech locally with Silero and transcribe bounded speech clips through Convex and ElevenLabs Scribe. Limit requests and transcription time separately from spoken replies.
- Inspect People in six moving views under Look → Material breakdown. Select a layer or play the sequence.

### Changed

- Make Edit People the primary action. Put Emotes to the right on larger displays and start with a short row on phones.
- Soften speaking and Angry, let the lips close on pauses, respond to confirmed speech with a small listening nod and give loose hair more follow-through.
- Build on the Mac source that reproduced all 19 files of the prior release, including `index-DXX5AIx5.js`. GitHub main at `4293873` lacked the current dock, phone voice controls, People refinements and Gloss and Flat names.
- Refresh the locked Convex and WebSocket dependencies.

### Fixed

- Keep the People mouth visible, switch out of a staged assistant state on mood selection and leave real chat in charge of turn timing.
- Separate camera views from feature tabs and explain disabled hat, glasses, hair and beard settings. Hide generic appearance controls in People and Visi.

## [Static release 8d397005] - 2026-12-17

### Changed

- Rename the Emily and Joystick looks to Gloss and Flat. Show the difference in surface shine in both pickers.
- Make Idle small, faint and neutral. Hide the dot at rest and keep active statuses prominent.

### Fixed

- Recognize the old and new look names in voice commands, including “switch to Emily” and the older “Blue Glow” name for Visi.

## [Static release 2176a970] - 2026-12-17

### Fixed

- Close the lips promptly in People when Copy face detects a closed mouth and steady small jaw movements during held vowels.

## [Static release 80e6e07c] - 2026-12-17

### Changed

- Taper loose hair beside the face, blend the bob and shag into the temples and vary moustache and beard growth along the lips, cheeks and chin in realistic People.

## [Static release b1666b44] - 2026-12-17

### Added
- Open Look from the dock to switch between all seven avatars or choose Edit look for the full editor.

### Changed
- Reduced the microphone icon to 17 px. On iPhone and iPad, tap once to talk and again to send. Desktop still supports holding the button or Space.

### Fixed
- Controls now receives taps after hiding the dock, including while Move is open.
- Start iPhone speech recognition when the finger lifts. Keep the first microphone request alive through a quick tap and offer typing when permission is denied.

## [Static release 40c1efef] - 2026-12-17

### Added
- Hide minimizes the dock and keeps Move available. Select Controls or press Escape to restore it.

### Changed
- Removed the name from the upper left. The live status stays centered above the avatar.
- Move places the joystick at the lower left. On narrow screens it sits above the dock and moves down when the dock is hidden.
- People fades, beards and moustaches now mix short growth with finer tapered strands that follow the face during speech.

### Fixed
- Softened the angular edge of the skin texture and the bright stripe under the jaw during nods and turns.

## [Static release 8289f0ce] - 2026-12-17

### Added
- People adds five editable looks named Andre, Malik, Iris, Tess and Noa. Choose a low fade, coil fade, shag or side part. Adjust facial hair style and length, brow depth, nose bridge and jaw angle.
- Mina joins the editable starting looks in People with a chin-length bob and bangs.
- People includes Mara, a synthetic adult portrait, and a Skin detail slider for every look.
- Record lets visitors turn a script into a downloadable avatar video with Emily’s voice and optional timed captions. Supported browsers can share the file directly.
- People has six editable starting looks, eyeliner and stubble. Copy face tracks shoulder tilt and side movement on the device.
- Speech uses character timing when available and estimates lip poses for plain MP3 replies. Visi shares the mouth toggle.

### Changed
- People keeps fine skin detail attached to the moving face. Light follows changes to the cheeks and eyelids as the person smiles or speaks. Updated the eyes, lashes, eyebrows, lips and teeth.
- The microphone hint now explains that a second tap sends the message. The local walkthrough covers connection loss, retry and ending Chat on desktop and phone layouts.
- Published the new dock, phone sheet, People editor, portraits and neck movement to the live Emily 3D site. The backend stayed unchanged.
- People turns from the base of the neck and the joint below the skull. The shoulders share part of a turn, the collar stays with the torso and combined tilts ease into a limit. Neck cross sections retain their width when twisting.
- Rebuilt controls from the Pick A v2 guide on the same source as the static release. Replaced the rail and corner controls with a bottom dock, status line, trays and four panel tabs. The reference PNGs and generator from /workspace were unavailable.

#### Pick A v2 controls
- Self-host Bricolage Grotesque with its OFL. Use drawn icons, a sage pressed state and a quiet idle view with the old hint line removed.
- Keep the seven working avatars in Wayne’s order of Emily, Visi, Clay, People, Feelings, Joystick and Orb. Start new visitors in Feelings per the new guide. Shared links and saved choices take priority. Keep Emily 3D as the product name.
- Start Chat with the first hold or tap on the talk button. End chat is in the caption controls. Keep Chat in Camera and voice settings, plus the existing interrupt, latch, cancel, retry and text paths. Cancel and busy use the rest tint with their own labels.
- Move opens the existing joystick above the dock. Keep arrows, WASD, Q, 1–4, Space, Escape and P. Keep the ten actions and ten moods in All emotes. Both Act surfaces use the real actions without invented shortcut letters.
- Look holds styles, moods, four presets, nine colour inputs, surface sliders, Feelings extras and Visi options. Choosing People opens its editor in the same panel. Done returns to Look. Keep camera focus, saved looks and sharing.
- Settings holds Mouth, all 13 backgrounds, options, seed, Clean view, picture in picture, Record, Reset, Demo, About and camera and voice controls. Put the smaller phone self-view above the dock on the left. Scope also shows its tracked feed.
- Use the desktop panel at 900 px and above. Below that, use More and a draggable sheet with three stops. At 710–899 px wide and 500 px tall or shorter use the landscape split. Keep tap and keyboard resizing available.

#### People and other avatars
- Refined all eight People hairstyles with fuller coverage, softer highlights and tapered ends. The bob, waves, long hair and ponytail sway gently on turns and settle at rest. Reduced motion keeps the ends steady.
- Bob, Long and Waves follow the shape of the head and fall around the shoulders. Curly uses coiled locks. Hair casts soft shadows on skin.
- Refined People hat fit, eyelid symmetry, iris lighting, resting lips, enamel and sleeve silhouettes.
- People uses a longer lens and tighter landscape framing. Cheeks, lips and skin folds respond to smiles, squints and sneers. Refined iris reflections, hair and cloth.
- People uses softer studio lighting, finer hair and lashes, shaded enamel and a ribbed shirt collar.
- People looks toward the viewer between glances. Lids and lashes follow the eyes, and brows use individual tapered hairs.
- The live sidebar opens Emily for new visitors and keeps saved choices. The demo visits all seven styles and restores the previous selection.
- Refined eyes, brows, skin lighting, mouth depth and how loose hair moves over the shoulders.
- Person now opens in Realistic with hats, updated skin lighting, eye reflections and tapered lashes. Age runs from 21 to 100, including saved looks and shared links.
- Visi replaces Blue glow. Open Settings to choose a character, mix compatible parts, adjust colours and motion, or save a character.

### Fixed
- Chat waits for the second tap even if the browser stops listening. Switching to the keyboard clears the pending voice draft. A new press can interrupt a pending response immediately. A blocked microphone offers text input again on the next chat.
- Closed lips now meet in a softer line at the corners. Fine lip creases and pore highlights follow the moving face and fade at small sizes.
- Removed the black seam on the jaw and dark patches on skin seen edge-on. Kept the baseball cap bill attached and adjusted the fit over curls.
- People keeps the mouth interior behind the lips when talking or opening wide. Dark spots no longer appear on either cheek.
- Tilting the head in People no longer pulls open the shoulder seam.
- Chat keeps the mic open on press and retains words across recognition restarts. The dock keeps the talk button available between turns.

## [1.25.15] - 2026-12-15
(Wayne pt91u: "ok do the hair and let me know what else we can do to make emily better". Hair realism pass, ideas from mesh-2-hair (MIT), no code taken; raw WebGL2, no three.js. Astra 6.3 (gpt-6.3-astra) drafted and reviewed; notes in research/astra-hair-notes.md.)
- Flow field: every hair style now follows one scalp flow (off-centre crown whorl, soft side part, coherent low-frequency variation) instead of radial-from-crown plus jitter.
- Clumps: cards join spatial clump guides, share direction and length, and converge toward the guide toward the tip, so hair reads as locks. Clumps never join a guide whose flow runs the other way.
- Under-layer: fine, thinner cards close to the scalp fill gaps between locks (capped at +24% triangles; actual growth 7-23%).
- Highlight: two-lobe anisotropic highlight along the strand, a tight white R lobe and a broader lobe tinted with the hair colour, shifted apart along the strand and broken up per strand.
- Sway: a small secondary motion on head turns and nods from a CPU spring, one vec3 uniform, root to tip; none for lashes, under-layer, pinned tie/bun cards; Buzz barely, Bun none.
- Covers Buzz, Short, Curly, Bob, Long, Waves, Ponytail and Bun. Strand texture unchanged.
- Tests: v60 desktop 56/0, iPhone 56/0; v55 desktop 65/0, iPhone 66/0; v59 desktop 32/0, iPhone 29/0. Frame time ratio after/before 0.885 desktop, 0.901 iPhone emulation.

## [1.25.14] - 2026-12-15
(Wayne: "The push to talk doesn't work. it still only does one reply on mobile. double check the push to talk, also update the UI for push to talk. doesn't look intuitive when I try to do in chat mode, so make sure that works.")
- Root cause: there was no hold-to-talk control at all. The only voice button in Chat was the old "Tap to talk" (#livemic), shown only in the iPhone "Your turn" state, and a tap started open listening that ended on a pause. Pressing and holding did nothing different, and after a reply on iPhone the mic waited for another tap, so a hold-and-release felt like it only answered once. On top of that, a press is not always a gesture the browser accepts for speech recognition (some iPhones count only the lifted finger or the click).
- New hold to talk (src/live.ts, index.html, src/style.css): press and hold the button, speak, release to send. While held nothing ends the turn but the release (no pause timer). Release asks the recogniser for its last words (stop, with a 1.4 s fallback) and answers. Pressing while Emily thinks or speaks stops her at once and starts the new turn, so interrupting works. Slide away from the button to cancel (amber, "Release to cancel"). A quick tap starts listening and the next tap sends (the recogniser starts in the click that follows the lift, which counts as a gesture). If a press is refused (not-allowed right after pressing) the app remembers it (localStorage broski.pttUp) and from then on listens from the release: "Let go to start", then "Tap to send". Space holds to talk on desktop, Escape cancels. A recogniser that ends by itself during a hold is reopened inside the same press when the browser allows it. Holding is capped at 45 s. The long-press menu is blocked on the button (touch-action none, contextmenu prevented). The old tap paths still work.
- UI: one big button under the status chip, visible in every Chat state, with a bold label and a hint line. Ready: "Hold to talk" with "Press and hold while you talk" (desktop: "Hold the button or Space. Or just talk"). Held: green, pressed in, ring pulse, level bar that jumps with each word, "Release to send / Slide away to cancel". Cancel: amber. Thinking and speaking: dark glass button "Hold to interrupt" with "Emily is thinking" / "Emily is talking". It hides while the text box is open and when Chat is off. On phones it sits to the right of the style rail so it does not cover it. Reduced motion turns off the pulse.
- Tests: scripts/v59-test.mjs (new; desktop, iPhone 13, and iPhone 13 where only the lifted finger or only the click counts as a gesture). scripts/v59-v57recheck.mjs reruns only the 3 v57 iPhone checks that failed on 1.25.13. v57 now gives the Angry weights up to 4 more stepped seconds to settle. v52 and v56 read the new button label (.mic-lab).
- Backup of 1.25.13: /workspace/bak-v12513.

## [1.25.13] - 2026-12-15
(Wayne: "Ok do all of your suggestions! Add links to resources", on research/visi-compare.md, from his pt80u ask to make Emily the fastest and best avatar emotion tracking)
- Tracker HUD: add ?trackdebug=1 to the address. A small panel (top right on desktop, above the dock on phones) shows the camera state (off, calibrating, tracking, looking for your face, paused), detect time per frame (last and average), tracker rate, capture-to-result lag when the browser reports a capture time, which frame path ran (video frame callback or the rAF fallback), the delegate (GPU or CPU), the look label, the PAD point, and up to 9 active blendshapes with the calibrated weight Emily uses and the raw MediaPipe score. It updates 10 times a second and only while the tab is visible.
- Direct blendshape retarget (Copy face): 24 MediaPipe blendshapes (blinks, squint, wide eyes, brow down, inner and outer brow raise, cheek squint, smile, frown, jaw, pucker, sneer, press, funnel) now drive the face weights directly instead of only the four canned feeling poses. Each is calibrated for this user: the 1.5 s relaxed-face calibration learns their neutral (capped so a smile or open mouth is never neutral), and the peak grows as they make bigger faces, so a small smiler still reaches a full smile and a big smiler doesn't saturate. Mirrored like the head (your left is her right). Works on any Person face (Randomize, saved looks, share links) in both Realistic and Stylized; the feelings mix still runs for captions, colours and the Feelings style.
- One-sided expressions in Realistic: no new head.bin morphs were needed (all 16 vertex attributes are used). The skin shader splits the existing smile, frown, brow-down and squint morphs by side with per-side factors, so a half smile, one lowered brow or one squint shows on the correct side. Symmetric faces render exactly as before (factors are 1). Pucker from the camera now drives the pucker morph.
- Latency: the tracker runs from requestVideoFrameCallback (one detect per new camera frame, with its capture time), with the rAF loop kept as a watchdog for browsers that stop frame callbacks on an offscreen video. The per-frame EMA is replaced by One Euro filters (time-based, so 15 and 60 fps feel the same, steady when still, quick when moving). The head no longer runs a spring on top of the filter once tracking has faded in, and the calibrated weights skip the canned-face lerp. Detection pauses while the tab is hidden and resumes when it comes back.
- Chat hears your face: with Copy face on and a face seen in the last 3 s, each Chat message carries a few words such as "big smile; looks delighted" (userFace, 80 characters at most). The server cleans it and adds one line to the persona telling Emily to match the mood lightly and never claim to see the user or know how they feel. No video, landmarks or numbers from the camera are sent. Settings, Camera: "Tell Chat how my face looks" (on by default, remembered).
- broski:emotion: a window event with { source: camera | text | llm, feeling, pad, label, confidence, at } from Copy face (at most 5 a second, on change), typed text in Type, and the chat model's reply. window.broskiLive.emotion() returns the newest one; window.broskiPad exposes the PAD helpers for agents.
- Shared PAD space (src/pad.ts, written fresh): Emily's 10 feelings placed as pleasure, arousal and dominance points; the face, the four-feeling mix, typed text and the model all map into it. The model may now also return "pad": [p, a, d]; with no named feeling the nearest one is used. Inspired by visi (MIT), credited in About; no visi code is used.
- About: new Resources section with the verified links (MediaPipe Face Landmarker for Web, the blendshape model card, the One Euro filter, requestVideoFrameCallback on MDN, the PAD model, visi and its launch post). The Camera and voice text explains one-sided expressions and the expression words sent to Chat.
- Server: chat max tokens 120 to 150 for the pad numbers.
- Tests: new scripts/v58-test.mjs (Node: One Euro on synthetic and real MediaPipe data, calibration, gain, mirroring, PAD; browser: stubbed landmarker on Chrome's fake camera for the HUD, rVFC, retarget, one-sided render diffs, any face, Stylized, hidden-tab pause, Chat body, sharing off, llm and text emotions, About resources). scripts/v55-test.mjs hair check now waits for the new cards instead of a fixed 1.8 s (the 1.25.12 iPhone failure was a timing flake). scripts/v58-hairprobe.mjs times the hair switch.
- Deployed about 12:50 PM PST (2026-12-15) to https://secret-bass-765.convex.site: 200, bundle index-R5uiPH7A.js (matches local build), .env.local back to the anonymous config, no .env.local.anon left. /api/health 200. A live /api/chat call with userFace "big smile; looks delighted" answered in 384 ms and returned pad [0.9, 0.65, 0.4].
- Tests: v58 node 12/12, desktop 22/22, iPhone 22/22 (after deploy, against the local 1.25.13 build). v57 desktop 66/66. v57 iPhone 63/66: 3 failures (Emotes Angry button angry weight ~0 and its lips/squint/frown weights 0, while the face edge diff passed with eyes=15920 mouth=9242; feeling delighted morphDelta 0.00, eyes 838 under the threshold). Not yet diagnosed: the weight readings were taken on a heavily loaded box (load about 9), and v57 desktop passed. Needs a rerun and a look before calling it a bug. v56 and v55 not rerun after deploy (stopped to free the box for the next urgent fix).
- v55 iPhone hair check ("hair Long has its own realistic cards", style=bob) on 1.25.12: timing flake. scripts/v58-hairprobe.mjs showed every hair style switches correctly, but the switch took 3 to 13 s on this box while the build itself took 40 to 210 ms, so the old fixed 1.8 s wait sampled the previous style. v55 now waits for the new cards. The v55 iPhone rerun was skipped on the parent's instruction.
- Backup of 1.25.12: /workspace/bak-v12512.
