# botarena-duel-arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ikun52521-max/botarena-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ikun52521-max/botarena-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena: a replayable duel arena for autonomous bots. Two bot strategies bid sealed on 30 delivery orders (size 1–5, ceiling 8–28, 24 starting capacity, cost 3/unit, lowest valid bid wins, Seat 1 wins ties, same orders twice with seats swapped). Watch a live duel, replay any finished duel from its seed with a duel-log hash, see a round-robin leaderboard, compare two bot versions on identical opponents and seeds, and export/import full duel logs as JSON. Static files, no network, no build step.

## Run it

```sh
node serve.ts --port 8080
# then open http://localhost:8080 in desktop Chrome
```

Any static HTTP server over `game/` works too; `game/index.html` is the entry point and loads only local ES modules (`game/src/duel-engine.js`, `game/src/bots.js`, `game/src/app.js`).

## Screens

1. **Arena** — choose bot A, bot B and a seed; play/pause/step forward/back order by order with both bids, winner, capacity left and running score, plus seed and log hash.
2. **Replay** — open any finished duel from its seed, step through every order, read why each order was won or lost; seed and short log hash in large type.
3. **Leaderboard** — round-robin of all built-in bots, each pair in both seat orders, with W/D/L, league points (3 per win, 1 per draw) and average score.
4. **Version comparison** — version X vs version Y against the same three opponents on the same seeds, with the score difference and the orders where the result changed.
5. **Developer** — the bot interface below, plus JSON export/import of a full duel log.

Determinism: the same seed and the same two bots always produce exactly the same duel log (seeded PRNG only, never `Math.random`).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns one integer bid, or `null` to pass. It never sees the opponent's bid (sealed bids).

```js
export function myBotBid(state) {
  // state = { orderIndex, ordersLeft, size, ceiling, cost,
  //           seat, capacityLeft, score, seatPriority, random }
  // size/ceiling describe the order; cost = 3 * size;
  // capacityLeft is your own remaining capacity;
  // random is a deterministic 0..1 value for this order.
  if (state.capacityLeft < state.size) return null;
  if (state.ceiling <= state.cost) return null; // no bid can be valid
  return state.cost + 2; // valid: cost < bid <= ceiling
}
```

A bid is valid only if it is above cost, at or below the ceiling, and the bot has enough capacity left. The lowest valid bid wins; on equal bids Seat 1 wins (fixed seat priority). The winner spends the capacity and earns bid − cost. An order with no valid bid goes to nobody.

Built-in bots: **Sprint** (bids low to win volume), **Marge** (bids for margin near the ceiling), **Taktik** (adapts to remaining capacity and orders left), **Zufall-fix** (seeded pseudo-random), plus **Taktik v2** and **Marge v2** for version comparison.

## Add a bot

1. Write a `bid(state)` function in `game/src/bots.js` (use `state.random`, not `Math.random`, so replays stay deterministic).
2. Add `{ id: 'my-bot', name: 'MyBot', tagline: '…', bid: myBotBid }` to `BUILT_IN_BOTS` in the same file.
3. Reload — the bot appears in Arena, Replay, Leaderboard and Version comparison automatically.

## Duel log JSON

The Developer page exports a full duel log (seed, both bots, all 30 orders, both playings = 60 records, totals, log hash) and imports one back into Replay, validating the shape and recomputing the hash.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ikun52521-max&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
