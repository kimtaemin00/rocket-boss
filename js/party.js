// 포켓몬 개체 생성과 성장 (GDD 7쪽 · 지시서 16항)
// moves는 장착 기술, learnedMoves는 지금까지 배운 기술 목록이다.
import { defaultMoves, movesLearnedBetween, getMove, getSpecies, isBattleMove, SPECIES, MOVE_SLOTS } from './data.js';
import { randInt } from './rng.js';
import { calcStats } from './battle.js';

export const MAX_LEVEL = 100;
export const PROMOTION_LESSON_LIMIT = 5;

const machineAvailability = new Map();
const preEvolution = new Map();
for (const mon of SPECIES.values()) {
  for (const id of mon.machineMoves) machineAvailability.set(id, (machineAvailability.get(id) ?? 0) + 1);
  for (const id of mon.evolution?.targets ?? []) preEvolution.set(id, mon.id);
}

function lessonPrice(move) {
  if (move.power >= 100 || machineAvailability.get(move.id) <= 6) return 850;
  if (move.power >= 90) return 650;
  return move.power >= 75 ? 450 : 280;
}

export function promotionMoveOptions(mon) {
  const learned = new Set(knownMoveIds(mon));
  return getSpecies(mon.speciesId).machineMoves
    .filter((id) => !learned.has(id))
    .map(getMove)
    .filter((move) => move?.usable && move.power > 0 && move.power <= 100)
    .map((move) => ({ ...move, price: lessonPrice(move) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

export function knownMoveIds(mon) {
  const learned = mon.learnedMoves ?? movesLearnedBetween(mon.speciesId, -1, mon.level);
  return [...new Set([...learned, ...mon.moves].filter(isBattleMove))];
}

export function nextMoveLesson(party) {
  const mon = party.find((member) => member.pendingMoves?.length);
  return mon ? { mon, move: getMove(mon.pendingMoves[0]) } : null;
}

export function pokemonHp(mon) {
  const max = calcStats(getSpecies(mon.speciesId).base, mon.level).maxHp;
  return { current: Math.min(mon.hp ?? max, max), max };
}

/** 구버전의 자동 보충 기술을 정리하되 진화 전에 배운 기술은 유지한다. */
export function repairSavedMoveSet(mon) {
  const allowed = new Set();
  for (let id = mon.speciesId; id != null; id = preEvolution.get(id)) {
    const species = getSpecies(id);
    for (const move of movesLearnedBetween(id, -1, mon.level)) allowed.add(move);
    for (const move of species.evolutionMoves ?? []) allowed.add(move);
    // 이전 저장본에는 무료 보충과 유료 교습을 구분하는 기록이 없다.
    if (mon.manualMoves) for (const move of species.machineMoves) allowed.add(move);
  }
  const learned = knownMoveIds(mon).filter((id) => allowed.has(id));
  const moves = [...new Set(mon.moves.filter((id) => learned.includes(id)))].slice(0, MOVE_SLOTS);
  for (let i = learned.length - 1; i >= 0 && moves.length < Math.min(mon.moves.length, MOVE_SLOTS); i--) {
    if (!moves.includes(learned[i])) moves.push(learned[i]);
  }
  mon.moves = moves;
  mon.learnedMoves = learned;
}

export function createMon(state, speciesId, level) {
  const uid = state ? `m${state.nextUid++}` : `tmp-${speciesId}-${level}`;
  return {
    uid, speciesId, level,
    moves: defaultMoves(speciesId, level),
    learnedMoves: [...new Set(movesLearnedBetween(speciesId, -1, level))],
  };
}

/**
 * 레벨 진화 (보고서 제출 후 추가 기능): 레벨이 종 데이터의 evolution.level 이상이면 진화한다.
 * 갈래가 여럿이면(이브이 5종 등) 게임 난수로 균등하게 하나를 고르고, 두 단계를 넘으면 차례로 진화한다.
 * 기술은 유지한다. 반환: [{ from, to }]
 */
export function evolveIfReady(mon, rng) {
  const evolutions = [];
  let evo = getSpecies(mon.speciesId).evolution;
  while (evo && mon.level >= evo.level) {
    const to = evo.targets.length === 1 ? evo.targets[0] : evo.targets[randInt(rng, evo.targets.length)];
    evolutions.push({ from: mon.speciesId, to });
    mon.speciesId = to;
    evo = getSpecies(to).evolution;
  }
  return evolutions;
}

/**
 * 레벨별 기술 선택을 예약하고 해당 레벨에서 진화한다.
 * 반환: { offered: 배울 수 있는 기술 이름[], evolutions: [{from, to}] }
 */
export function levelUp(mon, amount, rng) {
  const from = mon.level;
  const to = Math.min(MAX_LEVEL, from + amount);
  mon.learnedMoves = knownMoveIds(mon);
  const beforeHp = pokemonHp(mon);
  const offered = [];
  const evolutions = [];
  for (let level = from + 1; level <= to; level++) {
    mon.level = level;
    const newMoves = movesLearnedBetween(mon.speciesId, level - 1, level);
    const stages = evolveIfReady(mon, rng);
    evolutions.push(...stages);
    for (const stage of stages) {
      newMoves.push(...(getSpecies(stage.to).evolutionMoves ?? []), ...movesLearnedBetween(stage.to, level - 1, level));
    }
    for (const id of newMoves) {
      if (!isBattleMove(id) || mon.learnedMoves.includes(id) || mon.pendingMoves?.includes(id)) continue;
      (mon.pendingMoves ??= []).push(id);
      offered.push(getMove(id).name);
    }
  }
  if (mon.hp != null && mon.hp > 0) mon.hp = Math.max(1, beforeHp.current + pokemonHp(mon).max - beforeHp.max);
  return { offered, evolutions };
}

/** 화면 기록용 문장 */
export function growthLines(result) {
  const lines = result.evolutions.map((e) => `  ${getSpecies(e.from).name}은(는) ${getSpecies(e.to).name}(으)로 진화했다!`);
  lines.push(...result.offered.map((m) => `  새 기술 ${m}을(를) 배울 수 있다!`));
  return lines;
}
