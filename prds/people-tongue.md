# People tongue and mouth

2026-12-22

Open a People mouth and there was a flat red shape painted behind the teeth. It couldn't leave the mouth. Wayne sent seven close-ups and asked for a realistic tongue, two ways to stick it out, and better lips and mouth.

The reference photos, mockups and test captures stay off GitHub. Save captures to `/tmp`.

## What the photos showed

- A tongue leaves over the lower teeth, rests on the lower lip and droops under its own weight.
- It is widest just past the lip and narrows to a rounded tip. A shallow groove runs down the middle.
- Fine pale bumps cover the top. The edges and tip are smoother and redder.
- The wet film breaks into small highlights. It never reads as one smooth shine.
- At rest it spreads to fill the lower teeth and sits in shadow.
- The lower lip rolls out under it and its lining looks wet.

## What changed

- `src/person-tongue.ts` builds the tongue as a mesh from the posed lips in every frame, so it follows the jaw, smile and lip sliders.
- `src/person-mouth-shader.ts` draws its surface. It also redraws the roof, cheeks, throat and lower teeth.
- Inner lips look wet as they part. The tongue shades the lip and chin under it.
- Act has **Tongue out** and **Playful tongue** for People. The basic one drops the jaw and holds still. The playful one grins, wags and winks.
- Saying "stick your tongue out" or "wiggle your tongue" also works in Talk. Other styles treat those words as normal speech.
- The Mouth tab has five new sliders: Mouth shine, Tongue length, Tongue width, Tongue tip and Tongue color. Moving one holds the tongue out for a moment so the change is visible.

Stopping an action keeps the selected mood. Speech pulls the tongue back in.

Five keys are added to the saved look. Older links open with 50 for each and gain the new mouth.

## Checks

- `node scripts/people-tongue-test.mjs <port>` checks 432 poses, an old link, both actions, voice commands and the controls at 320, 390 and 1280 px.
- `node scripts/people-tongue-closeup.mjs <port> <out> [view ...]` saves matched close-ups. Beards, thin and full lips, side views and slider extremes are included.
- Mouth, smile, speech, lip, Copy face, portrait, nose, eye, embed, editor and per-setting tests pass on a production build.
- `people-feature-test.mjs` failed once in six runs on the final build, with other browser tests running beside it. The cause was found later: it compared frames before everything had loaded. See [People lips, teeth and smiles](people-lips-and-teeth.md).
- On a Mac at 2560 by 1626, the median frame took 9.3 ms with the tongue out. The released build took 8.8 ms with an open mouth.

## Limits

- `alloy-test.mjs` and `people-hair-test.mjs` fail the same way without this change. Two of the three Alloy frames compared match the released build exactly. Delighted varies between runs on both builds.
- Copy face does not track the tongue.
- Agents can't choose the new actions in chat yet. That list is in `convex/http.ts`.
- Wayne checked Tongue out and the sliders on an iPhone on 2026-12-23: looks good.

## Release

2026-12-23 16:36 UTC. Live in static release `95d9ebd4-1391-4116-be21-c5a29909591a`, from commit `628534c`. It replaces `737d260d`. All 67 files plus `/` and `/admin` matched the build on the server. The tongue, mouth and embed tests passed on mybot.wtf.
