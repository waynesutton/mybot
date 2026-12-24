# New expressions

2026-12-24

Wayne sent a sheet of six expressions, each drawn once as concept art and once as a 3D model, and asked which ones the app was missing. The picture stays off GitHub.

## What we already had

- The closed smile is **Soft smile**.
- The open grin is **Delighted**.

## What changed

- **Amazed** is a new mood: raised brows, wide eyes and an open mouth that turns up at the corners. Startled still covers alarm.
- **Indignant** is a new mood: the brows drop, the eyes stay open and the lips push out around a short "oh". Angry, Stern and Furious are unchanged.
- **Puff cheeks** is a new action in Act for People. It lasts 2.6 seconds and the air moves from side to side. Tap it again to stop.
- **Wink** on People now brings a grin, a lowered brow and a raised cheek on the winking side. It lasts 1.4 seconds, up from 0.75. Other avatars keep the short wink.
- In Talk, say "look amazed", "be indignant", "look offended" or "puff out your cheeks". "Amazed" used to play Startled.

Moods has 23 choices. People has 17 quick actions in rows of five, six and six, so Sleep stays in view on small phones.

Speech and Copy face take the mouth back at once. Visi shows Delighted for Amazed and Angry for Indignant.

## Checks

- `node scripts/people-faces-test.mjs <port|url>` checks the poses, timing, stopping, release, speech, Copy face, two other styles, voice commands and both trays at five screen sizes.
- `node scripts/people-faces-closeup.mjs <port|url> <out>` saves matched pictures on five portraits and a three-quarter view.
- `scripts/people-smile-test.mjs` and `scripts/mood-poses.mjs` failed after Robin became the starting portrait, because Robin's lips rest slightly apart. Both now close the lips before they look for a stuck mood.

## Limits

- Chat can't choose the new moods or Puff cheeks by itself. That list is in `convex/http.ts`.
- Copy face doesn't show puffed cheeks.
- Not checked on a real phone.
