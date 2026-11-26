// 포켓몬 개체 생성과 성장 (GDD 7쪽 · 지시서 16항)
// 개체 = { uid, speciesId, level, moves[] }. 전투 밖에서는 HP를 저장하지 않는다(매 전투 최대 HP로 시작).
import { defaultMoves, movesLearnedBetween, getMove } from './data.js';

export const MAX_LEVEL = 100;

export function createMon(state, speciesId, level) {
  const uid = state ? `m${state.nextUid++}` : `tmp-${speciesId}-${level}`;
  return { uid, speciesId, level, moves: defaultMoves(speciesId, level) };
}

/**
 * 레벨 올리기. 새로 배우는 구현 기술이 있으면 원작처럼 빈 슬롯에 넣고,
 * 4개가 차 있으면 가장 오래된 기술을 잊는다.
 * 반환: 새로 배운 기술 이름 목록
 */
export function levelUp(mon, amount) {
  const from = mon.level;
  const to = Math.min(MAX_LEVEL, from + amount);
  mon.level = to;
  const learned = [];
  for (const moveId of movesLearnedBetween(mon.speciesId, from, to)) {
    if (mon.moves.includes(moveId)) continue;
    if (mon.moves.length >= 4) mon.moves.shift();
    mon.moves.push(moveId);
    learned.push(getMove(moveId).name);
  }
  return learned;
}
