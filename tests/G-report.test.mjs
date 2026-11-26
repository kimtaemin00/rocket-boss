// G · 제출 보고서 2쪽 기준 테스트 (2026-11-26 추가)
// 보고서: js/rules.js의 checkPromotion()이 파티 전투력과 계급별 기준을 비교, applyPromotionResult()가 승패에 따라 계급 갱신
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPromotion, applyPromotionResult, meetsRequirement } from '../js/rules.js';
import { createNewGame, dispatch } from '../src/game/state.js';
import { botAction } from '../tools/bot.mjs';

test('G-R1 한 해 활동 4회 → 네 번째 활동의 사건까지 끝나야 연말 심사 (심사 결과 = checkPromotion)', () => {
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

test('G-R2 전투력 99는 승진 불가, 100은 승진전 해금 (D급 기준 100)', () => {
  assert.equal(meetsRequirement(0, 99).eligible, false);
  assert.equal(meetsRequirement(0, 100).eligible, true);
  assert.equal(checkPromotion(0, [{ speciesId: 19, level: 20 }]).power, 99); // Lv.20 꼬렛
  assert.equal(checkPromotion(0, [{ speciesId: 19, level: 20 }]).eligible, false);
  assert.equal(checkPromotion(0, [{ speciesId: 19, level: 10 }, { speciesId: 52, level: 10 }]).eligible, true); // 49+51
});

test('G-R3 applyPromotionResult: 승리 +1계급 · 패배/무승부 유지 · 비주기 승리 엔딩', () => {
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

test('G-R4 실제 비주기전 승리 → 엔딩 화면과 기록', () => {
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
