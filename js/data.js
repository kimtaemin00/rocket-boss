// 게임 데이터 접근 (PokéAPI에서 미리 받아 둔 로컬 JSON만 읽는다. 실행 중 외부 요청 없음)
import pokemon from '../data/pokemon.json' with { type: 'json' };
import moves from '../data/moves.json' with { type: 'json' };
import types from '../data/types.json' with { type: 'json' };
import encounters from '../data/encounters.json' with { type: 'json' };

export const SPECIES = new Map(pokemon.map((p) => [p.id, p]));
export const MOVE_SLOTS = 4;
export const TRANSFORM_MOVE_ID = 144;
export const MOVES = {
  ...moves,
  [TRANSFORM_MOVE_ID]: { ...moves[TRANSFORM_MOVE_ID], usable: true, reason: null },
};
export const TYPES = types;
export const ENCOUNTERS = encounters;

export const STARTER_IDS = [19, 23, 109, 52]; // 꼬렛, 아보, 또가스, 냐옹

export function getSpecies(id) {
  const s = SPECIES.get(Number(id));
  if (!s) throw new Error(`없는 포켓몬 번호: ${id}`);
  return s;
}

export function getMove(id) {
  return MOVES[id] ?? null;
}

export function isBattleMove(id) {
  return Boolean(MOVES[id]?.usable);
}

/** 공격 타입 → 방어 타입 배율 (0 / 0.5 / 1 / 2) */
export function typeMultiplier(attackType, defendType) {
  return TYPES.chart[attackType]?.[defendType] ?? 1;
}

export function typeName(type) {
  return TYPES.names[type] ?? type;
}

/**
 * 해당 레벨에서 장착할 기본 기술(최대 4개).
 * 여러 버전의 레벨업 습득 기록 중 전투에서 구현된 기술만 고르고,
 * 원작처럼 가장 최근에 배운 4개를 장착한다.
 * 레벨 조건을 만족하는 기술이 없으면 가장 먼저 배우는 구현 기술,
 * 그것도 없으면 기술머신·교습 기록 중 위력이 가장 높은 구현 기술을 쓴다.
 */
export function defaultMoves(speciesId, level) {
  const sp = getSpecies(speciesId);
  const learned = [];
  for (const [moveId, lv] of sp.levelUpMoves) {
    if (lv <= level && isBattleMove(moveId) && !learned.includes(moveId)) learned.push(moveId);
  }
  if (learned.length) return learned.slice(-MOVE_SLOTS);
  const firstLevelUp = sp.levelUpMoves.find(([m]) => isBattleMove(m));
  if (firstLevelUp) return [firstLevelUp[0]];
  const machine = sp.machineMoves.filter(isBattleMove).sort((a, b) => MOVES[b].power - MOVES[a].power);
  return machine.length ? [machine[0]] : [];
}

/** 레벨이 오를 때 새로 배우는 구현 기술 목록 (fromLevel 초과 ~ toLevel 이하) */
export function movesLearnedBetween(speciesId, fromLevel, toLevel) {
  const sp = getSpecies(speciesId);
  return sp.levelUpMoves
    .filter(([m, lv]) => lv > fromLevel && lv <= toLevel && isBattleMove(m))
    .map(([m]) => m);
}
