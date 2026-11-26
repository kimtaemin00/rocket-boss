// E · 판매·헌납·영입 테스트 (src/game/disposal.js + state.js 연결)
import test from 'node:test';
import assert from 'node:assert/strict';
import { findLowestScoreIndex, capacityFor, applySell, applyDonate, applyRecruitReplace, previewLoot } from '../src/game/disposal.js';
import { createNewGame, dispatch } from '../src/game/state.js';
import { calculatePartyPower } from '../js/rules.js';

const m = (speciesId, level, uid) => ({ uid, speciesId, level, moves: [] });

test('E-1 파티가 가득 찼을 때 가장 낮은 score를 찾는다', () => {
  assert.equal(findLowestScoreIndex([m(52, 10), m(19, 10), m(109, 10)]), 1); // 51, 49, 60
  assert.equal(findLowestScoreIndex([m(109, 10), m(52, 10), m(19, 12), m(41, 5)]), 3);
});

test('E-2 동점이면 앞 슬롯을 추천', () => {
  assert.equal(findLowestScoreIndex([m(19, 10, 'a'), m(19, 10, 'b')]), 0);
});

test('E-3 계급별 정원 2·3·4·6·6, 절대 최대 6', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(capacityFor), [2, 3, 4, 6, 6, 6]);
});

test('E-4 판매 = 내림(price × 1.5), 헌납 = price + fame + 헌납 횟수 +1', () => {
  const s = { money: 0, fame: 0, donations: 0 };
  assert.equal(applySell(s, { speciesId: 109, level: 10 }).money, 1800);
  assert.equal(s.money, 1800);
  applyDonate(s, { speciesId: 109, level: 6 }); // score 36 → 720원, 공적 7 (GDD 28쪽)
  assert.deepEqual(s, { money: 2520, fame: 7, donations: 1 });
});

test('E-5 GDD 13쪽 예시: 꼬렛 49 + 나옹 51 가득 → 또가스 60 영입 시 꼬렛과 교체, 111점, 환급 490원', () => {
  const s = { money: 0, rank: 0, party: [m(19, 10, 'a'), m(52, 10, 'b')] };
  const pv = previewLoot(s, { speciesId: 109, level: 10 });
  assert.equal(pv.recruit.full, true);
  assert.equal(pv.recruit.replaceIndex, 0);
  assert.equal(pv.recruit.after, 111);
  assert.equal(pv.recruit.refund, 490);
  const r = applyRecruitReplace(s, m(109, 10, 'c'), pv.recruit.replaceIndex);
  assert.equal(r.refund, 490);
  assert.equal(calculatePartyPower(s.party), 111);
  assert.equal(s.party[0].speciesId, 109, '같은 슬롯에 교체');
});

/** 강탈 성공 상태까지 진행한 판을 찾는다 (실제 dispatch로만 진행) */
function stateWithLoot(fill) {
  for (let seed = 1; seed < 500; seed++) {
    let s = createNewGame(seed);
    s = dispatch(s, { type: 'chooseStarter', speciesId: 19 }).state;
    if (fill) s.party.push({ uid: 'x1', speciesId: 52, level: 10, moves: s.party[0].moves.slice() });
    s = dispatch(s, { type: 'field' }).state;
    let guard = 0;
    while (s.screen === 'battle' && s.battle.phase !== 'over' && guard++ < 300) s = dispatch(s, { type: 'move', slot: 0 }).state;
    if (s.screen === 'switch') continue;
    if (s.battle?.outcome === 'win' && s.loot) return dispatch(s, { type: 'battleContinue' }).state;
  }
  throw new Error('강탈 성공 판을 찾지 못함');
}

test('E-6 교체를 거절하면 파티·돈·전리품이 승인 전 그대로', () => {
  const s0 = stateWithLoot(true);
  assert.equal(s0.screen, 'loot');
  const s1 = dispatch(s0, { type: 'lootDecide', index: 0, action: 'recruit' }).state;
  assert.ok(s1.loot.pendingReplace, '정원 가득 → 교체 비교');
  const s2 = dispatch(s1, { type: 'lootReplace', approve: false }).state;
  assert.equal(s2.money, s0.money);
  assert.deepEqual(s2.party, s0.party);
  assert.equal(s2.loot.pendingReplace, null);
  assert.equal(s2.screen, 'loot');
});

test('E-7 판매·헌납·영입은 하나만 실행된다 (두 번째 처리는 거부)', () => {
  const s0 = stateWithLoot(false);
  const r1 = dispatch(s0, { type: 'lootDecide', index: 0, action: 'sell' });
  assert.ok(r1.ok);
  const r2 = dispatch(r1.state, { type: 'lootDecide', index: 0, action: 'donate' });
  assert.equal(r2.ok, false);
  assert.equal(r2.state.money, r1.state.money);
});
