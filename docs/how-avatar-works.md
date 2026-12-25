# How Avatar draws a double blink

Follow one gesture from a button to a frame, then see which parts of a conversation need Convex.

## Run the editor

With Node.js 22 and npm, follow [Run locally](../README.md#run-locally). Open Gloss and choose **Act → Double blink**. Leave Copy face off so you can see the gesture on its own. You can try this without a microphone, camera or backend.

The [35 moods](../shared/moves.ts) include ten that you can select or request by name, including Confused and Sleepy. The dock, inspector and Duo list moods alphabetically. In People, **Act → Bite lip** and **Act → Pout** play briefly and return to the selected mood. Copy face can move individual features without selecting a mood. [Camera signals and limits](../prds/copy-face-and-moods.md) covers nose motion, gaze, lower lip movement and cheek puff.

![Two shutters halfway closed at 40 ms. The blue curve peaks at 80 and 368 ms.](blink.svg)

Open [the interactive figure](blink.html) from your checkout. GitHub displays the HTML source. To run it from the repository root on macOS, use

```sh
open docs/blink.html
```

Press **Reset**, then **Next** to step through each change. Use the arrow keys on the slider to move one millisecond at a time. The shutters show the input to the renderer. Each style draws its own eyes.

## Trace one frame

1. [The editor](../src/main.ts) builds the buttons from `WHEEL_GESTURES`. Selecting Double blink calls `pick`, then `fire`, which passes `doubleBlink` to `scene.toggleGesture`. Tap again while it plays to cancel it.
2. [The scene](../src/engine.ts) records the start time. Each frame, `gestureDelta` passes elapsed time to `blinkPulse` twice. Each pulse spends 40% of its time closing and 60% reopening.
3. At 40 ms, the first pulse is halfway through closing. The second hasn't started. The larger value, 0.5, goes to both `blinkL` and `blinkR`.
4. The engine combines the gesture with other motion. A stronger blink can keep a lid closed. The Gloss shader reads the resulting values through `uBlink`. In `eyeDist`, squint also narrows the opening.

| Gesture time | What the shutters do |
| --- | --- |
| 0 to 200 ms | Close by 80 ms and reopen by 200 ms. |
| 200 to 280 ms | Stay open for 80 ms. |
| 280 to 500 ms | Close by 368 ms and reopen by 500 ms. |
| 500 to 550 ms | Stay open until the action ends. |

If a blink ends too soon, check both pulse lengths and the gesture duration. Changing the duration alone changes when the engine stops playing the clip. It leaves the two peaks in place.

## Follow a spoken reply

1. [The detector](../src/detector.ts) runs in the browser. During hands-free Talk, it identifies speech so the app can send an utterance to `/api/stt` for transcription. Type skips this step.
2. [Convex HTTP actions](../convex/http.ts) handle `/api/chat`. A [web lookup](../convex/search.ts) can return references alongside the answer.
3. [The voice player](../src/voice.ts) requests audio from `/api/tts`. When the response includes character timings, the player uses them to time mouth movements. See [speech shapes](../src/speech-shapes.ts) for the mapping.
4. The browser draws the speaking avatar. [Record](../src/clips.ts) combines the rendered frames and audio locally. Generating a hosted voice for a script still sends the text to the voice service.

## What leaves the browser

| Feature | Data path |
| --- | --- |
| [Copy face](../src/camhub.ts) | MediaPipe processes camera frames locally. [Camera mapping](../src/mimic.ts) separates gaze from head movement. People also checks a small [local mouth sample](../src/tongue-cue.ts) for visible front teeth and tongue extension. Chat can receive an expression description if enabled. |
| [Call and Duo](../src/call.ts) | [Convex](../convex/calls.ts) helps the browsers connect. WebRTC carries microphone audio and a data channel carries the look, gestures, moods and face weights. The other browser draws the face. |
| [Guest memory](../convex/memory.ts) | A browser cookie identifies the guest. Convex stores saved facts. Optional Supermemory ranking requires host setup and guest consent. |
| [Agent Rooms (removed)](../prds/agent-rooms.md) | The host browser ran a conversation with a house guest or an approved MCP guest. Hosts could interrupt and share a seven-day replay. |
| [Embed](../src/embed.ts) | The iframe loads site assets and renders the shared look locally. It skips chat and media capture. |

## Check your setup

If gestures work but hosted chat fails, check `VITE_CONVEX_SITE_URL` in `.env.local`. Use your development deployment's HTTP **.convex.site** address. Restart Vite after editing the file. The [development proxy](../vite.config.ts) forwards `/api` to that site and uses its quotas. Keep service keys in Convex.

See the [stack and versions](../README.md#tech-stack) and [backend setup](../README.md#connect-your-own-backend).
