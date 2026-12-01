// ============================================================
// 알고리즘 I · 게임 상태 관리 (상태 전이)  (담당: 사용자 설계 / GDD 17·21쪽)
// ------------------------------------------------------------
// 입력: 현재 상태, 사용자 행동 { type, ...값 }
// 처리: ① 입력값 검증(현재 화면에서 허용된 행동인가, 값이 올바른가)
//       ② 결과 계산(A~H 호출) ③ 상태 변경(복사본에만) → 호출한 쪽이 ④ 저장 ⑤ 화면 갱신
// 출력: { ok, state, error }
// 원본 state는 절대 고치지 않는다. 검증에 실패하면 원본(난수 상태 포함)이 그대로 남는다.
// 그래서 같은 버튼을 여러 번 누르거나 새로고침해도 보상이 두 번 지급되지 않는다.
// ============================================================
import { STARTER_IDS, SPECIES, MOVES, MOVE_SLOTS, getSpecies, isBattleMove } from './data.js';
import { createRng } from './rng.js';
import { createMon, levelUp, growthLines, knownMoveIds, MAX_LEVEL, nextMoveLesson, pokemonHp, promotionMoveOptions, PROMOTION_LESSON_LIMIT } from './party.js';
import { marketOffers, recoveryQuote } from './services.js';
import { createBattle, submitTurn, playerHpList } from './battle.js';
import { rollSteal } from './rewards.js';
import {
  previewLoot, applySell, applyDonate, applyRecruitEmpty, applyRecruitReplace, capacityFor,
} from './rewards.js';
import { EVENTS, reserve, selectEvent, registerRetries, LEGEND_TIP_COST, canBuyLegendTip, buyLegendTip, canResumeLegendTrail, scheduleLegendRematch } from './events.js';
import { RANKS, FINAL_RANK, calculatePartyPower, checkPromotion, applyPromotionResult } from './rules.js';
import { buildFieldEncounter, buildPromotionTeam, teamFrom, trainerSpec } from './encounter.js';

export const SCHEMA_VERSION = 1;
export const CATALOG_VERSION = `species${SPECIES.size}-moves${Object.keys(MOVES).length}`;
export const ACTS_PER_YEAR = 4;
export const START_MONEY = 300;
export const START_LEVEL = 8;
export const FIELD_WIN_MONEY = 100;
export const FIELD_WIN_WANTED = 8;
export const TRAINING_LEVELS = 3;
export const trainingLevels = (state) => state.ended ? 5 : TRAINING_LEVELS;

/** 화면 상태별로 허용되는 행동 (그 밖의 행동은 모두 거부) */
export const ALLOWED_ACTIONS = {
  start: ['chooseStarter'],
  base: ['field', 'train', 'legendTip', 'equipMove', 'reorderParty', 'healParty', 'buyPokemon', 'preparePromotionMove', 'challengeRed', 'showEnding'],
  battle: ['move', 'switch', 'retreat', 'battleContinue'],
  switch: ['forceSwitch', 'switch', 'keepPokemon', 'retreat'],
  loot: ['lootDecide', 'lootReplaceSlot', 'lootReplace', 'legendRelease', 'giftRelease'],
  event: ['eventChoice', 'eventContinue', 'healParty'],
  review: ['equipMove', 'preparePromotionMove', 'promotionBattle', 'nextYear', 'reorderParty', 'healParty'],
  learn: ['resolveLearn'],
  ending: ['postgame'],
};
// 'ranking'(명예의 전당)은 현재 판의 상태를 바꾸지 않는 보기 화면이라 UI에서만 전환한다.

export class GameError extends Error {}
const fail = (msg) => { throw new GameError(msg); };

