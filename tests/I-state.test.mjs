// I · 상태 관리 테스트 (src/game/state.js + storage.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNewGame, dispatch, ALLOWED_ACTIONS, validateSave } from '../src/game/state.js';
import { saveGame, loadGame, memoryStorage, SAVE_KEY, RANKING_KEY } from '../src/game/storage.js';
import { addRecord, emptyRanking } from '../src/game/ranking.js';
import { botAction } from '../tools/bot.mjs';

function playUntil(seed, predicate, maxSteps = 20000) {
  let s = createNewGame(seed);
  for (let i = 0; i < maxSteps; i++) {
    if (predicate(s)) return s;
    const r = dispatch(s, botAction(s));
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  return null;
}

test('I-1 화면마다 허용된 행동만 처리하고, 거부 시 원본 상태(난수 포함)를 그대로 돌려준다', () => {
  const s = createNewGame(1);
  for (const t of ['field', 'train', 'move', 'lootDecide', 'promotionBattle', 'eventChoice']) {
    const r = dispatch(s, { type: t });
    assert.equal(r.ok, false, t);
    assert.equal(r.state, s);
  }
  const b = dispatch(s, { type: 'chooseStarter', speciesId: 19 }).state;
  const before = JSON.stringify(b);
  assert.equal(dispatch(b, { type: 'move', slot: 0 }).ok, false);
  assert.equal(JSON.stringify(b), before, '원본은 절대 바뀌지 않음');
});

test('I-2 새로고침 후 보상이 중복 지급되지 않는다 (승리 직후 저장 → 다시 불러와 같은 행동 반복)', () => {
  const store = memoryStorage();
  // 현장 승리 직후(보상·강탈 판정 완료) 상태
  const won = playUntil(5, (s) => s.battle?.kind === 'field' && s.battle.phase === 'over' && s.battle.outcome === 'win');
  saveGame(won, store);
  const reloaded = loadGame(store).state;
  assert.deepEqual(reloaded, JSON.parse(JSON.stringify(won)), '저장 → 불러오기 결과가 동일');
  // 같은 배틀의 마지막 기술을 다시 보내도 거부
  assert.equal(dispatch(reloaded, { type: 'move', slot: 0 }).ok, false);
  // 강탈 결과는 저장된 값 그대로 (다시 추첨되지 않음)
  assert.deepEqual(reloaded.battle.result.steal, won.battle.result.steal);
  // 계속 → 전리품/사건으로 한 번만 이동
  const next = dispatch(reloaded, { type: 'battleContinue' });
  assert.ok(next.ok);
  assert.equal(dispatch(next.state, { type: 'battleContinue' }).ok, false, '두 번째 계속은 거부');
  assert.equal(next.state.money, won.money, '계속 버튼으로 돈이 늘지 않음');
});

test('I-3 전리품 처리 버튼 연타: 두 번째 처리는 거부되고 돈은 한 번만 증가', () => {
  const s = playUntil(7, (x) => x.screen === 'loot' && x.loot?.mode === 'field' && !x.loot.pendingReplace);
  const r1 = dispatch(s, { type: 'lootDecide', index: 0, action: 'sell' });
  const r2 = dispatch(r1.state, { type: 'lootDecide', index: 0, action: 'sell' });
  assert.ok(r1.ok);
  assert.equal(r2.ok, false);
  assert.equal(r2.state.money, r1.state.money);
  // 새로고침(저장·불러오기) 후 다시 보내도 같다
  const store = memoryStorage();
  saveGame(r1.state, store);
  assert.equal(dispatch(loadGame(store).state, { type: 'lootDecide', index: 0, action: 'sell' }).ok, false);
});

test('I-4 강제 교체 중 새로고침하면 교체 화면으로 돌아온다', () => {
  const s = playUntil(11, (x) => x.screen === 'switch');
  assert.ok(s, '시드 11은 강제 교체 상황에 도달한다');
  const store = memoryStorage();
  saveGame(s, store);
  const l = loadGame(store).state;
  assert.equal(l.screen, 'switch');
  assert.deepEqual(ALLOWED_ACTIONS[l.screen], ['forceSwitch']);
});

test('I-5 엔딩 기록은 한 번만 등록된다 (같은 판을 다시 등록해도 1건)', () => {
  const s = playUntil(1, (x) => x.screen === 'ending');
  assert.ok(s, '시드 1은 엔딩 도달');
  assert.ok(s.endingRecord);
  let r = emptyRanking();
  r = addRecord(r, s.endingRecord).ranking;
  r = addRecord(r, s.endingRecord).ranking;
  assert.equal(r.records.length, 1);
  assert.deepEqual(ALLOWED_ACTIONS.ending, [], '엔딩에서는 판 상태를 바꾸는 행동이 없음');
});

test('I-6 원본 게임과 다른 저장 키 · 손상된 저장은 감지', () => {
  assert.notEqual(SAVE_KEY, 'rocket-career-v2');
  assert.notEqual(RANKING_KEY, 'rocket-career-v2');
  const store = memoryStorage();
  store.setItem(SAVE_KEY, '{"schemaVersion":1,"screen":"base","party":[{"speciesId":999,"moves":[]}],"money":1,"rng":{"s":1}}');
  assert.equal(loadGame(store).status, 'corrupt');
  store.setItem(SAVE_KEY, '{not json');
  assert.equal(loadGame(store).status, 'corrupt');
  assert.deepEqual(validateSave(createNewGame(1)), []);
});

test('I-7 상태 변경 순서: 활동 시작 시 활동 번호가 한 번만 오르고, 4회 뒤 연말 심사로 간다', () => {
  let s = dispatch(createNewGame(21), { type: 'chooseStarter', speciesId: 109 }).state;
  for (let i = 1; i <= 4; i++) {
    s = dispatch(s, { type: 'train' }).state;
    assert.equal(s.yearActs, i);
    assert.equal(s.actNo, i);
    assert.equal(s.screen, 'event');
    while (s.screen === 'event' || s.screen === 'battle' || s.screen === 'switch' || s.screen === 'loot') s = dispatch(s, botAction(s)).state;
  }
  assert.equal(s.screen, 'review');
  assert.equal(dispatch(s, { type: 'train' }).ok, false, '연말에는 활동 불가');
});
