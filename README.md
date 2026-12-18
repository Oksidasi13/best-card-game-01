# Emberfall Duel

[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Oksidasi13/best-card-game-01/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Oksidasi13/best-card-game-01/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

A three-lane elemental card duel against the Pyre Warden. Both duelists
start at 20 life; burn the Warden's to zero before yours goes out.

## How to play

- **Play the lanes.** Click a card in your hand, then a glowing lane
  (keyboard: `1`–`5` select, `Q`/`W`/`E` play to a lane, `Enter` ends the
  turn, `M` mutes). Cards cost energy (the blue gem); the big number is
  power. Energy refills and grows each turn, 3 up to 6.
- **Beat the cycle.** Four suits — Ember, Wave, Leaf, Stone, each with its
  own colour and icon shape. Advantage **doubles** a card's power,
  disadvantage halves it: Ember ▸ Leaf ▸ Stone ▸ Wave ▸ Ember. The table
  previews every lane's effective power and verdict live.
- **Read the intent.** The Warden telegraphs the suit and lane of its best
  planned play before your turn, so you can counter it — and countering
  really can change its plan.
- **Chain combos.** Playing the same suit back-to-back earns CHAIN +2, then
  +4. A chained card with elemental advantage is the biggest swing in the
  game.
- **Win lanes, deal damage.** When you end the turn the Warden plays, then
  each lane clashes: the winner deals the power difference to the loser's
  life. An unopposed card hits for its full power.

## Running it

The game is plain static files — no build step, no network, no libraries.
Serve `game/` with any static server (or open `game/index.html`) in a
desktop browser:

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

Sound is synthesised live with WebAudio oscillators; there are no audio
files. Screenshot states used for this entry's images are built into the
game itself: `?shot=title`, `?shot=table`, `?shot=win`, `?shot=loss`.

## Layout

- `game/index.html`, `game/style.css` — page shell and the whole look
  (cards, table, screens, animations).
- `game/src/cards.js` — suits, advantage cycle, deck building.
- `game/src/ai.js` — the Warden: intent telegraph and play selection.
- `game/src/render.js` — DOM for cards and the title/table/win/loss screens.
- `game/src/audio.js` — WebAudio sound effects.
- `game/src/main.js` — state, turn flow, combat, input, screenshot states.
- `main.ts` — copies `game/` + `screenshots/` to the output directory and
  writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — cover table shot, title, victory, defeat.

## License

MIT — see [LICENSE](LICENSE).
