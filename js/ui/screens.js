// 화면 그리기 (상태 → HTML). 계산은 하지 않고 game/ 모듈의 결과만 보여준다.
import { STARTER_IDS, MOVE_SLOTS, getMove, getSpecies, isBattleMove, typeName } from '../data.js';
import { calcStats } from '../battle.js';
import { evaluatePokemon, calculatePartyPower, RANKS, checkPromotion } from '../rules.js';
import { capacityFor } from '../rewards.js';
import { EVENTS, LEGEND_TIP_COST, canBuyLegendTip, canResumeLegendTrail } from '../events.js';
import { knownMoveIds, MAX_LEVEL, nextMoveLesson, pokemonHp, promotionMoveOptions, PROMOTION_LESSON_LIMIT } from '../party.js';
import { lootPreview, ACTS_PER_YEAR, trainingLevels } from '../state.js';
import { marketOffers, recoveryQuote } from '../services.js';
import { buildPromotionTeam, trainerSpec } from '../encounter.js';
import { sortRecords } from '../ranking.js';
import { esc, won, typeBadge, monImg, trainerImg, journey, monRow, moveLine, lines } from './components.js';

const EVENT_NAMES = Object.fromEntries(Object.entries(EVENTS).map(([k, v]) => [k, v.title]));

function moveSlotOptions(mon) {
  const empty = mon.moves.length < MOVE_SLOTS ? `<option value="${mon.moves.length}">빈 기술 칸에 추가</option>` : '';
  return empty + mon.moves.map((id, slot) => `<option value="${slot}">${esc(getMove(id).name)}</option>`).join('');
}

// ---------------- 공통 상단 ----------------
export function chrome(state, saveStatus) {
  const inRun = state && state.screen !== 'start';
  const sub = inRun ? `${esc(state.playerName)} · ${state.age}세 · ${state.year}년 차` : '10세에 입단해 로켓단 보스까지';
  const badge = saveStatus === 'fail' ? '<span class="savebadge" title="이 창을 닫으면 진행이 사라집니다">저장되지 않음</span>' : '';
  let status = '';
  if (inRun) {
    status = `<div class="status" aria-label="현재 상태">
      <span class="chip rank">${esc(RANKS[state.rank].name)}</span>
      <span class="chip"><small>활동</small>${state.yearActs}/${ACTS_PER_YEAR}</span>
      <span class="chip"><small>자금</small>${won(state.money)}</span>
      <span class="chip"><small>공적</small>${state.fame}</span>
      <span class="chip ${state.wanted >= 60 ? 'warn' : ''}"><small>수배도</small>${state.wanted}</span>
      ${state.items.potion ? `<span class="chip"><small>회복약</small>${state.items.potion}</span>` : ''}
      ${state.flags.ashMedal ? '<span class="chip">지우 격파 훈장</span>' : ''}
      ${state.flags.red.status === 'done' ? '<span class="chip">레드 격파 훈장</span>' : ''}
    </div>`;
  }
  return `<header class="topbar"><div class="brand"><h1><span class="r">로켓단</span>: 말단에서 보스까지</h1><p>${sub}</p></div>${badge}</header>${status}`;
}

export function nav(view, state, locked) {
  const items = [['game', '본부'], ['party', '파티'], ['ranking', '명예의 전당']];
  return `<nav class="nav" aria-label="하단 메뉴">${items.map(([k, label]) => {
    const disabled = (k === 'party' && (!state || !state.party.length)) || (locked && k !== 'game');
    return `<button data-ui="view:${k}" ${view === k ? 'aria-current="page"' : ''} ${disabled ? 'disabled' : ''}>${label}</button>`;
  }).join('')}</nav>`;
}