export function createNewGame(seed, playerName = '로켓단원') {
  return {
    schemaVersion: SCHEMA_VERSION,
    worldVersion: 2,
    catalogVersion: CATALOG_VERSION,
    runId: `run-${seed.toString(36)}-${Date.now().toString(36)}`,
    seed,
    rng: createRng(seed),
    screen: 'start',
    playerName,
    age: 10,
    year: 1,
    rank: 0,
    money: START_MONEY,
    fame: 0,
    wanted: 0,
    donations: 0,
    actNo: 0,
    yearActs: 0,
    trainedYear: 0,
    raidIntel: false,
    party: [],
    nextUid: 1,
    items: { potion: 0 },
    flags: {
      ash: 'none',
      ashMedal: false,
      handsome: 'none',
      silph: { status: 'locked', retryYear: null },
      red: { status: 'locked', retryYear: null },
      legend: { status: 'none', target: null },
      expeditions: {},
      redMedal: false,
    },
    reservations: [],
    nextReservationOrder: 1,
    completedEvents: [],
    battle: null,
    loot: null,
    marketBought: [],
    learnReturn: null,
    event: null,
    review: null,
    promotionTriedYear: 0,
    lastActivity: null,
    notice: null,
    ended: false,
    clearYear: null,
    endingRecord: null,
    stats: { fieldWins: 0, fieldLosses: 0, steals: 0, stealTries: 0, promotionLosses: 0, events: {} },
  };
}

// ---------------- 행동 처리기 ----------------

