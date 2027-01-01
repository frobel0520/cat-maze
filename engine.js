// 遊戲規則：純函式、無亂數，瀏覽器與 AI 共用同一份。
const Engine = (() => {
  const W = 7, H = 9, N = W * H, MAX_HP = 3;
  const WAIT = 4, DASH = 5, FREEZE = 9; // 0-3 上右下左；5-8 往該方向跳躍
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const ALL = 4; // 石像的四面重擊

  const NEXT = [];
  for (let p = 0; p < N; p++) {
    NEXT.push([0, 1, 2, 3].map(d => {
      const x = p % W + DX[d], y = (p / W | 0) + DY[d];
      return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
    }));
  }

  const tile = (lv, p) => p < 0 ? '#' : lv.map[p];
  const monsterAt = (s, p) => s.ms.find(m => m.alive && m.p === p);

  function start(lv) {
    return {
      p: lv.start, hp: MAX_HP, key: false, gems: 0, items: 0, dash: 0, freeze: 0, turn: 0, over: 0,
      ms: lv.ms.map(m => ({ t: m.t, p: m.p, prep: -1, stun: 0, cd: 0, alive: true })),
    };
  }

  const clone = s => ({ ...s, ms: s.ms.map(m => ({ ...m })) });

  function distances(lv, from) {
    const dist = new Array(N).fill(99), queue = [from];
    dist[from] = 0;
    for (let i = 0; i < queue.length; i++) {
      for (const n of NEXT[queue[i]]) {
        if (n >= 0 && dist[n] === 99 && lv.map[n] === '.') { dist[n] = dist[queue[i]] + 1; queue.push(n); }
      }
    }
    return dist;
  }

  function legal(lv, s, a) {
    if (s.over) return false;
    if (a === WAIT) return true;
    if (a === FREEZE) return s.freeze > 0;
    if (a >= DASH) {
      if (!s.dash) return false;
      const mid = NEXT[s.p][a - DASH];
      if (tile(lv, mid) === '#') return false;
      const land = NEXT[mid][a - DASH];
      return tile(lv, land) === '.' && !monsterAt(s, land);
    }
    const n = NEXT[s.p][a];
    return n >= 0 && (lv.map[n] === '.' || !!monsterAt(s, n));
  }

  // 弓手瞄準線；回傳經過的格子，直到牆壁或第一個目標
  function line(lv, s, from, d) {
    const cells = [];
    for (let p = NEXT[from][d]; tile(lv, p) !== '#'; p = NEXT[p][d]) {
      cells.push(p);
      if (p === s.p || monsterAt(s, p)) break;
    }
    return cells;
  }

  function aim(lv, s, m) {
    for (let d = 0; d < 4; d++) {
      if (m.t === 'archer') {
        for (let p = NEXT[m.p][d]; tile(lv, p) !== '#'; p = NEXT[p][d]) if (p === s.p) return d;
      } else if (NEXT[m.p][d] === s.p) return m.t === 'golem' ? ALL : d;
    }
    return -1;
  }

  function threat(lv, s, m) {
    if (!m.alive || m.prep < 0) return [];
    if (m.prep === ALL) return NEXT[m.p].filter(p => tile(lv, p) !== '#');
    if (m.t === 'archer') return line(lv, s, m.p, m.prep);
    const p = NEXT[m.p][m.prep];
    return tile(lv, p) === '#' ? [] : [p];
  }

  function stun(m) { m.stun = 2; m.prep = -1; }

  function push(lv, s, m, d, ev) {
    const to = NEXT[m.p][d], other = monsterAt(s, to);
    ev.push({ k: 'push', p: m.p });
    if (tile(lv, to) === '#') stun(m);
    else if (other) { stun(m); stun(other); }
    else if (lv.map[to] === 'o') { m.p = to; m.alive = false; ev.push({ k: 'fall', p: to }); }
    else m.p = to;
  }

  function pickup(lv, s, ev) {
    if (!s.key && s.p === lv.key) { s.key = true; ev.push({ k: 'get', p: s.p }); }
    lv.gems.forEach((g, i) => {
      if (g === s.p && !(s.gems >> i & 1)) { s.gems |= 1 << i; ev.push({ k: 'get', p: s.p }); }
    });
    lv.items.forEach((it, i) => {
      if (it.p !== s.p || s.items >> i & 1) return;
      if (it.k === 'heart') { if (s.hp >= MAX_HP) return; s.hp++; } else s[it.k]++;
      s.items |= 1 << i;
      ev.push({ k: 'get', p: s.p });
    });
    if (s.key && s.p === lv.exit) s.over = 1;
  }

  // onMid：玩家動完、怪物動之前的快照，只供動畫使用
  function step(lv, prev, a, onMid) {
    const s = clone(prev), ev = [];
    s.turn++;
    if (a === FREEZE) { s.freeze--; s.ms.forEach(m => m.alive && stun(m)); ev.push({ k: 'freeze', p: s.p }); }
    else if (a >= DASH) { s.dash--; s.p = NEXT[NEXT[s.p][a - DASH]][a - DASH]; }
    else if (a < 4) {
      const n = NEXT[s.p][a], m = monsterAt(s, n);
      if (m) push(lv, s, m, a, ev); else s.p = n;
    }
    pickup(lv, s, ev);
    if (onMid) onMid(clone(s), ev.splice(0));
    if (s.over) return { s, ev };

    const acted = new Set();
    for (const m of s.ms) {
      if (!m.alive || m.prep < 0) continue;
      acted.add(m);
      const cells = threat(lv, s, m);
      m.prep = -1;
      ev.push({ k: m.t === 'archer' ? 'shot' : 'strike', p: m.p, cells });
      for (const c of cells) {
        if (c === s.p) { s.hp--; ev.push({ k: 'hurt', p: c }); }
        const hit = monsterAt(s, c);
        if (hit) { hit.alive = false; hit.prep = -1; ev.push({ k: 'kill', p: c }); }
      }
    }
    if (s.hp <= 0) { s.hp = 0; s.over = -1; return { s, ev }; }

    const dist = distances(lv, s.p);
    for (const m of s.ms) {
      if (!m.alive || acted.has(m)) continue;
      if (m.stun > 0) { m.stun--; continue; }
      m.prep = aim(lv, s, m);
      if (m.prep >= 0 || m.t === 'archer') continue;
      if (m.cd > 0) { m.cd--; continue; }
      let best = -1;
      for (const n of NEXT[m.p]) {
        if (n >= 0 && dist[n] < dist[m.p] && !monsterAt(s, n) && (best < 0 || dist[n] < dist[best])) best = n;
      }
      if (best >= 0) { m.p = best; if (m.t !== 'hound') m.cd = 1; }
      m.prep = aim(lv, s, m);
    }
    return { s, ev };
  }

  return { W, H, N, MAX_HP, WAIT, DASH, FREEZE, NEXT, start, step, legal, threat, distances, monsterAt };
})();
if (typeof module !== 'undefined') module.exports = Engine;