// ---------------- 타이틀 ----------------
export function renderTitle(ctx) {
  const cont = ctx.saveStatus === 'ok'
    ? `<p class="small muted">이어하기: ${esc(ctx.saved.playerName)} · ${ctx.saved.year}년 차 · ${esc(RANKS[ctx.saved.rank].name)}</p>` : '';
  const corrupt = ctx.saveStatus === 'corrupt'
    ? '<div class="notice">저장 데이터를 불러올 수 없습니다. 새 게임을 시작해 주세요.</div>' : '';
  const html = `${corrupt}
  <section class="card hero">
    <h2>말단에서<br>보스까지</h2>
    <p class="muted">포켓몬을 모아 파티를 키우고, 매년 승진전에 도전하세요. 마지막 상대는 비주기입니다.</p>
    <div class="art">${trainerImg('player', 'height="112"')}${monImg(19, 'front', 'style="height:72px;width:72px"')}${monImg(109, 'front', 'style="height:72px;width:72px"')}${trainerImg('giovanni', 'height="112" style="opacity:.35"')}</div>
    ${journey(0)}
  </section>`;
  const dock = ctx.saveStatus === 'ok'
    ? `${cont}<div class="btn-row"><button class="btn primary" data-ui="continue">이어하기</button><button class="btn ghost" data-ui="newgame">새로 입단하기</button></div>`
    : `<button class="btn primary block" data-ui="newgame">로켓단에 입단하기</button>`;
  return { html, dock };
}

// ---------------- 입단(스타터) ----------------
export function renderStart(state, ui) {
  const sel = ui.starterSel;
  const sp = getSpecies(sel);
  const st = calcStats(sp.base, 8);
  const html = `<section class="card">
    <p class="eyebrow">입단 신청서</p><h2>함께할 포켓몬을 고르세요</h2>
    <p class="muted small">모두 Lv.8로 시작합니다.</p>
    <label class="small muted" for="pname">대원 이름</label>
    <input id="pname" class="text" maxlength="12" value="${esc(ui.nameInput)}" autocomplete="off">
    <div class="starters" style="margin-top:12px">${STARTER_IDS.map((id) => {
      const s = getSpecies(id);
      return `<button class="starter" data-ui="starter:${id}" aria-pressed="${id === sel}">${monImg(id)}<b>${esc(s.name)}</b><br>${typeBadge(s.gen2Types)}<div class="small muted">전투력 ${evaluatePokemon(id, 8).power}</div></button>`;
    }).join('')}</div>
  </section>
  <section class="card">
    <h3>${esc(sp.name)} ${typeBadge(sp.gen2Types)}</h3>
    <div class="stat-grid">
      <div class="stat"><small>HP</small><b>${st.maxHp}</b></div>
      <div class="stat"><small>공격</small><b>${st.atk}</b></div>
      <div class="stat"><small>방어</small><b>${st.def}</b></div>
      <div class="stat"><small>스피드</small><b>${st.spe}</b></div>
    </div>
  </section>`;
  return { html, dock: `<button class="btn primary block" data-act="chooseStarter" data-species="${sel}">${esc(sp.name)}(으)로 시작</button>` };
}

