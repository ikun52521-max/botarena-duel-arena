// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts each playing
// with 24 capacity, cost is 3 points per unit, a valid bid is an integer
// above cost and at or below the ceiling with enough capacity left, the
// lowest valid bid wins, Seat 1 wins ties, the winner spends the capacity
// and earns bid - cost. The same order sequence is played twice with the
// seats swapped; the higher total wins, equal totals draw.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'Seat 1 wins ties';

// Deterministic string seed -> 32-bit integer (xmur3-style mixing).
export function seedToInt(seed) {
  let h = 1779033703 ^ String(seed).length;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

// mulberry32: small deterministic PRNG, same seed -> same stream.
export function makeRng(seed) {
  let a = seedToInt(seed);
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 delivery orders for a seed: size 1-5 units, ceiling 8-28 points.
export function generateOrders(seed) {
  const rng = makeRng('orders:' + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      n: i + 1,
      size: 1 + Math.floor(rng() * 5),
      ceiling: 8 + Math.floor(rng() * 21),
    });
  }
  return orders;
}

function isValidBid(bid, order, capacityLeft) {
  const cost = COST_PER_UNIT * order.size;
  return Number.isInteger(bid) && bid > cost && bid <= order.ceiling
    && capacityLeft >= order.size;
}

function whyText(rec, seat1Name, seat2Name) {
  const { bid1, bid2, valid1, valid2, winnerSeat, size, ceiling } = rec;
  const cost = COST_PER_UNIT * size;
  if (!valid1 && !valid2) {
    if (ceiling <= cost) return `No valid bid possible: ceiling ${ceiling} is not above cost ${cost} — order goes to nobody.`;
    return `No valid bid (both passed or bid at/below cost ${cost}) — order goes to nobody.`;
  }
  if (valid1 && !valid2) return `${seat1Name} made the only valid bid (${bid1}); ${seat2Name} passed or bid invalidly.`;
  if (!valid1 && valid2) return `${seat2Name} made the only valid bid (${bid2}); ${seat1Name} passed or bid invalidly.`;
  if (bid1 === bid2) return `Equal bids at ${bid1}: fixed seat priority decides — Seat 1 (${seat1Name}) wins the tie.`;
  const low = Math.min(bid1, bid2);
  const winnerName = winnerSeat === 1 ? seat1Name : seat2Name;
  return `${winnerName} wins with the lowest valid bid (${low} vs ${Math.max(bid1, bid2)}).`;
}

// One playing of the order sequence. seat1Bot/seat2Bot are bot objects
// { id, name, bid(state) -> integer bid | null } (see bots.js).
export function playSequence(orders, seat1Bot, seat2Bot, seed, playing) {
  const rng = makeRng(`bots:${seed}:${playing}:${seat1Bot.id}:${seat2Bot.id}`);
  let cap1 = START_CAPACITY, cap2 = START_CAPACITY;
  let score1 = 0, score2 = 0;
  const records = [];
  orders.forEach((order, idx) => {
    const cost = COST_PER_UNIT * order.size;
    const base = {
      orderIndex: idx, ordersLeft: ORDERS_PER_DUEL - idx,
      size: order.size, ceiling: order.ceiling, cost,
      seatPriority: SEAT_PRIORITY,
    };
    const bid1 = seat1Bot.bid({ ...base, seat: 1, capacityLeft: cap1, score: score1, random: rng() });
    const bid2 = seat2Bot.bid({ ...base, seat: 2, capacityLeft: cap2, score: score2, random: rng() });
    const valid1 = isValidBid(bid1, order, cap1);
    const valid2 = isValidBid(bid2, order, cap2);
    let winnerSeat = null;
    if (valid1 && valid2) winnerSeat = bid1 <= bid2 ? 1 : 2; // Seat 1 wins ties
    else if (valid1) winnerSeat = 1;
    else if (valid2) winnerSeat = 2;
    let earn1 = 0, earn2 = 0;
    if (winnerSeat === 1) { cap1 -= order.size; earn1 = bid1 - cost; score1 += earn1; }
    if (winnerSeat === 2) { cap2 -= order.size; earn2 = bid2 - cost; score2 += earn2; }
    const rec = {
      playing, n: order.n, size: order.size, ceiling: order.ceiling, cost,
      bid1: bid1 ?? null, bid2: bid2 ?? null, valid1, valid2, winnerSeat,
      earn1, earn2, cap1, cap2, score1, score2,
    };
    rec.why = whyText(rec, seat1Bot.name, seat2Bot.name);
    records.push(rec);
  });
  return { records, score1, score2, cap1, cap2 };
}

// A full duel: same orders twice, seats swapped, totals decide.
// botA/botB are bot objects; result records are normalised to A/B terms.
export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const first = playSequence(orders, botA, botB, seed, 1);   // A in Seat 1
  const second = playSequence(orders, botB, botA, seed, 2);  // B in Seat 1
  const log = [];
  for (const r of first.records) log.push({ ...r, bidA: r.bid1, bidB: r.bid2, validA: r.valid1, validB: r.valid2, winner: r.winnerSeat === 1 ? 'A' : r.winnerSeat === 2 ? 'B' : null, earnA: r.earn1, earnB: r.earn2, capA: r.cap1, capB: r.cap2, scoreA: r.score1, scoreB: r.score2 });
  for (const r of second.records) log.push({ ...r, bidA: r.bid2, bidB: r.bid1, validA: r.valid2, validB: r.valid1, winner: r.winnerSeat === 1 ? 'B' : r.winnerSeat === 2 ? 'A' : null, earnA: r.earn2, earnB: r.earn1, capA: r.cap2, capB: r.cap1, scoreA: r.score2, scoreB: r.score1 });
  const totalA = first.score1 + second.score2;
  const totalB = first.score2 + second.score1;
  const duel = {
    game: 'BotArena', version: 1, seed: String(seed),
    botA: { id: botA.id, name: botA.name, tagline: botA.tagline || '' },
    botB: { id: botB.id, name: botB.name, tagline: botB.tagline || '' },
    seatPriority: SEAT_PRIORITY, orders, log,
    playingScores: [
      { a: first.score1, b: first.score2 },
      { a: second.score2, b: second.score1 },
    ],
    totalA, totalB,
    winner: totalA > totalB ? 'A' : totalB > totalA ? 'B' : 'draw',
  };
  duel.hash = hashDuelLog(duel);
  return duel;
}

// Short deterministic hash of the whole duel log (cyrb53 -> 12 hex chars).
export function hashDuelLog(duel) {
  const text = JSON.stringify([duel.seed, duel.botA.id, duel.botB.id,
    duel.log.map((r) => [r.playing, r.n, r.size, r.ceiling, r.bidA, r.bidB, r.winner, r.scoreA, r.scoreB])]);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(4, '0');
}

// Developer page: export a full duel log as JSON text.
export function exportDuelLogJson(duel) {
  return JSON.stringify(duel, null, 2);
}

// Developer page: import a duel log JSON text, validating its shape and
// recomputing the hash so a tampered log is visible.
export function importDuelLogJson(text) {
  const duel = JSON.parse(text);
  if (!duel || duel.game !== 'BotArena' || !Array.isArray(duel.log) || duel.log.length !== 60
      || !duel.botA || !duel.botB || typeof duel.seed !== 'string') {
    throw new Error('Not a BotArena duel log (needs game, seed, botA, botB and 60 log records).');
  }
  const recomputed = hashDuelLog(duel);
  duel.hashMatches = recomputed === duel.hash;
  duel.hash = recomputed;
  return duel;
}
