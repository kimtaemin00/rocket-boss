// A · 턴제 배틀 테스트 (src/game/battle.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { calcStats, baseDamage, calcDamage, createBattle, submitTurn, MAX_TURNS, activeOf } from '../src/game/battle.js';
import { getSpecies } from '../src/game/data.js';
import { createRng } from '../src/game/rng.js';
import { mon, moveId, rawCombatant } from './helpers.mjs';

test('A-1 실능력치: Lv.10 꼬렛 = HP 26 / 공격 16 / 방어 12 / 스피드 19 (GDD 7쪽)', () => {
  assert.deepEqual(calcStats(getSpecies(19).base, 10), { maxHp: 26, atk: 16, def: 12, spe: 19 });
});

test('A-2 피해 공식: Lv.24 공격 56 위력 90 자속 불꽃 → 방어 50 풀 = 기본 25, 63~75 (GDD 9쪽)', () => {
  assert.equal(baseDamage(24, 90, 56, 50), 25);
  const atk = rawCombatant({ level: 24, atk: 56, type: 'fire' });
  const def = rawCombatant({ level: 24, def: 50, type: 'grass' });
  const move = { power: 90, type: 'fire' };
  assert.equal(calcDamage(atk, def, move, 100).damage, 75);
  assert.equal(calcDamage(atk, def, move, 85).damage, 63);
  assert.equal(calcDamage(atk, def, move, 100).stab, 1.5);
  assert.equal(calcDamage(atk, def, move, 100).effectiveness, 2);
});

test('A-3 같은 레벨에서 타입 상성에 따라 피해가 달라진다 (2배 > 1배 > 0.5배 > 0배)', () => {
  const atk = rawCombatant({ level: 30, atk: 60, type: 'electric' });
  const water = { power: 60, type: 'water' };
  const vsFire = calcDamage(atk, rawCombatant({ level: 30, def: 60, type: 'fire' }), water, 100).damage;
  const vsNormal = calcDamage(atk, rawCombatant({ level: 30, def: 60, type: 'normal' }), water, 100).damage;
  const vsGrass = calcDamage(atk, rawCombatant({ level: 30, def: 60, type: 'grass' }), water, 100).damage;
  const ghostHit = calcDamage(atk, rawCombatant({ level: 30, def: 60, type: 'ghost' }), { power: 60, type: 'normal' }, 100).damage;
  assert.ok(vsFire > vsNormal && vsNormal > vsGrass, `${vsFire} > ${vsNormal} > ${vsGrass}`);
  assert.equal(ghostHit, 0, '상성 0배는 피해 0');
});

test('A-4 상성이 0이 아니면 최종 피해는 최소 1', () => {
  const tiny = rawCombatant({ level: 1, atk: 5, type: 'normal' });
  const wall = rawCombatant({ level: 100, def: 500, type: 'rock' });
  assert.equal(calcDamage(tiny, wall, { power: 10, type: 'normal' }, 85).damage, 1);
});

test('A-5 스피드가 빠른 쪽이 먼저 공격하고, 선공 KO 시 후공은 행동하지 못한다', () => {
  // Lv.50 레트라(빠름) vs Lv.5 캐터피(느림)
  const b = createBattle([mon(20, 50, ['hyper-fang'], 'p1')], [mon(10, 5, ['tackle'], 'e1')], { kind: 'field', opponent: { name: '테스트' } });
  const res = submitTurn(b, { type: 'move', slot: 0 }, createRng(1));
  assert.ok(res.ok);
  assert.equal(b.outcome, 'win');
  const moveEvents = b.lastEvents.filter((e) => e.type === 'move');
  assert.equal(moveEvents.length, 1, '캐터피는 쓰러져서 공격하지 못함');
  assert.equal(moveEvents[0].side, 'player');
  assert.equal(activeOf(b.player).hp, activeOf(b.player).stats.maxHp);
});

test('A-6 우선도가 높은 기술(전광석화)은 스피드가 느려도 먼저 나간다', () => {
  // 느린 Lv.5 꼬렛의 전광석화 vs 빠른 Lv.50 레트라의 필살앞니
  const b = createBattle([mon(19, 5, ['quick-attack'], 'p1')], [mon(20, 50, ['hyper-fang'], 'e1')], { kind: 'field', opponent: { name: '테스트' } });
  submitTurn(b, { type: 'move', slot: 0 }, createRng(1));
  assert.equal(b.lastEvents.find((e) => e.type === 'move').side, 'player');
});

test('A-7 자발적 교체는 턴을 소모하고 새 포켓몬이 공격을 받는다', () => {
  const b = createBattle([mon(19, 20, ['tackle'], 'p1'), mon(109, 20, ['tackle'], 'p2')], [mon(19, 20, ['tackle'], 'e1')], { kind: 'field', opponent: { name: '테스트' } });
  const res = submitTurn(b, { type: 'switch', index: 1 }, createRng(3));
  assert.ok(res.ok);
  assert.equal(b.turn, 2, '턴이 1 증가');
  assert.equal(b.player.active, 1);
  const hit = b.lastEvents.find((e) => e.type === 'move');
  assert.equal(hit.defender, 'p2', '새로 나온 또가스가 공격을 받음');
});