// ---------------- 본부 ----------------
export function renderBase(state) {
  const cap = capacityFor(state.rank);
  const rv = checkPromotion(state.rank, state.party);
  const pct = rv.required ? Math.min(100, Math.round((rv.power / rv.required) * 100)) : 100;
  const t = rv.trainerKey ? trainerSpec(rv.trainerKey) : null;
  const reserved = state.reservations.map((r) => {
    const remaining = r.availableAct - state.actNo;
    return `<li>${esc(EVENT_NAMES[r.eventId] ?? r.eventId)} <span class="muted small">· ${remaining <= 1 ? '다음 활동 뒤부터' : `${remaining}회 활동 뒤부터`}</span></li>`;
  }).join('');
  const trained = state.trainedYear === state.year;
  const allAtMax = state.party.every((m) => m.level >= MAX_LEVEL);
  const resumeTrail = canResumeLegendTrail(state);
  const showTrail = resumeTrail || canBuyLegendTip(state);
  const html = `
  ${state.notice ? `<div class="notice info">${esc(state.notice)}</div>` : ''}
  <section class="card">
    <p class="eyebrow">${state.year}년 차 · 올해 활동 ${state.yearActs}/${ACTS_PER_YEAR}</p>
    <h2>${esc(RANKS[state.rank].name)}</h2>
    ${journey(state.rank)}
  </section>
  <section class="card">
    <div style="display:flex;justify-content:space-between;align-items:baseline"><h3>파티 ${state.party.length}/${cap}</h3><span class="small muted">파티 전투력 <b style="color:var(--ink)">${rv.power}</b></span></div>
    <div class="mons">${state.party.map((m) => monRow(m)).join('')}</div>
  </section>
  ${state.ended ? `<section class="card"><h3>은빛산</h3>
    ${state.flags.red.status === 'done' ? '<p>레드 격파 훈장을 받았습니다.</p>' : `<button class="btn primary" data-act="challengeRed" ${state.flags.red.retryYear > state.year ? 'disabled' : ''}>${state.flags.red.retryYear > state.year ? '레드 재도전 · 다음 해' : '은빛산의 레드에게 도전'}</button>`}
    <button class="btn ghost" data-act="showEnding">보스 취임 기록</button></section>` : `<section class="card">
    <h3>다음 승진: ${esc(RANKS[state.rank + 1]?.name ?? '-')}</h3>
    <div class="bar ${rv.eligible ? 'ok' : ''}" role="progressbar" aria-valuenow="${rv.power}" aria-valuemax="${rv.required}"><i style="width:${pct}%"></i></div>
    <p class="small" style="margin:6px 0 0">현재 <b>${rv.power}</b> / 기준 ${rv.required}점 · ${rv.eligible ? '<b style="color:var(--green)">연말 승진전 도전 가능</b>' : `<b style="color:var(--red)">${rv.shortfall}점 부족</b>`}
    ${t ? ` · 상대 ${esc(t.name)} · 포켓몬 ${t.promotion.length}마리` : ''}</p>
  </section>`}
  <section class="card"><h3>보급 시설</h3><div class="btn-row">${healButton(state)}<button class="btn ghost" data-ui="market:open">암시장</button></div></section>
  ${showTrail ? `<section class="card"><h3>불탄탑의 전설</h3>
    <button class="btn ghost" data-act="legendTip" ${!resumeTrail && state.money < LEGEND_TIP_COST ? 'disabled' : ''}>${resumeTrail ? '다시 추적하기' : `목격 정보 얻기 · ${won(LEGEND_TIP_COST)}`}</button></section>` : ''}
  ${reserved ? `<section class="card"><h3>예약된 연락</h3><ul class="lines">${reserved}</ul></section>` : ''}`;
  const dock = `<div class="btn-row">
    <button class="btn primary col" data-act="field">${state.raidIntel ? '희귀 포켓몬 급습<span class="sub">승리 자금 두 배 · 활동 1회</span>' : '현장 작전<span class="sub">배틀 · 강탈 · 활동 1회</span>'}</button>
    <button class="btn col" data-ui="training:open" ${trained || allAtMax ? 'disabled' : ''}>집중 훈련<span class="sub">${trained ? '올해 훈련 완료' : allAtMax ? '파티 전원 최고 레벨' : `한 마리 Lv.+${trainingLevels(state)} · 연 1회`}</span></button></div>`;
  return { html, dock };
}

export function renderTraining(state) {
  const html = `<section class="card"><h2>집중 훈련</h2>
    <p class="small muted">활동 1회를 써서 포켓몬 한 마리를 훈련합니다.</p>
    <div class="choice-list">${state.party.map((mon, index) => {
      const sp = getSpecies(mon.speciesId);
      const next = Math.min(MAX_LEVEL, mon.level + trainingLevels(state));
      return `<button class="choice" data-act="train" data-index="${index}" ${mon.level >= MAX_LEVEL ? 'disabled' : ''}>
        <b>${esc(sp.name)} ${typeBadge(sp.gen2Types)}</b><span>${mon.level >= MAX_LEVEL ? '최고 레벨' : `Lv.${mon.level} → Lv.${next}`}</span></button>`;
    }).join('')}</div></section>`;
  return { html, dock: '<button class="btn ghost block" data-ui="training:close">취소</button>' };
}

function healButton(state) {
  const { price } = recoveryQuote(state.party);
  return `<button class="btn ghost" data-act="healParty" ${!price || state.money < price ? 'disabled' : ''}>포켓몬 센터 · ${price ? `HP 회복 ${won(price)}` : '전원 건강'}</button>`;
}

