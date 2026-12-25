# Keep Avatar visible while typing in Talk

2026-12-25 08:08 UTC

Wayne's iPhone showed the input and dock over an empty stage. The next screenshot showed a red shirt and a reply denying the avatar wore one.

Fit the face above the visible Talk controls as the keyboard opens, pans or closes. Preserve the user's camera, captions, Send and End chat. Keep other editor and recording layouts intact.

Answer “What color shirt do you have on?” and similar spoken or typed questions from the current People settings. Respect custom colors and edits. Leave questions about the user or other people alone. Keep look data on the device.

Check an iPhone-sized view with a simulated keyboard, including a pan that leaves zero bottom inset. Check the rendered face, an answer, keyboard dismissal and the normal desktop view. Verify the appearance tests, build and both client guides.

## Local verification

2026-12-25 08:21 UTC

The original handler missed the question and sent it to chat without the shirt color. The keyboard check also missed a fully panned page. The editor now checks the height lost to the keyboard separately from the space below the input. It measures the visible part of the canvas on viewport scroll and resize. A short landscape view puts the avatar beside the controls.

BrowserBear exercised hands-free Talk with silent audio and a simulated keyboard at 440, 390, 320 and 844 pixels wide. Imani answered “My shirt is red.” without a chat request. Stop, dismissal, draft retention, desktop layout and End chat passed. The appearance tests covered other colors, a custom color, undo and questions about other people. The build and both API guides passed. Physical iPhone testing and deployment remain open.

## Web release

2026-12-25 08:32 UTC

Wayne approved both Talk fixes for mybot.wtf. The starting release is `5b8a5165`. Keep the release separate from the work on general chat, other speech changes and the WebView controls.

2026-12-25 08:40 UTC

The live site changed during preparation. Rebuilt on WebView release `04045383` and deployed the two web fixes as `fea2a55c`. All 91 files and four entry URLs matched the build at the origin. The public cache still served an older Apple touch icon. The icon was identical in the previous build and this one.

BrowserBear opened the published app with Imani and a simulated keyboard. Her face stayed above the controls while typing. The exact question returned red, then navy after an edit. Neither answer needed chat. Four widths, Stop, dismissal, End chat and desktop passed again after the People animation release. A physical iPhone remains untested.
