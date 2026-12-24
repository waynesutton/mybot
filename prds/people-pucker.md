# Pucker

2026-12-24

Wayne asked for a safe-for-work lip pucker for People in Act and sent two close-ups, one from the front and one from the side. The photos and test captures stay off GitHub.

## What the photos showed

- The lips gather into a short, tall cushion that pushes forward.
- Fine creases run in toward a small gap in the middle.
- The lower lip stays round. From the side, both lips stand clear of the chin.

## What changed

- Act has **Pucker** for People. It lasts 2.4 seconds: the brows lift, the eyes stay open and the lips push out, ease and push again. It plays as a duck face, with no wink or sound.
- Tap it again to stop. The mood you picked comes back afterwards.
- In Talk, say "pucker up", "pucker your lips" or "duck face". Other avatars treat those words as normal speech.
- Speech and Copy face take the lips back at once. The stronger shape belongs to this action, so vowels and camera tracking look the same as before.
- People now has 16 quick actions in rows of five, five and six. Sleep stays in view on small phones.

## Softer version

Wayne tried the first release on 2026-12-24 and asked for a subtler one. The extra lip shape is now 45% of what it was, the underlying purse is 85%, and the brows and head move less. At 25% it no longer read as a pucker. The strengths are in `src/engine.ts`, where `lipGather` and `mouthPucker` are set.

## Checks

- `node scripts/people-pucker-test.mjs <port|url>` checks timing, five moods, stopping, speech, Copy face, two other styles, voice commands and the tray at five screen sizes.
- Close-ups covered light and dark skin, thin and full lips, two beards, a three-quarter view and a profile.

## Limits

- Chat can't choose Pucker by itself. That list is in `convex/http.ts`.
- Not checked on a real phone.