const HANDLERS = {
  reorderParty(d, { index, to }) {
    if (!Number.isInteger(index) || !Number.isInteger(to) || !d.party[index] || !d.party[to]) fail('옮길 파티원을 골라야 한다');
    const [mon] = d.party.splice(index, 1);
    d.party.splice(to, 0, mon);
    if (d.screen === 'review') Object.assign(d.review, checkPromotion(d.rank, d.party));
  },

  resolveLearn(d, { action, slot }) {
    const lesson = nextMoveLesson(d.party);
    if (!lesson) fail('배울 기술이 없다');
    if (!['equip', 'remember', 'skip'].includes(action)) fail('기술을 어떻게 할지 선택해야 한다');
    const { mon, move } = lesson;
    if (action === 'equip') {
      getMoveSlot(d, d.party.indexOf(mon), slot);
      mon.moves[slot] = move.id;
      mon.manualMoves = true;
    }
    if (action !== 'skip') mon.learnedMoves = [...new Set([...knownMoveIds(mon), move.id])];
    mon.pendingMoves.shift();
    if (!nextMoveLesson(d.party)) {
      d.screen = d.learnReturn;
      d.learnReturn = null;
    }
  },

  healParty(d) {
    if (d.screen === 'event' && (d.event.result || d.event.stage !== 'choice')) fail('지금은 센터를 이용할 수 없다');
    const { price } = recoveryQuote(d.party);
    if (!price) fail('파티 전원이 건강하다');
    if (d.money < price) fail(`돈이 ${price - d.money}원 부족하다`);
    for (const mon of d.party) delete mon.hp;
    d.money -= price;
    d.notice = `포켓몬 센터에서 파티 HP를 모두 회복했다. −${price}원`;
    if (d.screen === 'review') d.review.notice = d.notice;
  },

  buyPokemon(d, { index }) {
    const offer = marketOffers(d)[index];
    if (!Number.isInteger(index) || !offer || offer.sold) fail('구매 가능한 포켓몬을 골라야 한다');
    if (d.money < offer.price) fail(`돈이 ${offer.price - d.money}원 부족하다`);
    d.loot = { mode: 'market', candidates: [offer], resolved: false, pendingReplace: null, steal: null };
    d.screen = 'loot';
  },

  postgame(d) {
    if (!d.ended) fail('아직 비주기를 쓰러뜨리지 않았다');
    if (d.yearActs >= ACTS_PER_YEAR) startNewYear(d, '보스 취임 이후의 활동을 시작했다.');
    else d.screen = 'base';
  },

  challengeRed(d) {
    if (!d.ended || d.flags.red.status === 'done') fail('지금은 레드에게 도전할 수 없다');
    if (d.flags.red.retryYear > d.year) fail('레드에게는 다음 해에 다시 도전할 수 있다');
    d.event = { id: 'red', source: 'postgame', stage: 'choice', data: {}, result: null, notice: null };
    d.screen = 'event';
  },

  showEnding(d) {
    if (!d.ended) fail('아직 클리어 기록이 없다');
    d.screen = 'ending';
  },

  chooseStarter(d, { speciesId, playerName }) {
    if (!STARTER_IDS.includes(Number(speciesId))) fail('스타터 후보가 아니다');
    if (playerName != null) {
      const name = String(playerName).trim().slice(0, 12);
      if (name) d.playerName = name;
    }
    d.party = [createMon(d, Number(speciesId), START_LEVEL)];
    d.screen = 'base';
    d.notice = `${getSpecies(speciesId).name}와(과) 함께 로켓단에 입단했다! 1년 차 D급 조무래기.`;
  },

  field(d) {
    startActivity(d);
    const raid = d.raidIntel === true;
    d.raidIntel = false;
    const enc = buildFieldEncounter(d.actNo, d.rank, d.rng, raid, d.party, d.recentOpponents);
    d.recentOpponents = [...(d.recentOpponents ?? []), ...enc.team.map((m) => m.speciesId)].slice(-8);
    const title = enc.elite ? '엘리트 트레이너 대결' : raid ? '희귀 포켓몬 급습' : '현장 작전';
    d.lastActivity = { type: 'field', title: `${title} (${enc.trainerClass})`, raid, elite: enc.elite, lines: [] };
    d.battle = createBattle(d.party, enc.team, {
      kind: 'field', aiType: enc.elite ? 'boss' : 'normal', title: `${title} ${d.yearActs}/${ACTS_PER_YEAR}`,
      opponent: { name: enc.trainerClass, sprite: null, rare: enc.rare },
    });
    if (enc.rare) d.battle.log.unshift('희귀한 포켓몬을 데리고 있다!');
    d.screen = 'battle';
  },

  train(d, { index = 0 }) {
    if (d.trainedYear === d.year) fail('올해 집중 훈련은 이미 마쳤다');
    const mon = d.party[index];
    if (!Number.isInteger(index) || !mon) fail('훈련할 포켓몬을 골라야 한다');
    if (mon.level >= MAX_LEVEL) fail('이미 최고 레벨이다');
    startActivity(d);
    d.trainedYear = d.year;
    const before = mon.level;
    const grown = levelUp(mon, trainingLevels(d), d.rng);
    const name = getSpecies(mon.speciesId).name;
    d.lastActivity = {
      type: 'train', title: '집중 훈련',
      lines: [`${name} Lv.${before} → Lv.${mon.level} · 파티 전투력 ${calculatePartyPower(d.party)}`, ...growthLines(grown)],
    };
    startEvent(d);
  },

  legendTip(d) {
    if (canResumeLegendTrail(d)) {
      scheduleLegendRematch(d);
      d.notice = '전설 추적을 다시 시작했다. 두 활동 뒤부터 재도전할 수 있다.';
      return;
    }
    if (!canBuyLegendTip(d)) fail('지금은 전설 추적을 시작할 수 없다');
    if (d.money < LEGEND_TIP_COST) fail(`돈이 ${LEGEND_TIP_COST - d.money}원 부족하다`);
    buyLegendTip(d);
    d.notice = '불탄탑 조사 일정을 잡았다. 다음 활동 뒤 연락이 온다.';
  },

  move(d, { slot }) {
    if (d.battle.phase !== 'choose') fail('지금은 기술을 고를 수 없다');
    runTurn(d, { type: 'move', slot });
  },

  switch(d, { index }) {
    if (!['choose', 'afterKnockout'].includes(d.battle.phase)) fail('지금은 교체할 수 없다');
    runTurn(d, { type: 'switch', index });
  },

  keepPokemon(d) {
    runTurn(d, { type: 'keepPokemon' });
  },

  forceSwitch(d, { index }) {
    if (d.battle.phase !== 'forceSwitch') fail('강제 교체 상황이 아니다');
    runTurn(d, { type: 'switch', index });
  },

  retreat(d) {
    const b = d.battle;
    if (b?.kind !== 'field' || b.phase === 'over') fail('지금은 작전에서 철수할 수 없다');
    b.phase = 'over';
    b.outcome = 'retreat';
    b.lastEvents = [];
    onBattleOver(d);
    d.screen = 'battle';
  },

  battleContinue(d) {
    const b = d.battle;
    if (!b || b.phase !== 'over') fail('배틀이 아직 끝나지 않았다');
    if (b.kind === 'field') {
      d.battle = null;
      if (d.loot && !d.loot.resolved) { d.screen = 'loot'; return; }
      startEvent(d);
      return;
    }
    if (b.kind === 'event') {
      const res = b.result.eventRes;
      d.battle = null;
      if (res.stage === 'break') { d.event.result = null; d.screen = 'event'; return; }
      if (res.legendCapture) {
        const { speciesId, level } = b.enemy.team[0];
        d.loot = { mode: 'legend', candidates: [{ speciesId, level }], expedition: res.expedition, resolved: false, pendingReplace: null, steal: null };
        d.screen = 'loot';
        return;
      }
      if (res.recruit) {
        d.loot = { mode: 'gift', candidates: [res.recruit], resolved: false, pendingReplace: null, steal: null };
        d.screen = 'loot';
        return;
      }
      d.event.result = { lines: b.result.lines };
      d.screen = 'event';
      return;
    }
    if (b.kind === 'promotion') {
      d.battle = null;
      if (d.ended) { d.screen = 'ending'; return; }
      startNewYear(d, b.result.lines.join(' '));
    }
  },

  lootDecide(d, { index, action }) {
    const loot = d.loot;
    if (!loot || loot.resolved) fail('이미 처리한 전리품');
    if (loot.pendingReplace) fail('교체 여부를 먼저 정해야 한다');
    const cand = loot.candidates[index];
    if (!cand) fail('없는 후보');
    if (loot.mode === 'market' && d.money < cand.price) fail('구매 비용이 부족하다');
    const allowed = loot.mode === 'field' ? ['sell', 'donate', 'recruit'] : ['recruit'];
    if (!allowed.includes(action)) fail('허용되지 않는 처리 방법');
    const name = getSpecies(cand.speciesId).name;
    if (action === 'sell') {
      const r = applySell(d, cand);
      return finishLoot(d, [`${name} Lv.${cand.level}을(를) 팔았다. +${r.money}원`]);
    }
    if (action === 'donate') {
      const r = applyDonate(d, cand);
      const lines = [`${name} Lv.${cand.level}을(를) 본부에 헌납했다. +${r.money}원, 공적 +${r.fame} (헌납 ${d.donations}회)`];
      if (d.donations === 3) lines.push(d.rank >= 2 ? '헌납 3회 달성 · 실프 작전 연락 대기' : '헌납 3회 달성 · B급 조장이 되면 실프 작전이 열린다');
      return finishLoot(d, lines);
    }
    if (d.party.length >= capacityFor(d.rank)) {
      loot.pendingReplace = { index, selectedSlot: null };
      return;
    }
    const r = applyRecruitEmpty(d, createMon(d, cand.speciesId, cand.level));
    return finishLoot(d, [`${name} Lv.${cand.level}을(를) 영입했다! 파티 전투력 ${r.power}`], 'recruited');
  },

  lootReplaceSlot(d, { index = null }) {
    const loot = d.loot;
    if (!loot || loot.resolved || !loot.pendingReplace) fail('교체할 영입 후보가 없다');
    if (index !== null && (!Number.isInteger(index) || !d.party[index])) fail('파티에서 교체할 포켓몬을 골라야 한다');
    loot.pendingReplace.selectedSlot = index;
  },

  lootReplace(d, { approve }) {
    const loot = d.loot;
    if (!loot || loot.resolved || !loot.pendingReplace) fail('교체 대기 중인 후보가 없다');
    const { index, selectedSlot } = loot.pendingReplace;
    if (!approve) { loot.pendingReplace = null; return; } // 거절: 파티·돈 모두 그대로
    if (!Number.isInteger(selectedSlot) || !d.party[selectedSlot]) fail('파티에서 교체할 포켓몬을 골라야 한다');
    const cand = loot.candidates[index];
    if (loot.mode === 'market' && d.money < cand.price) fail('구매 비용이 부족하다');
    const r = applyRecruitReplace(d, createMon(d, cand.speciesId, cand.level), selectedSlot);
    return finishLoot(d, [
      `${getSpecies(r.released.speciesId).name} Lv.${r.released.level}을(를) 방출하고 ${getSpecies(cand.speciesId).name}을(를) 영입했다.`,
      `환급 +${r.refund}원 · 파티 전투력 ${r.power}`,
    ], 'recruited');
  },

  legendRelease(d) {
    if (!d.loot || d.loot.mode !== 'legend' || d.loot.resolved) fail('보내 줄 전설이 없다');
    if (d.loot.pendingReplace) fail('교체 여부를 먼저 정해야 한다');
    return finishLoot(d, [`${getSpecies(d.loot.candidates[0].speciesId).name}을(를) 보내 주었다. 다음 기회에 다시 추적할 수 있다.`], 'released');
  },

  giftRelease(d) {
    if (!['gift', 'market'].includes(d.loot?.mode) || d.loot.resolved || d.loot.pendingReplace) fail('지금은 포켓몬을 보내 줄 수 없다');
    if (d.loot.mode === 'market') return finishLoot(d, ['포켓몬 구매를 취소했다.']);
    const name = getSpecies(d.loot.candidates[0].speciesId).name;
    return finishLoot(d, [`${name}을(를) 숲으로 보내 주었다.`], 'released');
  },

  eventChoice(d, { choiceId }) {
    const ev = d.event;
    if (!ev || ev.result) fail('선택할 사건이 없다');
    const def = EVENTS[ev.id];
    const choice = def.choices(d, ev).find((c) => c.id === choiceId);
    if (!choice) fail('없는 선택지');
    if (choice.cost && d.money < choice.cost) fail(`돈이 ${choice.cost - d.money}원 부족하다`);
    const res = def.choose(d, ev, choiceId, d.rng);
    ev.notice = null;
    if (res.recruit) {
      d.loot = { mode: 'gift', candidates: [res.recruit], resolved: false, pendingReplace: null, steal: null };
      d.screen = 'loot';
      return;
    }
    if (res.battle) {
      const t = res.battle.trainerKey ? trainerSpec(res.battle.trainerKey) : null;
      const team = res.battle.team ?? teamFrom(t.team);
      d.battle = createBattle(d.party, team, {
        kind: 'event', eventId: ev.id, aiType: res.battle.aiType ?? t?.ai ?? 'normal', title: def.title,
        opponent: { name: t?.name ?? res.battle.opponentName, sprite: t?.sprite ?? null },
        hpOverride: res.battle.hpOverride,
      });
      d.screen = 'battle';
      return;
    }
    if (res.stay) { ev.notice = res.lines; return; }
    ev.result = { lines: res.lines };
  },

  eventContinue(d) {
    const ev = d.event;
    if (!ev || !ev.result) fail('사건이 아직 끝나지 않았다');
    d.completedEvents.push({ id: ev.id, actNo: d.actNo, year: d.year });
    d.event = null;
    if (ev.source === 'postgame') { d.screen = 'base'; return; }
    finishActivity(d);
  },

  equipMove(d, { index, slot, moveId }) {
    const mon = getMoveSlot(d, index, slot);
    const known = knownMoveIds(mon);
    if (!known.includes(moveId) || mon.moves.includes(moveId)) fail('장착할 수 없는 기술이다');
    mon.learnedMoves = known;
    mon.moves[slot] = moveId;
    mon.manualMoves = true;
  },

  preparePromotionMove(d, { index, slot, moveId }) {
    const postgame = d.screen === 'base' && d.ended;
    if (!postgame && (d.rank < 1 || !d.review?.eligible || d.promotionTriedYear === d.year)) fail('지금은 기술 교습을 이용할 수 없다');
    const used = postgame ? (d.postgameLessons?.year === d.year ? d.postgameLessons.used : 0) : (d.review.lessonsUsed ?? 0);
    if (used >= PROMOTION_LESSON_LIMIT) fail('기술 교습을 모두 사용했다');
    const mon = getMoveSlot(d, index, slot);
    const move = promotionMoveOptions(mon).find((m) => m.id === moveId);
    if (!move) fail('이 포켓몬이 배울 수 없는 기술이다');
    if (d.money < move.price) fail(`돈이 ${move.price - d.money}원 부족하다`);
    mon.learnedMoves = [...knownMoveIds(mon), moveId];
    mon.moves[slot] = moveId;
    mon.manualMoves = true;
    d.money -= move.price;
    const notice = `${getSpecies(mon.speciesId).name}이(가) ${move.name}을(를) 배웠다.`;
    if (postgame) {
      d.postgameLessons = { year: d.year, used: used + 1 };
      d.notice = notice;
    } else {
      d.review.lessonsUsed = used + 1;
      d.review.notice = notice;
    }
  },

  promotionBattle(d, { index = 0 }) {
    const rv = d.review;
    if (!rv || !rv.eligible) fail(`승진 기준에 ${rv?.shortfall ?? '?'}점 부족하다`);
    if (d.promotionTriedYear === d.year) fail('승진전은 한 해에 한 번뿐이다');
    if (!Number.isInteger(index) || !d.party[index]) fail('승진전에 내보낼 선봉을 골라야 한다');
    d.promotionTriedYear = d.year;
    const t = trainerSpec(rv.trainerKey);
    const lineup = [d.party[index], ...d.party.filter((_, i) => i !== index)];
    d.battle = createBattle(lineup, buildPromotionTeam(t, d.party), {
      kind: 'promotion', aiType: t.ai, title: `승진 심사 · ${RANKS[d.rank].short} → ${RANKS[d.rank + 1].short}`,
      opponent: { name: t.name, sprite: t.sprite },
    });
    d.screen = 'battle';
  },

  nextYear(d) {
    const rv = d.review;
    startNewYear(d, rv?.eligible ? '승진전에 도전하지 않고 다음 해로 넘어갔다.' : `기준까지 ${rv?.shortfall ?? 0}점 부족했다. 계급 유지.`);
  },
};

