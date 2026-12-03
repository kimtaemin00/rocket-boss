// ============================================================
// 알고리즘 A · 턴제 배틀  (담당: 친구 설계 / GDD 7·9쪽)
// ------------------------------------------------------------
// 입력: 양측 파티, 플레이어가 고른 행동(기술 슬롯 또는 교체), 난수 상태
// 처리: 행동 검증 → 교체 → 우선도·스피드 비교(동점 추첨) → 선공 → 기절 검사 → 후공 → 턴 종료
// 출력: 승리/패배/무승부, 개체별 남은 HP, 전투 기록
// 일반전·사건전·승진전·비주기전이 모두 이 엔진 하나를 사용한다.
// ============================================================
import { getSpecies, getMove, typeMultiplier, typeName, MOVE_SLOTS, STRUGGLE_MOVE_ID, TRANSFORM_MOVE_ID } from './data.js';
import { nextRandom, randInt } from './rng.js';
import { chooseMove } from './battleAI.js';

export const MAX_TURNS = 300;

/** GDD 7쪽 실능력치 공식 */
export function calcStats(base, level) {
  return {
    maxHp: Math.floor((base.hp * 2 * level) / 100) + level + 10,
    atk: Math.floor((base.atk * 2 * level) / 100) + 5,
    def: Math.floor((base.def * 2 * level) / 100) + 5,
    spe: Math.floor((base.spe * 2 * level) / 100) + 5,
  };
}

/**
 * 기본 피해 = 내림((2 × 레벨 ÷ 5 + 2) × 위력 × 공격 ÷ 방어 ÷ 50) + 2
 * (2L/5+2) = (2L+10)/5 이므로 정수 계산으로 바꾸면 내림((2L+10) × 위력 × 공격 ÷ (방어 × 250)) + 2.
 * 소수 오차 없이 PDF 공식과 같은 값을 얻기 위해 정수식으로 계산한다.
 */
export function baseDamage(level, power, atk, def) {
  return Math.floor(((2 * level + 10) * power * atk) / (def * 250)) + 2;
}

/** 기술이 공격자의 타입 중 하나와 일치하면 자속 보너스를 적용한다. */
export function stabOf(attackerType, moveType) {
  const types = Array.isArray(attackerType) ? attackerType : [attackerType];
  return types.includes(moveType) ? 1.5 : 1;
}

/**
 * 최종 피해 = 내림(기본 피해 × 자속 × 상성 × 난수), 상성 0이면 0, 그 밖에는 최소 1
 * randomPercent: 85~100 사이 정수 (난수 0.85~1.00)
 */
export function calcDamage(attacker, defender, move, randomPercent) {
  const base = baseDamage(attacker.level, move.power, attacker.stats.atk, defender.stats.def);
  const struggle = move.id === STRUGGLE_MOVE_ID;
  const stab = struggle ? 1 : stabOf(attacker.type, move.type);
  const effectiveness = struggle ? 1 : typeMultiplier(move.type, defender.type);
  if (effectiveness === 0) return { damage: 0, base, stab, effectiveness, randomPercent };
  const damage = Math.max(1, Math.floor((base * stab * effectiveness * randomPercent) / 100));
  return { damage, base, stab, effectiveness, randomPercent };
}

/** 난수 0.85~1.00 (정수 85~100 중 하나) */
export function rollRandomPercent(rng) {
  return 85 + randInt(rng, 16);
}

/** 파티 개체(종·레벨·기술)를 전투용 개체로 만든다. hp를 주면 그 값으로 시작(실프 연전용). */
export function makeCombatant(mon, hp) {
  const sp = getSpecies(mon.speciesId);
  const stats = calcStats(sp.base, mon.level);
  return {
    uid: mon.uid,
    speciesId: mon.speciesId,
    name: sp.name,
    type: sp.gen2Types,
    level: mon.level,
    moves: mon.moves.filter((id) => getMove(id)?.usable).slice(0, MOVE_SLOTS),
    stats,
    hp: hp == null ? stats.maxHp : Math.max(0, Math.min(stats.maxHp, hp)),
  };
}

/**
 * 전투 생성
 * spec: { kind, aiType, title, opponent:{name, sprite}, eventId?, hpOverride?: {uid: hp} }
 */