test('A-8 기절 후 강제 교체는 턴을 소모하지 않는다 · 기절한 포켓몬은 행동/교체 불가', () => {
  const b = createBattle([mon(10, 3, ['tackle'], 'p1'), mon(19, 30, ['tackle'], 'p2')], [mon(20, 40, ['hyper-fang'], 'e1')], { kind: 'field', opponent: { name: '테스트' } });
  submitTurn(b, { type: 'move', slot: 0 }, createRng(5));
  assert.equal(b.phase, 'forceSwitch');
  const turnBefore = b.turn;
  assert.equal(submitTurn(b, { type: 'move', slot: 0 }, createRng(5)).ok, false, '강제 교체 중 기술 금지');
  assert.equal(submitTurn(b, { type: 'switch', index: 0 }, createRng(5)).ok, false, 'HP 0 포켓몬 선택 금지');
  const ok = submitTurn(b, { type: 'switch', index: 1 }, createRng(5));
  assert.ok(ok.ok);
  assert.equal(b.turn, turnBefore, '턴 수 변화 없음');
  assert.equal(b.phase, 'choose');
});

test('A-9 잘못된 입력은 난수 상태를 소비하지 않는다', () => {
  const b = createBattle([mon(19, 10, ['tackle'], 'p1')], [mon(19, 10, ['tackle'], 'e1')], { kind: 'field', opponent: { name: '테스트' } });
  const rng = createRng(77);
  const before = rng.s;
  assert.equal(submitTurn(b, { type: 'move', slot: 3 }, rng).ok, false);
  assert.equal(submitTurn(b, { type: 'switch', index: 0 }, rng).ok, false);
  assert.equal(rng.s, before);
  assert.equal(b.turn, 1);
});

test('A-10 서로 피해를 줄 수 없으면 300턴 뒤 무승부', () => {
  // 꼬렛(노말 몸통박치기) vs 고오스(고스트 핥기): 서로 상성 0배
  const b = createBattle([mon(19, 20, ['tackle'], 'p1')], [mon(92, 20, ['lick'], 'e1')], { kind: 'field', opponent: { name: '테스트' } });
  const rng = createRng(9);
  let guard = 0;
  while (b.phase !== 'over' && guard++ < 400) submitTurn(b, { type: 'move', slot: 0 }, rng);
  assert.equal(b.outcome, 'draw');
  assert.equal(b.turn, MAX_TURNS);
});

test('A-11 남은 포켓몬이 없으면 패배', () => {
  const b = createBattle([mon(10, 2, ['tackle'], 'p1')], [mon(20, 50, ['hyper-fang'], 'e1')], { kind: 'field', opponent: { name: '테스트' } });
  submitTurn(b, { type: 'move', slot: 0 }, createRng(2));
  assert.equal(b.outcome, 'lose');
});

test('A-12 상대는 쓰러지면 다음 포켓몬을 자동으로 내보낸다(턴 소모 없음)', () => {
  const b = createBattle([mon(20, 60, ['hyper-fang'], 'p1')], [mon(10, 3, ['tackle'], 'e1'), mon(13, 3, ['poison-sting'], 'e2')], { kind: 'field', opponent: { name: '테스트' } });
  submitTurn(b, { type: 'move', slot: 0 }, createRng(4));
  assert.equal(b.enemy.active, 1);
  assert.equal(b.turn, 2);
  assert.ok(b.lastEvents.some((e) => e.type === 'enemySwitch'));
  assert.equal(b.lastEvents.filter((e) => e.type === 'move').length, 1, '새로 나온 적은 그 턴에 행동하지 않음');
});

test('A-13 흡수(+50%)·반동(−25%) 기술은 데이터의 비율만큼 HP가 변한다', () => {
  // 흡수: 노말 꼬렛(HP 10에서 시작)의 흡수 → 고스트 고오스. 고오스의 핥기는 노말에게 0배라 끼어들지 않는다.
  const drain = createBattle([mon(19, 30, ['absorb'], 'p1')], [mon(92, 30, ['lick'], 'e1')], { kind: 'field', opponent: { name: '테스트' }, hpOverride: { p1: 10 } });
  submitTurn(drain, { type: 'move', slot: 0 }, createRng(8));
  const d = drain.lastEvents.find((e) => e.type === 'move' && e.side === 'player');
  assert.equal(drain.player.team[0].hp, Math.min(drain.player.team[0].stats.maxHp, 10 + Math.max(1, Math.floor(d.damage * 0.5))));
  // 반동: 고스트 고오스의 돌진 → 노말 꼬렛. 꼬렛의 몸통박치기는 고스트에게 0배.
  const recoil = createBattle([mon(92, 30, ['take-down'], 'p1')], [mon(19, 30, ['tackle'], 'e1')], { kind: 'field', opponent: { name: '테스트' } });
  submitTurn(recoil, { type: 'move', slot: 0 }, createRng(8));
  const r = recoil.lastEvents.find((e) => e.type === 'move' && e.side === 'player');
  const self = recoil.player.team[0];
  assert.equal(self.hp, self.stats.maxHp - Math.max(1, Math.floor(r.damage * 0.25)));
  assert.ok(moveId('absorb'));
});
