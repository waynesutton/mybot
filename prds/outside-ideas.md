# Outside ideas we checked

2026-12-25. What we took from three outside suggestions, what we left, and why. Check here before looking at the same idea again.

## Sources

- The [Her demo](https://her.lookmom.art/) proposal, seven ideas for People.
- `mybot-performance-recommendations.md`. It covers acting and timing. It has nothing on frame rate or loading.
- `diko-ai-film-director-mybot-prd.md`, a review of [Diko](https://github.com/zhaidike123456ai-ux/diko-ai-film-director). Diko is a set of Chinese instructions for AI video tools with no app code. Its license file was removed on December 20, so copy nothing from it.

## Decisions

| Idea | Decision | Why |
|---|---|---|
| Steady sharpness on slow devices | Live | The old rule flipped between sharp and soft. See [the measurements](avatar-performance.md#sharpness-at-rest) |
| Guide for scripting a performance | Added | [One page](../research/performance-direction.md) with our own timing |
| Three-pass review and lip sync checks | Added | In the same guide |
| Warmer cheeks in a smile | Live | Wayne picked Subtle over a version about twice as strong. See [below](#warmer-cheeks-in-a-smile) |
| Moods that start with the eyes | Already live | [Released](face-and-talk-study.md#moods-arrive-in-order) on December 25 |
| Held looks in pauses | Already live | [Released](face-and-talk-study.md#pauses-hold-a-look) on December 25 |
| Several beats in one Record clip | Later, if asked | Record holds one mood per clip today. This is the one real feature in the two files |
| Audio clock, live face meters, neutral countdown | Already have them | Talk and Record follow the audio. `?trackdebug=1` shows the face values |
| Warmer shadow edge | No | People already does this for each skin tone |
| Curved pose blending | No | It needs a future camera frame, which adds delay to Copy face |
| Installing Diko, a storyboard editor or a director mode | No | Wrong tool, no license and more controls for visitors |

## Warmer cheeks in a smile

Released to mybot.wtf on 2026-12-25 in static release `a8a8acb7`. People only, in `src/person-real-shaders.ts`. Before this, cheek color stayed the same in every mood.

- The outer cheeks redden as the smile grows. Light skin shifts toward pink. Deep skin shifts less, toward red-brown. Faint smiles barely show it.
- Smile lines and raised brow lines keep some red as they darken. They used to darken as plain grey.
- Wayne compared the live look, this version and one about twice as strong, on six portraits and all 12 skin tones. The strong one started to look like make-up on light skin.

## If we build beats in Record

Keep it inside the Record dialog. Up to four lines share the 240 characters, each with an optional mood and move that the style supports. One line must still make the same clip as today. Closing or canceling restores the look. No new service, table or package.
