# Silent letters in Talk and Record

2026-12-25 07:41 UTC

In [three Talk replies](../research/person-avatar.md#silent-letters-in-real-talk-replies), Laura and George pronounced “debt,” “doubt,” “subtle” and “receipt” correctly. The mouth closed for all eight silent letters. Both voices gave the silent B in “doubt” and the spoken B in “buy” 27 ms each.

## Scope

Recognize common silent B and P spellings in English before making mouth shapes. Apply the same rules to provider timings and estimated speech. Keep every letter and timestamp for captions, brows and blinks. Leave the audio, controls, permissions, camera tracking and API unchanged.

## Verification

1. Agent: Reproduce the unwanted closures with the original timing data. Check whole words, inflections, punctuation, short spoken consonants and zero-length cues.
2. Agent: Replay all three saved replies with the original and revised People renderer. Check the eight silent letters and ten spoken B and P sounds. Keep recordings and frames outside the repository.
3. Agent: Check Talk and Record, text timing, real pauses and Stop. Run the build, speech tests and client guide checks.

## Local results

2026-12-25 07:50 UTC. Compared the People renderer from `f3ac3b0` with the fix on `d3ab1d5`. The browser replay used the original recordings, letter timings and a controlled playback clock. All eight false closures disappeared. All ten spoken B and P sounds still closed the lips. Sampling the motion at 24, 30 and 60 fps gave the same counts.

Only the mouth animation skips the silent cues. With estimated motion and no audio levels, it holds the preceding vowel through the silent letter. The rule covers “debt,” “doubt,” “subtle,” “receipt” and common forms. It leaves other spellings alone.

Record produced an MP4 with all five caption lines from George’s reply. The build, API guide tests, motion tests, phrase tests and 140 portrait views passed. The interruption test expected device speech after a simulated voice error. The default configuration uses captions. With device speech enabled in the test tab, the test passed. No service settings changed.

## Live on mybot.wtf

2026-12-25 08:01 UTC. Static release `a4db0482-6f19-49ac-87a4-161a208459be` replaced `98398055-2528-4f4b-89bd-0ec59226bb37`. I reproduced all 91 files of the previous production build, then added the change in `src/speech-shapes.ts` and the People speech paragraph in `src/about.html`. The live API guide still lists 33 moods. The two local moods and other pending edits stayed out of the release.

2026-12-25 08:04 UTC. I verified all 91 files and four entry URLs on the origin and on [mybot.wtf](https://mybot.wtf/?style=person). The site links to the correct versioned Apple icon. The unversioned URL still serves an older cached icon.

I replayed the three saved Talk replies through the live renderer before and after the upload. All eight false closures disappeared and all ten spoken closures remained at 24, 30 and 60 fps. Stop cleared each replay. The live face test passed and Record made an MP4 with all five caption lines intact. No backend change or GitHub push.