// ---------------- 내부 흐름 ----------------

function getMoveSlot(d, index, slot) {
  const mon = d.party[index];
  if (!Number.isInteger(index) || !mon) fail('기술을 장착할 포켓몬을 골라야 한다');
  if (!Number.isInteger(slot) || slot < 0 || slot >= MOVE_SLOTS || slot > mon.moves.length) fail('기술을 넣을 자리가 없다');
  return mon;
}

function startActivity(d) {
  if (d.yearActs >= ACTS_PER_YEAR) fail('올해 활동을 모두 썼다');
  if (d.party.length === 0) fail('파티가 비어 있다');
  d.actNo += 1;
  d.yearActs += 1;
  d.notice = null;
}

function runTurn(d, action) {
  const res = submitTurn(d.battle, action, d.rng);
  if (!res.ok) fail(res.error);
  if (['forceSwitch', 'afterKnockout'].includes(d.battle.phase)) d.screen = 'switch';
  else d.screen = 'battle';
  if (d.battle.phase === 'over') onBattleOver(d);
}

/** 배틀 종료 결과를 즉시 계산해 저장한다 (새로고침해도 다시 추첨되지 않음) */
function onBattleOver(d) {
  const b = d.battle;
  const outcome = b.outcome;
  b.result = { lines: [] };
  for (const mon of d.party) {
    mon.hp = b.player.team.find((member) => member.uid === mon.uid)?.hp ?? pokemonHp(mon).current;
  }
  // 배틀의 HP 기록은 유지하고, 다음 전투에 나갈 파티만 회복시킨다.
  if (d.party.length && d.party.every((mon) => mon.hp === 0)) {
    const rank = RANKS[d.rank];
    const lost = Math.min(d.money, rank.wipeLoss);
    d.money -= lost;
    for (const mon of d.party) delete mon.hp;
    b.result.lines.push(`파티 전멸 · 전원 HP 회복 · ${rank.short} 손실 ${lost}원`);
  }
  if (b.kind === 'field') {
    if (outcome === 'win') {
      d.stats.fieldWins += 1;
      // C: 승리 순간의 HP로 먼저 계산 → 그 뒤 레벨·보상
      const steal = rollSteal(playerHpList(b), d.rng);
      d.stats.stealTries += 1;
      if (steal.success) d.stats.steals += 1;
      b.result.steal = steal;
      const multiplier = d.lastActivity.raid || d.lastActivity.elite ? 2 : 1;
      const money = FIELD_WIN_MONEY * multiplier;
      const wanted = Math.min(100 - d.wanted, FIELD_WIN_WANTED * multiplier);
      d.money += money;
      d.wanted += wanted;
      const { lines } = b.result;
      lines.push(`승리 보상 +${money}원${wanted ? ` · 수배도 +${wanted}` : ''}`);
      for (const mon of d.party) {
        const name = getSpecies(mon.speciesId).name;
        const grown = levelUp(mon, d.ended ? 2 : 1, d.rng);
        lines.push(`${name} Lv.${mon.level}`);
        lines.push(...growthLines(grown));
      }
      lines.push(steal.success ? '강탈 성공!' : '강탈 실패');
      d.loot = steal.success || d.lastActivity.elite
        ? { mode: 'field', candidates: b.enemy.team.map((c) => ({ speciesId: c.speciesId, level: c.level })), resolved: false, pendingReplace: null, steal }
        : null;
      if (d.lastActivity.elite && !steal.success) lines.push('엘리트 트레이너를 이겨 포켓몬 영입 기회를 얻었다.');
    } else {
      d.stats.fieldLosses += 1;
      b.result.lines.push('작전 보상을 받지 못했다.');
      d.loot = null;
    }
    d.lastActivity.lines.push(...b.result.lines);
    return;
  }
  if (b.kind === 'event') {
    const res = EVENTS[b.eventId].afterBattle(d, d.event, outcome, b);
    b.result.eventRes = res;
    b.result.lines.push(...(res.lines ?? (res.stage === 'break' ? ['1차전 승리! 남은 HP를 그대로 이어 간다.'] : ['승리! 전설의 포켓몬을 영입할 기회다.'])));
    return;
  }
  if (b.kind === 'promotion') {
    // G: 승진전 결과 반영은 js/rules.js의 applyPromotionResult()가 한다 (승리 +1계급 / 패배·무승부 유지 / 비주기 승리 엔딩)
    const r = applyPromotionResult(d, outcome);
    if (r.isFinal) {
      d.endingRecord = buildRecord(d); // H 랭킹 등록용 기록
      b.result.lines.push('비주기를 쓰러뜨렸다! 로켓단 보스에 취임했다!');
    } else if (r.promoted) {
      b.result.lines.push(`승진전 승리! ${RANKS[r.from].name} → ${RANKS[r.to].name}`, `파티 정원 ${capacityFor(r.to)}마리`);
    } else {
      b.result.lines.push(`승진전 ${outcome === 'lose' ? '패배' : '무승부'}. ${RANKS[d.rank].name} 유지.`);
    }
  }
}

