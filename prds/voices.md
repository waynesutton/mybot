# Voices

2026-12-24 06:22 UTC

Every avatar used one ElevenLabs voice, Jessica. Wayne asked for a few voices for men and women of different ages, a man’s voice on the men in People, and a small button to change it during Talk.

## How it works

`shared/voices.ts` lists 11 ElevenLabs stock voices. The browser sends a short id such as `brian` and the server looks up the provider’s id. Anything else gets the default voice. `ELEVENLABS_VOICE_ID` still replaces Jessica when a deployment sets it.

In People, `src/voice-match.ts` finds the closest starting portrait by face shape and age. Links and saved looks need no new fields. Portraits of men, and any face with facial hair, get Will, Chris, Brian or Bill by age. Other portraits have a voice each. Every other style keeps Jessica.

The voice button sits beside Mute in Talk. Settings has Change voice. Picking one plays “Hi, this is Brian.” and keeps the clip, so hearing it again uses no characters. A choice is saved per avatar in this browser.

## Limits

- ElevenLabs has no older woman among its stock voices. Sylvie, June and Simone use middle-aged ones.
- A Call between friends carries your real voice, so it has no voice button.
- Agent Rooms and the Demo lines keep their current voices.
- Shared links do not carry a chosen voice. The other person hears the match.

## Release

2026-12-24 06:51 UTC. Live on mybot.wtf in static release `0393b9d2`, with the matching Convex functions. Wayne asked for no commit, so the source is only in the working folder. A deploy from GitHub main would remove voices and the new People hair.

The previous live version was rebuilt first and matched byte for byte, so this release adds only the voice work. 67 of 68 addresses match the build. The home screen icon is still an old cached copy. All 11 voices returned audio from Eleven v4 Turbo.

The per-minute voice limit counts samples too. Someone who plays every voice within a minute sees captions until it resets.

## Checks

`node scripts/voice-match-test.mjs` covers all 32 portraits, their links, restyled and shaved versions, and the server’s voice list. `scripts/voice-picker-test.mjs` runs Talk, the list, samples, reloads and Settings at 320, 390 and 1280 px.
