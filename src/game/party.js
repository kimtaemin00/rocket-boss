// 포켓몬 개체 생성과 성장 (GDD 7쪽 · 지시서 16항)
// 개체 = { uid, speciesId, level, moves[] }. 전투 밖에서는 HP를 저장하지 않는다(매 전투 최대 HP로 시작).
import { defaultMoves, movesLearnedBetween, getMove, getSpecies } from './data.js';
import { randInt } from './rng.js';

export const MAX_LEVEL = 100;

export function createMon(state, speciesId, level) {
  const uid = state ? `m${state.nextUid++}` : `tmp-${speciesId}-${level}`;
  return { uid, speciesId, level, moves: defaultMoves(speciesId, level) };
}

/**
 * 레벨 진화 (2026-11-26 추가, 보고서 제출 후 추가 기능)
 * 종 데이터의 evolution = { level, targets } 기준으로, 레벨이 진화 레벨 이상이면 진화한다.
 * 갈래가 여럿이면(이브이 5종 등) 게임 난수로 균등하게 하나를 고른다.
 * 레벨이 한 번에 많이 올라 두 단계를 넘으면 차례로 두 번 진화한다.
 * 기술은 그대로 유지하고, 이후 레벨업부터 진화한 종의 습득 기록을 따른다.
 * 반환: [{ from, to }]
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
 * 레벨 올리기. 새로 배우는 구현 기술이 있으면 원작처럼 빈 슬롯에 넣고,
 * 4개가 차 있으면 가장 오래된 기술을 잊는다. 그다음 진화 조건을 확인한다.
 * 반환: { learned: 새로 배운 기술 이름[], evolutions: [{from, to}] }
 */
export function levelUp(mon, amount, rng) {
  const from = mon.level;
  const to = Math.min(MAX_LEVEL, from + amount);
  mon.level = to;
  const learned = [];
  for (const moveId of movesLearnedBetween(mon.speciesId, from, to)) {
    if (mon.moves.includes(moveId)) continue;
    if (mon.moves.length >= 4) mon.moves.shift();
    mon.moves.push(moveId);
    learned.push(getMove(moveId).name);
  }
  const evolutions = evolveIfReady(mon, rng);
  return { learned, evolutions };
}

/** 화면 기록용 문장 */
export function growthLines(result) {
  const lines = result.learned.map((m) => `  새 기술 ${m}을(를) 배웠다!`);
  for (const e of result.evolutions) lines.push(`  ${getSpecies(e.from).name}은(는) ${getSpecies(e.to).name}(으)로 진화했다!`);
  return lines;
}
