# The selected avatar in conversation

2026-12-25 08:32 UTC

Wayne wants each selected bot or portrait to know its current look. A direct question such as “What color shirt do you have on?” reads a setting locally. A question such as “Would a scarf match what you’re wearing?” can reach chat without any clothing details.

Read the active avatar again on every turn. Give ordinary chat a short description of the current selection, its visible settings and available features. Keep the person talking to the bot separate from the selected character. Current settings take priority over earlier descriptions. Keep existing direct answers and edits local.

Exclude camera images, tracking data, saved slots and link contents. Keep the description out of web queries and saved memory. Check all selectable styles, edits, follow-ups and switching. Preserve Stop and End chat. Verify separately from the mobile web release.

## Local implementation

2026-12-25 08:51 UTC

Talk, Type and the WebView conversation use the same handler. It reads the look after any edits in the request and before Avatar reacts. Picking a character sends nothing on its own. A direct answer stays local. For other chat questions, the browser includes the selected voice, background, mood and settings for the active style. Copy face can change a mood and its colors, so the description omits those values while tracking. The existing face sharing switch still controls the optional expression hint.

The chat handler checks short fields against the selected style. It attaches `currentAvatar` only to the last user message for the AI Gateway, after search and private memory ranking. A saved agent name and user facts stay separate. No new database fields, public commands or permissions. A custom portrait that no longer matches a preset keeps its current settings without guessing a name.

The offline test covers 35 portraits and 13 bot looks, including Flat and Orb. It inspects the outgoing model request using a simulated gateway. Live AI answers still need verification after a separately approved Convex and web release.

2026-12-25 08:53 UTC

BrowserBear sent a typed question with Imani, changed the red shirt to navy, picked Mei and switched through all 13 bot looks in one conversation. The next request followed each change. The browser omitted the description for search. A simulated Copy face expression on Feelings sent neither the detected mood nor the resulting colors. Interrupt and End passed. The web build, Convex type check, search tests, 114 People controls and both API guides passed.

## Production release

2026-12-25 08:59 UTC

Wayne approved deploying both the chat handler and the site. Cover edited looks as well as presets. Use the current Customize values, including mixed colors. Check a custom portrait, a bot with changed options and a switch during the same conversation against the live model. Preserve the existing phone, WebView and People animation updates.

2026-12-25 09:07 UTC

Deployed the chat handler to production Convex and web release `7639ba3e` to mybot.wtf on top of `a8308752`. No schema or index changes. The origin matched all 91 files and four entry URLs. The public cache still has the previous Apple touch icon. A fresh request matched the unchanged icon at the origin.

The first AI checks showed that a combined question could get the right outfit or colors and skip the requested character name. The chat handler now checks for that omission when someone explicitly asks which character is selected. Search and saved memory stay separate.

All eight final responses passed in BrowserBear with the live Gemini model. Imani started in a red crew neck. An edit in Customize made a custom portrait with a teal V-neck and round gold glasses. Another edit switched the shirt to orange and the reply included the correct color code `#f58017`. In the same conversation, 2x identified its cobalt knit and glass front, then the ivory knit. Lumi reported a coral square. In another chat, Visi identified Lantern and the three custom palette colors. Gloss named the selected neck, eye and body colors correctly.

The live mobile check passed again at four simulated phone sizes. The test used silent audio and typed input. Physical iPhone and speech recognition checks were outside this run.
