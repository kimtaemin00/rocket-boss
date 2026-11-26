// 전체 흐름 테스트 (2026-11-26 추가): 실제 dispatch()만으로 게임 기능을 확인한다
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNewGame, dispatch } from '../src/game/state.js';
import { saveGame, loadGame, memoryStorage } from '../src/game/storage.js';
import { evaluatePokemon } from '../js/rules.js';
import { capacityFor } from '../src/game/disposal.js';
import { botAction } from '../tools/bot.mjs';

function playUntil(seed, pred) {
  let s = createNewGame(seed);
  for (let i = 0; i < 20000; i++) {
    if (pred(s)) return s;
    if (s.screen === 'ending') return null;
    s = dispatch(s, botAction(s)).state;
  }
  return null;
}

test('흐름-1 새 게임 → D급 · Lv.8 스타터 1마리 · 300원 · 현장 작전/합동 훈련 선택 가능', () => {
  const s0 = createNewGame(1);
  assert.equal(s0.screen, 'start');
  const s = dispatch(s0, { type: 'chooseStarter', speciesId: 52 }).state;
  assert.equal(s.rank, 0);
  assert.equal(s.party.length, 1);
  assert.equal(s.party[0].level, 8);
  assert.equal(s.money, 300);
  assert.equal(s.screen, 'base');
  assert.ok(dispatch(s, { type: 'field' }).ok);
  assert.ok(dispatch(s, { type: 'train' }).ok);
});

test('흐름-2 현장 배틀 → 승리 보상 · 강탈 판정, 훈련 → 전원 Lv+2', () => {
  const won = playUntil(3, (s) => s.battle?.kind === 'field' && s.battle.phase === 'over' && s.battle.outcome === 'win');
  assert.ok(won.battle.result.steal, '승리 직후 강탈 판정 결과 저장');
  const base = dispatch(createNewGame(2), { type: 'chooseStarter', speciesId: 19 }).state;
  const trained = dispatch(base, { type: 'train' }).state;
  assert.equal(trained.party[0].level, 10);
  assert.equal(trained.screen, 'event');
});

test('흐름-3 강탈 성공 → 판매 · 헌납 · 영입이 각각 실제 상태에 반영', () => {
  const s = playUntil(7, (x) => x.screen === 'loot' && x.loot.mode === 'field' && x.party.length < capacityFor(x.rank));
  assert.ok(s, '빈자리가 있는 전리품 상태');
  const c = s.loot.candidates[0];
  const v = evaluatePokemon(c.speciesId, c.level);
  const sell = dispatch(s, { type: 'lootDecide', index: 0, action: 'sell' }).state;
  assert.equal(sell.money, s.money + Math.floor(v.price * 1.5));
  const donate = dispatch(s, { type: 'lootDecide', index: 0, action: 'donate' }).state;
  assert.equal(donate.money, s.money + v.price);
  assert.equal(donate.fame, s.fame + v.fame);
  assert.equal(donate.donations, s.donations + 1);
  const recruit = dispatch(s, { type: 'lootDecide', index: 0, action: 'recruit' }).state;
  assert.equal(recruit.party.length, s.party.length + 1);
  assert.equal(recruit.party.at(-1).speciesId, c.speciesId);
  for (const t of [sell, donate, recruit]) assert.equal(t.screen, 'event', '처리 후 사건(F)으로 이동');
});

test('흐름-4 랜덤 사건 → 승진전 → 엔딩까지 한 판, 저장 후 불러오기', () => {
  const store = memoryStorage();
  let s = createNewGame(1);
  let sawRoulette = false;
  let sawPromotion = false;
  for (let i = 0; i < 20000 && s.screen !== 'ending'; i++) {
    s = dispatch(s, botAction(s)).state;
    if (s.event?.source === 'roulette') sawRoulette = true;
    if (s.battle?.kind === 'promotion') sawPromotion = true;
    if (i % 50 === 0) { // 중간중간 저장 → 불러오기한 상태로 계속 진행
      saveGame(s, store);
      s = loadGame(store).state;
    }
  }
  assert.equal(s.screen, 'ending');
  assert.ok(sawRoulette && sawPromotion);
  assert.equal(s.rank, 5);
  saveGame(s, store);
  const l = loadGame(store);
  assert.equal(l.status, 'ok');
  assert.equal(l.state.screen, 'ending');
});
