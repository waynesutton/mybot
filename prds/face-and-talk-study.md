# How film faces talk, and what People should copy

2026-12-25 06:45 UTC

Our mouths hit the right letters, but the rest of the face sits still while they do it. In the film clips the brows, eyelids, upper lip and head all move with each thought. People moves the jaw and rounds the lips, and most of the upper face waits for a mood change.

This is a study and a change list. No app code has changed.

## What I looked at

Wayne sent three phone recordings of an animated film playing on a TV, all near 24 frames per second. They stay private and out of this repo.

| Clip | Length | What it shows | Useful for |
|---|---|---|---|
| IMG_9953 | 5.6 s | One man talking to camera, no cuts | Speech, brows, blinks, pauses |
| IMG_9951 | 15.9 s | A woman goes from shock to a scowl, then listens, worries, leans in and turns | Reactions, listening, fast turns |
| IMG_9952 | 5.7 s | Mostly out of frame. A man in side view for about a second | A side view of teeth and squint |

I went through IMG_9953 frame by frame and IMG_9951 in sheets of stills. Then I ran all 653 frames through MediaPipe Face Landmarker 0.10.14, the same tracker and model Copy face uses. It found the face in all 135 frames of IMG_9953. For comparison I ran it on 224 frames of our own faces from an earlier local render.

What limits these numbers:

- MediaPipe learned from real faces. It got the woman's opening scowl wrong: her brows are clearly down, and it scored them as raised. I trust the stills over the scores there.
- The captions are cropped and I had no transcript, so I haven't matched mouth shapes to exact words.
- The sound includes the film's mix, recorded by a phone. TV audio delay could shift the timing by a few frames.
- The local render has quiet lines, scripted for a sleepy, still face, with a smaller jaw than Talk uses. Compare which parts move. Don't compare how far the jaw or head goes.
- Scores run from 0 to 1. Mouth gap and width are measured against the distance between the outer eye corners.

## How the film faces work

**The upper lip works without the jaw.** From 2.46 to 3.00 seconds the man shows his upper teeth with his jaw almost shut. On his left side, upper lip lift scores 0.61 to 0.91 while jaw opening stays under 0.12. In IMG_9951 the woman's upper lip reaches 0.93 and her lower lip 0.86 as she bares her teeth.

**Loud doesn't mean wide.** One of his loudest moments, at 4.63 seconds, has an almost closed mouth (gap 0.03). One of his widest, at 1.88 seconds, lands on a quiet frame (gap 0.24). Matched frame for frame, mouth gap and loudness have no real link (correlation -0.05). The best match has the mouth about two frames early, near 80 ms, and even that is weak (0.30).

**Mouth width moves as much as height.** His mouth width swings by 50% of its middle value between the 5th and 95th percentile. It narrows from 4.38 to 5.17 seconds and stays narrow for about 0.8 seconds while the opening changes underneath.

**A pause is acted.** At 2.04 seconds the lips seal and stay sealed for about 0.4 seconds. The mouth pulls a little to one side. The raised brows hold through most of it, then drop before the next words. The new phrase starts with a new face.

**Brows follow the thought.** Over 5.6 seconds his brows go up, hold for about 1.5 seconds, drop in about 0.25 seconds, stay low for the serious part, then rise again as he looks down. One brow often leads. The gap between sides reaches 0.58 at the 95th percentile.

**Blinks hide a change of gaze.** He closes his eyes three times: at 0.54, 3.33 and 5.38 seconds. Each one covers a shift in gaze, and the first and last also cover a head tilt. The first lasts about 0.25 seconds and the second about 0.17. In IMG_9951 the woman closes her eyes at 12.68 seconds as she swings round to face front.

**The head carries the phrase.** He covers about 20° of turn, 18° of nod and 25° of tilt in 5.6 seconds. He settles into a tilt and holds it for a phrase, then moves to the next one.

**A big reaction arrives in layers.** This is the first second of IMG_9951:

| Time | What changes |
|---|---|
| 0.00 to 0.08 s | Teeth bared, lids low. The eyes start to open first |
| 0.13 to 0.25 s | The mouth opens to a round "oh" and the head lifts |
| 0.25 to 0.42 s | The mouth is already closing. The eyes reach their widest at 0.42 |
| 0.54 to 0.63 s | Round lips snap to bared teeth in about two frames. The head drops forward |
| 0.71 s onward | The eyes narrow and the scowl holds, with small mouth changes |