function renderMoveOffers(state, ui) {
  return state.party.map((mon, index) => {
    const moves = promotionMoveOptions(mon);
    if (!moves.length) return '';
    const affordable = moves.some((move) => move.price <= state.money);
    const sp = getSpecies(mon.speciesId);
    return `<details class="move-prep" ${ui.movePrep === index ? 'open' : ''}>
        <summary>${esc(sp.name)} · Lv.${mon.level}</summary>
        <label for="prepare-slot-${index}">바꿀 기술</label>
        <select id="prepare-slot-${index}" class="text" data-prepare-slot>
          ${moveSlotOptions(mon)}</select>
        <label for="prepare-move-${index}">배울 기술</label>
        <select id="prepare-move-${index}" class="text" data-prepare-move>${moves.map((move) =>
          `<option value="${move.id}" ${move.price > state.money ? 'disabled' : ''}>${esc(move.name)} · ${esc(typeName(move.type))} · 위력 ${move.power} · ${won(move.price)}</option>`).join('')}</select>
        <button class="btn ghost" data-act="preparePromotionMove" data-index="${index}" ${affordable ? '' : 'disabled'}>배우기</button>
      </details>`;
  }).join('');
}

export function renderMarket(state, ui) {
  const used = state.postgameLessons?.year === state.year ? state.postgameLessons.used : 0;
  const lessonsLeft = PROMOTION_LESSON_LIMIT - used;
  const html = `<section class="card"><h2>암시장</h2><p class="small muted">판매 포켓몬은 매년 및 승진 시 바뀝니다.</p>
    <div class="switch-list">${marketOffers(state).map((offer, index) => {
      const species = getSpecies(offer.speciesId);
      return `<button class="switch-item" data-act="buyPokemon" data-index="${index}" ${offer.sold || state.money < offer.price ? 'disabled' : ''}>
        ${monImg(species.id)}<span><b>${esc(species.name)}</b> Lv.${offer.level} ${typeBadge(species.gen2Types)}</span>
        <span>${offer.sold ? '판매 완료' : won(offer.price)}</span></button>`;
    }).join('')}</div></section>
    ${state.ended ? `<section class="card"><h3>기술 교습</h3>
      <p class="small muted">올해 교습 ${lessonsLeft}/${PROMOTION_LESSON_LIMIT}회 남음</p>
      ${state.notice ? `<p class="notice info">${esc(state.notice)}</p>` : ''}
      ${lessonsLeft > 0 ? renderMoveOffers(state, ui) : ''}</section>` : ''}`;
  return { html, dock: '<button class="btn ghost block" data-ui="market:close">본부로 돌아가기</button>' };
}

export function renderMoveLesson(state) {
  const { mon, move } = nextMoveLesson(state.party);
  const species = getSpecies(mon.speciesId);
  const slotButtons = mon.moves.map((id, slot) =>
    `<button class="choice" data-act="resolveLearn" data-action="equip" data-slot="${slot}">${esc(getMove(id).name)} 자리에 장착</button>`);
  if (mon.moves.length < MOVE_SLOTS) {
    slotButtons.unshift(`<button class="choice" data-act="resolveLearn" data-action="equip" data-slot="${mon.moves.length}">빈 칸에 장착</button>`);
  }
  const html = `<section class="card"><h2>${esc(species.name)}에게 ${esc(move.name)}을(를) 배울까요?</h2>
    ${monImg(species.id)}${typeBadge(move.type)} ${move.power ? `위력 ${move.power}` : ''}
    <div class="choice-list">${slotButtons.join('')}</div></section>`;
  const dock = '<div class="btn-row"><button class="btn ghost" data-act="resolveLearn" data-action="remember">배우고 보관</button><button class="btn ghost" data-act="resolveLearn" data-action="skip">넘기기</button></div>';
  return { html, dock };
}

