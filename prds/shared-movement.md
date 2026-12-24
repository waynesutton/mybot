# Shared movement

2026-12-24

Wayne asked which Visi settings or actions would suit the other bots, then picked all three suggestions: Still, heads that follow the voice, and Lean in.

## Still

A switch at the top of Edit → Act, for every bot.

- It stops swaying, breathing, glancing, bouncing, following the pointer and drifting colours. State poses hold instead of looping.
- Blinks, moods, actions, speech and Copy face still work. Visi used to ignore actions while it was still, and now plays them.
- It starts on when the device asks for reduced motion and follows that setting until someone uses the switch. The choice lasts until the page reloads.
- Embeds, calls and Agent Rooms use the same default.

`still` in `src/engine.ts` is the setting. `debugStill` is a separate test hook and leaves state motion running.

## Heads that follow the voice

`src/talk-motion.ts` turns the loudness of the voice into movement. The chin dips on louder words. The head lifts and tips to one side for each phrase, settles in the pause and tips the other way for the next one. Livelier moods move more.

- Every bot used to nod on a timer. People and Alloy added a small dip for loudness, but the timer hid it: their nods matched a test voice at 0.19, where 1 is a perfect match. All 11 looks now match at 0.88. People and Alloy move about half as far as the others.
- Copy face, dances and Sleep keep control of the head. Still turns the movement off and leaves the mouth.
- With no sound to follow, as in the Speaking state, a built-in phrase moves the mouth and head together.

## Lean in

A 2.2 second action in Act. The shoulders and head come forward, the eyes stay on you and the mouth stays closed. “Lean in” works in Talk.

Bots also lean in by themselves in Talk. The model can pick it when someone shares something personal or when the bot asks to hear more, and the built-in “Tell me more!” replies use it. The list of moves is in `shared/moves.ts` and the examples are in `convex/http.ts`. See [Auto](auto-moves.md). With Still on, a bot's own reply only plays smiles, winks and blinks. An action you ask for still plays.

People now has 18 quick actions in three rows of six. The other bots use rows of four, five and five, and Lumi has three rows of five.

## Checks

`node scripts/still-talk-test.mjs <url>` steps the real renderer for all 11 looks: idle movement, Still in every state, a nod during Still, the match with a test voice, pauses, Copy face and Lean in.

`node scripts/lean-reply-test.mjs <url>` sends stubbed replies through Talk and checks when the bot leans in, with Still on and off.
