// G · 연말 승진 판정 테스트 (js/rules.js: checkPromotion · applyPromotionResult + state.js 연결)
import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, meetsRequirement, checkPromotion } from '../js/rules.js';
import { createNewGame, dispatch } from '../src/game/state.js';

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