export function createBattle(playerParty, enemyParty, spec) {
  const player = playerParty.map((m) => makeCombatant(m, spec.hpOverride?.[m.uid] ?? m.hp));
  const enemy = enemyParty.map((m) => makeCombatant(m));
  const firstAlive = player.findIndex((c) => c.hp > 0);
  return {
    kind: spec.kind,
    aiType: spec.aiType || 'normal',
    title: spec.title || '배틀',
    opponent: spec.opponent || { name: '상대' },
    eventId: spec.eventId ?? null,
    turn: 1,
    player: { team: player, active: Math.max(0, firstAlive) },
    enemy: { team: enemy, active: 0 },
    phase: 'choose', // choose | forceSwitch | afterKnockout | over
    outcome: null, // win | lose | draw | retreat (현장 작전)
    log: [`${spec.opponent?.name ?? '상대'}의 ${enemy[0].name}이(가) 나왔다!`, `가랏! ${player[Math.max(0, firstAlive)].name}!`],
    lastEvents: [],
  };
}

export const activeOf = (side) => side.team[side.active];
const aliveCount = (side) => side.team.filter((c) => c.hp > 0).length;

/** 장착한 기술이 없는 동안 전투에서만 발버둥을 쓸 수 있다. */
export function battleMoveIds(combatant) {
  return combatant.moves.length ? combatant.moves : [STRUGGLE_MOVE_ID];
}

function effectText(eff) {
  if (eff === 0) return '효과가 없는 것 같다…';
  if (eff >= 2) return '효과가 굉장했다!';
  if (eff <= 0.5) return '효과가 별로인 듯하다…';
  return '';
}

/** 플레이어 행동이 지금 허용되는지 검사. 잘못되면 이유 문자열, 정상이면 null */
export function validateAction(battle, action) {
  if (battle.phase === 'over') return '이미 끝난 배틀이다';
  if (battle.phase === 'forceSwitch') {
    if (action.type !== 'switch') return '기절한 포켓몬 대신 다음 포켓몬을 골라야 한다';
  }
  if (battle.phase === 'afterKnockout') {
    if (action.type === 'keepPokemon') return null;
    if (action.type !== 'switch') return '포켓몬을 교체하거나 그대로 싸울지 골라야 한다';
  }
  const me = activeOf(battle.player);
  if (action.type === 'move') {
    if (me.hp <= 0) return '기절한 포켓몬은 기술을 쓸 수 없다';
    if (!Number.isInteger(action.slot) || !getMove(battleMoveIds(me)[action.slot])) return '없는 기술 슬롯';
    return null;
  }
  if (action.type === 'switch') {
    const target = battle.player.team[action.index];
    if (!Number.isInteger(action.index) || !target) return '없는 포켓몬';
    if (action.index === battle.player.active) return '이미 나와 있는 포켓몬';
    if (target.hp <= 0) return 'HP가 0인 포켓몬은 내보낼 수 없다';
    return null;
  }
  return '알 수 없는 행동';
}

