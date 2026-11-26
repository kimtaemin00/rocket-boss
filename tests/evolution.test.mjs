// 레벨 진화 테스트 (2026-11-26 추가, 보고서 제출 후 추가 기능) — src/game/party.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelUp, evolveIfReady } from '../src/game/party.js';
import { getSpecies } from '../src/game/data.js';
import { createRng } from '../src/game/rng.js';
import { calculatePokemonPower } from '../js/rules.js';
import { createNewGame, dispatch } from '../src/game/state.js';
import { saveGame, loadGame, memoryStorage } from '../src/game/storage.js';

const mon = (speciesId, level) => ({ uid: 't', speciesId, level, moves: [33] });

test('EV-1 원작 레벨 진화: 꼬렛 Lv.19 → +1 → Lv.20 레트라, 진화 전에는 그대로', () => {
  const m = mon(19, 18);
  assert.deepEqual(levelUp(m, 1, createRng(1)).evolutions, []);
  assert.equal(m.speciesId, 19);
  const r = levelUp(m, 2, createRng(1)); // 18→20
  assert.deepEqual(r.evolutions, [{ from: 19, to: 20 }]);
  assert.equal(m.speciesId, 20);
});

test('EV-2 한 번에 두 단계를 넘으면 차례로 진화: 파이리 Lv.15 +25 → 리자드(16) → 리자몽(36)', () => {
  const m = mon(4, 15);
  const r = levelUp(m, 25, createRng(1));
  assert.deepEqual(r.evolutions.map((e) => e.to), [5, 6]);
  assert.equal(m.speciesId, 6);
});

test('EV-3 원작이 돌·교환·친밀도인 진화도 레벨 진화로: 피카츄 30 · 윤겔라 36 · 골뱃 36 · 피츄 15 · 롱스톤 30', () => {
  assert.deepEqual(getSpecies(25).evolution, { level: 30, targets: [26], kind: 'converted' });
  assert.deepEqual(getSpecies(64).evolution, { level: 36, targets: [65], kind: 'converted' });
  assert.deepEqual(getSpecies(42).evolution, { level: 36, targets: [169], kind: 'converted' });
  assert.deepEqual(getSpecies(172).evolution, { level: 15, targets: [25], kind: 'converted' });
  assert.deepEqual(getSpecies(95).evolution, { level: 30, targets: [208], kind: 'converted' });
  const m = mon(64, 35);
  levelUp(m, 1, createRng(1));
  assert.equal(m.speciesId, 65, '윤겔라 Lv.36 → 후딘');
});

test('EV-4 이브이는 Lv.30에 2세대 진화 5종 중 하나로 균등 무작위 (각 약 20%)', () => {
  assert.deepEqual([...getSpecies(133).evolution.targets].sort((a, b) => a - b), [134, 135, 136, 196, 197]);
  const rng = createRng(2026);
  const count = {};
  const N = 10000;
  for (let i = 0; i < N; i++) {
    const m = mon(133, 29);
    levelUp(m, 1, rng);
    count[m.speciesId] = (count[m.speciesId] || 0) + 1;
  }
  for (const id of [134, 135, 136, 196, 197]) assert.ok(Math.abs(count[id] / N - 0.2) < 0.02, `${getSpecies(id).name} ${count[id] / N}`);
});

test('EV-5 다른 갈래 진화도 균등: 배루키 Lv.20 3종 · 냄새꼬·슈륙챙이 Lv.36 · 야돈 Lv.37 각 2종', () => {
  assert.equal(getSpecies(236).evolution.targets.length, 3);
  assert.equal(getSpecies(236).evolution.level, 20);
  for (const [id, lv] of [[44, 36], [61, 36], [79, 37]]) {
    assert.equal(getSpecies(id).evolution.targets.length, 2);
    assert.equal(getSpecies(id).evolution.level, lv);
  }
});

test('EV-6 진화하지 않는 종과 3세대 이후 진화체: 켄타로스 없음 · 이브이 갈래에 리피아 등 없음', () => {
  assert.equal(getSpecies(128).evolution, null);
  assert.ok(getSpecies(133).evolution.targets.every((t) => t <= 251));
  assert.deepEqual(evolveIfReady(mon(128, 100), createRng(1)), []);
});

test('EV-7 진화하면 D 전투력이 진화한 종의 종족값으로 다시 계산되고, 기술은 유지된다', () => {
  const m = { uid: 't', speciesId: 19, level: 19, moves: [33, 98] };
  const before = calculatePokemonPower({ speciesId: 19, level: 20 }); // 꼬렛 Lv.20 = 99
  levelUp(m, 1, createRng(1));
  assert.equal(before, 99);
  assert.equal(calculatePokemonPower(m), Math.floor((55 + 81 * 2 + 60 + 97) * 20 / 50)); // 레트라 Lv.20 = 149
  assert.deepEqual(m.moves.slice(0, 2), [33, 98]);
});

test('EV-8 실제 게임: 합동 훈련으로 진화 → 기록 문장 · 저장 후 불러와도 진화 상태 유지', () => {
  let s = dispatch(createNewGame(8), { type: 'chooseStarter', speciesId: 19 }).state;
  s.party[0].level = 18;
  s = dispatch(s, { type: 'train' }).state;
  assert.equal(s.party[0].speciesId, 20);
  assert.ok(s.lastActivity.lines.some((l) => l.includes('꼬렛은(는) 레트라(으)로 진화했다!')));
  const store = memoryStorage();
  saveGame(s, store);
  const l = loadGame(store);
  assert.equal(l.status, 'ok');
  assert.equal(l.state.party[0].speciesId, 20);
});

test('EV-9 갈래 진화는 게임 난수를 쓰므로 같은 저장본에서 다시 해도 결과가 같다', () => {
  let s = dispatch(createNewGame(33), { type: 'chooseStarter', speciesId: 19 }).state;
  s.party[0] = { ...s.party[0], speciesId: 133, level: 28 };
  const a = dispatch(s, { type: 'train' }).state.party[0].speciesId;
  const b = dispatch(s, { type: 'train' }).state.party[0].speciesId;
  assert.equal(a, b);
  assert.ok([134, 135, 136, 196, 197].includes(a));
});
