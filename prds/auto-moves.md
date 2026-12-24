# Auto and the list of moves

2026-12-24

Wayne asked for avatars that know every mood and move in the app and use them by themselves in Talk and on calls. New moves should reach both without a second list. Auto is on by default and can be turned off.

## One list

`shared/moves.ts` holds 33 moods and 30 moves. Each entry has a name, a hint that tells the chat model when to use it and, where needed, the one style that has it. The buttons in Act and Moods, spoken commands, the chat instructions in `convex/http.ts` and the reactions in a call all read this file.

Before this, five places kept their own copy and the chat model knew 13 moves and 10 moods.

### Add a move

1. Add it to `MOVES` in `shared/moves.ts`.
2. Add its length to `LENGTHS` in `src/engine.ts`. The build fails until you do.
3. Draw it in `gestureDelta`, or in `dance` for a loop.
4. Run `node scripts/auto-test.mjs <preview url>`.
5. Deploy Convex before the static site, so the model hears about it first.

Baymax and Lumi draw their own Act buttons, so a new move for either needs one there too.

## Auto on

- **Talk:** the page sends its style and the setting. The server looks up what that style can do and the model picks one move and one mood for each reply. A dance or a breath stops after 8 seconds. A strong mood such as Scream clears when the reply ends.
- **Calls:** when your friend talks for a while and pauses, your avatar nods, tilts its head or listens. It leans in during a long story. It waits at least 6 seconds between these. While the camera is following your face, it leaves this to you.
- **Your words on a call:** open call settings and tap **React to my words too**. Say “do a head bob” or “I love this song” and your friend sees the move. Chrome does the recognition on the device. The code never falls back to an online speech service. A pause of 0.7 seconds ends a sentence, because Chrome never marks one as final on the device. The words are English only, and the button is hidden in browsers that can't do this.

Cry, Bashful, Flirty, Smitten, Amazed, Indignant, the [ten newer moods](ten-moods.md) and Sleep only happen when someone asks.

## Auto off

Talk works as it did before Auto, with small gestures and the ten everyday moods. On a call, only the moves you tap play. For a head that stays straight, turn on Still. It works with Auto on or off and leaves the bot smiles, winks and blinks.

The switch is in Edit → Act, in the Act tray and in call settings. The browser remembers it. The tray hides its copy while Stop is showing, because small screens have no room for both.

## Not covered

- Agent Rooms keep their own ten cues in `shared/rooms.ts`.
- A call sends moves, not moods. With the camera on, your face sets the mood.

## Release

Live on December 24, 2026 in static release `fd0c7d9c`, from commit `6314f68`, with the Convex backend deployed first. On mybot.wtf the chat model picked Bounce for “My favourite song just came on the radio!” and Baymax waved on a call between two pages. Not tested on a physical phone or between two people.

## Checks

`node scripts/auto-test.mjs <preview url>` checks the list, Talk with a stubbed model, and a WebRTC call between two pages.
