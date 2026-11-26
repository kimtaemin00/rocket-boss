// 테스트 공용 도우미 (실제 게임 데이터·함수를 그대로 사용)
import { MOVES } from '../src/game/data.js';
import { makeCombatant } from '../src/game/battle.js';

export function moveId(key) {
  const m = Object.values(MOVES).find((x) => x.key === key);
  if (!m) throw new Error(`기술 없음: ${key}`);
  return m.id;
}

export function mon(speciesId, level, moveKeys, uid = `t${speciesId}-${level}`) {
  return { uid, speciesId, level, moves: moveKeys.map(moveId) };
}

export function combatant(speciesId, level, moveKeys, uid) {
  return makeCombatant(mon(speciesId, level, moveKeys, uid));
}

/** 데이터와 무관하게 수치를 직접 지정한 전투 개체 (PDF 예시 재현용) */
export function rawCombatant({ level, atk = 100, def = 100, spe = 50, hp = 100, type = 'normal', moves = [] }) {
  return { uid: `raw-${Math.random()}`, speciesId: 19, name: 'raw', type, level, moves, stats: { maxHp: hp, atk, def, spe }, hp };
}