function useMove(battle, attackerSide, defenderSide, slot, rng, sideName) {
  const attacker = activeOf(attackerSide);
  const defender = activeOf(defenderSide);
  const move = getMove(battleMoveIds(attacker)[slot]);
  const who = sideName === 'player' ? '' : '상대 ';
  if (move.id === TRANSFORM_MOVE_ID) {
    const success = !attacker.originalForm && !defender.originalForm && battleMoveIds(defender).some((id) => id !== TRANSFORM_MOVE_ID);
    if (success) {
      attacker.originalForm = { type: attacker.type, stats: attacker.stats, moves: attacker.moves };
      attacker.formSpeciesId = defender.speciesId;
      attacker.type = defender.type;
      attacker.stats = { ...defender.stats, maxHp: attacker.stats.maxHp };
      attacker.moves = [...defender.moves];
    }
    const text = success ? `${who}${attacker.name}이(가) ${defender.name}(으)로 변신했다!` : `${who}${attacker.name}의 변신은 실패했다.`;
    battle.log.push(text);
    battle.lastEvents.push({ type: 'transform', side: sideName, uid: attacker.uid, speciesId: success ? defender.speciesId : null, text });
    return;
  }
  const result = calcDamage(attacker, defender, move, rollRandomPercent(rng));
  defender.hp = Math.max(0, defender.hp - result.damage);
  const ev = {
    type: 'move', side: sideName, attacker: attacker.uid, defender: defender.uid,
    moveId: move.id, moveName: move.name, moveType: move.type,
    damage: result.damage, effectiveness: result.effectiveness, stab: result.stab,
    defenderHp: defender.hp, attackerHp: attacker.hp,
  };
  battle.log.push(`${who}${attacker.name}의 ${move.name}! (${typeName(move.type)} · 위력 ${move.power})`);
  const eff = effectText(result.effectiveness);
  if (eff) battle.log.push(eff);
  battle.log.push(`${result.damage} 피해 · ${defender.name} HP ${defender.hp}/${defender.stats.maxHp}`);
  // 흡수(+)·반동(-) : 기술 데이터의 drain 비율만큼 공격자 HP 변화
  if (move.id === STRUGGLE_MOVE_ID) {
    const amount = Math.max(1, Math.floor(attacker.stats.maxHp / 4));
    attacker.hp = Math.max(0, attacker.hp - amount);
    battle.log.push(`${attacker.name}은(는) 반동 피해를 입었다 (-${amount})`);
    ev.attackerHp = attacker.hp;
  } else if (move.drain && result.damage > 0) {
    const amount = Math.max(1, Math.floor((result.damage * Math.abs(move.drain)) / 100));
    if (move.drain > 0) {
      attacker.hp = Math.min(attacker.stats.maxHp, attacker.hp + amount);
      battle.log.push(`${attacker.name}은(는) 체력을 흡수했다 (+${amount})`);
    } else {
      attacker.hp = Math.max(0, attacker.hp - amount);
      battle.log.push(`${attacker.name}은(는) 반동 피해를 입었다 (-${amount})`);
    }
    ev.attackerHp = attacker.hp;
  }
  battle.lastEvents.push(ev);
}

/** 기절 처리. 배틀이 끝나면 true */
function handleFaints(battle, order) {
  // order: 마지막 타격을 받은 쪽을 먼저 검사 (마지막 타격으로 결정된 승패를 먼저 처리)
  for (const sideName of order) {
    const side = battle[sideName];
    const cur = activeOf(side);
    if (cur.hp > 0) continue;
    if (!side._faintLogged?.includes(cur.uid)) {
      battle.log.push(`${sideName === 'enemy' ? '상대 ' : ''}${cur.name}은(는) 쓰러졌다!`);
      battle.lastEvents.push({ type: 'faint', side: sideName, uid: cur.uid });
      side._faintLogged = [...(side._faintLogged || []), cur.uid];
    }
    if (aliveCount(side) === 0) {
      battle.outcome = sideName === 'enemy' ? 'win' : 'lose';
      battle.phase = 'over';
      battle.log.push(battle.outcome === 'win' ? '배틀에서 승리했다!' : '눈앞이 캄캄해졌다…');
      return true;
    }
  }
  return false;
}

function sendNextEnemy(battle) {
  const side = battle.enemy;
  if (activeOf(side).hp > 0) return;
  const next = side.team.findIndex((c) => c.hp > 0);
  if (next >= 0) {
    side.active = next;
    battle.log.push(`${battle.opponent.name}은(는) ${side.team[next].name}을(를) 내보냈다!`);
    battle.lastEvents.push({ type: 'enemySwitch', uid: side.team[next].uid });
  }
}

function switchPlayer(battle, index) {
  const current = activeOf(battle.player);
  if (current.originalForm) {
    Object.assign(current, current.originalForm);
    delete current.originalForm;
    delete current.formSpeciesId;
  }
  battle.player.active = index;
  const next = activeOf(battle.player);
  battle.log.push(`가랏! ${next.name}!`);
  battle.lastEvents.push({ type: 'playerSwitch', uid: next.uid });
}

/**
 * 한 턴 처리. 잘못된 입력이면 { ok:false, error } 를 돌려주고 battle·rng를 건드리지 않는다.
 * enemyChooser(attacker, defender, aiType, rng): 기본값은 알고리즘 B
 */