**Listening is a performance too.** While the woman listens her lips stay shut with an uneven half smile. She closes her eyes for about a third of a second, and her brows ease down before they lift again.

## How ours works today

| Part | Film | People while talking | Where |
|---|---|---|---|
| Jaw | Follows the sound, slightly early | Follows the letter timings, scaled by loudness, 25 ms early | `lipTrack` in `src/speech-shapes.ts` |
| Upper lip lift | Up to 0.91 | No speech control. The local render measured 0.01 and 0.18 at most | `LipPose` has jaw, round, stretch, press, bite and tongue |
| Lower lip drop | Up to 0.86 | No separate control | Same |
| Mouth width | Swings 50% | Base width fixed at 0.105. Rounding and a small stretch change it. The local render measured 14% and 28% | `computeWeights` in `src/engine.ts` |
| Lip closure | Sealed on closures and pauses | Good. M, B and P find the quiet spot in the audio | `sealTime` in `src/speech-shapes.ts` |
| Pauses | Pressed lips, held look | The jaw returns to rest | `lipTrack` |
| Brows | Change every phrase | Set by the mood. Talk adds nothing. The local render measured 0.01 at most | `src/engine.ts` |
| Left and right | Uneven | Speech drives both sides the same | `src/engine.ts` |
| Blinks | On a gaze or head change | Random, every 2.2 to 5.5 s, 0.2 s long | `src/engine.ts` |
| Gaze | Moves with the thought | Steady eye contact with small random shifts every 0.6 to 2.4 s | `src/engine.ts` |
| Head | About 20° each way | Follows phrases and loud words, at 55% size for portraits: about 1.3° of turn, 1.4° of tilt and up to 6° of nod. This leaves out the idle wander, which adds up to 7° of turn with no link to the words | `src/talk-motion.ts` |
| Mood change | Eyes first, then mouth, then brows | Every part blends at the same speed | `src/engine.ts` |

We already have good pieces to build on. `src/reaction.ts` moves the eyes 105 ms before the head, which matches what the film does. The lip seals are solid. The upper lip already lifts for Bite lip, so the mesh can do part of this.

### Copy face

The camera filter is fast enough. I ran the film readings through the same filter settings, and brows, jaw, lips and blinks came out 8 to 25 ms late with nearly full strength. Leave it alone.

The problem is what we never read:

- MediaPipe reports upper lip lift, lower lip drop and dimples for each side. `CAMERA_KEYS` in `src/mimic.ts` skips all of them, so a sneer, a snarl or bared teeth with a closed jaw gets lost.
- A wide-eyed scowl can turn into Startled. Angry needs the tracker to see lowered brows. It missed them on this drawn face, so check a real one before changing anything.
- Calls send 30 face values in a fixed order and drop any message with a different count. New values need a versioned message, or an older open tab will stop copying your face.

### Client API

