// BotArena UI: arena live duel, replay from seed, round-robin leaderboard,
// version comparison, and the developer page (bot interface + JSON log
// export/import). Every screen is driven by duel-engine.js runDuel() —
// no hard-coded results anywhere.
import { runDuel, exportDuelLogJson, importDuelLogJson, SEAT_PRIORITY } from './duel-engine.js';
import { BUILT_IN_BOTS, botById } from './bots.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bidText = (bid, valid) => bid === null || bid === undefined ? 'pass' : valid ? String(bid) : `${bid} ✗ invalid`;

function botOptions(selectedId) {
  return BUILT_IN_BOTS.map((b) =>
    `<option value="${b.id}"${b.id === selectedId ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
}

// ---------- tabs ----------
const params = new URLSearchParams(location.search);
function showTab(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('main section').forEach((s) => s.classList.toggle('active', s.id === 'tab-' + name));
}
$('#tabs').addEventListener('click', (e) => { if (e.target.dataset.tab) showTab(e.target.dataset.tab); });

// ---------- shared duel rendering ----------
function botCard(side, bot, score, cap, bid, valid, isWinner) {
  return `<div class="botcard ${side}">
    <div class="name">${esc(bot.name)}${isWinner ? ' ★' : ''}</div>
    <div class="tagline">${esc(bot.tagline || '')}</div>
    <div class="bigscore">${score} <small>points</small></div>
    <div class="capbar"><div class="capfill" style="width:${(cap / 24) * 100}%"></div></div>
    <div class="captext">Capacity left this playing: <b>${cap} / 24</b> units</div>
    <div class="bidline">Sealed bid: <b>${bidText(bid, valid)}</b></div>
  </div>`;
}

function orderCard(rec, duel) {
  if (!rec) return `<div class="ordercard"><div class="ono">Ready</div>
    <div class="omain">${esc(duel.botA.name)} vs ${esc(duel.botB.name)}</div>
    <div class="why">Seed <b>${esc(duel.seed)}</b> · log hash <b>${duel.hash}</b><br>Press Play or Step forward. ${SEAT_PRIORITY}.</div></div>`;
  const winner = rec.winner === 'A' ? `<span class="winnerbadge a">${esc(duel.botA.name)} wins +${rec.earnA} pts</span>`
    : rec.winner === 'B' ? `<span class="winnerbadge b">${esc(duel.botB.name)} wins +${rec.earnB} pts</span>`
    : `<span class="winnerbadge none">Nobody — no valid bid</span>`;
  return `<div class="ordercard">
    <div class="ono">Playing ${rec.playing} of 2 ${rec.playing === 1 ? '(A in Seat 1)' : '(seats swapped, B in Seat 1)'} · Order ${rec.n} / 30</div>
    <div class="omain">📦 ${rec.size} units · ceiling ${rec.ceiling} · cost ${rec.cost}</div>
    <div class="why">${esc(rec.why)}</div>${winner}</div>`;
}

function orderStrip(duel, cursor, playing) {
  const cells = duel.log.filter((r) => r.playing === playing).map((r) => {
    const idx = duel.log.indexOf(r);
    const cls = idx < cursor ? (r.winner === 'A' ? 'a' : r.winner === 'B' ? 'b' : 'none') : '';
    return `<div class="cell ${cls}${idx === cursor - 1 ? ' cur' : ''}" data-idx="${idx}" title="Order ${r.n}: size ${r.size}, ceiling ${r.ceiling}">${r.n}</div>`;
  }).join('');
  return `<div class="striplabel">Playing ${playing} — orders (teal = ${esc(duel.botA.name)}, amber = ${esc(duel.botB.name)}, grey = nobody)</div><div class="strip">${cells}</div>`;
}

function logTable(duel, cursor) {
  const rows = duel.log.slice(0, cursor).map((r, i) => `<tr class="${i === cursor - 1 ? 'cur' : ''}">
    <td>${r.playing}.${r.n}</td><td>${r.size}</td><td>${r.ceiling}</td><td>${r.cost}</td>
    <td>${bidText(r.bidA, r.validA)}</td><td>${bidText(r.bidB, r.validB)}</td>
    <td class="l">${r.winner === 'A' ? esc(duel.botA.name) : r.winner === 'B' ? esc(duel.botB.name) : '— nobody'}</td>
    <td>${r.earnA || ''}</td><td>${r.earnB || ''}</td><td>${r.capA}</td><td>${r.capB}</td>
    <td><b>${r.scoreA}</b></td><td><b>${r.scoreB}</b></td></tr>`).join('');
  return `<div class="scroll"><table><thead><tr>
    <th>Order</th><th>Size</th><th>Ceil.</th><th>Cost</th><th>Bid ${esc(duel.botA.name)}</th><th>Bid ${esc(duel.botB.name)}</th>
    <th class="l">Winner</th><th>+A</th><th>+B</th><th>Cap A</th><th>Cap B</th><th>Score A</th><th>Score B</th>
    </tr></thead><tbody>${rows}</tbody></table></div>`;
}

function duelView(duel, cursor) {
  const rec = cursor > 0 ? duel.log[cursor - 1] : null;
  const scoreA = rec ? duel.log.slice(0, cursor).reduce((s, r) => s + r.earnA, 0) : 0;
  const scoreB = rec ? duel.log.slice(0, cursor).reduce((s, r) => s + r.earnB, 0) : 0;
  const capA = rec ? rec.capA : 24, capB = rec ? rec.capB : 24;
  const done = cursor >= 60;
  const verdict = done ? `<div class="note" style="font-size:17px;margin-top:10px">Final: <b>${esc(duel.botA.name)} ${duel.totalA} — ${duel.totalB} ${esc(duel.botB.name)}</b>
    (playing 1: ${duel.playingScores[0].a}–${duel.playingScores[0].b}, playing 2 seats swapped: ${duel.playingScores[1].a}–${duel.playingScores[1].b}) ·
    ${duel.winner === 'draw' ? '<b>Draw</b>' : `<b>${esc(duel.winner === 'A' ? duel.botA.name : duel.botB.name)} wins the duel</b>`} ·
    seed <b>${esc(duel.seed)}</b> · log hash <b>${duel.hash}</b></div>` : '';
  return `<div class="vs">
      ${botCard('a', duel.botA, scoreA, capA, rec ? rec.bidA : null, rec ? rec.validA : false, rec && rec.winner === 'A')}
      ${orderCard(rec, duel)}
      ${botCard('b', duel.botB, scoreB, capB, rec ? rec.bidB : null, rec ? rec.validB : false, rec && rec.winner === 'B')}
    </div>
    ${orderStrip(duel, cursor, 1)}${orderStrip(duel, cursor, 2)}
    ${verdict}${logTable(duel, cursor)}`;
}

// ---------- 1 · Arena ----------
const arena = { duel: null, cursor: 0, timer: null };
function arenaRender() {
  $('#arena-view').innerHTML = duelView(arena.duel, arena.cursor);
  $('#arena-progress').textContent = `Order ${Math.min(arena.cursor, 60)} / 60 · seed ${arena.duel.seed} · log hash ${arena.duel.hash}`;
  $('#arena-play').textContent = arena.timer ? '⏸ Pause' : '▶ Play';
}
function arenaNew() {
  arena.duel = runDuel(botById($('#arena-a').value), botById($('#arena-b').value), $('#arena-seed').value || 'arena-7');
  arena.cursor = 0; arenaStop(); arenaRender();
}
function arenaStop() { if (arena.timer) { clearInterval(arena.timer); arena.timer = null; } }
function buildArena() {
  $('#tab-arena').innerHTML = `
    <div class="controls">
      <label>Bot A<select id="arena-a">${botOptions('taktik')}</select></label>
      <label>Bot B<select id="arena-b">${botOptions('marge')}</select></label>
      <label>Seed<input type="text" id="arena-seed" value="arena-7" size="12"></label>
      <button class="act" id="arena-new">New duel</button>
      <button class="act" id="arena-play">▶ Play</button>
      <button class="ghost" id="arena-back">◀ Step back</button>
      <button class="ghost" id="arena-fwd">Step forward ▶</button>
      <span class="progress" id="arena-progress"></span>
      <button class="ghost" id="arena-replay">Open in Replay →</button>
    </div>
    <div id="arena-view"></div>`;
  $('#arena-new').onclick = arenaNew;
  $('#arena-a').onchange = arenaNew; $('#arena-b').onchange = arenaNew;
  $('#arena-fwd').onclick = () => { arenaStop(); arena.cursor = Math.min(60, arena.cursor + 1); arenaRender(); };
  $('#arena-back').onclick = () => { arenaStop(); arena.cursor = Math.max(0, arena.cursor - 1); arenaRender(); };
  $('#arena-play').onclick = () => {
    if (arena.timer) { arenaStop(); arenaRender(); return; }
    if (arena.cursor >= 60) arena.cursor = 0;
    arena.timer = setInterval(() => {
      arena.cursor++;
      if (arena.cursor >= 60) arenaStop();
      arenaRender();
    }, 650);
    arenaRender();
  };
  $('#arena-replay').onclick = () => { loadReplay(arena.duel, 60); showTab('replay'); };
  $('#arena-view').addEventListener('click', (e) => {
    const idx = e.target.dataset && e.target.dataset.idx;
    if (idx !== undefined) { arenaStop(); arena.cursor = Number(idx) + 1; arenaRender(); }
  });
  arenaNew();
}

// ---------- 2 · Replay ----------
const replay = { duel: null, cursor: 0 };
function replayRender() {
  const d = replay.duel;
  $('#replay-banner').innerHTML = `
    <div><div class="k">Replay seed</div><div class="v">${esc(d.seed)}</div></div>
    <div><div class="k">Duel-log hash</div><div class="v hash">${d.hash}</div></div>
    <div class="note" style="max-width:430px">${esc(d.botA.name)} vs ${esc(d.botB.name)} · final ${d.totalA}–${d.totalB} ·
    ${d.winner === 'draw' ? 'draw' : esc(d.winner === 'A' ? d.botA.name : d.botB.name) + ' won'}.
    Same seed + same bots always rebuild this exact log — step through and read why each order was won or lost.</div>`;
  $('#replay-view').innerHTML = duelView(d, replay.cursor);
  $('#replay-slider').value = replay.cursor;
  $('#replay-progress').textContent = `Order ${replay.cursor} / 60`;
}
function loadReplay(duel, cursor) { replay.duel = duel; replay.cursor = cursor; replayRender(); }
function buildReplay() {
  $('#tab-replay').innerHTML = `
    <div class="seedhash" id="replay-banner"></div>
    <div class="controls">
      <label>Bot A<select id="replay-a">${botOptions('taktik')}</select></label>
      <label>Bot B<select id="replay-b">${botOptions('marge')}</select></label>
      <label>Seed<input type="text" id="replay-seed" value="arena-7" size="12"></label>
      <button class="act" id="replay-load">Open duel from seed</button>
      <button class="ghost" id="replay-back">◀ Step back</button>
      <button class="ghost" id="replay-fwd">Step forward ▶</button>
      <input type="range" id="replay-slider" min="0" max="60" value="0">
      <span class="progress" id="replay-progress"></span>
    </div>
    <div id="replay-view"></div>`;
  $('#replay-load').onclick = () => loadReplay(
    runDuel(botById($('#replay-a').value), botById($('#replay-b').value), $('#replay-seed').value || 'arena-7'), 0);
  $('#replay-fwd').onclick = () => { replay.cursor = Math.min(60, replay.cursor + 1); replayRender(); };
  $('#replay-back').onclick = () => { replay.cursor = Math.max(0, replay.cursor - 1); replayRender(); };
  $('#replay-slider').oninput = (e) => { replay.cursor = Number(e.target.value); replayRender(); };
  $('#replay-view').addEventListener('click', (e) => {
    const idx = e.target.dataset && e.target.dataset.idx;
    if (idx !== undefined) { replay.cursor = Number(idx) + 1; replayRender(); }
  });
  loadReplay(runDuel(botById('taktik'), botById('marge'), 'arena-7'), 17);
}

// ---------- 3 · Leaderboard (round-robin, both seat orders) ----------
export function computeLeaderboard(seeds) {
  const table = new Map(BUILT_IN_BOTS.map((b) => [b.id,
    { bot: b, w: 0, d: 0, l: 0, pts: 0, score: 0, duels: 0 }]));
  const pairResults = [];
  for (let i = 0; i < BUILT_IN_BOTS.length; i++) {
    for (let j = i + 1; j < BUILT_IN_BOTS.length; j++) {
      const A = BUILT_IN_BOTS[i], B = BUILT_IN_BOTS[j];
      for (const seed of seeds) {
        // Both seat orders: A-first duel and B-first duel on the same seed.
        for (const [x, y] of [[A, B], [B, A]]) {
          const duel = runDuel(x, y, seed);
          const rx = table.get(x.id), ry = table.get(y.id);
          rx.duels++; ry.duels++; rx.score += duel.totalA; ry.score += duel.totalB;
          if (duel.winner === 'A') { rx.w++; ry.l++; rx.pts += 3; }
          else if (duel.winner === 'B') { ry.w++; rx.l++; ry.pts += 3; }
          else { rx.d++; ry.d++; rx.pts += 1; ry.pts += 1; }
          pairResults.push({ x: x.name, y: y.name, seed, totalX: duel.totalA, totalY: duel.totalB });
        }
      }
    }
  }
  const rows = [...table.values()].sort((p, q) =>
    q.pts - p.pts || (q.score / q.duels) - (p.score / p.duels));
  return { rows, pairResults };
}

function buildLeaderboard() {
  const seeds = ['league-1', 'league-2', 'league-3', 'league-4'];
  const { rows, pairResults } = computeLeaderboard(seeds);
  const body = rows.map((r, i) => `<tr>
    <td><b>${i + 1}</b></td><td class="l"><b>${esc(r.bot.name)}</b> <span class="note">${esc(r.bot.tagline)}</span></td>
    <td>${r.duels}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td>
    <td><b>${r.pts}</b></td><td>${(r.score / r.duels).toFixed(1)}</td></tr>`).join('');
  const recent = pairResults.slice(0, 10).map((p) =>
    `<tr><td class="l">${esc(p.x)} (Seat 1 first) vs ${esc(p.y)}</td><td class="l">${esc(p.seed)}</td><td>${p.totalX}–${p.totalY}</td></tr>`).join('');
  $('#tab-leaderboard').innerHTML = `
    <h2>Round-robin leaderboard</h2>
    <p class="note">Every pair of built-in bots, <b>both seat orders</b>, on seeds ${seeds.join(', ')} —
    ${pairResults.length} duels, each duel itself two playings with seats swapped.
    League points: <b>3 per win, 1 per draw</b>. Fully deterministic: rerun any seed in Replay.</p>
    <table><thead><tr><th>#</th><th class="l">Bot</th><th>Duels</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th></tr></thead>
    <tbody>${body}</tbody></table>
    <h3>Sample pair results (first seat order shown; the reverse fixture also counts)</h3>
    <table><thead><tr><th class="l">Fixture</th><th class="l">Seed</th><th>Total</th></tr></thead><tbody>${recent}</tbody></table>`;
}

// ---------- 4 · Version comparison ----------
export function compareVersions(botX, botY, opponents, seeds) {
  const fixtures = [], changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, draws = 0;
  for (const opp of opponents) {
    for (const seed of seeds) {
      const dx = runDuel(botX, opp, seed);
      const dy = runDuel(botY, opp, seed);
      totalX += dx.totalA; totalY += dy.totalA;
      if (dx.totalA > dy.totalA) winsX++; else if (dy.totalA > dx.totalA) winsY++; else draws++;
      fixtures.push({ opp: opp.name, seed, scoreX: dx.totalA, scoreY: dy.totalA, oppVsX: dx.totalB, oppVsY: dy.totalB });
      dx.log.forEach((rx, i) => {
        const ry = dy.log[i];
        if (rx.winner !== ry.winner || rx.earnA !== ry.earnA) {
          changedOrders.push({ opp: opp.name, seed, playing: rx.playing, n: rx.n, size: rx.size, ceiling: rx.ceiling,
            bidX: rx.bidA, bidY: ry.bidA, earnX: rx.earnA, earnY: ry.earnA,
            outcomeX: rx.winner === 'A' ? 'won' : rx.winner === 'B' ? 'lost' : 'nobody',
            outcomeY: ry.winner === 'A' ? 'won' : ry.winner === 'B' ? 'lost' : 'nobody' });
        }
      });
    }
  }
  return { fixtures, changedOrders, totalX, totalY, diff: totalY - totalX, winsX, winsY, draws };
}

function buildCompare() {
  $('#tab-compare').innerHTML = `
    <h2>Version comparison — same opponents, same seeds</h2>
    <div class="controls">
      <label>Version X<select id="cmp-x">${botOptions('taktik')}</select></label>
      <label>Version Y<select id="cmp-y">${botOptions('taktik-v2')}</select></label>
      <button class="act" id="cmp-run">Run comparison</button>
      <span class="note">Opponents: Sprint, Marge, Zufall-fix · seeds: cmp-101 … cmp-505 (identical tasks for X and Y)</span>
    </div>
    <div id="cmp-view"></div>`;
  const render = () => {
    const X = botById($('#cmp-x').value), Y = botById($('#cmp-y').value);
    const opponents = ['sprint', 'marge', 'zufall-fix'].map(botById);
    const seeds = ['cmp-101', 'cmp-202', 'cmp-303', 'cmp-404', 'cmp-505'];
    const r = compareVersions(X, Y, opponents, seeds);
    const fixtureRows = r.fixtures.map((f) => `<tr><td class="l">vs ${esc(f.opp)}</td><td class="l">${esc(f.seed)}</td>
      <td>${f.scoreX} <span class="note">(opp ${f.oppVsX})</span></td><td>${f.scoreY} <span class="note">(opp ${f.oppVsY})</span></td>
      <td class="${f.scoreY - f.scoreX > 0 ? 'pos' : f.scoreY - f.scoreX < 0 ? 'neg' : ''}"><b>${f.scoreY - f.scoreX > 0 ? '+' : ''}${f.scoreY - f.scoreX}</b></td></tr>`).join('');
    const changedRows = r.changedOrders.slice(0, 14).map((c) => `<tr>
      <td class="l">vs ${esc(c.opp)} · ${esc(c.seed)} · playing ${c.playing} order ${c.n}</td>
      <td>${c.size} units / ceil ${c.ceiling}</td><td>${c.bidX ?? 'pass'} → ${c.outcomeX} (+${c.earnX})</td>
      <td>${c.bidY ?? 'pass'} → ${c.outcomeY} (+${c.earnY})</td></tr>`).join('');
    $('#cmp-view').innerHTML = `
      <div class="summary">
        <div class="stat"><div class="k">${esc(X.name)} total (15 duels)</div><div class="v">${r.totalX}</div></div>
        <div class="stat"><div class="k">${esc(Y.name)} total (15 duels)</div><div class="v">${r.totalY}</div></div>
        <div class="stat"><div class="k">Difference Y − X</div><div class="v ${r.diff > 0 ? 'pos' : r.diff < 0 ? 'neg' : ''}">${r.diff > 0 ? '+' : ''}${r.diff} pts</div></div>
        <div class="stat"><div class="k">Fixtures X / draw / Y</div><div class="v">${r.winsX} / ${r.draws} / ${r.winsY}</div></div>
        <div class="stat"><div class="k">Orders where result changed</div><div class="v">${r.changedOrders.length}</div></div>
      </div>
      <div class="cols">
        <div><h3>Per-fixture scores</h3><div class="scroll tall"><table>
          <thead><tr><th class="l">Opponent</th><th class="l">Seed</th><th>${esc(X.name)}</th><th>${esc(Y.name)}</th><th>Diff</th></tr></thead>
          <tbody>${fixtureRows}</tbody></table></div></div>
        <div><h3>Orders where the result changed (first ${Math.min(14, r.changedOrders.length)} of ${r.changedOrders.length})</h3>
          <table><thead><tr><th class="l">Where</th><th>Order</th><th>${esc(X.name)} bid → outcome</th><th>${esc(Y.name)} bid → outcome</th></tr></thead>
          <tbody>${changedRows}</tbody></table>
          <p class="note">Identical order sequences and opponents: every difference above is caused by the version change alone.</p></div>
      </div>`;
  };
  $('#cmp-run').onclick = render;
  $('#cmp-x').onchange = render; $('#cmp-y').onchange = render;
  render();
}

// ---------- 5 · Developer ----------
function buildDeveloper() {
  $('#tab-developer').innerHTML = `
    <h2>Developer page — bot interface &amp; duel-log JSON</h2>
    <div class="cols">
      <div>
        <h3>The bot interface</h3>
        <p class="note">A bot is a JavaScript function that receives the <b>visible state</b> and returns one
        integer bid, or <code>null</code> to pass. It never sees the opponent's bid (sealed bids).</p>
        <pre>// src/bots.js — add your bot here
export function myBotBid(state) {
  // state = { orderIndex, ordersLeft, size, ceiling,
  //   cost, seat, capacityLeft, score,
  //   seatPriority, random }  // random: deterministic 0..1
  if (state.capacityLeft &lt; state.size) return null;
  if (state.ceiling &lt;= state.cost) return null;
  return state.cost + 2; // valid: cost &lt; bid &lt;= ceiling
}
// then add to BUILT_IN_BOTS:
// { id:'my-bot', name:'MyBot', tagline:'…', bid: myBotBid }</pre>
        <p class="note">Valid bid: <b>cost &lt; bid ≤ ceiling</b> with enough capacity. Lowest valid bid wins,
        Seat 1 wins ties, winner earns bid − cost. Use <code>state.random</code> (seeded) instead of
        <code>Math.random</code> so replays stay deterministic. New bots appear in Arena, Replay,
        Leaderboard and Version comparison automatically.</p>
      </div>
      <div>
        <h3>Export / import a full duel log (JSON)</h3>
        <div class="controls">
          <button class="act" id="dev-export">Export current arena duel</button>
          <button class="ghost" id="dev-download">Download .json</button>
          <button class="act" id="dev-import">Import &amp; open in Replay</button>
        </div>
        <textarea id="dev-json" placeholder="Exported duel log JSON appears here — or paste one and import it."></textarea>
        <p class="note" id="dev-msg">Export includes seed, both bots, all 30 orders, both playings (60 records),
        totals and the log hash. Import validates the shape and recomputes the hash.</p>
      </div>
    </div>`;
  $('#dev-export').onclick = () => {
    $('#dev-json').value = exportDuelLogJson(arena.duel);
    $('#dev-msg').textContent = `Exported ${arena.duel.botA.name} vs ${arena.duel.botB.name}, seed ${arena.duel.seed}, hash ${arena.duel.hash}.`;
  };
  $('#dev-download').onclick = () => {
    const blob = new Blob([exportDuelLogJson(arena.duel)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `botarena-duel-${arena.duel.seed}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $('#dev-import').onclick = () => {
    try {
      const duel = importDuelLogJson($('#dev-json').value);
      duel.botA = { ...botById(duel.botA.id), ...duel.botA };
      duel.botB = { ...botById(duel.botB.id), ...duel.botB };
      loadReplay(duel, 60);
      $('#dev-msg').textContent = duel.hashMatches
        ? `Imported OK — hash ${duel.hash} verified. Opened in Replay.`
        : `Imported, but stored hash did not match; recomputed hash is ${duel.hash}. Opened in Replay.`;
      showTab('replay');
    } catch (err) {
      $('#dev-msg').textContent = 'Import failed: ' + err.message;
    }
  };
}

// ---------- boot + screenshot states (?shot=arena|replay|leaderboard|compare) ----------
buildArena();
buildReplay();
buildLeaderboard();
buildCompare();
buildDeveloper();
const shot = params.get('shot');
if (shot === 'arena') { arena.cursor = Number(params.get('step') || 38); arenaRender(); showTab('arena'); }
else if (shot === 'replay') { replay.cursor = Number(params.get('step') || 17); replayRender(); showTab('replay'); }
else if (shot === 'leaderboard') showTab('leaderboard');
else if (shot === 'compare') showTab('compare');
else if (shot === 'developer') showTab('developer');
