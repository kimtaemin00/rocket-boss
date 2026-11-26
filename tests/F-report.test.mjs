// F · 제출 보고서 2쪽 기준 테스트 (2026-11-26 추가)
// 보고서: js/events.js의 selectEvent()가 실행 가능한 예약을 먼저 처리하고, 없으면 후보 중 가중치로 하나를 뽑는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { selectEvent, eventCandidates, reserve } from '../js/events.js';
import { createNewGame, dispatch } from '../src/game/state.js';
import { botAction } from '../tools/bot.mjs';

test('F-R1 보고서 비교 예시: 초반 5개 후보 균등 20% · 가중 수배도 0 → 5/80=6.25% · 수배도 100 → 25/100=25%', () => {
  const s = createNewGame(1);
  const c0 = eventCandidates(s);
  assert.equal(c0.length, 5);
  assert.equal(1 / c0.length, 0.2);
  const W0 = c0.reduce((a, c) => a + c.weight, 0);
  assert.equal(W0, 80);
  assert.equal(c0.find((c) => c.id === 'police').weight, 5);
  assert.equal(5 / W0, 0.0625);
  s.wanted = 100;
  const c1 = eventCandidates(s);
  const W1 = c1.reduce((a, c) => a + c.weight, 0);
  assert.equal(c1.find((c) => c.id === 'police').weight, 25); // 5 + floor(100 / 5)
  assert.equal(W1, 100);
});

test('F-R2 selectEvent 실제 빈도 (예약 없음, 4만 회): 수배도 0 → 경찰 ≈6.25% · 100 → ≈25%', () => {
  for (const [wanted, expect] of [[0, 0.0625], [100, 0.25]]) {
    const t = createNewGame(9);
    t.wanted = wanted;
    let police = 0;
    const N = 40000;
    for (let i = 0; i < N; i++) if (selectEvent(t, t.rng).eventId === 'police') police++;
    assert.ok(Math.abs(police / N - expect) < 0.01, `수배도 ${wanted}: ${police / N}`);
  }
});

test('F-R3 예약 사건이 있으면 룰렛보다 먼저 실행되고, 이때 추첨 난수를 쓰지 않는다', () => {
  const s = createNewGame(1);
  s.actNo = 7;
  reserve(s, 'coworkerTraining', 7);
  const before = s.rng.s;
  const r = selectEvent(s, s.rng);
  assert.equal(r.eventId, 'coworkerTraining');
  assert.equal(r.source, 'reserved');
  assert.equal(s.rng.s, before);
  assert.equal(s.reservations.length, 0);
});

test('F-R4 나옹 열기구 수리를 도우면 다음 활동 뒤 지우와의 조우가 예약되고 실제로 실행된다', () => {
  let s = dispatch(createNewGame(4), { type: 'chooseStarter', speciesId: 109 }).state;
  s = dispatch(s, { type: 'train' }).state; // 활동 1 끝 → 사건 화면
  // 이번 사건을 나옹 열기구로 지정해 같은 상황을 재현 (선택 이후는 실제 dispatch 처리)
  s.event = { id: 'meowthBalloon', source: 'roulette', stage: 'choice', data: {}, result: null, notice: null, draw: null };
  s = dispatch(s, { type: 'eventChoice', choiceId: 'help' }).state;
  assert.deepEqual(s.reservations.map((r) => [r.eventId, r.availableAct]), [['ash', 2]]);
  s = dispatch(s, { type: 'eventContinue' }).state;
  s = dispatch(s, { type: 'train' }).state; // 활동 2 끝 → 예약 사건
  assert.equal(s.event.id, 'ash');
  assert.equal(s.event.source, 'reserved');
  s = dispatch(s, { type: 'eventChoice', choiceId: 'retreat' }).state;
  assert.equal(s.flags.ash, 'done');
  assert.equal(eventCandidates(s).some((c) => c.id === 'meowthBalloon'), false, '완료 후 열기구 사건은 후보에서 빠짐');
});

test('F-R5 완료한 일회성 사건은 다시 발생하지 않는다 (봇 60판 전체 추적)', () => {
  const ONE_TIME = { ash: ['ash', 'meowthBalloon'], handsome: ['handsome'], silph: ['silph'], red: ['red'], legend: ['burnedTower', 'legendBattle', 'legendRematch'] };
  let checked = 0;
  for (let seed = 1; seed <= 60; seed++) {
    let s = createNewGame(seed);
    const done = {};
    for (let i = 0; i < 20000 && s.screen !== 'ending'; i++) {
      const prev = s.event;
      s = dispatch(s, botAction(s)).state;
      const started = s.event && s.event !== prev && (!prev || prev.result) && s.event.stage === 'choice' && !s.event.result;
      if (started) {
        checked++;
        for (const [key, ids] of Object.entries(ONE_TIME)) {
          if (done[key] && ids.includes(s.event.id)) assert.fail(`seed ${seed}: 완료된 ${key} 이후 ${s.event.id} 재발생`);
        }
      }
      if (s.flags.ash === 'done') done.ash = true;
      if (s.flags.handsome === 'done') done.handsome = true;
      if (s.flags.silph.status === 'done') done.silph = true;
      if (s.flags.red.status === 'done') done.red = true;
      if (s.flags.legend.status === 'caught') done.legend = true;
    }
  }
  assert.ok(checked > 1000, `검사한 사건 수 ${checked}`);
});
