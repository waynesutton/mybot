# People lips, teeth and smiles

2026-12-22

Wayne sent ten photos of real mouths beside four captures of ours. Delighted, Smitten, Smile and Broad looked right on some portraits and unsettling on others. The teeth looked fake.

The reference photos, mockups and test captures stay off GitHub. Save captures to `/tmp`.

## What was wrong

- The scanned smile pulled the upper lip about 3 mm higher at the corners than in the middle. The lower lip was flat, then turned up sharply.
- Every portrait had the same teeth, with wide blurry gray gaps and flat tips.
- The upper eyelids dropped with the smile and the brows stayed low. That looked suspicious instead of happy.
- Smitten stared upward with wide eyes and a steep head tilt.

## What changed

- The upper lip runs almost level in an open smile. The lower lip is one arc below the teeth.
- `src/person-teeth-shader.ts` draws each tooth from its own outline in millimeters, so edges stay sharp in a close-up. Front teeth are widest, the ones beside them are shorter, canines come to a point and the back teeth fade into shade.
- A smile raises the lower eyelids and relaxes the brows. It keeps doing that during speech.
- Smitten looks at you with a small tilt. Broad opens a little less.
- Each of the 23 portraits in the code has its own smile, teeth and lips. Shuffle varies them too.
- Beard hairs on the far cheek no longer show through an open mouth.

## Second pass

Wayne sent eleven more photos the same day and asked for teeth options, better sliders and another look at the lips. Compared with those photos our front teeth were too wide and short, the row stopped early and nothing showed behind it.

- Front teeth are now taller than they are wide, and the side teeth reach further towards the corners.
- The lower row sits just behind the upper one in a smile.
- Gums rise in an arch over each tooth and come to a point between them.
- The border of the lips is sharper.
- **Teeth** is a new choice: Natural, Veneers, Worn or Braces.

## Third pass

Wayne found the upper teeth too long, even with the sliders at their lowest. The default upper teeth now end about 1 mm higher. At the small end, Teeth length shortens the teeth more than twice as far as before and Teeth size nearly twice as far. The gumline stays put, and the lower row follows so short teeth don't leave a hole.

## Fourth pass

The lower row looked gray and yellow beside the upper one. Both rows now share one enamel color, and the lower one only sits a little further into the shade. Teeth brightness and all four Teeth choices change both rows together. Braces has brackets on the lower row too.

## Fifth pass

2026-12-23. Wayne said Delighted and Smile were still terrible and sent three photos of real smiles beside a capture of Robin on mybot.wtf. Robin's eyes were wide open, her upper lip was a flat line with a point at each end, and a black gap sat under the teeth.

Aiming for a level upper lip was the mistake. In the photos the corners end 3 to 4.5 mm above the middle of the upper lip, and the lower lip rests against the edges of the upper teeth.

- The upper lip hangs in a soft curve. The corners now sit 3 to 5 mm above its middle on Natural.
- The lower lip rests on the biting edges and follows their arc. A Natural smile opens about 7 mm instead of 10.
- The lower teeth stay behind the lip in a smile. Raise **Lower teeth** to show them.
- Cheeks lift higher, and the brows rise about half as much as before.
- Large or round eyes raise the lower lid further, so Robin looks happy instead of startled. Small eyes keep the old amount.

In a full side view the corner of an open smile still looks dark, because the teeth are painted on a surface behind the lips. The gap is smaller than before.

## Sixth pass

2026-12-23. Even after the fifth pass, holding Delighted as the waiting face in Talk and Call felt off, and heavy eye squint plus tight cheek lift pinched the eyes and cast dark shadows under the cheeks. Wayne reviewed three rendered alternatives and picked Option B (candid soft smile).

- Talk and Call mode no longer hold Delighted as their default waiting face. Talk starts in calm, delays applying reply expressions until speech begins, and relaxes delighted replies to warm once speech finishes. Call clears Delighted on invite preview, room start, join, view change, face-tracking stop and hangup, and keeps transient camera smiles out of the serialized look.
- People Delighted now uses a softer candid smile (`smile: 0.85`, level chin, gentler Natural and Broad jaw openings and slight left-right asymmetry).
- Happy eyes rely on a direct lower-lid rise in the skin shader (tracked by the eyelid contact shadow) instead of heavy eye squint, keeping upper lids and brows relaxed across eye shapes.
- The cheek apple is wider and softer with gentler normal tilt, clearing the dark under-cheek shadows while keeping Alloy unchanged.

## Controls

The Mouth tab is grouped into Lips, Smile and teeth, Tongue, and Speech. It has the Teeth choice and twelve new sliders:

| Slider | From | To |
|---|---|---|
| Lip lines | Smooth | Lined |
| Lip edge | Soft | Defined |
| Lip tone | Light | Deep |
| Smile width | Narrow | Wide |
| Smile curve | Level | Lifted |
| Teeth size | Small | Large |
| Teeth shape | Round | Square |
| Teeth alignment | Natural | Even |
| Teeth length | Short | Long |
| Front gap | Closed | Wide |
| Gums | Hidden | Showing |
| Lower teeth | Hidden | Showing |

Moving a smile or teeth slider holds a smile for a moment. A portrait set to Closed parts its lips for the teeth sliders.

Thirteen keys are added at the end of the saved look. Older links open with the defaults, which are Natural teeth and no gap, and gain the new smile.

## Checks

- `node scripts/people-smile-shape-test.mjs <port>` reads the posed lips back from the graphics card. It measures Natural and Broad on every portrait: raised corners, a lower lip close to the teeth, a single lower arc and an opening within the range seen in the photos.
- `people-feature-test.mjs` used to fail now and then on a busy machine. It compared its first two frames before everything had loaded. It now waits for two equal frames, and still fails if they never match.

## Limits

- Wayne checked Delighted and the Mouth sliders on an iPhone on 2026-12-23: looks good. Not checked with a live camera.

## Release

2026-12-23 16:36 UTC. Live in static release `95d9ebd4-1391-4116-be21-c5a29909591a`, from commit `628534c`. It replaces `737d260d`. All 67 files plus `/` and `/admin` matched the build on the server. The tongue, mouth and embed tests passed on mybot.wtf.
