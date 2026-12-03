// 게임 데이터 접근 (PokéAPI에서 미리 받아 둔 로컬 JSON만 읽는다. 실행 중 외부 요청 없음)
import pokemon from '../data/pokemon.json' with { type: 'json' };
import moves from '../data/moves.json' with { type: 'json' };
import types from '../data/types.json' with { type: 'json' };
import encounters from '../data/encounters.json' with { type: 'json' };

export const SPECIES = new Map(pokemon.map((p) => [p.id, p]));
export const MOVE_SLOTS = 4;
export const TRANSFORM_MOVE_ID = 144;
export const STRUGGLE_MOVE_ID = 165;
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
  return Number.isInteger(id) && Boolean(MOVES[id]?.usable);
}

/** 두 방어 타입의 상성 배율을 곱한다. */
export function typeMultiplier(attackType, defendTypes) {
  const row = TYPES.chart[attackType];
  const types = Array.isArray(defendTypes) ? defendTypes : [defendTypes];
  return types.reduce((result, type) => result * (row?.[type] ?? 1), 1);
}

export function typeName(type) {
  return TYPES.names[type] ?? type;
}

/** 현재 레벨까지 자연히 배운 기술 중 최근 4개를 장착한다. */
export function defaultMoves(speciesId, level) {
  return [...new Set(movesLearnedBetween(speciesId, -1, level))].slice(-MOVE_SLOTS);
}

/** 레벨이 오를 때 새로 배우는 구현 기술 목록 (fromLevel 초과 ~ toLevel 이하) */
export function movesLearnedBetween(speciesId, fromLevel, toLevel) {
  const sp = getSpecies(speciesId);
  return sp.levelUpMoves
    .filter(([m, lv]) => lv > fromLevel && lv <= toLevel && isBattleMove(m))
    .map(([m]) => m);
}