function finishLoot(d, lines, how) {
  const loot = d.loot;
  loot.resolved = true;
  if (loot.mode === 'market') {
    if (how === 'recruited') {
      const offer = loot.candidates[0];
      d.money -= offer.price;
      (d.marketBought ??= []).push(offer.key);
      lines.push(`구매 비용 −${offer.price}원.`);
    }
    d.loot = null;
    d.notice = lines.join(' ');
    d.screen = 'base';
    return;
  }
  if (loot.mode !== 'field') {
    if (loot.mode === 'legend') {
      if (loot.expedition) {
        (d.flags.expeditions ??= {})[loot.expedition] = how === 'recruited' ? 'caught' : d.actNo + 3;
      } else if (how === 'recruited') d.flags.legend.status = 'caught';
      else scheduleLegendRematch(d);
    }
    d.loot = null;
    d.event.result = { lines };
    d.screen = 'event';
    return;
  }
  d.lastActivity.lines.push(...lines);
  d.loot = null;
  startEvent(d);
}

/** 활동 1회가 끝날 때마다 한 번: F(js/events.js의 selectEvent)로 사건 하나를 정해 사건 화면으로 */
function startEvent(d) {
  if (d.actNo >= 2 && !d.completedEvents.some((event) => event.id === 'mewEncounter')) {
    reserve(d, 'mewEncounter', d.actNo);
  }
  const draw = selectEvent(d, d.rng);
  d.event = { id: draw.eventId, source: draw.source, stage: 'choice', data: {}, result: null, notice: null, draw };
  d.stats.events[draw.eventId] = (d.stats.events[draw.eventId] || 0) + 1;
  d.screen = 'event';
}

