// 포켓몬 개체 생성과 성장 (GDD 7쪽 · 지시서 16항)
// moves는 장착 기술, learnedMoves는 지금까지 배운 기술 목록이다.
import { defaultMoves, movesLearnedBetween, getMove, getSpecies, SPECIES, MOVE_SLOTS } from './data.js';
import { randInt } from './rng.js';

export const MAX_LEVEL = 100;
export const PROMOTION_LESSON_LIMIT = 5;

const machineAvailability = new Map();
for (const mon of SPECIES.values()) {
  for (const id of mon.machineMoves) machineAvailability.set(id, (machineAvailability.get(id) ?? 0) + 1);
}

function lessonPrice(move) {
  if (move.power >= 100 || machineAvailability.get(move.id) <= 6) return 550;
  if (move.power >= 90) return 450;
  return move.power >= 75 ? 300 : 200;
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
  const learned = mon.learnedMoves ?? [
    ...movesLearnedBetween(mon.speciesId, -1, mon.level), ...(getSpecies(mon.speciesId).evolutionMoves ?? []),
  ];
  return [...new Set([...learned, ...mon.moves])];
}

/** 기존 장착 기술을 보존하고 빈 칸에 배운 기술과 기본기를 넣는다. */
export function initializeMoveSet(mon) {
  const { speciesId, moves } = mon;
  const known = knownMoveIds(mon);
  for (let i = known.length - 1; i >= 0 && moves.length < MOVE_SLOTS; i--) {
    if (!moves.includes(known[i])) moves.push(known[i]);
  }
  if (moves.length < MOVE_SLOTS) {
    const sp = getSpecies(speciesId);
    const candidates = sp.machineMoves.map(getMove).filter((m) => m?.usable && m.power > 0);
    const preference = (m) => m.power <= 50 && m.priority <= 0 ? Math.abs(m.power - 40) : m.power + 50;
    candidates.sort((a, b) => preference(a) - preference(b));
    for (const move of candidates) {
      if (!moves.includes(move.id)) moves.push(move.id);
      if (moves.length === MOVE_SLOTS) break;
    }
  }
  mon.learnedMoves = [...new Set([...known, ...moves])];
  return mon;
}

export function createMon(state, speciesId, level) {
  const uid = state ? `m${state.nextUid++}` : `tmp-${speciesId}-${level}`;
  return initializeMoveSet({ uid, speciesId, level, moves: defaultMoves(speciesId, level) });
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
 * 레벨별 기술을 배우고 해당 레벨에서 진화한다. 장착 칸이 가득 차도 배운 기술은 남긴다.
 * 반환: { learned: 새로 배운 기술 이름[], evolutions: [{from, to}] }
 */
export function levelUp(mon, amount, rng) {
  const from = mon.level;
  const to = Math.min(MAX_LEVEL, from + amount);
  mon.learnedMoves = knownMoveIds(mon);
  const learned = [];
  const evolutions = [];
  for (let level = Math.min(from + 1, to); level <= to; level++) {
    mon.level = level;
    const newMoves = movesLearnedBetween(mon.speciesId, level - 1, level);
    const stages = evolveIfReady(mon, rng);
    evolutions.push(...stages);
    for (const stage of stages) {
      newMoves.push(...(getSpecies(stage.to).evolutionMoves ?? []), ...movesLearnedBetween(stage.to, level - 1, level));
    }
    for (const id of newMoves) {
      if (mon.learnedMoves.includes(id)) continue;
      mon.learnedMoves.push(id);
      if (mon.moves.length === MOVE_SLOTS && !mon.manualMoves) mon.moves.shift();
      if (mon.moves.length < MOVE_SLOTS) mon.moves.push(id);
      learned.push(getMove(id).name);
    }
  }
  return { learned, evolutions };
}

/** 화면 기록용 문장 */
export function growthLines(result) {
  const lines = result.evolutions.map((e) => `  ${getSpecies(e.from).name}은(는) ${getSpecies(e.to).name}(으)로 진화했다!`);
  lines.push(...result.learned.map((m) => `  새 기술 ${m}을(를) 배웠다!`));
  return lines;
}
