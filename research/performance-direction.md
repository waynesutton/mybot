# Directing an avatar performance

2026-12-25. For people and agents who script Demo, Record, Type replays or a promo video. The timing comes from our own [film face study](../prds/face-and-talk-study.md).

## Before you write

- Take mood and move IDs from [`shared/moves.ts`](../shared/moves.ts). Check `only` for moves that belong to one style.
- Record takes one script of up to 240 characters and keeps the mood that is already on. It cannot change mood partway.
- A look link can set the style, mood and background. It cannot play a move from Act.
- Talk and Record already plan brows, blinks and pauses for People. Leave those out of a script.

## Plan the beats

Write one row for each change: the words that cue it, the mood or move, how long it holds, and what carries into the next row.

1. Cue a change from a word or a pause. Voices run at different speeds, so a time in seconds drifts. Demo has fixed scenes and can use seconds.
2. Make one main change at a time. A new mood on People takes about half a second to reach the head, so a new style, mood and gesture inside that time hide each other.
3. Let the eyes go first. A mood on People already moves the eyes, mouth, brows, then head. Don't add a glance to imitate it.
4. Hold the look through a pause. In People, a gap of 0.28 seconds or more keeps the expression, and the next one arrives 0.22 seconds before the next word.
5. React when the meaning changes. A nod on every word reads as a tic.
6. In a short video, show one or two ideas. Let the face carry them before the script explains them.
7. With reduced motion on, drop head and body moves and keep the moods. Demo does this.

## Review it three times

1. Watch with the sound off. Can you tell what the avatar feels and when it changes?
2. Listen without the picture. Note the stressed words, the pauses and the ends of lines.
3. Watch with sound. Does each look land on its word?

To compare two versions, change one thing and keep the voice, portrait, light, camera and length the same.

## When the lips look wrong

| What you see | Where to look |
|---|---|
| Off by the same amount all the way through | The start time. Bluetooth headphones can add delay too. Talk is in `src/voice.ts`, Record in `src/clips.ts` |
| Fine at first, then further off | The clock. Talk follows the audio element and Record follows its audio context. Compare the voice and clip lengths |
| One word is wrong | That sound's mouth shape in `src/speech-shapes.ts`, or a [silent letter](../prds/silent-letters.md) |
