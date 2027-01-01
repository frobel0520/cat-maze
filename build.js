// node build.js          用現有關卡組出 dist/index.html
// node build.js --levels 重新產生並篩選關卡
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const E = require('./engine.js');
const at = f => path.join(__dirname, f);

const { rng, generate, routeTable, solve, clearRate } = require('./ai.js');

// target：新手 AI 的目標通關率
const TIERS = [
  { ms: ['slime'], items: [], target: .95 },
  { ms: ['slime', 'slime'], items: [], target: .85 },
  { ms: ['archer', 'slime'], items: [], target: .75 },
  { ms: ['hound', 'archer'], items: [], target: .65 },
  { ms: ['hound', 'hound'], items: ['dash'], target: .55 },
  { ms: ['golem', 'archer'], items: ['dash'], target: .45 },
  { ms: ['archer', 'archer', 'hound'], items: ['freeze'], target: .35 },
  { ms: ['golem', 'hound', 'slime'], items: ['dash'], target: .28 },
  { ms: ['archer', 'archer', 'hound', 'hound'], items: ['heart', 'dash'], target: .2 },
  { ms: ['golem', 'archer', 'archer', 'hound', 'hound'], items: ['dash', 'freeze'], target: .12 },
];

function makeLevels() {
  let tried = 0;
  const levels = TIERS.map((tier, i) => {
    const r = rng(20270101 + i * 977);
    let best = null;
    for (let found = 0, n = 0; found < 14 && n < 6000; n++) {
      const lv = generate(tier, r);
      if (!lv) continue;
      tried++;
      const route = routeTable(lv), base = route(E.start(lv));
      if (base < 16 || base > 32) continue;
      const rough = clearRate(lv, route, 60, r);
      if (Math.abs(rough - tier.target) > .15) continue;
      const solution = solve(lv, route, 400);
      if (!solution) continue;
      found++;
      const detour = solution.length - base;
      const score = Math.abs(rough - tier.target) * 10 - Math.min(detour, 5);
      if (!best || score < best.score) best = { score, lv, route };
    }
    if (!best) throw new Error(`第 ${i + 1} 關找不到符合條件的關卡`);
    const { lv, route } = best;
    lv.solution = solve(lv, route);
    lv.rate = clearRate(lv, route, 1000, r);
    console.log(`第 ${i + 1} 關 通關率 ${(lv.rate * 100).toFixed(1)}%（目標 ${tier.target * 100}%） AI ${lv.solution.length} 步，無怪物 ${route(E.start(lv))} 步`);
    return lv;
  });
  console.log(`共檢查 ${tried} 張地圖`);
  return levels.sort((a, b) => b.rate - a.rate);
}

function verify(levels) {
  levels.forEach((lv, i) => {
    let s = E.start(lv);
    for (const a of lv.solution) {
      if (!E.legal(lv, s, a)) throw new Error(`第 ${i + 1} 關解法含非法動作`);
      s = E.step(lv, s, a).s;
    }
    if (s.over !== 1 || s.gems !== 7) throw new Error(`第 ${i + 1} 關解法未通關`);
  });
}

if (process.argv.includes('--levels')) fs.writeFileSync(at('levels.json'), JSON.stringify(makeLevels()));
const levels = JSON.parse(fs.readFileSync(at('levels.json'), 'utf8'));
verify(levels);

// 每日關卡：日期連續、依星期排難度，只留遊戲用得到的欄位；解法每步一個數字，壓成字串
const daily = JSON.parse(fs.readFileSync(at('daily.json'), 'utf8')).levels, CYCLE = 364;
verify(daily);
daily.forEach((lv, i) => {
  if (Date.parse(lv.date) !== Date.parse(daily[0].date) + i * 864e5) throw new Error(`每日關卡日期不連續：${lv.date}`);
});
if (daily.length < CYCLE) throw new Error(`每日關卡不足 ${CYCLE} 關`);
const pack = ({ map, start, exit, key, gems, items, ms, solution, rate }) =>
  ({ map, start, exit, key, gems, items, ms, rate, solution: solution.join('') });
const packed = JSON.stringify({ first: daily[0].date, cycle: CYCLE, levels: daily.slice(0, CYCLE).map(pack) });
let html = fs.readFileSync(at('template.html'), 'utf8')
  .replace('/*ENGINE*/', () => fs.readFileSync(at('engine.js'), 'utf8').replace(/\r\n/g, '\n'))
  .replace('/*LEVELS*/', () => `const LEVELS = ${JSON.stringify(levels)};`)
  .replace('/*DAILY*/', () => `const DAILY = ${packed};\nDAILY.levels.forEach(l => { l.solution = [...l.solution].map(Number); });`);
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
html = html.replace('SCRIPT_HASH', () => crypto.createHash('sha256').update(script).digest('base64'));
fs.mkdirSync(at('dist'), { recursive: true });
fs.writeFileSync(at('dist/index.html'), html);
console.log(`dist/index.html 已產生（${(html.length / 1024).toFixed(0)} KB），練習 ${levels.length} 關與每日 ${daily.length} 關解法全部重播通過`);
