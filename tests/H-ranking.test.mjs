// H · 랭킹 정렬 테스트 (src/game/ranking.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRecords, sortRecords, addRecord, emptyRanking } from '../src/game/ranking.js';

const rec = (name, clearYear, legendCount, money, completionOrder) => ({ runId: name, playerName: name, clearYear, legendCount, money, completionOrder });

test('H-1 클리어 연차가 빠른 기록이 먼저 (6년·전설0·1000원 > 7년·전설1·5000원, GDD 17쪽)', () => {
  const a = rec('a', 7, 1, 5000, 1);
  const b = rec('b', 6, 0, 1000, 2);
  assert.deepEqual(sortRecords([a, b]).map((r) => r.runId), ['b', 'a']);
  assert.ok(compareRecords(b, a) < 0);
});

test('H-2 같은 연차면 전설 수 많은 쪽 → 같으면 자금 많은 쪽 → 같으면 먼저 완료한 쪽', () => {
  const list = [rec('d', 6, 0, 1000, 4), rec('c', 6, 0, 1000, 3), rec('b', 6, 0, 9000, 2), rec('a', 6, 1, 10, 1)];
  assert.deepEqual(sortRecords(list).map((r) => r.runId), ['a', 'b', 'c', 'd']);
});

test('H-3 정렬은 원본 배열을 바꾸지 않는다', () => {
  const list = [rec('x', 9, 0, 0, 1), rec('y', 5, 0, 0, 2)];
  const copy = list.slice();
  sortRecords(list);
  assert.deepEqual(list, copy);
});

test('H-4 같은 판(runId)은 한 번만 등록되고, 완료 순서가 부여된다', () => {
  let r = emptyRanking();
  r = addRecord(r, { runId: 'run1', clearYear: 7, legendCount: 0, money: 100 }).ranking;
  const again = addRecord(r, { runId: 'run1', clearYear: 7, legendCount: 0, money: 100 });
  assert.equal(again.added, false);
  assert.equal(again.ranking.records.length, 1);
  r = addRecord(r, { runId: 'run2', clearYear: 6, legendCount: 0, money: 100 }).ranking;
  assert.deepEqual(r.records.map((x) => [x.runId, x.completionOrder]), [['run2', 2], ['run1', 1]]);
});
