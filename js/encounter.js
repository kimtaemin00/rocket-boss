// 상대 편성 만들기 (data/encounters.json)
import { ENCOUNTERS, defaultMoves, getSpecies } from './data.js';
import { nextRandom, pick } from './rng.js';
import { MAX_LEVEL } from './party.js';

export const RAID_LEVEL_BOOST = 3;

export function enemyMon(speciesId, level, index, moves = defaultMoves(speciesId, level)) {
  return { uid: `e${index}-${speciesId}`, speciesId, level, moves: [...moves] };
}

export function teamFrom(list) {
  return list.map(([sp, lv], i) => enemyMon(sp, lv, i));
}

export function buildPromotionTeam(trainer, party) {
  const highestLevel = Math.max(...party.map((mon) => mon.level));
  return trainer.promotion.map(({ speciesId, minLevel, levelOffset, moves }, index) => {
    const level = Math.min(MAX_LEVEL, Math.max(minLevel, highestLevel + levelOffset));
    return enemyMon(speciesId, level, index, moves);
  });
}

/**
 * PDF 23쪽: 선두 레벨 = 최소(65, 5 + 내림(누적 활동 번호 × 0.9) + 현재 계급 번호)
 * + 밸런스 조정: 계급별 상한(levelCapByRank)을 넘지 않는다.
 */
export function fieldLevel(actNo, rankIndex) {
  const f = ENCOUNTERS.field;
  const formula = Math.min(f.levelCap, 5 + Math.floor(actNo * 0.9) + rankIndex);
  return Math.min(formula, f.levelCapByRank[rankIndex] ?? f.levelCap);
}

/** 경찰·핸섬 레벨: PDF 23쪽 6 + 활동 번호(최대 55) + 밸런스 조정(계급 상한 + 3) */
export function patrolLevel(actNo, rankIndex) {
  const f = ENCOUNTERS.field;
  const cap = (f.levelCapByRank[rankIndex] ?? 52) + f.eventLevelBonus;
  return Math.min(55, 6 + actNo, cap);
}

/** 현장 작전 상대: D·C급 1마리, B급 이상 2마리(둘째는 다른 종, 2레벨 낮음). 10%는 희귀 출현표 */
export function buildFieldEncounter(actNo, rankIndex, rng, raid = false) {
  const table = ENCOUNTERS.field.ranks[Math.min(rankIndex, ENCOUNTERS.field.ranks.length - 1)];
  const level = fieldLevel(actNo, rankIndex) + (raid ? RAID_LEVEL_BOOST : 0);
  const rare = table.rare.length > 0 && (raid || nextRandom(rng) < ENCOUNTERS.field.rareChance);
  const lead = pick(rng, rare ? table.rare : table.common);
  const list = [[lead, level]];
  if (rankIndex >= ENCOUNTERS.field.twoMonFromRank) {
    const pool = table.common.filter((id) => id !== lead);
    list.push([pick(rng, pool), Math.max(2, level - 2)]);
  }
  const trainerClass = pick(rng, ENCOUNTERS.field.trainerClasses);
  return { trainerClass, rare, team: teamFrom(list), names: list.map(([sp]) => getSpecies(sp).name) };
}

export function trainerSpec(key) {
  const t = ENCOUNTERS.trainers[key];
  if (!t) throw new Error(`없는 트레이너 ${key}`);
  return t;
}
