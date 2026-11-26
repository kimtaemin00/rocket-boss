// 자동 게임 시뮬레이션
// 실제 게임과 똑같이 state.js의 dispatch()만 호출해서 처음부터 엔딩까지 진행한다.
// 실행: node tools/simulate.mjs [판 수=100] [시작 시드=1]
import { createNewGame, dispatch } from '../src/game/state.js';
import { getSpecies } from '../src/game/data.js';
import { partyPower } from '../src/game/value.js';
import { RANKS } from '../src/game/promotion.js';
import { botAction } from './bot.mjs';

const GAMES = Number(process.argv[2] || 100);
const SEED0 = Number(process.argv[3] || 1);
const MAX_YEARS = 30;
function playOne(seed) {
  let s = createNewGame(seed, `sim${seed}`);
  let steps = 0;
  let decisions = 0;
  let battleTurns = 0;
  const rankYears = [];
  while (s.screen !== 'ending' && s.year <= MAX_YEARS && steps < 20000) {
    const action = botAction(s);
    const prevRank = s.rank;
    const res = dispatch(s, action);
    if (!res.ok) throw new Error(`seed ${seed} step ${steps} screen ${s.screen} action ${JSON.stringify(action)}: ${res.error}`);
    const b = res.state.battle;
    if (b && b.phase === 'over' && (!s.battle || s.battle.phase !== 'over')) {
      const key = `${b.kind}:${RANKS[s.rank].short}${b.kind === 'event' ? ':' + b.eventId : ''}`;
      const row = (BATTLES[key] ??= { win: 0, lose: 0, draw: 0, partyLv: 0, enemyLv: 0, turns: 0, n: 0 });
      row[b.outcome]++; row.n++; row.turns += b.turn;
      row.partyLv += b.player.team.reduce((x, c) => x + c.level, 0) / b.player.team.length;
      row.enemyLv += b.enemy.team[0].level;
    }
    if (['move', 'switch', 'forceSwitch'].includes(action.type)) battleTurns++;
    else decisions++;
    s = res.state;
    if (s.rank > prevRank) rankYears.push(s.year);
    steps++;
  }
  return {
    seed, cleared: s.screen === 'ending', year: s.clearYear ?? s.year, rank: s.rank, money: s.money, fame: s.fame,
    wanted: s.wanted, acts: s.actNo, decisions, battleTurns, rankYears,
    party: s.party.map((m) => `${getSpecies(m.speciesId).name}${m.level}`).join(' '),
    power: partyPower(s.party), stats: s.stats, flags: s.flags, record: s.endingRecord,
  };
}

const BATTLES = {};
const results = [];
for (let i = 0; i < GAMES; i++) results.push(playOne(SEED0 + i));

const cleared = results.filter((r) => r.cleared);
const avg = (arr, f) => (arr.length ? arr.reduce((a, r) => a + f(r), 0) / arr.length : 0);
const dist = {};
for (const r of cleared) dist[r.year] = (dist[r.year] || 0) + 1;
const eventTotals = {};
for (const r of results) for (const [k, v] of Object.entries(r.stats.events)) eventTotals[k] = (eventTotals[k] || 0) + v;
const sum = (f) => results.reduce((a, r) => a + f(r), 0);

const summary = {
  games: GAMES,
  seeds: `${SEED0}..${SEED0 + GAMES - 1}`,
  clearRate: `${cleared.length}/${GAMES}`,
  clearYearDistribution: dist,
  avgClearYear: +avg(cleared, (r) => r.year).toFixed(2),
  avgActivities: +avg(cleared, (r) => r.acts).toFixed(1),
  avgDecisions: +avg(cleared, (r) => r.decisions).toFixed(1),
  avgBattleTurns: +avg(cleared, (r) => r.battleTurns).toFixed(1),
  avgPromotionLosses: +avg(results, (r) => r.stats.promotionLosses).toFixed(2),
  avgYearOfRank: [1, 2, 3, 4, 5].map((k) => +avg(cleared, (r) => r.rankYears[k - 1] ?? 0).toFixed(2)),
  fieldWinRate: +(sum((r) => r.stats.fieldWins) / Math.max(1, sum((r) => r.stats.fieldWins + r.stats.fieldLosses))).toFixed(3),
  stealSuccessRate: +(sum((r) => r.stats.steals) / Math.max(1, sum((r) => r.stats.stealTries))).toFixed(3),
  silphDone: results.filter((r) => r.flags.silph.status === 'done').length,
  redMedal: results.filter((r) => r.flags.redMedal).length,
  legendCaught: results.filter((r) => r.flags.legend.status === 'caught').length,
  ashDone: results.filter((r) => r.flags.ash === 'done').length,
  handsomeDone: results.filter((r) => r.flags.handsome === 'done').length,
  avgFinalMoney: Math.round(avg(cleared, (r) => r.money)),
  eventTotals,
  notCleared: results.filter((r) => !r.cleared).map((r) => ({ seed: r.seed, year: r.year, rank: r.rank, power: r.power, party: r.party })),
};
console.log(JSON.stringify(summary, null, 1));
if (process.argv.includes('--battles')) {
  console.log('\n전투 유형:계급[:사건]        승/패/무   평균 아군Lv  적 선두Lv  평균 턴');
  for (const [k, v] of Object.entries(BATTLES).sort()) {
    console.log(k.padEnd(28), `W${v.win} L${v.lose} D${v.draw}`.padEnd(14), (v.partyLv / v.n).toFixed(1).padStart(8), (v.enemyLv / v.n).toFixed(1).padStart(10), (v.turns / v.n).toFixed(1).padStart(8));
  }
}
if (process.argv.includes('--verbose')) for (const r of results.slice(0, 5)) console.log(r.seed, r.year, r.rankYears, r.party, r.power);