/** 사건 처리 완료 → 네 번째 활동의 사건까지 끝났으면 G(js/rules.js의 checkPromotion) 연말 심사 */
function finishActivity(d) {
  if (d.yearActs >= ACTS_PER_YEAR) {
    if (d.ended) { startNewYear(d, '올해 작전을 마쳤다.'); return; }
    d.review = checkPromotion(d.rank, d.party);
    d.screen = 'review';
  } else {
    d.screen = 'base';
  }
}

function startNewYear(d, message) {
  d.year += 1;
  d.age += 1;
  d.yearActs = 0;
  d.review = null;
  d.lastActivity = null;
  registerRetries(d);
  d.notice = `${message} ${d.year}년 차 시작 (${d.age}세)`;
  d.screen = 'base';
}

function buildRecord(d) {
  const party = d.party.map((m) => ({ speciesId: m.speciesId, name: getSpecies(m.speciesId).name, level: m.level }));
  return {
    runId: d.runId,
    playerName: d.playerName,
    clearYear: d.year,
    rankName: RANKS[FINAL_RANK].name,
    money: d.money,
    party,
    legendCount: d.party.filter((m) => getSpecies(m.speciesId).isLegendary).length,
    redMedal: d.flags.redMedal,
    ashMedal: d.flags.ashMedal,
    clearedAt: new Date().toISOString().slice(0, 10),
  };
}

