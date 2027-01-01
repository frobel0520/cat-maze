// 關卡產生、求解與 AI 試玩
const E = require('./engine.js');

function rng(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function generate(tier, r) {
  const map = Array.from({ length: E.N }, () => { const v = r(); return v < .2 ? '#' : v < .27 ? 'o' : '.'; });
  const start = E.W * (E.H - 1) + Math.floor(r() * E.W), exit = Math.floor(r() * E.W);
  map[start] = map[exit] = '.';
  const lv = { map: map.join(''), start, exit };
  const dist = E.distances(lv, start);
  if (map.some((c, p) => c === '.' && dist[p] === 99) || !map.includes('o')) return null;
  const free = map.map((c, p) => p).filter(p => map[p] === '.' && p !== start && p !== exit);
  if (free.length < 30) return null;
  const take = min => {
    const pool = free.filter(p => dist[p] >= min);
    if (!pool.length) return -1;
    const p = pool[Math.floor(r() * pool.length)];
    free.splice(free.indexOf(p), 1);
    return p;
  };
  lv.key = take(5);
  lv.gems = [take(3), take(3), take(3)];
  lv.items = tier.items.map(k => ({ k, p: take(2) }));
  lv.ms = tier.ms.map(t => ({ t, p: take(4) }));
  return [lv.key, ...lv.gems, ...lv.items.map(i => i.p), ...lv.ms.map(m => m.p)].includes(-1) ? null : lv;
}

// 忽略怪物時，從任一格收完剩餘目標再到出口的最短步數
function routeTable(lv) {
  const targets = [...lv.gems, lv.key], d = targets.map(t => E.distances(lv, t));
  const table = [E.distances(lv, lv.exit)];
  for (let mask = 1; mask < 16; mask++) {
    table.push(Array.from({ length: E.N }, (_, p) => {
      let best = 999;
      for (let i = 0; i < 4; i++) if (mask >> i & 1) best = Math.min(best, d[i][p] + table[mask ^ 1 << i][targets[i]]);
      return best;
    }));
  }
  return s => table[(7 & ~s.gems) | (s.key ? 0 : 8)][s.p];
}

const ACTIONS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const keyOf = s => [s.p, s.hp, +s.key, s.gems, s.items, s.dash, s.freeze,
  ...s.ms.map(m => m.alive ? `${m.p},${m.prep},${m.stun},${m.cd}` : 'x')].join('|');

// 束搜尋：找到的最短解，不保證是理論最佳
function solve(lv, route, width = 1500, maxTurns = 60) {
  let beam = [{ s: E.start(lv), a: -1, prev: null }];
  const seen = new Set();
  for (let t = 0; t < maxTurns; t++) {
    const next = [];
    for (const node of beam) for (const a of ACTIONS) {
      if (!E.legal(lv, node.s, a)) continue;
      const { s } = E.step(lv, node.s, a);
      if (s.over < 0 || (s.over > 0 && s.gems !== 7)) continue;
      const child = { s, a, prev: node };
      if (s.over > 0) {
        const moves = [];
        for (let n = child; n.prev; n = n.prev) moves.unshift(n.a);
        return moves;
      }
      const k = keyOf(s);
      if (seen.has(k)) continue;
      seen.add(k);
      child.f = route(s) + (E.MAX_HP - s.hp) * .5;
      next.push(child);
    }
    beam = next.sort((a, b) => a.f - b.f).slice(0, width);
  }
  return null;
}

// 新手 AI：只看一步，20% 機率亂走
function clearRate(lv, route, games, r) {
  let wins = 0;
  for (let g = 0; g < games; g++) {
    let s = E.start(lv);
    while (!s.over && s.turn < 80) {
      const options = ACTIONS.filter(a => E.legal(lv, s, a));
      let choice = options[Math.floor(r() * options.length)];
      if (r() >= .2) {
        let best = Infinity;
        for (const a of options) {
          const n = E.step(lv, s, a).s;
          const danger = n.ms.some(m => E.threat(lv, n, m).includes(n.p));
          const score = route(n) + (s.hp - n.hp) * 6 + (danger ? 1.5 : 0) + r() * .9;
          if (score < best) { best = score; choice = a; }
        }
      }
      s = E.step(lv, s, choice).s;
    }
    if (s.over > 0) wins++;
  }
  return wins / games;
}

module.exports = { rng, generate, routeTable, solve, clearRate, ACTIONS };
