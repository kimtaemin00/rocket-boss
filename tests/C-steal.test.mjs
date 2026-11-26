// C · 강탈 성공 확률 테스트 (src/game/steal.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { remainingHpRatio, stealProbability, rollSteal } from '../src/game/steal.js';
import { createRng, nextRandom } from '../src/game/rng.js';

const close = (a, b) => Math.abs(a - b) < 1e-9;

test('C-1 HP 비율 50% → 강탈 확률 55%', () => {
  assert.ok(close(stealProbability(0.5), 0.55));
});

test('C-2 경계값: 10% 이하 25% 고정 · 90% 이상 85% 고정 · 65% → 66.25%', () => {
  assert.equal(stealProbability(0), 0.25);
  assert.equal(stealProbability(0.1), 0.25);
  assert.equal(stealProbability(0.9), 0.85);
  assert.equal(stealProbability(1), 0.85);
  assert.ok(close(stealProbability(0.65), 0.6625));
  assert.ok(stealProbability(0.1000001) > 0.25);
});

test('C-3 x는 아군 전체 기준: 기절(현재 0)과 비출전(최대 HP 그대로)도 분모에 포함 (GDD 11쪽: 156/240 = 0.65)', () => {
  const list = [{ hp: 0, maxHp: 80 }, { hp: 76, maxHp: 80 }, { hp: 80, maxHp: 80 }];
  assert.ok(close(remainingHpRatio(list), 156 / 240));
});

test('C-4 판정: 난수 r < P 이면 성공, r ≥ P 이면 실패', () => {
  const list = [{ hp: 50, maxHp: 100 }];
  for (let seed = 1; seed < 200; seed++) {
    const peek = createRng(seed);
    const r = nextRandom(peek);
    const res = rollSteal(list, createRng(seed));
    assert.equal(res.r, r);
    assert.equal(res.success, r < 0.55);
  }
});

test('C-5 성공률이 확률과 일치한다 (x=0.5, 20000회)', () => {
  const rng = createRng(11);
  let ok = 0;
  for (let i = 0; i < 20000; i++) if (rollSteal([{ hp: 1, maxHp: 2 }], rng).success) ok++;
  assert.ok(Math.abs(ok / 20000 - 0.55) < 0.015);
});

test('C-6 [보고서용] 비출전 포켓몬 포함 규칙의 영향', () => {
  // 선두 혼자 싸워 HP 10%만 남았을 때, 출전하지 않은 동료 수에 따라 확률이 올라간다
  const lead = { hp: 10, maxHp: 100 };
  const rows = [0, 1, 2, 5].map((bench) => {
    const list = [lead, ...Array.from({ length: bench }, () => ({ hp: 100, maxHp: 100 }))];
    const x = remainingHpRatio(list);
    return { bench, x: +x.toFixed(3), p: +stealProbability(x).toFixed(4) };
  });
  // x: 10/100=0.10 · 110/200=0.55 · 210/300=0.70 · 510/600=0.85
  assert.deepEqual(rows.map((r) => r.x), [0.1, 0.55, 0.7, 0.85]);
  assert.deepEqual(rows.map((r) => r.p), [0.25, 0.5875, 0.7, 0.8125]);
});
