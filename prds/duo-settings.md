# Duo settings

2026-12-24. The original feature is in [Duo view](duo-view.md).

## Problem

Wayne wants pinch, placement and an Auto option in Duo view, clearer settings in Look and Interact, lines on the stage, and head tracking as easy to start as in [Alcove](https://alcove.alstroemeria.ca/?bananas). It has to work with every avatar and with the phone flat, a quarter open, half-folded or folded.

Measured in the release before this one:

- Spreading two fingers 2.5 times wider made the avatar 7% smaller in Flat and 7% bigger in Half-folded. Pinch moved the viewer, so size barely changed.
- The fold line sat 42 px too low in Safari with one tab open, and 66 px too low with a row of tabs. The plan said 18 to 22 px, which came from published numbers. Safari on the simulator corrected it.
- With the camera on, touch did nothing.
- The settings were 14 controls in one 645 px list.

## Poses

| How you hold it | What you see |
| --- | --- |
| Closed | One window. The Duo bar shows icons only. |
| Flat | One window across the whole inner screen. |
| Quarter, 135 degrees | The avatar stands on the fold. The lower half is the floor. |
| Half, 105 degrees | The same, for a phone standing on a desk like a laptop. |
| Sideways and folded | A book. The avatar has one page. The dock, Duo bar, captions and Call controls move to the other. |

Safari 27.3 doesn't tell a page how the phone is folded. It has no viewport segments and no device posture. The Duo bar shows a fold button on the inner screen that steps through Flat, Quarter and Half. Turning the phone sideways changes a fold into the book by itself. Browsers that do report the fold skip the button.

The motion sensor sets the fold angle only. It can't choose the pose, because an open phone held upright reads the same as a folded one.

## Touch

| Touch | Camera off | Camera on |
| --- | --- | --- |
| One finger | Look around | Move the avatar |
| Two fingers | Move the avatar | Move the avatar |
| Pinch | Size, 40 to 200% | Size, 40 to 200% |
| One finger in Place | Move the avatar | Move the avatar |

Trackpad pinch and the mouse wheel change the size. In Place, arrow keys move, plus and minus size, and Escape leaves.

## Decisions

- **Auto** draws the avatar once into a 256 px buffer, reads what it covers and solves for size and height with the real projection. It is on for new visits and plain `?duo=1` links. It measures again when the style, hat, hair or screen changes. Moods and gestures leave it alone. Any pinch, drag or slider turns it off.
- Auto keeps clear of the Duo bar and of two-line statuses such as Copy face. Captions cover the bar without changing the size.
- **Fold position:** `outerHeight` gives the real screen on iPhone Duo. `screen.height` keeps the closed size. All of Safari's bars sit above the page on the inner screen, so the fold is half of `outerHeight` minus the bars.
- **Links:** `duoX` joins `duoY` and `duoSize`. Old links open as saved. Fold line and posture stay on the device. Embeds stay unchanged.
- **Stage:** Glow, Dots, Lines, Off. Lines is the default. The grid is one floor that runs on behind the upright half, so the lines run straight through the crease when Fold angle is right. Sila keeps its own room.
- **Drift** sways the view slowly without a camera. Reduced motion keeps it still.
- **Settings:** one set of controls moves between Look, Interact and Preview, so the three can't disagree. Size, Up / down, Left / right, Fold line, Posture and Fold angle sit under Fine tune.
- Keep faces and buttons 20 px clear of the fold on each side, as iOS does.
- Copy face with its preview showing moves the Duo bar to the right, or above the preview when there is no room.

## Page sizes in Safari

Measured in Safari 27.3 on the simulator, except the two marked with a star, which WebKit published for 27.1.

| Pose | Width | Height with one tab | With a row of tabs | Without toolbars |
| --- | --- | --- | --- | --- |
| Closed, upright | 382 | 580 | | 618* |
| Closed, sideways | 594 | 368 | | 406* |
| Open, upright | 669 | 867 | 819 | 902 |
| Open, sideways | 951 | 585* | 537 | 620 |

The inner screen is 669 x 951. Upright, the fold is 475.5 px from the bottom of the screen. Sideways, it is 475.5 px from the left.

## Checks

- `node scripts/duo-math-test.mjs`: 405 laptop and 540 book positions, plus the fold line at the measured page sizes.
- `node scripts/duo-test.mjs http://127.0.0.1:4173/`: 13 groups in Chrome with simulated touches and a stand-in camera. Every style, Auto in five poses, touch, keys, links, Preview, Look and Interact, six screen sizes, Copy face, captions, Call and reduced motion.
- Safari 27.3 on the iPhone Duo simulator: closed, closed sideways, flat, quarter, half and book. No drawing errors.
- Nine other suites passed on the production build. Outside Duo view, Gloss, Flat, Clay, Feelings, Visor, Baymax, Lumi, Alloy and People match release `ffb7ad13` pixel for pixel on desktop and phone. Visi differs by 8 of 255 at most. Sila was not compared.
- Wayne checked pinch and head tracking on an iPhone on 2026-12-23: feels right. Not checked: the folded poses on a real iPhone Duo, and a browser that reports its fold on a real phone.

## Release

2026-12-24 00:49 UTC. Live in static release `334d0442-bb8d-4f32-a60d-fe3b91eab165`, from commit `3efb6a5`. It replaces `ffb7ad13`. 66 of 67 files plus `/` and `/admin` match the build on mybot.wtf. Cloudflare still serves an older `apple-touch-icon.png`; the server has the right one. All 13 Duo groups, the zoom test and the embed test passed on mybot.wtf.

## Next

1. Wayne: Try the folded poses on a real iPhone Duo and see whether the lines run straight through the crease.
2. Agent: Fix what you find.

## Duo resources

**Apple's rules and tools**

- [Designing for iPhone Duo](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo): The official design guide: poses, the fold, the cameras, controls on the side.
- [WebKit: Safari 27.1](https://webkit.org/blog/18486/webkit-features-for-safari-27-1/): Page sizes per pose, and the two fold features, both off by default.
- [iPhone Duo tech specs](https://support.apple.com/en-us/148588): Screen sizes, pixel density, both front cameras.
- [Preparing your app for iPhone Duo](https://developer.apple.com/documentation/technologyoverviews/preparing-your-app-for-iphone-duo): Native app guide. Good for how Apple treats the fold.
- [Device Hub in Xcode](https://developer.apple.com/documentation/xcode/device-hub): The iPhone Duo simulator. Installed here with iOS 27.3. Its buttons fold and turn the phone.
- [Apple Design Resources](https://developer.apple.com/design/resources/): Apple's own templates.

**Demos to learn from**

- [Alcove bananas](https://alcove.alstroemeria.ca/?bananas): Your pick. Start head tracking sits on the stage, the floor dots run past the fold, and drag still works without a camera.
- [Alcove Aeron](https://alcove.alstroemeria.ca/?herman): The same stage with the Herman Miller chair.
- [Folding Holo Stage](https://tukikagesakuramichi-gif.github.io/holo/): Your example. Fold guide line, straight-line check for the angle, left and right mirroring.
- [DuoTriDi](https://openmagia.com/om3d/duotridi/): Readable source, guided setup and a debug view.
- [DuoGhost](https://duoghost.jimhasadhd.fyi/): Works on any screen with a front camera. Also a reflector mode.
- [DuoGhost window example](https://duoghost.jimhasadhd.fyi/examples/window): The whole trick in under 70 lines.
- [Duholo](https://willrigby.github.io/duholo/): Dotted stage across both halves.
- [Prasant Lokinendi's Aeron post](https://x.com/psantloki/status/2134032660855218304): The post that started this.

**Code**

- [unit92/duoghost](https://github.com/unit92/duoghost): MIT. The cleanest web reference for the fold and the projection.
- [heyobi/tinyfolk](https://github.com/heyobi/tinyfolk): MIT. Swift. A character that looks back at you.
- [tukikagesakuramichi-gif/holo](https://github.com/tukikagesakuramichi-gif/holo): No licence. Read only, copy nothing.
- [willrigby/duholo](https://github.com/willrigby/duholo): No licence. Read only, copy nothing.
- [worachetdee/grid-room](https://github.com/worachetdee/grid-room): No licence. Read only, copy nothing.

**Fold features on the web**

- [Viewport segments on iPhone Duo](https://iphoneduobestpractices.com/web/viewport-segments): Fold positions measured in Safari on the simulator. Our fold fix uses these numbers.
- [Testing a website on iPhone Duo](https://iphoneduobestpractices.com/web/testing): Simulator setup.
- [Video.js on iPhone Duo](https://videojs.org/blog/iphone-duo-web-development): A player with its controls on the lower half.
- [MDN: Viewport Segments](https://developer.mozilla.org/en-US/docs/Web/API/Viewport_segments_API): Where each half sits on the page.
- [MDN: Device Posture](https://developer.mozilla.org/en-US/docs/Web/API/Device_Posture_API): Folded or flat.
- [W3C Device Posture](https://www.w3.org/TR/device-posture/): The standard.
- [Microsoft: segments in CSS](https://learn.microsoft.com/en-us/dual-screen/web/css-viewport-segments): Two-screen layouts.
- [Chrome device mode](https://developer.chrome.com/docs/devtools/device-mode): Fakes a folded phone on a laptop.
- [Playwright emulation](https://playwright.dev/docs/emulation): Screen sizes for automated checks.

**Head tracking**

- [MediaPipe Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker/web_js): The tracker Avatar already runs.
- [MediaPipe source](https://github.com/google-ai-edge/mediapipe): Apache 2.0 project behind it.
- [Johnny Lee's head-tracking demo](https://www.youtube.com/watch?v=Jd3-eiid-Uw): The 2007 original: a screen as a window.

**Design files**

- [iPhone Duo UI kit in Figma](https://www.figma.com/community/file/1697990666476089699/iphone-duo-ui-kit-design-system): By Carlos Custodio, CC BY 4.0. An unofficial kit with 50 screens at all three sizes. Use Apple's guide when they disagree.
