// ============================================================
// 알고리즘 D · 포켓몬 가치 평가  (담당: 사용자 설계 / GDD 12쪽)
// ------------------------------------------------------------
// 입력: 종족값(HP·공격·방어·스피드), 현재 레벨
// 처리: 기본 점수 = HP + 공격 × 2 + 방어 + 스피드
//       power = 내림(기본 점수 × 레벨 ÷ 50), score = power
//       price = score × 20,  fame(공적도) = 반올림(score ÷ 5)
// 출력: { base, power, score, price, fame }
// 현재 HP·남은 기술과는 무관하다. 파티 전투력은 개체별 power를 각각 내림한 뒤 더한다.
// ============================================================
import { getSpecies } from './data.js';

export function baseScore(base) {
  return base.hp + base.atk * 2 + base.def + base.spe;
}

export function evaluate(speciesId, level) {
  const base = baseScore(getSpecies(speciesId).base);
  const power = Math.floor((base * level) / 50);
  const score = power;
  return { base, power, score, price: score * 20, fame: Math.round(score / 5) };
}

/** 파티 전투력: 한 마리씩 power(이미 내림된 정수)를 구해 합산 */
export function partyPower(party) {
  let total = 0;
  for (const mon of party) total += evaluate(mon.speciesId, mon.level).power;
  return total;
}