// ---------------- 전리품 ----------------
export function renderLoot(state, ui) {
  const loot = state.loot;
  const sel = loot.pendingReplace?.index ?? Math.min(ui.lootSel ?? 0, loot.candidates.length - 1);
  const pv = lootPreview(state, sel);
  const cand = loot.candidates[sel];
  const sp = getSpecies(cand.speciesId);
  const legend = loot.mode === 'legend';
  const gift = loot.mode === 'gift';
  const market = loot.mode === 'market';
  const head = legend
    ? `<p class="eyebrow">전설의 포켓몬</p><h2>${esc(sp.name)}을(를) 영입할 수 있다!</h2>`
    : market ? `<h2>${esc(sp.name)} 구매 · ${won(cand.price)}</h2>`
      : gift ? `<h2>${esc(sp.name)}을(를) 영입할까요?</h2>`
        : `<p class="eyebrow">${state.lastActivity?.elite ? '엘리트 격파 보상' : '강탈 성공'}</p><h2>${loot.pendingReplace ? '포켓몬 교체' : '포켓몬 한 마리를 고르세요'}</h2>`;
  let body;
  if (loot.pendingReplace) {
    const old = state.party[loot.pendingReplace.selectedSlot];
    if (!old) return {
      html: `<section class="card"><h2>${esc(sp.name)} Lv.${cand.level} 영입</h2>
        <p class="small muted">파티에서 교체할 포켓몬을 고르세요.</p>
        <div class="switch-list">${state.party.map((mon, index) =>
          `<button class="switch-item" data-act="lootReplaceSlot" data-index="${index}">${monImg(mon.speciesId)}
          <span><b>${esc(getSpecies(mon.speciesId).name)}</b> Lv.${mon.level}</span>
          <span class="small">전투력 ${evaluatePokemon(mon.speciesId, mon.level).power}</span></button>`).join('')}</div></section>`,
      dock: '<button class="btn ghost block" data-act="lootReplace" data-approve="0">영입 취소</button>',
    };
    body = `<section class="card"><h3>파티가 가득 찼어요. 교체할까요?</h3>
      <div class="compare">
        <div class="side">${monImg(old.speciesId)}<div><b>${esc(getSpecies(old.speciesId).name)}</b> Lv.${old.level}</div><div class="small">전투력 ${pv.recruit.oldValue.power}</div><div class="small muted">방출 · 환급 +${won(pv.recruit.refund)}</div></div>
        <div class="arrow">→</div>
        <div class="side">${monImg(cand.speciesId)}<div><b>${esc(sp.name)}</b> Lv.${cand.level}</div><div class="small">전투력 ${pv.value.power}</div><div class="small muted">영입</div></div>
      </div>
      <p class="small">파티 전투력 ${pv.recruit.before} → <b>${pv.recruit.after}</b></p></section>`;
    return { html: `<section class="card">${head}</section>${body}`, dock: `<div class="btn-row three"><button class="btn primary" data-act="lootReplace" data-approve="1">교체 승인</button><button class="btn ghost" data-act="lootReplaceSlot">다시 선택</button><button class="btn ghost" data-act="lootReplace" data-approve="0">취소</button></div>` };
  }
  body = `<section class="card">
    <div class="loot-grid">${loot.candidates.map((c, i) => {
      const species = getSpecies(c.speciesId);
      return `<button class="loot-card" data-ui="loot:${i}" aria-pressed="${i === sel}">${monImg(c.speciesId)}<b>${esc(species.name)}</b><div class="small muted">Lv.${c.level} · 전투력 ${evaluatePokemon(c.speciesId, c.level).power}</div>${typeBadge(species.gen2Types)}</button>`;
    }).join('')}</div></section>`;
  const recruit = `<button class="btn primary col" data-act="lootDecide" data-index="${sel}" data-action="recruit">${market ? '구매' : '영입'}<span class="sub">${pv.recruit.full ? '정원 가득 · 교체 필요' : `전투력 +${pv.value.power}`}</span></button>`;
  const dock = legend || gift || market
    ? `<div class="btn-row">${recruit}<button class="btn ghost" data-act="${legend ? 'legendRelease' : 'giftRelease'}">${market ? '구매 취소' : '보내 주기'}</button></div>`
    : `<div class="btn-row three">
        <button class="btn col" data-act="lootDecide" data-index="${sel}" data-action="sell">판매<span class="sub">+${won(pv.sell.money)}</span></button>
        <button class="btn col" data-act="lootDecide" data-index="${sel}" data-action="donate">헌납<span class="sub">+${won(pv.donate.money)} · 공적 +${pv.donate.fame}</span></button>
        ${recruit}</div>`;
  return { html: `<section class="card">${head}</section>${body}`, dock };
}

