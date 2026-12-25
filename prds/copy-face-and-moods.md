# Copy face and ten new moods

2026-12-24 21:56 UTC

## Goal

In People, someone looking sideways, pouting or puffing their cheeks should see the same movement without pressing Act. Someone directing a character should be able to pick any of the ten expressions in the December 24 moods backlog.

## Scope

2026-12-24 22:21 UTC. Sort the 33 mood labels alphabetically in the dock, inspector and Duo. Keep every button the same size within each grid, including the final row. Preserve the IDs and detection order.

The ten additions are Confused, Sleepy, Excited, Bored, Laughing, Proud, Relieved, Worried, Disgusted and Unimpressed. Each gets a named pose and a spoken command. Keep automatic mood inference separate from deliberate expressions.

Use the same camera stream and neutral calibration in both tracking modes. Separate eye movement from head turns, lower lip roll from protrusion, and nostril motion from rigid head movement. Keep speech in control of articulation. Avoid interpreting an open mouth alone as a tongue. Keep video processing local.

## Acceptance

Exercise neutral, action, release, missing data, rotation and speech. Check the full tray on desktop and phone sizes, toggle and release, voice commands, shared looks and visible differences between poses. Record what still needs a physical camera.

## What the camera can see

| Motion | What was missing | How People responds |
| --- | --- | --- |
| Eye direction | The camera path read blinks and squints but dropped all eight look scores. | Mirror each eye's horizontal and vertical scores. Use the open eye in a wink and keep gaze separate from head rotation. This does not locate a point on the screen. |
| Sad lips | Both corners could already turn down. A frown could suppress the lower rim lifting. | Keep the frown while a separate lower lip movement pushes the lip forward. |
| Lower lip bite | The camera treated a roll as a reason to cancel a pout. Only speech used the bite shape. | Look for a lower lip roll, or a sustained strip of enamel above the lower lip with a small opening. Reject a wide jaw, smile, pucker and tongue. A 32 × 16 sample stays on the device and clears after each read. Tooth contact is an estimate. |
| Puff cheeks | Act could inflate both cheeks. Copy face dropped the puff score. | Use cheek puff and the change in lower face width relative to the upper face. Suppress a puff during a smile, pucker or open vowel. |
| Tongue out | The app's Face Landmarker categories end at nose sneer. Mouth opening alone is ambiguous. | In People, check a small local patch below the lip for sustained contrast with the surrounding skin. Light, lip color, facial hair and occlusion can confuse the estimate. Act still gives a deliberate tongue gesture. |
| Nose | Sneers and inhale flares were already in the renderer. There was no independent movement of the tip. | Measure the tip relative to the bridge and the distance between the wings after undoing head motion. Reduce the effect as the face turns. |

## Nose movement during speech

The bridge stays comparatively still. The soft tissue at the tip can dip as the upper lip moves during speech, especially in people with an active depressor septi nasi. A smile can widen the nostrils without pulling the tip down by the same amount. In a study of 50 people, the base widened in 46 smiles and the nostrils flared more in 48. The study compared rest and a full smile. It did not measure a displacement per syllable.

The portrait uses a small dip for rounded vowels and jaw opening, lateral movement at the nostrils during smiles, and a one-sided upper lip lift for a sneer. These are animation choices. They do not assume a fixed rhythm or a universal distance. The breathing control keeps its own motion.

## Limits

A single front camera cannot confirm tooth contact or see a hidden tongue. The local check looks for a tongue extending down beyond the lip. It does not follow a sideways tongue, distinguish left and right cheek inflation or measure eye contact. The ten new moods are available on request. Visi uses its own nearest expressions. Models without mouths show cues through the parts they can move.

## Local checks

2026-12-24 22:25 UTC

The production build showed all 33 names in alphabetical order in both grids. At seven viewport sizes from 320 × 568 to 1280 × 800, each button matched the first button in its grid. Selected labels fit, including Unimpressed. The dock ends with Unsure, Warm and Worried, and the inspector ends with Worried alone. Duo keeps None above the sorted list. The browser suite passed 740 phone checks and 222 desktop checks, including dragging to Warm in the final row.

2026-12-24 22:17 UTC

