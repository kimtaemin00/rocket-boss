// ============================================================
// 알고리즘 B · 전투 AI (그리디 기술 선택)  (담당: 친구 설계 / GDD 10쪽)
// ------------------------------------------------------------
// 입력: 적 포켓몬, 현재 상대, 보유 기술, AI 유형(normal | boss), 난수 상태
// 처리: 각 기술의 예상 피해 = 기본 피해(A) × 자속 × 상성 × 0.925 (소수점 유지)
//       가장 큰 값을 가진 기술이 1위. 동점이면 앞 슬롯.
//       normal: 80% 1위 기술, 20%는 나머지 기술 중 균등 선택 / boss: 항상 1위
// 출력: 기술 슬롯 번호 하나
// ============================================================
import { getMove, typeMultiplier, STRUGGLE_MOVE_ID } from './data.js';
import { baseDamage, battleMoveIds, stabOf } from './battle.js';
import { nextRandom, randInt } from './rng.js';

export const AVERAGE_RANDOM = 0.925;
export const BEST_MOVE_RATE = 0.8;

/** 예상 피해 (소수점 유지) */
export function expectedDamage(attacker, defender, move) {
  if (move.power == null) return 0;
  const base = baseDamage(attacker.level, move.power, attacker.stats.atk, defender.stats.def);
  if (move.id === STRUGGLE_MOVE_ID) return base * AVERAGE_RANDOM;
  const eff = typeMultiplier(move.type, defender.type);
  return base * stabOf(attacker.type, move.type) * eff * AVERAGE_RANDOM;
}

/** 사용할 수 있는 기술 슬롯별 예상 피해 목록 */
export function scoreMoves(attacker, defender) {
  const list = [];
  battleMoveIds(attacker).forEach((id, slot) => {
    const move = getMove(id);
    if (!move?.usable && id !== STRUGGLE_MOVE_ID) return;
    list.push({ slot, moveId: id, name: move.name, expected: expectedDamage(attacker, defender, move) });
  });
  return list;
}

/** 그리디: 첫 기술을 잠정 1위로 두고, 더 큰 값을 만났을 때만 바꾼다 (동점 → 앞 슬롯) */
export function bestMoveIndex(scores) {
  let best = 0;
  for (let i = 1; i < scores.length; i++) {
    if (scores[i].expected > scores[best].expected) best = i;
  }
  return best;
}

/**
 * 기술 선택. 사용할 기술이 없으면 -1.
 * rng가 null이면 난수를 쓰지 않고 항상 최선 기술(자동 전투·보스용)
 */
export function chooseMove(attacker, defender, aiType = 'normal', rng = null) {
  const scores = scoreMoves(attacker, defender);
  if (scores.length === 0) return -1;
  const best = bestMoveIndex(scores);
  if (scores.length === 1 || aiType === 'boss' || !rng) return scores[best].slot;
  if (nextRandom(rng) < BEST_MOVE_RATE) return scores[best].slot;
  const others = scores.filter((_, i) => i !== best);
  return others[randInt(rng, others.length)].slot;
}
