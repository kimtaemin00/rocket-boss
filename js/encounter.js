// 상대 편성 만들기 (data/encounters.json)
import { ENCOUNTERS, defaultMoves, getMove, getSpecies } from './data.js';
import { nextRandom, pick } from './rng.js';
import { MAX_LEVEL } from './party.js';

export const RAID_LEVEL_BOOST = 3;
const ELITES = [
  [58, 81, 92, 125, 131, 133, 137, 147, 214, 246],
  [59, 68, 94, 112, 121, 123, 127, 130, 131, 143, 148, 196, 208, 214, 229, 230, 247],
  [3, 6, 9, 34, 59, 65, 68, 76, 94, 112, 127, 130, 131, 142, 143, 149, 160, 196, 208, 212, 214, 230, 232, 242, 248],
];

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

/** 초반은 활동 횟수, S급부터는 파티 최고 레벨을 중심으로 현장 상대를 맞춘다. */
export function fieldLevel(actNo, rankIndex, highest = 8) {
  const formula = 7 + Math.floor(actNo * 0.9) + rankIndex;
  if (rankIndex >= 4) return Math.min(96, Math.max(26, highest - 3, Math.min(formula, highest + 2)));
  const cap = [12, 17, 23, 30][rankIndex];
  return Math.min(Math.max(cap, highest - 4), Math.max(formula, highest - 5));
}

/** 사건 상대도 S급부터 파티 성장에 맞춰 강해진다. */
export function patrolLevel({ actNo, rank, party }) {
  if (rank >= 4) return Math.max(25, fieldLevel(actNo, rank, Math.max(...party.map((m) => m.level))) - 3);
  const f = ENCOUNTERS.field;
  const cap = f.levelCapByRank[rank] + f.eventLevelBonus;
  return Math.min(55, 6 + actNo, cap);
}

/** 강한 포켓몬을 가진 엘리트는 초반부터 등장할 수 있다. */
export function buildFieldEncounter(actNo, rankIndex, rng, raid = false, party = [], recent = []) {
  const table = ENCOUNTERS.field.ranks[Math.min(rankIndex, ENCOUNTERS.field.ranks.length - 1)];
  const highest = Math.max(8, ...party.map((mon) => mon.level));
  const level = Math.min(MAX_LEVEL, fieldLevel(actNo, rankIndex, highest) + (raid ? RAID_LEVEL_BOOST : 0));
  const roll = nextRandom(rng);
  const elite = (actNo >= 2 || raid) && roll < (raid ? 0.35 : 0.08 + rankIndex * 0.035);
  const rare = elite || raid || roll < (rankIndex >= 3 ? 0.28 : 0.17);
  const roster = elite ? ELITES[Math.min(Math.floor((rankIndex + 1) / 2), 2)]
    : rare ? table.rare : table.common;
  const size = rankIndex >= 4 ? (elite ? 3 : 2) : rankIndex >= 2 || (elite && rankIndex >= 1) ? 2 : 1;
  const team = [];
  for (let i = 0; i < size; i++) {
    const pool = (i === 0 || elite ? roster : [...table.common, ...table.rare]).filter((id) => !team.some((m) => m.speciesId === id));
    const fresh = pool.filter((id) => !recent.includes(id));
    const species = getSpecies(pick(rng, fresh.length ? fresh : pool));
    const opponentLevel = Math.max(2, Math.min(MAX_LEVEL, level + (elite ? 1 : 0) - i * 2));
    const moves = defaultMoves(species.id, opponentLevel);
    if (elite) {
      const types = new Set(moves.map((id) => getMove(id).type));
      const coverage = species.machineMoves.map(getMove)
        .filter((move) => move?.usable && move.power >= 40 && move.power <= (rankIndex === 0 ? 55 : 85) && !types.has(move.type))
        .sort((a, b) => b.power - a.power)[0];
      if (coverage) {
        if (moves.length === 4) moves.shift();
        moves.push(coverage.id);
      }
    }
    team.push(enemyMon(species.id, opponentLevel, i, moves));
  }
  const trainerClass = elite ? '엘리트 트레이너' : pick(rng, ENCOUNTERS.field.trainerClasses);
  return { trainerClass, rare, elite, team };
}

export function trainerSpec(key) {
  const t = ENCOUNTERS.trainers[key];
  if (!t) throw new Error(`없는 트레이너 ${key}`);
  return t;
}
