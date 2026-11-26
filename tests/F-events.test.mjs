// F · 가중 랜덤 이벤트 테스트 (js/events.js: selectEvent · rouletteSelect · 예약)
import test from 'node:test';
import assert from 'node:assert/strict';
import { rouletteSelect, eventCandidates, reserve, takeReservation, selectEvent, refreshUnlocks, registerRetries } from '../js/events.js';
import { createNewGame } from '../src/game/state.js';
import { createRng, nextRandom } from '../src/game/rng.js';

const INITIAL = [
  { id: 'ordinary', weight: 40 }, { id: 'blackMarket', weight: 15 }, { id: 'coworker', weight: 12 }, { id: 'police', weight: 5 }, { id: 'meowthBalloon', weight: 8 },
];

test('F-1 누적합이 처음 target보다 커지는 항목을 고른다 (경계 포함)', () => {
  assert.equal(rouletteSelect(INITIAL, 0).index, 0); // target 0 → 누적 40 > 0
  assert.equal(rouletteSelect(INITIAL, 39.999 / 80).index, 0);
  assert.equal(rouletteSelect(INITIAL, 40 / 80).index, 1); // target 40 → 40은 40보다 크지 않으므로 다음
  assert.equal(rouletteSelect(INITIAL, 79.9 / 80).index, 4);
  assert.equal(rouletteSelect(INITIAL, 0.5).total, 80);
});

test('F-2 가중치가 큰 사건이 더 자주 나온다 (10만 회, 이론값 ±1%p)', () => {
  const rng = createRng(2024);
  const counts = new Array(INITIAL.length).fill(0);
  const N = 100000;
  for (let i = 0; i < N; i++) counts[rouletteSelect(INITIAL, nextRandom(rng)).index]++;
  INITIAL.forEach((c, i) => assert.ok(Math.abs(counts[i] / N - c.weight / 80) < 0.01, `${c.id} ${counts[i] / N}`));
  assert.ok(counts[0] > counts[1] && counts[1] > counts[2] && counts[2] > counts[4] && counts[4] > counts[3]);
});

test('F-3 초기 후보 5개 합 80, 경찰 6.25% · 수배도 100이면 경찰 25/100 (GDD 14쪽)', () => {
  const s = createNewGame(1);
  const c0 = eventCandidates(s);
  assert.deepEqual(c0.map((c) => c.id).sort(), INITIAL.map((c) => c.id).sort());
  assert.equal(c0.reduce((a, c) => a + c.weight, 0), 80);
  s.wanted = 100;
  const c1 = eventCandidates(s);
  assert.equal(c1.find((c) => c.id === 'police').weight, 25);
  assert.equal(c1.reduce((a, c) => a + c.weight, 0), 100);
});

test('F-4 조건을 만족하지 않는 사건은 후보에서 빠진다 (지하 창고는 B급부터)', () => {
  const s = createNewGame(1);
  assert.equal(eventCandidates(s).some((c) => c.id === 'warehouse'), false);
  s.rank = 2;
  assert.equal(eventCandidates(s).some((c) => c.id === 'warehouse'), true);
  s.flags.ash = 'reserved';
  assert.equal(eventCandidates(s).some((c) => c.id === 'meowthBalloon'), false);
});

test('F-5 예약: 가능 활동 번호가 된 것 중 먼저 등록한 것을 꺼내고, 같은 사건은 중복 등록하지 않는다', () => {
  const s = createNewGame(1);
  s.actNo = 3;
  assert.equal(reserve(s, 'ash', 4), true);
  assert.equal(reserve(s, 'ash', 4), false);
  reserve(s, 'coworkerTraining', 4);
  assert.equal(takeReservation(s), null, '활동 3에서는 아직 꺼낼 수 없음');
  s.actNo = 4;
  assert.equal(takeReservation(s).eventId, 'ash');
  assert.equal(takeReservation(s).eventId, 'coworkerTraining');
  assert.equal(takeReservation(s), null);
});

test('F-6 예약이 있으면 룰렛 대신 예약 사건이 나온다', () => {
  const s = createNewGame(1);
  s.actNo = 5;
  reserve(s, 'ash', 5);
  const d = selectEvent(s, s.rng);
  assert.equal(d.eventId, 'ash');
  assert.equal(d.source, 'reserved');
});

test('F-7 헌납 3회 후 뒤늦게 B급이 되어도 실프 작전이 예약된다 (GDD 29쪽)', () => {
  const s = createNewGame(1);
  s.donations = 3;
  refreshUnlocks(s);
  assert.equal(s.flags.silph.status, 'locked', 'C급 이하에서는 잠김');
  s.rank = 2;
  s.actNo = 10;
  refreshUnlocks(s);
  assert.equal(s.flags.silph.status, 'reserved');
  assert.deepEqual(s.reservations.map((r) => [r.eventId, r.availableAct]), [['silph', 11]]);
});

test('F-8 "다음에 도전"한 실프는 다음 해 첫 활동 뒤에 다시 예약된다', () => {
  const s = createNewGame(1);
  s.year = 3;
  s.actNo = 12;
  s.flags.silph = { status: 'wait', retryYear: 4 };
  registerRetries(s);
  assert.equal(s.reservations.length, 0, '아직 3년 차');
  s.year = 4;
  registerRetries(s);
  assert.deepEqual(s.reservations.map((r) => [r.eventId, r.availableAct]), [['silph', 13]]);
});