The [live guide](https://mybot.wtf/docs/api.md) says it plainly: links can set a style, mood and background, embeds are silent, and nothing outside the page can control a running avatar. Apps can't send speech, visemes or face values. Inside the page, `setVoiceSource`, `setFeeling`, `perform`, `setTracking` and `setRawFace` already do this work. Any new face controls should settle there before we promise them to anyone else.

## The change list

Ordered by how much of the gap each one closes. People are meant to look real, so copy the film's timing and use much smaller movements. Nothing starts until Wayne picks.

### First batch: Talk

1. Agent: Add upper lip lift and lower lip drop, left and right, to the People face. Use them for F, V, S, SH, EE and strong words. The mesh has no spare vertex attributes, so build on the lift Bite lip uses in the shader. This is the largest piece of work here and the biggest visible gain. Check teeth, lipstick and beards on every skin tone.
2. Agent: Give each spoken phrase its own brow pose. Raise on questions and emphasis, lower on serious lines, hold through the phrase and let one side lead. The current mood sets the limits.
3. Agent: Tie blinks and gaze to speech. Blink when the eyes or head change direction and at the end of a phrase, and look away briefly before a longer reply. Keep a slow random blink as a fallback.
4. Agent: Loosen the jaw from loudness. Let the sound decide the shape, let loudness adjust it a little, and start vowels about 60 to 80 ms early. Keep the lip seals and real silences exactly where they are. Tune this one by ear, because the film's timing evidence is weak.

#### First batch is live

Released to mybot.wtf on 2026-12-25 after Wayne watched the before and after. All four changes work in Talk and Record on People.

- `src/speech-shapes.ts` gives each sound an upper lip lift and a lower lip drop. `src/person-real-shaders.ts` moves the rims, up to about 3 mm. M, B, P and W keep the lips together.
- `src/talk-face.ts` plans the whole reply from its words and timing before it plays. Each phrase holds one brow pose. Questions raise the brows, and lines with words such as "no" or "careful" lower them. The word list is English only.
- Blinks land where a phrase ends or the eyes move, at least 1.1 seconds apart. A reply longer than 5 seconds starts with a short glance away. The random blink fills long gaps.
- Vowels reach the halfway point about 60 ms before their letter. Soft words open the jaw 27% wider on the test reply.

Still, sleep, dances and Copy face switch the brows and glances off. Reduced motion skips the glances. Calls keep their old upper face because a call sends loudness without words. Other avatars share the new jaw timing in Talk.

The test reply is 14.6 seconds of saved ElevenLabs audio, rendered with the same portrait, light and camera. On the film tracker, outer brow lift rose from 0.03 to 0.28. The upper lip only rose from 0.01 to 0.03, so the tracker barely sees a lift that is clear by eye. Sealed frames stayed at 17. The largest jaw step between frames went from 0.25 to 0.29, during "Ha ha ha".

Ten portraits with beards, lipstick and light to deep skin held up in close-ups from two angles. `scripts/talk-face-test.mjs` checks the plan, the lip shapes and the real renderer. Not tested: a live conversation, a phone, Safari.

That release still closed the lips on the silent B in “debt” and “subtle.” The [follow-up release](silent-letters.md) fixed it in Talk, Type and Record.

### Second batch: more life

5. Agent: Act the pauses. Press the lips, hold the look, then change it just before the next phrase. Released. See [how pauses work](#pauses-hold-a-look).
6. Agent: Hold rounded or wide lips across neighboring sounds, so the mouth stops resetting on every letter. Released. See [carried lip shapes](#lips-carry-a-shape-across-sounds).
7. Agent: Add slight unevenness to speech. Give each portrait a favorite side so it reads as a habit.
8. Agent: Stagger mood changes. Eyes first, mouth about 50 ms later, then head and brows. Released. See [mood order](#moods-arrive-in-order).
9. Agent: Try larger head movement in Talk, near double today's turn and tilt. Hold a tilt for the whole phrase. Released. See [head movement](#the-head-follows-each-phrase).
10. Agent: Give the listener more to do: a slow blink, a brow shift and a faint uneven smile. Released. See [the listening face](#listening-while-you-talk).

#### Pauses hold a look

Released to mybot.wtf on 2026-12-25 for Talk and Record on People, after Wayne watched the before and after.

- A gap of 0.28 seconds or longer counts as a pause. The brows used to drop when a sentence ended. Now they hold until 0.22 seconds before the next word, then the next look arrives.
- Lips press together lightly and draw to one side. A question barely presses. A line ending in an exclamation mark leaves a small smile, unless the line is firm or the mood is stern.
- The head keeps its tilt through the pause and changes side with the new look. A blink covers the change when the last one was long enough ago.
- The last look stays for half a second after the final word, then fades.

A held press stays below 0.2. At about 0.35 and up, the edge of the upper lip folded near its corners in close-ups. `src/talk-face.ts` plans the hold, `src/talk-motion.ts` keeps the tilt and `src/engine.ts` puts both on the face.

On the saved 14.6-second reply, jaw movement matches the version without holds on every frame. Sealed frames stayed at 18. Calls still have no words to plan from, so they hold nothing. Not tested: a live conversation, a phone, Safari.

#### Lips carry a shape across sounds

Released to mybot.wtf on 2026-12-25 for Talk, Type and Record, after Wayne watched the before and after.

- Consonants such as T, L and K take their rounding or width from the vowels on both sides. S, F and TH give up less. M, B, P and W keep their own shape.
- The final silent E in words like "gone" and "choose" no longer pulls the lips wide. "The" and "maybe" still say theirs. The rule covers English spelling only.
- Nothing carries across a stop longer than 0.16 seconds.

On two saved replies of ordinary speech, the mouth changed between wide and narrow 46 times instead of 54. On the older test reply it went from 49 to 45. Lip closures landed on the same frames. `src/speech-shapes.ts` holds the rule and `scripts/people-motion-test.mjs` checks it.

#### Listening while you talk

Released to mybot.wtf on 2026-12-25 for People in voice Talk, after Wayne watched the before and after.

- A faint smile builds on one side once speech is confirmed. The next turn uses the other side.
- A pause brings a slow blink, shut for about a third of a second. The brows ease down with it, then lift. Blinks stay at least 3.6 seconds apart.
- The microphone level already used by the Talk button drives it. Nothing new is recorded or sent.
- Stern and sad moods do not smile. Still, sleep, dances and Copy face switch it off.

It needs the hands-free microphone. Typing, calls and the browser speech fallback have no level to follow. `src/listen-face.ts` holds the timing and `scripts/listen-face-test.mjs` checks it, with a saved voice standing in for a person. Not tested: a real microphone, a phone, Safari.

#### Moods arrive in order

Released to mybot.wtf on 2026-12-25 for People, after Wayne watched the before and after.

Before this, the brows, lids and a frown all reached halfway in 0.07 seconds. A smile got to the mouth 0.07 seconds before the eyes. Confused, Unsure and Thinking moved part of the face in a single frame.

| Part | Halfway to the new mood |
|---|---|
| Eyes | 0.07 s for lids, 0.13 s for a glance, 0.22 s for a smile |
| Mouth | 0.13 s for a frown, 0.27 s for a smile |
| Brows | about 0.27 s |
| Head | 0.42 to 0.55 s |

- The settled face is the same as before for every mood checked, and nothing overshoots on the way.
- A glance is quicker, and the head turns after it.
- Copy face, camera blends and a tapped Scowl still move the whole face at once. The other bots keep their timing, except that Alloy eases into the three moods that used to jump.
- `src/mood-order.ts` holds the timing. `scripts/mood-order-test.mjs` checks all 35 moods when given a port.

#### The head follows each phrase

Released to mybot.wtf on 2026-12-25 for Talk, Type and Record on People, after Wayne watched the before and after.

The first count missed the idle wander. It turned the head further than the phrases did, often the other way, so the turn had little to do with the words.

- Each phrase has one turn and one tilt, and the head holds them through the pause. Questions tip the head. Firm lines face the viewer. Cheerful lines turn it.
- The sideways wander drops by 80% while a planned reply plays, then comes back.
- A scowl keeps most of its steady stare. Reduced motion keeps the small sway. Calls and the other bots are unchanged.

| Saved replies | Before | After |
|---|---|---|
| Tilt, side to side | 5° to 6° | 9° to 11° |
| Turn, side to side | 11° to 13° | 14° to 17° |

The ranges come from two saved replies in Calm, on the same clock before and after. `src/talk-face.ts` picks the angles, `src/talk-motion.ts` moves the head and `scripts/talk-face-test.mjs` checks both.

### Third batch: Copy face, calls and API

11. Agent: Read upper lip, lower lip and dimples in Copy face and send them to the new controls. Needs item 1.
12. Wayne: Record a wide-eyed scowl and bared teeth in Copy face on your phone, so we can see whether the brow problem happens on a real face.
13. Agent: Fix the scowl reading if your test shows it.
14. Agent: Send the new values in calls with a version number, and keep older tabs working.
15. Agent: Update both API guides after each release. Draft a public format for speech and face values as a separate proposal.

### Leave alone

The lip seals, the audio clock sync, the camera filter and the timing in `src/reaction.ts`.

## How we'll know it worked

1. Agent: Save one ElevenLabs reply with its letter timings outside the repo. Render it before and after each change with the same portrait, light and camera.
2. Agent: Run the same tracker on both and compare upper lip, brow, width and blink timing. Upper lip and brow should stop reading as zero.
3. Agent: Rerun the existing speech, lip, teeth, call and Copy face tests.
4. Wayne: Watch the before and after side by side and choose. A face can score better and still look wrong.