// ---------------- 사건 ----------------
export function renderEvent(state) {
  const ev = state.event;
  const def = EVENTS[ev.id];
  const act = state.lastActivity;
  const actCard = act && ev.source !== 'postgame' && ev.stage === 'choice' && !ev.result
    ? `<section class="card"><p class="eyebrow">활동 ${state.yearActs}/${ACTS_PER_YEAR} 결과</p><h3>${esc(act.title)}</h3>${lines(act.lines)}</section>` : '';
  const art = def.sprite ? trainerImg(def.sprite, 'height="88"') : def.pokemonId ? monImg(def.pokemonId) : '';
  const sprite = art ? `<div style="float:right">${art}</div>` : '';
  let body;
  let dock;
  if (ev.result) {
    body = lines(ev.result.lines);
    dock = `<button class="btn primary block" data-act="eventContinue">${!state.ended && state.yearActs >= ACTS_PER_YEAR ? '연말 승진 심사로' : '본부로 돌아가기'}</button>`;
  } else {
    const choices = def.choices(state, ev);
    body = `${ev.notice ? `<div class="notice info">${esc(ev.notice.join(' '))}</div>` : ''}<div class="choice-list">${choices.map((c) => {
      const lack = c.cost && state.money < c.cost ? c.cost - state.money : 0;
      return `<button class="choice" data-act="eventChoice" data-choice="${esc(c.id)}" ${lack ? 'disabled' : ''}><b>${esc(c.label)}</b><span>${esc(c.note ?? '')}${lack ? ` · <span class="lack">${won(lack)} 부족</span>` : ''}</span></button>`;
    }).join('')}</div>`;
    dock = '';
  }
  const html = `${actCard}<section class="card">${sprite}
    <p class="eyebrow">${esc(def.place)}</p><h2>${esc(def.title)}</h2>
    <p>${esc(def.text(state, ev))}</p>${body}<div style="clear:both"></div></section>
    ${!ev.result && ev.stage === 'choice' && def.afterBattle ? `<section class="card">${healButton(state)}</section>` : ''}`;
  return { html, dock };
}

