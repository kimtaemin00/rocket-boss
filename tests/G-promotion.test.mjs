// G · 연말 승진 판정 테스트 (js/rules.js + state.js 연결)
// 보고서 2쪽: checkPromotion()이 파티 전투력과 기준을 비교, applyPromotionResult()가 승패에 따라 계급 갱신
import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, meetsRequirement, checkPromotion, applyPromotionResult } from '../js/rules.js';
import { botAction } from '../tools/bot.mjs';
import { createNewGame, dispatch } from '../js/state.js';

test('G-1 전투력 99점은 승진 불가(1점 부족), 100점은 첫 승진전 도전 가능', () => {
  assert.deepEqual(meetsRequirement(0, 99), { required: 100, eligible: false, shortfall: 1 });
  assert.deepEqual(meetsRequirement(0, 100), { required: 100, eligible: true, shortfall: 0 });
});

test('G-2 계급별 기준 100 · 225 · 400 · 750 · 1200', () => {
  assert.deepEqual(RANKS.slice(0, 5).map((r) => r.required), [100, 225, 400, 750, 1200]);
  for (const [rank, req] of [[1, 225], [2, 400], [3, 750], [4, 1200]]) {
    assert.equal(meetsRequirement(rank, req - 1).eligible, false);
    assert.equal(meetsRequirement(rank, req).eligible, true);
  }
});

test('G-3 실제 파티: 꼬렛 Lv.20(99점) 혼자면 미달, 꼬렛 Lv.10 + 나옹 Lv.10 (100점)이면 도전 가능', () => {
  assert.equal(checkPromotion(0, [{ speciesId: 19, level: 20 }]).power, 99);
  assert.equal(checkPromotion(0, [{ speciesId: 19, level: 20 }]).eligible, false);
  const r = checkPromotion(0, [{ speciesId: 19, level: 10 }, { speciesId: 52, level: 10 }]);
  assert.equal(r.power, 100);
  assert.equal(r.eligible, true);
  assert.equal(r.trainerKey, 'seniorGrunt');
});

function reviewState(levels) {
  const s = createNewGame(3);
  s.party = levels.map(([sp, lv], i) => ({ uid: `m${i}`, speciesId: sp, level: lv, moves: [33] }));
  s.screen = 'review';
  s.yearActs = 4;
  s.review = checkPromotion(0, s.party);
  return s;
}

test('G-4 기준 미달이면 승진전 버튼이 거부되고, 다음 해로 가도 계급 유지', () => {
  const s = reviewState([[19, 20]]);
  const r = dispatch(s, { type: 'promotionBattle' });
  assert.equal(r.ok, false);
  const n = dispatch(s, { type: 'nextYear' }).state;
  assert.equal(n.rank, 0);
  assert.equal(n.year, 2);
  assert.equal(n.age, 11);
  assert.equal(n.yearActs, 0);
});

test('G-5 기준을 넘어도 자동 승진하지 않고, 승진전 승리 시에만 한 단계 · 한 해 한 번', () => {
  const s = reviewState([[20, 40], [20, 40]]);
  let t = dispatch(s, { type: 'promotionBattle' }).state;
  assert.equal(t.rank, 0, '도전만으로는 승진하지 않음');
  assert.equal(t.screen, 'battle');
  let guard = 0;
  while (t.battle.phase !== 'over' && guard++ < 300) t = dispatch(t, t.screen === 'switch' ? { type: 'forceSwitch', index: 1 } : { type: 'move', slot: 0 }).state;
  assert.equal(t.battle.outcome, 'win');
  assert.equal(t.rank, 1);
  t = dispatch(t, { type: 'battleContinue' }).state;
  assert.equal(t.screen, 'base');
  assert.equal(t.year, 2);
  // 같은 해 두 번째 승진전 시도는 상태 자체에서 막힌다
  const again = { ...structuredClone(s), promotionTriedYear: s.year };
  assert.equal(dispatch(again, { type: 'promotionBattle' }).ok, false);
});

test('G-6 승진전 패배 시 현재 계급 유지', () => {
  const s = reviewState([[19, 10], [52, 10]]);
  s.review = { ...s.review, eligible: true };
  s.rank = 0;
  // 강한 상대로 바꾸기 위해 S급 심사로 설정 (비주기)
  s.rank = 4;
  s.review = { ...checkPromotion(4, s.party), eligible: true };
  let t = dispatch(s, { type: 'promotionBattle' }).state;
  let guard = 0;
  while (t.battle.phase !== 'over' && guard++ < 300) {
    const idx = t.battle.player.team.findIndex((c, i) => c.hp > 0 && i !== t.battle.player.active);
    t = dispatch(t, t.screen === 'switch' ? { type: 'forceSwitch', index: idx } : { type: 'move', slot: 0 }).state;
  }
  assert.equal(t.battle.outcome, 'lose');
  assert.equal(t.rank, 4);
  t = dispatch(t, { type: 'battleContinue' }).state;
  assert.equal(t.rank, 4);
  assert.equal(t.ended, false);
});

test('G-7 한 해 활동 4회 → 네 번째 활동의 사건까지 끝나야 연말 심사 (심사 결과 = checkPromotion)', () => {
  let s = dispatch(createNewGame(21), { type: 'chooseStarter', speciesId: 19 }).state;
  for (let act = 1; act <= 4; act++) {
    assert.equal(s.screen, 'base');
    s = dispatch(s, { type: 'train' }).state;
    assert.equal(s.screen, 'event', '활동 뒤 사건');
    while (s.screen !== 'base' && s.screen !== 'review') s = dispatch(s, botAction(s)).state;
    if (act < 4) assert.equal(s.screen, 'base');
  }
  assert.equal(s.screen, 'review');
  assert.deepEqual(s.review, checkPromotion(0, s.party));
});

test('G-8 applyPromotionResult: 승리 +1계급 · 패배/무승부 유지 · 비주기 승리 엔딩', () => {
  const s = createNewGame(1);
  assert.deepEqual(applyPromotionResult(s, 'win'), { promoted: true, from: 0, to: 1, isFinal: false });
  assert.equal(applyPromotionResult(s, 'lose').promoted, false);
  assert.equal(applyPromotionResult(s, 'draw').promoted, false);
  assert.equal(s.rank, 1);
  s.rank = 4;
  s.year = 6;
  assert.equal(applyPromotionResult(s, 'win').isFinal, true);
  assert.equal(s.rank, 5);
  assert.equal(s.ended, true);
  assert.equal(s.clearYear, 6);
});

test('G-9 실제 비주기전 승리 → 엔딩 화면과 기록', () => {
  const s = createNewGame(5);
  s.party = [1, 2, 3, 4, 5, 6].map((i) => ({ uid: `m${i}`, speciesId: 20, level: 100, moves: [158] })); // Lv.100 레트라, 필살앞니
  s.rank = 4;
  s.year = 7;
  s.yearActs = 4;
  s.screen = 'review';
  s.review = checkPromotion(4, s.party);
  let t = dispatch(s, { type: 'promotionBattle' }).state;
  assert.equal(t.battle.opponent.name, '비주기');
  let guard = 0;
  while (t.battle.phase !== 'over' && guard++ < 300) t = dispatch(t, { type: 'move', slot: 0 }).state;
  assert.equal(t.battle.outcome, 'win');
  assert.equal(t.rank, 5);
  t = dispatch(t, { type: 'battleContinue' }).state;
  assert.equal(t.screen, 'ending');
  assert.equal(t.endingRecord.clearYear, 7);
});
