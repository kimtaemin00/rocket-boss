// B · 전투 AI 테스트 (src/game/battleAI.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { expectedDamage, scoreMoves, bestMoveIndex, chooseMove } from '../src/game/battleAI.js';
import { getMove } from '../src/game/data.js';
import { createRng } from '../src/game/rng.js';
import { moveId, rawCombatant, combatant } from './helpers.mjs';

// GDD 10쪽 예시: Lv.50, 공격·방어 100, 자속 없음, 풀 타입 상대
const example = () => {
  const moves = [moveId('take-down'), moveId('flame-wheel'), moveId('water-pulse'), moveId('acid')]; // 노말90 · 불꽃60 · 물60 · 독40
  const atk = rawCombatant({ level: 50, atk: 100, type: 'electric', moves });
  const def = rawCombatant({ level: 50, def: 100, type: 'grass' });
  return { atk, def, moves };
};

test('B-1 예상 피해 = 기본 피해 × 자속 × 상성 × 0.925 (GDD 10쪽: 37.93 / 51.80 / 12.95 / 35.15)', () => {
  const { atk, def, moves } = example();
  assert.deepEqual(moves.map((m) => getMove(m).power), [90, 60, 60, 40]);
  const got = moves.map((m) => +expectedDamage(atk, def, getMove(m)).toFixed(2));
  assert.deepEqual(got, [37.93, 51.8, 12.95, 35.15]);
});

test('B-2 예상 피해가 가장 큰 기술(불꽃 위력 60)을 위력 90 노말 기술보다 우선 선택', () => {
  const { atk, def } = example();
  assert.equal(chooseMove(atk, def, 'boss', null), 1);
  assert.equal(chooseMove(atk, def, 'boss', createRng(1)), 1);
});

test('B-3 동점이면 앞 슬롯 · 기술이 하나면 그 기술', () => {
  assert.equal(bestMoveIndex([{ expected: 10 }, { expected: 12 }, { expected: 12 }]), 1);
  const one = rawCombatant({ level: 20, type: 'normal', moves: [moveId('tackle')] });
  const def = rawCombatant({ level: 20, type: 'normal' });
  const rng = createRng(5);
  for (let i = 0; i < 50; i++) assert.equal(chooseMove(one, def, 'normal', rng), 0);
});

test('B-4 일반 AI는 약 80% 최선 기술, 보스는 100%', () => {
  const { atk, def } = example();
  const rng = createRng(42);
  let best = 0;
  const N = 20000;
  for (let i = 0; i < N; i++) if (chooseMove(atk, def, 'normal', rng) === 1) best++;
  const rate = best / N;
  assert.ok(Math.abs(rate - 0.8) < 0.015, `최선 기술 비율 ${rate}`);
  for (let i = 0; i < 1000; i++) assert.equal(chooseMove(atk, def, 'boss', rng), 1);
});

test('B-5 구현되지 않은 기술(변화 기술 울음소리)은 후보에서 빠진다', () => {
  const atk = rawCombatant({ level: 20, type: 'normal', moves: [moveId('growl'), moveId('tackle')] });
  const def = rawCombatant({ level: 20, type: 'normal' });
  const scores = scoreMoves(atk, def);
  assert.deepEqual(scores.map((s) => s.slot), [1]);
  const rng = createRng(3);
  for (let i = 0; i < 200; i++) assert.equal(chooseMove(atk, def, 'normal', rng), 1);
});

test('B-6 실제 포켓몬: 피카츄는 물 타입 상대에게 전기 기술을 고른다', () => {
  const pika = combatant(25, 30, ['quick-attack', 'thunder-shock'], 'p');
  const gyara = combatant(7, 30, ['tackle'], 'e'); // 꼬부기(물)
  assert.equal(chooseMove(pika, gyara, 'boss', null), 1);
});