// ---------------- 연말 심사 ----------------
export function renderReview(state, ui = {}) {
  const rv = state.review;
  const t = rv.trainerKey ? trainerSpec(rv.trainerKey) : null;
  const opponents = t ? buildPromotionTeam(t, state.party) : [];
  const tried = state.promotionTriedYear === state.year;
  const canFight = rv.eligible && !tried;
  const lessonsLeft = PROMOTION_LESSON_LIMIT - (rv.lessonsUsed ?? 0);
  const pct = rv.required ? Math.min(100, Math.round((rv.power / rv.required) * 100)) : 100;
  const html = `<section class="card">
    <p class="eyebrow">${state.year}년 차 연말</p><h2>승진 심사</h2>
    <p class="muted small">${esc(RANKS[state.rank].name)} → ${esc(RANKS[state.rank + 1].name)}</p>
    <table class="tbl"><thead><tr><th>파티원</th><th class="num">Lv</th><th class="num">전투력</th></tr></thead><tbody>
      ${rv.contributions.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${c.level}</td><td class="num">${c.power}</td></tr>`).join('')}
      <tr><th>합계</th><td></td><th class="num">${rv.power}</th></tr></tbody></table>
    <div class="bar ${rv.eligible ? 'ok' : ''}" style="margin-top:10px"><i style="width:${pct}%"></i></div>
    <p>${rv.eligible ? `<b style="color:var(--green)">기준 ${rv.required}점 충족!</b> 승진전에서 이기면 승진합니다.` : `승진 기준 ${rv.required}점까지 <b style="color:var(--red)">${rv.shortfall}점 부족</b>`}</p>
  </section>
  <section class="card">${healButton(state)}</section>
  ${t ? `<section class="card"><div style="float:right">${trainerImg(t.sprite, 'height="96"')}</div><p class="eyebrow">승진전 상대</p><h3>${esc(t.name)} · ${opponents.length}마리</h3>
    <p class="small muted">파티 최고 레벨에 맞춰 조정된 편성입니다.</p>
    <div class="mons" style="clear:none">${opponents.map((mon) => monRow(mon)).join('')}</div></section>` : ''}
  ${canFight ? `<section class="card">
    <label for="promotion-lead">승진전 선봉</label>
    <select id="promotion-lead" class="text">${state.party.map((mon, index) => {
      const sp = getSpecies(mon.speciesId);
      return `<option value="${index}" ${ui.promotionLead === index ? 'selected' : ''}>${esc(sp.name)} · Lv.${mon.level} · ${esc(sp.gen2Types.map(typeName).join(' / '))}</option>`;
    }).join('')}</select></section>` : ''}
  ${canFight && state.rank >= 1 ? `<section class="card"><h3>기술 교습</h3>
    <p class="small muted">이번 승진전 교습 ${lessonsLeft}/${PROMOTION_LESSON_LIMIT}회 남음</p>
    ${rv.notice ? `<p class="notice info">${esc(rv.notice)}</p>` : ''}
    ${lessonsLeft > 0 ? renderMoveOffers(state, ui) : ''}</section>` : ''}`;
  const dock = canFight
    ? `<div class="btn-row"><button class="btn primary" data-act="promotionBattle">승진전 시작</button><button class="btn ghost" data-act="nextYear">도전하지 않고 다음 해</button></div>`
    : `<button class="btn primary block" data-act="nextYear">다음 해로</button>`;
  return { html, dock };
}

// ---------------- 엔딩 ----------------
export function renderEnding(state, ranking) {
  const rec = state.endingRecord;
  const sorted = sortRecords(ranking.records);
  const place = sorted.findIndex((r) => r.runId === rec.runId) + 1;
  const html = `<section class="card hero">
    <p class="eyebrow">${rec.clearYear}년 차 · ${rec.clearYear + 9}세</p>
    <h2>로켓단 보스 취임!</h2>
    <p>${esc(rec.playerName)}은(는) 비주기를 쓰러뜨리고 로켓단의 새 보스가 되었다.</p>
    <div class="art">${trainerImg('player', 'height="112"')}${trainerImg('giovanni', 'height="96" style="opacity:.5;filter:grayscale(1)"')}</div>
    ${journey(5)}
  </section>
  <section class="card"><h3>최종 기록</h3><table class="tbl"><tbody>
    <tr><th>클리어 연차</th><td>${rec.clearYear}년 차</td></tr>
    <tr><th>최종 계급</th><td>${esc(RANKS[state.rank].name)}</td></tr>
    <tr><th>최종 자금</th><td>${won(rec.money)}</td></tr>
    <tr><th>전설 포켓몬</th><td>${rec.legendCount}마리</td></tr>
    <tr><th>훈장</th><td>${[rec.ashMedal && '🏅 지우 격파', rec.redMedal && '🏅 레드 격파'].filter(Boolean).join(' · ') || '없음'}</td></tr>
    <tr><th>명예의 전당</th><td>${place ? `${place}위 / ${sorted.length}건` : '-'}</td></tr>
  </tbody></table>
  <div class="mons" style="margin-top:10px">${rec.party.map((m) => monRow(m)).join('')}</div></section>`;
  const dock = `<div class="btn-row"><button class="btn primary" data-act="postgame">보스 이후 계속하기</button><button class="btn ghost" data-ui="newgame">새로 입단하기</button></div>`;
  return { html, dock };
}

// ---------------- 파티 보기 ----------------
export function renderParty(state, ui = {}) {
  const canEquip = state.screen === 'base' || state.screen === 'review';
  const html = `<section class="card"><p class="eyebrow">${state.party.length}/${capacityFor(state.rank)}마리 · 전투력 ${calculatePartyPower(state.party)}</p><h2>파티</h2></section>
    ${state.party.map((m, i) => {
      const sp = getSpecies(m.speciesId);
      const st = calcStats(sp.base, m.level);
      const hp = pokemonHp(m);
      const v = evaluatePokemon(m.speciesId, m.level);
      const known = knownMoveIds(m);
      const available = known.filter((id) => !m.moves.includes(id)).map(getMove);
      const nextSkill = sp.levelUpMoves.find(([id, level]) => level > m.level && isBattleMove(id) && !known.includes(id));
      return `<section class="card">
        <div class="mon" style="background:none;padding:0">${monImg(m.speciesId)}
          <div><div class="nm">${i === 0 ? '<span class="chip warn" style="padding:0 8px">선두</span> ' : ''}${esc(sp.name)} <span class="muted small">Lv.${m.level}</span></div>
          <div class="meta">${typeBadge(sp.gen2Types)}</div></div>
          <div class="pw">${v.power}<small>전투력</small></div></div>
        <div class="stat-grid"><div class="stat"><small>HP</small><b>${hp.current}/${hp.max}</b></div><div class="stat"><small>공격</small><b>${st.atk}</b></div><div class="stat"><small>방어</small><b>${st.def}</b></div><div class="stat"><small>스피드</small><b>${st.spe}</b></div></div>
        ${canEquip && state.party.length > 1 ? `<div class="btn-row" aria-label="파티 순서">
          ${i > 0 ? `<button class="btn ghost" data-act="reorderParty" data-index="${i}" data-to="${i - 1}">앞으로</button>` : ''}
          ${i < state.party.length - 1 ? `<button class="btn ghost" data-act="reorderParty" data-index="${i}" data-to="${i + 1}">뒤로</button>` : ''}
          ${i > 1 ? `<button class="btn ghost" data-act="reorderParty" data-index="${i}" data-to="0">선두로</button>` : ''}
        </div>` : ''}
        <p class="small muted">장착 ${m.moves.length}/${MOVE_SLOTS} · 배운 기술 ${known.length}개</p>
        <ul class="lines small">${m.moves.map(moveLine).join('')}</ul>
        ${nextSkill ? `<p class="small muted">다음 기술 · Lv.${nextSkill[1]} ${esc(getMove(nextSkill[0]).name)}</p>` : ''}
        ${canEquip && available.length ? `<details class="move-prep" ${ui.partyMovePrep === i ? 'open' : ''}>
          <summary>배운 기술 장착</summary>
          <label for="known-slot-${i}">장착할 자리</label>
          <select id="known-slot-${i}" class="text" data-prepare-slot>${moveSlotOptions(m)}</select>
          <label for="known-move-${i}">기술</label>
          <select id="known-move-${i}" class="text" data-prepare-move>${available.map((move) =>
            `<option value="${move.id}">${esc(move.name)} · ${esc(typeName(move.type))}${move.power != null ? ` · 위력 ${move.power}` : ''}</option>`).join('')}</select>
          <button class="btn ghost" data-act="equipMove" data-index="${i}">장착</button>
        </details>` : ''}</section>`;
    }).join('')}`;
  return { html, dock: '' };
}

// ---------------- 명예의 전당 ----------------
export function renderRanking(ranking, state) {
  const sorted = sortRecords(ranking.records);
  const html = `<section class="card"><h2>명예의 전당</h2>
    ${sorted.length === 0 ? '<p class="muted">아직 비주기를 쓰러뜨린 기록이 없어요.</p>' : `<table class="tbl"><thead><tr><th>#</th><th>이름</th><th class="num">연차</th><th class="num">전설</th><th class="num">자금</th><th>파티</th></tr></thead><tbody>
    ${sorted.map((r, i) => `<tr ${state?.runId === r.runId ? 'style="background:var(--red-soft)"' : ''}><td>${i + 1}</td><td>${esc(r.playerName)}${r.redMedal ? ' 🏅' : ''}<div class="small muted">${esc(r.clearedAt ?? '')}</div></td><td class="num">${r.clearYear}</td><td class="num">${r.legendCount}</td><td class="num">${won(r.money)}</td><td class="small">${r.party.map((p) => `${esc(p.name)} ${p.level}`).join(', ')}</td></tr>`).join('')}
    </tbody></table>`}</section>`;
  return { html, dock: '' };
}
