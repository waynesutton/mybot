# Homepage ring

2026-12-24

New visitors landed on one bot and had to find Pick to see the rest. After the homepage film ends or closes, show every bot as a card in a ring they can spin. Wayne compared three versions and chose B: heads rise out of their cards and turn to keep looking at you.

## Behavior

- Open on Robin, deal out the cards and turn once past everyone. Any key, tap, swipe or scroll takes over.
- Browse with a swipe, a trackpad, a mouse drag, a mouse wheel or the arrow keys. Home and End work too. A fast swipe passes several cards.
- Show only the bot's name. Tap the front card or its name, or press Enter, to open Edit for that bot.
- Keep the dock. Pick turns the ring to a bot. Moods, Act, Talk, Call, Edit and the other tools switch to the front bot first, then do their usual job.
- X or Escape leaves the homepage as it was before the ring, with the Start here arrow on a first visit.
- The two People cards are Robin and Andre in a black top. They sit opposite each other. Choosing one replaces the current portrait and offers Undo.
- Browsing changes nothing that is saved. Only a pick does.

The ring follows the film, so it opens by itself once per browser and after `/?intro=1`. Shared looks, call invites, embeds and return visits skip it. A build without the film opens it directly on a first visit.

## Open the cards again

Wayne tried the ring on his phone, liked it and asked for an easy way back. He picked **Cards**, a tile before the first bot in Pick, because more bots are coming and a tile leaves the most room.

- Cards opens the ring at once: no film and no turn past everyone. It starts on the bot you have on.
- X or Escape returns to that bot, with focus on Pick.
- The first People card stands for your own look once you have edited a portrait. Picking it never replaces your work. Picking Andre does, and offers Undo.
- Cards is off during a call, because the ring would cover your friend, and in the Duo preview.
- Phones show six tiles per row and add a row when bots are added. Wider screens keep one row that widens with each bot (`--picks`, set in `src/main.ts`). Tried with 13 bots at 390 and 1200 px.

## How it works

`src/ring.ts` holds the cards, the movement and the input. `src/intro.ts` opens it when the film closes. The live scene stops drawing while the ring covers it (`covered` in `src/engine.ts`). When the ring rests on a People card, it loads the portrait renderer so a pick appears at once.

Each head is a set of 13 stills rendered from the live scene, saved in `public/ring`. The front view loads first. The other 12 angles share one sheet per bot. All 19 files come to about 2.6 MB and load while the film plays. The ring frees its pictures when it closes. Opening it again reads them from the browser cache. Visitors with data saver or reduced motion get front views only, about 330 KB.

To change a card, run `npm run build`, then `node scripts/ring-cards.mjs robin` with the card's id. Raise `VERSION` in `src/ring.ts` so browsers fetch the new picture.

## Checks

`node scripts/ring-test.mjs` runs 62 checks at each of five sizes: 1280 x 800, 768 x 1024, 390 x 844, 320 x 568 and 844 x 390. It covers the opening, each kind of input, Pick, Edit, Undo, opening the cards again from Pick, reduced motion, missing pictures and the visits that skip the ring. `scripts/launch-film-test.mjs` covers the film before it.