The pose suite passed 336 checks across 14 looks. The camera replay suite passed 35 simulated poses. The signal tests covered both tracking modes at 15, 30 and 60 frames per second. The tray showed 33 choices at six viewport sizes. The built HTML and Markdown guides passed the ID check.

In a separate check, MediaPipe read the rendered portrait after a neutral calibration. It picked up the extended tongue, puffed cheeks, horizontal and upward gaze and a lower lip pout. An open mouth alone did not trigger tongue out. The downward corners were weak, small nose motion was faint and the rendered bite went undetected. A supplied lower lip roll did drive the bite pose. This checks how the model reads one rendered face. It does not measure accuracy on people.

Wayne tried the camera on the first build and reported that most movements worked, but the bite did not. The revised bite still needs a live human camera check.

## Sources

[Google's Face Landmarker output list](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/tasks/python/vision/face_landmarker.py#L49-L100) and [the 2022 blendshape model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Blendshape%20V2.pdf) explain why the tongue entry in the card cannot be assumed to be present in the app's results.

[Beiraghi-Toosi and colleagues (2013)](https://pubmed.ncbi.nlm.nih.gov/23674225/) describe tip movement while speaking in the study background. [Beiraghi-Toosi and colleagues](https://pmc.ncbi.nlm.nih.gov/articles/PMC4904138/) measured changes at the tip and sides of the nose during smiles.

## Bite lip and Pout

2026-12-25 00:44 UTC

Wayne tried the camera and reported that most movements worked, but biting the lower lip did not. The examples show two useful cues. The lower lip rolls under the upper incisors, sometimes to one side. In a sad pout the lower lip stays visible and comes forward, the corners drop and the inner brows rise.

Add two short People actions under Act. A tap or direct request should work without a camera. Keep both out of Auto, preserve all 33 moods and restore the selected mood after release. Keep speech and Copy face in control while active. Test the camera on the supplied examples where the face is visible, compare neutral, open, smiling and puckered mouths, and check the buttons on small screens.

## Release verification

2026-12-25 01:02 UTC

Static release `0a530c9f` on mybot.wtf preserves the age, search, admin and Pick changes from `25373914`. People → Act now includes Bite lip and Pout. Both play once, leave the resting look intact and yield to speech. Auto skips both. The camera guide and credits shipped with the editor.

The on-device reader looks for an inward lip roll or a narrow band of front teeth. With a generic neutral baseline, both modes picked up bites in references 1, 4 and 9. They missed 6, 8 and 11. The tracker found no face in 10. None of the three pout photos triggered a bite. These are still-image checks with repeated frames. They do not establish live camera accuracy. The manual action works even when the teeth are hidden.

Before upload, 756 phone and 222 desktop checks passed, along with 35 simulated camera poses. On production, both actions played, stopped, released and restored the selected mood. The two trays fit at 320, 375, 390, 844 and 1280 pixels. All 31 tested paths matched the build on each host, including the homepage films.

## Second camera retest

2026-12-25 01:25 UTC

Wayne still sees missed bites. The new photo shows a pronounced slope across the lower lip, clear upper front teeth and a fuller lip on the open side. Make the same pose visible in Copy face and Act. Check sustained inward movement against the calibrated lower lip, allow brief gaps in the tooth reading and test the response against speech, smiles, a pout and puffed cheeks. Keep the photos out of the repository.

### Local verification

2026-12-25 01:35 UTC

The upper lip now lifts over the front teeth. One side of the lower lip rolls in and the other stays full. Speech keeps the separate F and V motion. Copy face compares the two sides of the opening, the lower rim and its depth with the neutral face. A held bite can survive a missing frame.

With a generic neutral baseline, the same six earlier bite photos with a detected face went from three matches to five. Photos 6 and 8 now registered. Photo 11 still looked like a pucker to the tracker. Photo 10 had no detected face. None of the three pout examples triggered a bite. The new close-up guided the shape only.

A 640 × 480 virtual camera fed rendered frames through the app's camera stream, MediaPipe, calibration and renderer. At two face sizes the bite appeared and released. The replay used an avatar. Both tracking modes passed motion checks at 15, 30 and 60 fps. The browser checks covered 35 poses, five tray sizes and the transition between Puff cheeks and each mouth action.

2026-12-25 03:07 UTC

Wayne confirmed that Copy face caught the revised bite on his camera and approved the release. Bites with hidden teeth can still be harder to detect.