// ---------------- 공개 함수 ----------------

/** 상태 전이의 유일한 입구 */
export function dispatch(state, action) {
  const allowed = ALLOWED_ACTIONS[state.screen] || [];
  if (!action || !allowed.includes(action.type)) {
    return { ok: false, state, error: `지금 화면(${state.screen})에서는 '${action?.type}' 행동을 할 수 없다` };
  }
  const draft = structuredClone(state);
  try {
    HANDLERS[action.type](draft, action);
  } catch (e) {
    if (e instanceof GameError) return { ok: false, state, error: e.message };
    throw e;
  }
  if (['base', 'review', 'event', 'loot'].includes(draft.screen) && nextMoveLesson(draft.party)) {
    draft.learnReturn = draft.screen;
    draft.screen = 'learn';
  }
  return { ok: true, state: draft, error: null };
}

/** 화면 표시용 전리품 미리보기 */
export function lootPreview(state, index) {
  const cand = state.loot?.candidates[index];
  return cand ? previewLoot(state, cand, state.loot.pendingReplace?.selectedSlot) : null;
}

/** 저장본 검사: 구조와 종·기술 참조가 올바른지 */
export function validateSave(obj) {
  const problems = [];
  if (!obj || typeof obj !== 'object') return ['저장 데이터가 객체가 아니다'];
  if (obj.schemaVersion !== SCHEMA_VERSION) problems.push(`저장 버전 ${obj.schemaVersion} ≠ ${SCHEMA_VERSION}`);
  if (!ALLOWED_ACTIONS[obj.screen]) problems.push(`알 수 없는 화면 ${obj.screen}`);
  if (!Array.isArray(obj.party)) problems.push('파티 없음');
  else {
    for (const m of obj.party) {
      if (!SPECIES.has(m.speciesId)) problems.push(`없는 종 ${m.speciesId}`);
      if (!Array.isArray(m.moves)) problems.push('장착 기술 목록이 잘못되었다');
      if (m.learnedMoves != null && !Array.isArray(m.learnedMoves)) {
        problems.push('배운 기술 목록이 잘못되었다');
      }
      if (m.pendingMoves != null && (!Array.isArray(m.pendingMoves) || !m.pendingMoves.every(isBattleMove))) {
        problems.push('기술 선택 목록이 잘못되었다');
      }
    }
  }
  if (typeof obj.money !== 'number' || !obj.rng) problems.push('필수 값 누락');
  return problems;
}

/** 전투 중 저장한 구버전의 기술과 진행 불가 상태를 복구한다. */
export function repairSavedBattle(state) {
  const b = state.battle;
  if (!b) return;
  for (const member of [...b.player.team, ...b.enemy.team]) {
    member.moves = member.moves.filter(isBattleMove);
    member.type = getSpecies(member.formSpeciesId ?? member.speciesId).gen2Types;
    if (member.originalForm) member.originalForm.type = getSpecies(member.speciesId).gen2Types;
  }
  if (b.phase === 'over') return;
  for (const member of b.player.team) {
    const mon = state.party.find((p) => p.uid === member.uid);
    if (!mon) continue;
    // 변신으로 복사한 기술은 그대로 쓰고 교체 시 돌아올 원래 기술만 정리한다.
    const original = member.originalForm ?? member;
    original.moves = mon.moves.slice();
  }
  if (b.eventId === 'silph' && b.player.team.every((member) => member.hp <= 0)) {
    b.phase = 'over';
    b.outcome = 'lose';
    b.lastEvents = [];
    onBattleOver(state);
    state.screen = 'battle';
  }
}
