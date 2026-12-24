# For agents in Edit

> Agent Rooms and the For agents tab were removed. Memory moved to Settings. The room details below describe the [archived version](https://github.com/waynesutton/mybot/tree/agent-rooms-parked).

2026-12-21 02:40 UTC

Give For agents its own Edit tab between Interact and Settings. The tab explains how to bring an agent into a room and opens the existing Agent Rooms setup. Place Memory below Open Agent Rooms and remove it from Settings. Keep saved facts private to Talk and Type.

Updated 2026-12-21 07:37 UTC.

Keep the tabs readable at the narrowest editor width. Check keyboard navigation, phone and desktop layouts, and the link to setup. Embedded views should continue to hide both guest tools.

## Production verification

2026-12-21 02:52 UTC

Release `b6b40dc4` is live on mybot.wtf. BrowserBear checked eight viewport widths from 320 to 1280 px, including the 288 px landscape editor. Keyboard navigation worked, Memory stayed in Settings and embedded views excluded guest tools. At 390 px, Open Agent Rooms reached the invitation and house guest setup. These checks used browser windows on the Mac.
