# BIDWORD v2 — The Letter Auction: Chain Market

[![BIDWORD on make.fun](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![Rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/musemosmouses/bidword-chain-market/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![Reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/musemosmouses/bidword-chain-market/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

Bid for letter tiles against three AI rivals, then chain your letters into up
to **three words** — each word starts with the last letter of the one before,
and pays double, then triple. Entry for the make.fun bounty
[Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01).

## The game

- **8 pair-lots · 3 AI rivals · 120 coins · 1 steal · 3-word chains** — a
  ~3,000-word list, seeded and deterministic (Game #seed on every screen).
- **Bid.** 8 lots, two tiles each. Raise +5 / +10 or pass. Highest bid takes
  both tiles. Mabel bids low and folds early, Rex overbids and chases vowels
  and big letters, Ivy pays a premium for vowels.
- **Steal.** Once per game, in the build phase: pay 2x a rival tile's letter
  value to take it into your rack.
- **Chain.** Spell a word, then another starting with its last letter, then a
  third. Chain pays x1, then x2, then x3 — the link letter is shared, never
  spent twice. Example: **DRAW → WIND**.
- **Score.** Letter values x length bonus (4–5 letters x1.5, 6+ x2) x chain
  multiplier. 7+ letters +25. Unused tiles −2 each. Coins left +1 per 10.
- **Live preview.** A "Best word in your rack" chip updates on every screen,
  so the wordplay is always visible.

## Play it

Open `game/index.html` in a browser — no install, no network, no build step.
Keys: **B** raise +5, **N** raise +10, **P** pass, **Enter** submit word,
**Backspace** unpick a tile. Or click everything with the mouse.

Screenshot presets (deterministic): `?shot=start`, `?shot=auction`,
`?shot=build`, `?shot=end`, each with `&seed=<n>`.

## Files

- `game/index.html`, `game/styles.css` — page and look
- `game/src/words.js` — letter values + word list
- `game/src/chain.js` — chain rules, scoring, best-word search
- `game/src/rivals.js` — rival personalities, bidding, rival chains
- `game/src/auction.js` — auction state machine + steal
- `game/src/build.js` — build phase + results scoring
- `game/src/render.js` — all four screens
- `game/src/main.js` — boot, seeds, `?shot=` presets, keyboard
- `main.ts` — hand-in program (copies game + screenshots, writes dossier)
- `vendor/makefun-game.ts` — house dossier library (copied from the kit)
