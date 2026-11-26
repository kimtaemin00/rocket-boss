// ============================================================
// 알고리즘 G · 연말 승진 판정  (담당: 사용자 설계 / GDD 16쪽)
// ------------------------------------------------------------
// 입력: 현재 계급 번호, 파티
// 처리: 파티 전투력 = 개체별 D power 합. 현재 계급 기준표 한 줄을 찾아 비교한다.
//       합계 ≥ 기준 → 승진전 도전 자격 (자동 승진 아님). 합계 < 기준 → 부족한 점수 표시
// 출력: { power, required, eligible, shortfall, trainerKey, nextRank, isFinal }
// 승진전 승리 여부는 A·B가 판정하고, 결과 반영(한 해 한 번)은 I(state.js)가 한다.
// ============================================================
import { evaluate, partyPower } from './value.js';
import { getSpecies } from './data.js';

export const RANKS = [
  { key: 'D', name: 'D급 조무래기', short: 'D급', required: 100, trainer: 'seniorGrunt' },
  { key: 'C', name: 'C급 현장 대원', short: 'C급', required: 225, trainer: 'fieldLeader' },
  { key: 'B', name: 'B급 현장 조장', short: 'B급', required: 400, trainer: 'petrel' },
  { key: 'A', name: 'A급 지부 간부', short: 'A급', required: 750, trainer: 'archer' },
  { key: 'S', name: 'S급 최고 간부', short: 'S급', required: 1200, trainer: 'giovanni' },
  { key: 'BOSS', name: '로켓단 총수', short: '총수', required: null, trainer: null },
];
export const FINAL_RANK = RANKS.length - 1;

/** 기준표 비교: 기준 이상이면 도전 자격 */
export function promotionCheck(rankIndex, power) {
  const required = RANKS[rankIndex]?.required;
  if (required == null) return { required: null, eligible: false, shortfall: 0 };
  const eligible = power >= required;
  return { required, eligible, shortfall: eligible ? 0 : required - power };
}

export function reviewPromotion(rankIndex, party) {
  const row = RANKS[rankIndex];
  const power = partyPower(party);
  const contributions = party.map((m) => ({
    uid: m.uid, name: getSpecies(m.speciesId).name, level: m.level, power: evaluate(m.speciesId, m.level).power,
  }));
  if (row.required == null) {
    return { power, required: null, eligible: false, shortfall: 0, trainerKey: null, nextRank: null, isFinal: false, contributions };
  }
  const { eligible, shortfall } = promotionCheck(rankIndex, power);
  return {
    power,
    required: row.required,
    eligible,
    shortfall,
    trainerKey: row.trainer,
    nextRank: rankIndex + 1,
    isFinal: rankIndex + 1 === FINAL_RANK,
    contributions,
  };
}
