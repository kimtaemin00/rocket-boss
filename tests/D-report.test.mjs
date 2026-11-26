// D · 제출 보고서 2쪽 기준 테스트 (2026-11-26 추가)
// 보고서: js/rules.js의 calculatePokemonPower()가 한 마리 점수, calculatePartyPower()가 파티 합산
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePokemonPower, calculatePartyPower, evaluatePokemon, checkPromotion } from '../js/rules.js';
import { findLowestScoreIndex, previewLoot } from '../src/game/disposal.js';

const rattata = { uid: 'a', speciesId: 19, level: 10 };
const koffing = { uid: 'b', speciesId: 109, level: 10 };

test('D-R1 calculatePokemonPower: Lv.10 꼬렛 49 (249×10÷50=49.8→49) · Lv.10 또가스 60 (300×10÷50)', () => {
  assert.equal(calculatePokemonPower(rattata), 49);
  assert.equal(calculatePokemonPower(koffing), 60);
});

test('D-R2 calculatePartyPower: 꼬렛+또가스 109 · 꼬렛 2마리 98', () => {
  assert.equal(calculatePartyPower([rattata, koffing]), 109);
  assert.equal(calculatePartyPower([rattata, { ...rattata, uid: 'c' }]), 98);
});

test('D-R3 같은 전투력이 가치 평가 · 영입/교체 판단 · 승진 판정에 그대로 쓰인다', () => {
  assert.equal(evaluatePokemon(19, 10).score, calculatePokemonPower(rattata)); // 가치 평가
  assert.equal(findLowestScoreIndex([koffing, rattata]), 1); // 교체 후보 = 전투력 최저
  assert.equal(previewLoot({ rank: 0, party: [rattata] }, { speciesId: 109, level: 10 }).recruit.after, 109); // 영입 후 파티 전투력
  assert.equal(checkPromotion(0, [rattata, koffing]).power, 109);
  assert.equal(checkPromotion(0, [rattata, koffing]).eligible, true); // 109 ≥ 100
  assert.equal(checkPromotion(0, [rattata, { ...rattata, uid: 'c' }]).eligible, false); // 98 < 100 → 도전 불가
});
