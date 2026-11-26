// D · 포켓몬 전투력 평가 테스트 (js/rules.js)
// 보고서 2쪽: calculatePokemonPower() 한 마리 · calculatePartyPower() 파티 합산
import test from 'node:test';
import assert from 'node:assert/strict';
import { baseScore, calculatePokemonPower, calculatePartyPower, evaluatePokemon, checkPromotion } from '../js/rules.js';
import { findLowestScoreIndex, previewLoot } from '../js/rewards.js';
import { getSpecies } from '../js/data.js';

test('D-1 Lv.10 꼬렛 = ⌊249 × 10 ÷ 50⌋ = 49 · Lv.10 또가스 = ⌊300 × 10 ÷ 50⌋ = 60', () => {
  assert.deepEqual(getSpecies(19).base, { hp: 30, atk: 56, def: 35, spe: 72 });
  assert.equal(baseScore(getSpecies(19).base), 249);
  assert.equal(calculatePokemonPower({ speciesId: 19, level: 10 }), 49);
  assert.equal(calculatePokemonPower({ speciesId: 109, level: 10 }), 60);
});

test('D-2 GDD 12쪽 표: 아보 254→50 · 또가스 300→60 · 나옹 255→51 · 주뱃 220→44 (모두 Lv.10)', () => {
  const rows = [[23, 254, 50], [109, 300, 60], [52, 255, 51], [41, 220, 44]];
  for (const [id, base, power] of rows) {
    const v = evaluatePokemon(id, 10);
    assert.equal(v.base, base, getSpecies(id).name);
    assert.equal(v.power, power, getSpecies(id).name);
  }
});

test('D-3 레벨 나눗셈과 내림: Lv.20 꼬렛 99점 · Lv.8 꼬렛 39점', () => {
  assert.equal(evaluatePokemon(19, 20).power, 99);
  assert.equal(evaluatePokemon(19, 8).power, 39);
});

test('D-4 경제 환산: Lv.10 또가스 price 1200원 · fame 12 · score = power', () => {
  const v = evaluatePokemon(109, 10);
  assert.equal(v.score, v.power);
  assert.equal(v.price, 1200);
  assert.equal(v.fame, 12);
  assert.equal(evaluatePokemon(109, 6).fame, 7); // 36 / 5 = 7.2 → 반올림 7 (GDD 28쪽)
});

test('D-5 파티 전투력은 개체별로 내림한 뒤 합산 (49+49=98, 49+60=109)', () => {
  const r = { speciesId: 19, level: 10 };
  const k = { speciesId: 109, level: 10 };
  assert.equal(calculatePartyPower([r, r]), 98);
  assert.equal(calculatePartyPower([r, k]), 109);
  // 일괄 내림이었다면 floor((249+249)×10/50) = 99가 되어 다르다
  assert.notEqual(calculatePartyPower([r, r]), Math.floor(((249 + 249) * 10) / 50));
});

const rattata = { uid: 'a', speciesId: 19, level: 10 };
const koffing = { uid: 'b', speciesId: 109, level: 10 };

test('D-6 같은 전투력이 가치 평가 · 영입/교체 판단 · 승진 판정에 그대로 쓰인다', () => {
  assert.equal(evaluatePokemon(19, 10).score, calculatePokemonPower(rattata)); // 가치 평가
  assert.equal(findLowestScoreIndex([koffing, rattata]), 1); // 교체 후보 = 전투력 최저
  assert.equal(previewLoot({ rank: 0, party: [rattata] }, { speciesId: 109, level: 10 }).recruit.after, 109); // 영입 후 파티 전투력
  assert.equal(checkPromotion(0, [rattata, koffing]).power, 109);
  assert.equal(checkPromotion(0, [rattata, koffing]).eligible, true); // 109 ≥ 100
  assert.equal(checkPromotion(0, [rattata, { ...rattata, uid: 'c' }]).eligible, false); // 98 < 100 → 도전 불가
});
