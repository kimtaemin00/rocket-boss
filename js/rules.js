// ============================================================
// js/rules.js — 알고리즘 D(전투력 평가)와 G(연말 승진 판정)
// 설계: 사용자(GDD 12·16쪽, 제출 보고서 2쪽)
// 이 파일이 D·G의 유일한 계산 위치다. 가치 평가·파티 전투력 표시·영입/교체 판단·승진 자격이 모두 여기를 호출한다.
// (2026-11-26 보고서 기준 정렬: 기존 src/game/value.js · src/game/promotion.js를 이 파일로 통합)
// ============================================================
import { getSpecies } from '../src/game/data.js';

// ---------------- D. 포켓몬 전투력 평가 ----------------

/** 기본 점수 = HP 종족값 + 공격 종족값 × 2 + 방어 종족값 + 스피드 종족값 */
export function baseScore(base) {
  return base.hp + base.atk * 2 + base.def + base.spe;
}

/**
 * 포켓몬 한 마리의 전투력 = 내림(기본 점수 × 현재 레벨 ÷ 50)
 * 입력: { speciesId, level }  출력: 정수
 * 예) Lv.10 꼬렛: 249 × 10 ÷ 50 = 49.8 → 49
 */
export function calculatePokemonPower(pokemon) {
  const base = baseScore(getSpecies(pokemon.speciesId).base);
  return Math.floor((base * pokemon.level) / 50);
}

/**
 * 파티 전투력 = 파티원마다 calculatePokemonPower()로 구한 점수의 합
 * (파티 전체를 먼저 더한 뒤 한 번에 내림하지 않는다)
 * 예) 꼬렛 49 + 또가스 60 = 109, 꼬렛 49 + 꼬렛 49 = 98
 */
export function calculatePartyPower(party) {
  let total = 0;
  for (const pokemon of party) total += calculatePokemonPower(pokemon);
  return total;
}

/** 전투력을 경제 값으로 환산 (GDD 12쪽): score = power, price = score × 20, fame = 반올림(score ÷ 5) */
export function evaluatePokemon(speciesId, level) {
  const power = calculatePokemonPower({ speciesId, level });
  const score = power;
  return { base: baseScore(getSpecies(speciesId).base), power, score, price: score * 20, fame: Math.round(score / 5) };
}

// ---------------- G. 연말 승진 판정 ----------------

export const RANKS = [
  { key: 'D', name: 'D급 조무래기', short: 'D급', required: 100, trainer: 'seniorGrunt' },
  { key: 'C', name: 'C급 현장 대원', short: 'C급', required: 225, trainer: 'fieldLeader' },
  { key: 'B', name: 'B급 현장 조장', short: 'B급', required: 400, trainer: 'petrel' },
  { key: 'A', name: 'A급 지부 간부', short: 'A급', required: 750, trainer: 'archer' },
  { key: 'S', name: 'S급 최고 간부', short: 'S급', required: 1200, trainer: 'giovanni' },
  { key: 'BOSS', name: '로켓단 총수', short: '총수', required: null, trainer: null },
];
export const FINAL_RANK = RANKS.length - 1;

/** 기준표 한 줄과 비교: 전투력 ≥ 기준이면 승진전 도전 자격 */
export function meetsRequirement(rankIndex, power) {
  const required = RANKS[rankIndex]?.required;
  if (required == null) return { required: null, eligible: false, shortfall: 0 };
  const eligible = power >= required;
  return { required, eligible, shortfall: eligible ? 0 : required - power };
}

/**
 * 연말 승진 판정. 네 번째 활동의 사건이 끝난 뒤 호출된다.
 * 파티원별 D 점수를 합산(calculatePartyPower)해 현재 계급의 기준과 비교한다.
 * 기준 이상이면 승진전 버튼이 열린다. 자동으로 승진시키지는 않는다.
 */
export function checkPromotion(rankIndex, party) {
  const power = calculatePartyPower(party);
  const contributions = party.map((m) => ({
    uid: m.uid, name: getSpecies(m.speciesId).name, level: m.level, power: calculatePokemonPower(m),
  }));
  const row = RANKS[rankIndex];
  const { required, eligible, shortfall } = meetsRequirement(rankIndex, power);
  return {
    power,
    required,
    eligible,
    shortfall,
    trainerKey: row.trainer,
    nextRank: required == null ? null : rankIndex + 1,
    isFinal: rankIndex + 1 === FINAL_RANK,
    contributions,
  };
}

/**
 * 승진전 결과 반영. 승리하면 한 계급 상승, 패배·무승부면 현재 계급 유지.
 * 비주기(S급 → 총수) 승리면 그 해를 클리어 연차로 고정하고 엔딩 상태로 바꾼다.
 * state는 dispatch(I)가 만든 복사본이다.
 */
export function applyPromotionResult(state, outcome) {
  const from = state.rank;
  if (outcome !== 'win') {
    state.stats.promotionLosses += 1;
    return { promoted: false, from, to: from, isFinal: false };
  }
  state.rank = Math.min(FINAL_RANK, from + 1);
  const isFinal = state.rank === FINAL_RANK;
  if (isFinal) {
    state.ended = true;
    state.clearYear = state.year;
  }
  return { promoted: true, from, to: state.rank, isFinal };
}
