// ============================================================
// 알고리즘 C · 강탈 성공 확률  (담당: 친구 설계 / GDD 11쪽)
// ------------------------------------------------------------
// 입력: 전투가 끝난 순간 아군 전체의 현재 HP·최대 HP, 난수 상태
// 처리: x = 아군 전체 현재 HP 합 ÷ 아군 전체 최대 HP 합
//       (기절한 포켓몬은 현재 HP 0, 출전하지 않은 포켓몬도 포함)
//       x ≤ 0.10 → P = 0.25 / 0.10 < x < 0.90 → P = 0.25 + (x − 0.10) ÷ 0.80 × 0.60 / x ≥ 0.90 → P = 0.85
//       0 ≤ r < 1 난수 r을 뽑아 r < P 이면 성공
// 출력: { x, p, r, success }
// 일반 현장 트레이너전 승리에서만 한 번 호출된다. (사건전·승진전·보스전 제외)
// ============================================================
import { nextRandom } from './rng.js';

export const MIN_P = 0.25;
export const MAX_P = 0.85;

export function remainingHpRatio(hpList) {
  let cur = 0;
  let max = 0;
  for (const m of hpList) {
    cur += Math.max(0, m.hp);
    max += m.maxHp;
  }
  return max === 0 ? 0 : cur / max;
}

export function stealProbability(x) {
  if (x <= 0.1) return MIN_P;
  if (x >= 0.9) return MAX_P;
  return MIN_P + ((x - 0.1) / 0.8) * 0.6;
}

export function rollSteal(hpList, rng) {
  const x = remainingHpRatio(hpList);
  const p = stealProbability(x);
  const r = nextRandom(rng);
  return { x, p, r, success: r < p };
}