export function submitTurn(battle, action, rng, enemyChooser = chooseMove) {
  const error = validateAction(battle, action);
  if (error) return { ok: false, error };
  battle.lastEvents = [];

  // 기절로 생긴 교체는 턴 사이에 처리한다.
  if (battle.phase === 'forceSwitch' || battle.phase === 'afterKnockout') {
    if (action.type === 'switch') switchPlayer(battle, action.index);
    sendNextEnemy(battle);
    battle.phase = 'choose';
    return { ok: true };
  }

  battle.log.push(`── 턴 ${battle.turn} ──`);

  // 1. 승진전 상대는 교체로 들어올 포켓몬을 상대로 기술을 고른다.
  const target = battle.kind === 'promotion' && action.type === 'switch'
    ? battle.player.team[action.index] : activeOf(battle.player);
  const enemySlot = enemyChooser(activeOf(battle.enemy), target, battle.aiType, rng);

  // 2. 교체는 기술보다 먼저 처리 (자발적 교체 = 이번 턴 소모)
  const actions = [];
  if (action.type === 'switch') {
    switchPlayer(battle, action.index);
    actions.push({ side: 'enemy', slot: enemySlot });
  } else {
    // 3. 기술 우선도 → 4. 스피드 비교 → 5. 동점이면 50% 추첨
    const pMon = activeOf(battle.player);
    const eMon = activeOf(battle.enemy);
    const pPri = getMove(battleMoveIds(pMon)[action.slot]).priority || 0;
    const ePri = getMove(battleMoveIds(eMon)[enemySlot])?.priority || 0;
    let playerFirst;
    if (pPri !== ePri) playerFirst = pPri > ePri;
    else if (pMon.stats.spe !== eMon.stats.spe) playerFirst = pMon.stats.spe > eMon.stats.spe;
    else playerFirst = nextRandom(rng) < 0.5;
    const pAct = { side: 'player', slot: action.slot, uid: pMon.uid };
    const eAct = { side: 'enemy', slot: enemySlot, uid: eMon.uid };
    actions.push(...(playerFirst ? [pAct, eAct] : [eAct, pAct]));
  }

  // 6~8. 선공 → 기절 검사 → 후공
  for (const act of actions) {
    const mySide = battle[act.side];
    const otherName = act.side === 'player' ? 'enemy' : 'player';
    const actor = activeOf(mySide);
    // 행동 전에 쓰러졌거나(선공에게 KO) 다른 개체로 바뀌었으면 행동하지 못한다
    if (actor.hp <= 0 || (act.uid != null && actor.uid !== act.uid)) continue;
    if (act.slot == null || act.slot < 0) continue;
    useMove(battle, mySide, battle[otherName], act.slot, rng, act.side);
    if (handleFaints(battle, [otherName, act.side])) return { ok: true };
    if (activeOf(battle.player).hp <= 0 || activeOf(battle.enemy).hp <= 0) break;
  }

  // 9. 턴 종료
  if (battle.turn >= MAX_TURNS) {
    battle.outcome = 'draw';
    battle.phase = 'over';
    battle.log.push(`${MAX_TURNS}턴이 지나 무승부가 되었다.`);
    return { ok: true };
  }
  battle.turn += 1;
  if (activeOf(battle.player).hp <= 0) {
    sendNextEnemy(battle);
    battle.phase = 'forceSwitch';
    battle.log.push('다음 포켓몬을 골라야 한다.');
  } else if (activeOf(battle.enemy).hp <= 0 && aliveCount(battle.player) > 1) {
    battle.phase = 'afterKnockout';
  } else {
    sendNextEnemy(battle);
  }
  if (battle.log.length > 80) battle.log.splice(0, battle.log.length - 80);
  return { ok: true };
}

/** 빠른 진행용: 플레이어 쪽 행동을 자동으로 고른다 (B의 최선 기술 / 살아 있는 첫 포켓몬) */
export function autoPlayerAction(battle) {
  if (battle.phase === 'afterKnockout') return { type: 'keepPokemon' };
  if (battle.phase === 'forceSwitch') {
    return { type: 'switch', index: battle.player.team.findIndex((c, i) => c.hp > 0 && i !== battle.player.active) };
  }
  const slot = chooseMove(activeOf(battle.player), activeOf(battle.enemy), 'boss', null);
  return { type: 'move', slot };
}

/** 전투가 끝난 뒤 플레이어 파티의 HP 상태 (강탈 C 계산용) */
export function playerHpList(battle) {
  return battle.player.team.map((c) => ({ uid: c.uid, hp: c.hp, maxHp: c.stats.maxHp }));
}
