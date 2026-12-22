// BotArena built-in bots and the bot interface.
//
// BOT INTERFACE: a bot is a JavaScript function bid(state) that receives
// only the visible state and returns one integer bid, or null to pass.
//   state = { orderIndex, ordersLeft, size, ceiling, cost, seat,
//             capacityLeft, score, seatPriority, random }
// size/ceiling describe the order; cost = 3 * size; capacityLeft is your
// own remaining capacity; random is a deterministic 0..1 value for this
// order (seeded by the duel seed, so replays match). A bid is valid only
// if cost < bid <= ceiling and capacityLeft >= size. Lowest valid bid
// wins; Seat 1 wins ties. To add a bot, write such a function and add
// { id, name, tagline, bid } to BUILT_IN_BOTS below — it then appears in
// the arena, replay, leaderboard and version comparison automatically.

function clampBid(state, bid) {
  if (state.capacityLeft < state.size) return null;
  if (state.ceiling <= state.cost) return null; // no bid can be valid
  return Math.max(state.cost + 1, Math.min(state.ceiling, Math.round(bid)));
}

// Sprint: bids just above cost to win volume early and often.
export function botSprintBid(state) {
  return clampBid(state, state.cost + 1 + (state.size >= 4 ? 1 : 0));
}

// Marge: bids for margin, close to the ceiling, happy to lose cheap orders.
export function botMargeBid(state) {
  return clampBid(state, state.cost + Math.ceil((state.ceiling - state.cost) * 0.78));
}

// Marge v2: margin-first, but shades down on small orders it can win cheap.
export function botMargeV2Bid(state) {
  const share = state.size <= 2 ? 0.45 : 0.72;
  return clampBid(state, state.cost + Math.ceil((state.ceiling - state.cost) * share));
}

// Taktik: adapts to remaining capacity vs orders left. Capacity-rich ->
// bid low to convert it; capacity-poor -> only take high-margin orders.
export function botTaktikBid(state) {
  const pace = state.capacityLeft / Math.max(1, state.ordersLeft); // units per order left
  const margin = state.ceiling - state.cost;
  if (pace < 0.55 && margin < 6) return null; // save capacity for better orders
  const share = pace > 1.1 ? 0.18 : pace > 0.8 ? 0.38 : 0.62;
  return clampBid(state, state.cost + Math.max(1, Math.ceil(margin * share)));
}

// Taktik v2: like Taktik, but prices capacity by the orders still to come
// and spends freely in the last five orders.
export function botTaktikV2Bid(state) {
  const pace = state.capacityLeft / Math.max(1, state.ordersLeft);
  const margin = state.ceiling - state.cost;
  if (state.ordersLeft <= 5) return clampBid(state, state.cost + 1);
  if (pace < 0.5 && margin < 8) return null;
  if (pace < 0.75 && state.size >= 4 && margin < 10) return null;
  const share = pace > 1.2 ? 0.12 : pace > 0.9 ? 0.3 : pace > 0.65 ? 0.5 : 0.7;
  return clampBid(state, state.cost + Math.max(1, Math.ceil(margin * share)));
}

// Zufall-fix: seeded pseudo-random bid between cost+1 and the ceiling.
// Uses state.random (deterministic per seed), never Math.random.
export function botZufallFixBid(state) {
  if (state.ceiling <= state.cost || state.capacityLeft < state.size) return null;
  const span = state.ceiling - state.cost;
  return state.cost + 1 + Math.floor(state.random * span);
}

export const BUILT_IN_BOTS = [
  { id: 'sprint', name: 'Sprint', tagline: 'Bids low, wins volume', bid: botSprintBid },
  { id: 'marge', name: 'Marge', tagline: 'Bids for margin near the ceiling', bid: botMargeBid },
  { id: 'taktik', name: 'Taktik', tagline: 'Adapts to capacity and orders left', bid: botTaktikBid },
  { id: 'zufall-fix', name: 'Zufall-fix', tagline: 'Seeded pseudo-random bids', bid: botZufallFixBid },
  { id: 'taktik-v2', name: 'Taktik v2', tagline: 'Taktik, repriced capacity + endgame spend', bid: botTaktikV2Bid },
  { id: 'marge-v2', name: 'Marge v2', tagline: 'Marge, shades small orders down', bid: botMargeV2Bid },
];

export function botById(id) {
  return BUILT_IN_BOTS.find((b) => b.id === id) || BUILT_IN_BOTS[0];
}
