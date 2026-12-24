# mybot.wtf

[![Five faces from the mybot.wtf launch film](public/og.png)](https://mybot.wtf/)

## About

[mybot.wtf](https://mybot.wtf/) is a demo app for talking to 3D avatars in your browser. Pick a face and watch it mirror your expressions or speak a reply. You can also call a friend.

[Read the docs](https://mybot.wtf/docs.html) · [Watch the 34-second demo](https://mybot.wtf/docs.html#launch-film)

## Stack

| Feature | Technology |
| --- | --- |
| Browser app | TypeScript, Vite |
| 3D graphics | WebGL2, GLSL |
| Face tracking | MediaPipe Face Landmarker |
| Voice | ElevenLabs, Silero VAD, ONNX Runtime Web |
| Chat and search | Convex AI Gateway, Gemini, Firecrawl |
| Calls and recording | WebRTC, MediaRecorder |
| Private memory | Convex, optional Supermemory |
| Backend and hosting | Convex, Convex Auth, Convex Static Hosting |

## Credits

- [Wayne Sutton](https://github.com/waynesutton) built mybot.wtf.
- [Joe Blau’s Broski](https://github.com/joeblau/broski) inspired the character shapes and gestures.
- [Alan’s 3D head](https://x.com/alanomrv/status/2134269013379432623) inspired Lumi.
- [Josh Kim](https://github.com/joshkim456/visi) created Visi.

The demo uses open-source software, including [Visi](src/visi/LICENSE) and [MediaPipe](https://github.com/google-ai-edge/mediapipe). This [repository](https://github.com/waynesutton/mybot) holds the full app.

[Full credits, sources and licenses](https://mybot.wtf/docs/credits.html)

## License

mybot.wtf is released under the [MIT License](LICENSE). Bundled third-party code, such as [Visi](src/visi/LICENSE), keeps its own license.
