// 화면 그리기 (상태 → HTML). 계산은 하지 않고 game/ 모듈의 결과만 보여준다.
import { STARTER_IDS, getSpecies, typeName } from '../game/data.js';
import { calcStats } from '../game/battle.js';
import { evaluatePokemon, calculatePartyPower, RANKS, checkPromotion } from '../../js/rules.js';
import { capacityFor, findLowestScoreIndex } from '../game/disposal.js';
import { EVENTS } from '../../js/events.js';
import { lootPreview, ACTS_PER_YEAR } from '../game/state.js';
import { trainerSpec } from '../game/encounter.js';
import { sortRecords } from '../game/ranking.js';
import { esc, won, typeBadge, monImg, trainerImg, journey, monRow, moveLine, lines } from './components.js';

const EVENT_NAMES = Object.fromEntries(Object.entries(EVENTS).map(([k, v]) => [k, v.title]));

// ---------------- 공통 상단 ----------------
export function chrome(state, saveStatus) {
  const inRun = state && state.screen !== 'start';
  const sub = inRun ? `${esc(state.playerName)} · ${state.age}세 · ${state.year}년 차` : '10세에 입단해 로켓단 총수까지';
  const badge = saveStatus === 'fail' ? '<span class="savebadge bad" title="이 창을 닫으면 진행이 사라집니다">저장되지 않음</span>'
    : saveStatus === 'ok' ? '<span class="savebadge">자동 저장됨</span>' : '';
  let status = '';
  if (inRun) {
    status = `<div class="status" aria-label="현재 상태">
      <span class="chip rank">${esc(RANKS[state.rank].name)}</span>
      <span class="chip"><small>활동</small>${state.yearActs}/${ACTS_PER_YEAR}</span>
      <span class="chip"><small>자금</small>${won(state.money)}</span>
      <span class="chip"><small>공적</small>${state.fame}</span>
      <span class="chip ${state.wanted >= 60 ? 'warn' : ''}"><small>수배도</small>${state.wanted}</span>
      ${state.items.potion ? `<span class="chip"><small>회복약</small>${state.items.potion}</span>` : ''}
    </div>`;
  }
  return `<header class="topbar"><div class="brand"><h1><span class="r">로켓단</span>: 말단에서 보스까지</h1><p>${sub}</p></div>${badge}</header>${status}`;
}

export function nav(view, state, locked) {
  const items = [['game', '본부'], ['party', '파티'], ['ranking', '명예의 전당'], ['dev', '알고리즘']];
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
    ? `<div class="notice">저장 데이터가 손상되어 불러올 수 없습니다. (${esc(ctx.problems.slice(0, 2).join(', '))}) 새 게임을 시작해 주세요.</div>` : '';
  const html = `${corrupt}
  <section class="card hero">
    <p class="eyebrow">10세, 로켓단 D급 조무래기로 시작해요</p>
    <h2>말단에서<br>보스까지</h2>
    <p class="muted">현장 작전으로 포켓몬을 강탈하고, 팔고, 헌납하고, 키워서<br>매년 연말 승진 심사에 도전하세요. 마지막 상대는 비주기입니다.</p>
    <div class="art">${trainerImg('player', 'height="112"')}${monImg(19, 'front', 'style="height:72px;width:72px"')}${monImg(109, 'front', 'style="height:72px;width:72px"')}${trainerImg('giovanni', 'height="112" style="opacity:.35"')}</div>
    ${journey(0)}
  </section>
  <section class="card"><h3>이번 미니판에서 할 수 있는 것</h3>
    <ul class="lines small">
      <li>1·2세대 포켓몬 251종 · 실제 기술 데이터 · 원작풍 턴제 배틀</li>
      <li>연 4회 활동 → 랜덤 사건 → 연말 승진전 (D급 → C → B → A → S → 총수)</li>
      <li>실프주식회사 작전, 지우, 전설의 세 마리, 은빛산의 레드</li>
    </ul></section>`;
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
  const v = evaluatePokemon(sel, 8);
  const html = `<section class="card">
    <p class="eyebrow">입단 신청서</p><h2>함께할 포켓몬을 고르세요</h2>
    <p class="muted small">모두 Lv.8로 시작합니다. 이름은 기록에 남아요.</p>
    <label class="small muted" for="pname">대원 이름</label>
    <input id="pname" class="text" maxlength="12" value="${esc(ui.nameInput)}" autocomplete="off">
    <div class="starters" style="margin-top:12px">${STARTER_IDS.map((id) => {
      const s = getSpecies(id);
      return `<button class="starter" data-ui="starter:${id}" aria-pressed="${id === sel}">${monImg(id)}<b>${esc(s.name)}</b><br>${typeBadge(s.gameType)}<div class="small muted">전투력 ${evaluatePokemon(id, 8).power}</div></button>`;
    }).join('')}</div>
  </section>
  <section class="card">
    <h3>${esc(sp.name)} <span class="muted small">#${String(sp.id).padStart(3, '0')} · ${esc(sp.nameEn)}</span></h3>
    <div>${sp.gen2Types.map(typeBadge).join(' ')} <span class="small muted">게임 계산용 주 타입: ${esc(typeName(sp.gameType))}</span></div>
    <div class="stat-grid">
      <div class="stat"><small>HP</small><b>${st.maxHp}</b><small>종족 ${sp.base.hp}</small></div>
      <div class="stat"><small>공격</small><b>${st.atk}</b><small>종족 ${sp.base.atk}</small></div>
      <div class="stat"><small>방어</small><b>${st.def}</b><small>종족 ${sp.base.def}</small></div>
      <div class="stat"><small>스피드</small><b>${st.spe}</b><small>종족 ${sp.base.spe}</small></div>
    </div>
    <p class="small">기본 점수 ${v.base} → Lv.8 전투력 <b>${v.power}</b></p>
  </section>`;
  return { html, dock: `<button class="btn primary block" data-act="chooseStarter" data-species="${sel}">${esc(sp.name)}(으)로 시작</button>` };
}

// ---------------- 본부 ----------------
function nextHint(state) {
  const cap = capacityFor(state.rank);
  const rv = checkPromotion(state.rank, state.party);
  if (state.rank >= 5) return '';
  if (state.party.length < cap) return `파티에 빈자리가 ${cap - state.party.length}개 있어요. 현장 작전에서 이기고 강탈하면 새 포켓몬을 얻을 수 있어요.`;
  if (!rv.eligible) return `승진 기준까지 ${rv.shortfall}점 남았어요. 합동 훈련은 파티 전원의 레벨을 +2 올려요.`;
  return '승진 기준을 넘었어요! 남은 활동으로 자금과 공적을 모으거나 더 강해져 보세요.';
}

export function renderBase(state) {
  const cap = capacityFor(state.rank);
  const rv = checkPromotion(state.rank, state.party);
  const pct = rv.required ? Math.min(100, Math.round((rv.power / rv.required) * 100)) : 100;
  const t = rv.trainerKey ? trainerSpec(rv.trainerKey) : null;
  const reserved = state.reservations.map((r) => `<li>${esc(EVENT_NAMES[r.eventId] ?? r.eventId)} <span class="muted small">· ${r.availableAct <= state.actNo + 1 ? '다음 활동 뒤' : `활동 ${r.availableAct} 이후`} 연락 예정</span></li>`).join('');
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
  <section class="card">
    <h3>다음 승진: ${esc(RANKS[state.rank + 1]?.name ?? '-')}</h3>
    <div class="bar ${rv.eligible ? 'ok' : ''}" role="progressbar" aria-valuenow="${rv.power}" aria-valuemax="${rv.required}"><i style="width:${pct}%"></i></div>
    <p class="small" style="margin:6px 0 0">현재 <b>${rv.power}</b> / 기준 ${rv.required}점 · ${rv.eligible ? '<b style="color:var(--green)">연말 승진전 도전 가능</b>' : `<b style="color:var(--red)">${rv.shortfall}점 부족</b>`}
    ${t ? ` · 상대 ${esc(t.name)} (${t.team.map(([s, l]) => `${esc(getSpecies(s).name)} Lv.${l}`).join(', ')})` : ''}</p>
  </section>
  ${reserved ? `<section class="card"><h3>예약된 연락</h3><ul class="lines">${reserved}</ul></section>` : ''}
  <section class="card"><p class="eyebrow">다음 행동 안내</p><p style="margin:0">${esc(nextHint(state))}</p></section>`;
  const dock = `<div class="btn-row">
    <button class="btn primary col" data-act="field">현장 작전<span class="sub">배틀 · 강탈 · 활동 1회</span></button>
    <button class="btn col" data-act="train">합동 훈련<span class="sub">전원 Lv +2 · 활동 1회</span></button></div>`;
  return { html, dock };
}

// ---------------- 전리품 ----------------
export function renderLoot(state, ui) {
  const loot = state.loot;
  const sel = Math.min(ui.lootSel ?? 0, loot.candidates.length - 1);
  const pv = lootPreview(state, sel);
  const cand = loot.candidates[sel];
  const sp = getSpecies(cand.speciesId);
  const legend = loot.mode === 'legend';
  const s = loot.steal;
  const head = legend
    ? `<p class="eyebrow">전설의 포켓몬</p><h2>${esc(sp.name)}을(를) 영입할 수 있다!</h2><p class="small muted">전설 영입은 강탈 판정(C) 없이 사건 보상으로 열립니다. 파티 정원 규칙(E)은 똑같이 적용돼요.</p>`
    : `<p class="eyebrow">강탈 성공</p><h2>상대 포켓몬 한 마리를 가져가자</h2>
       <p class="small">아군 잔여 HP ${(s.x * 100).toFixed(1)}% · 강탈 확률 ${(s.p * 100).toFixed(2)}% · 난수 ${s.r.toFixed(3)} &lt; ${s.p.toFixed(3)}</p>`;
  let body;
  if (loot.pendingReplace) {
    const old = state.party[loot.pendingReplace.replaceIndex];
    body = `<section class="card"><h3>파티가 가득 찼어요 (${state.party.length}/${capacityFor(state.rank)})</h3>
      <p class="small muted">최솟값 탐색으로 찾은 파티 최저 점수 포켓몬과 바꿀까요?</p>
      <div class="compare">
        <div class="side">${monImg(old.speciesId)}<div><b>${esc(getSpecies(old.speciesId).name)}</b> Lv.${old.level}</div><div class="small">score ${pv.recruit.oldValue.score}</div><div class="small muted">방출 · 환급 +${won(pv.recruit.refund)}</div></div>
        <div class="arrow">→</div>
        <div class="side">${monImg(cand.speciesId)}<div><b>${esc(sp.name)}</b> Lv.${cand.level}</div><div class="small">score ${pv.value.score}</div><div class="small muted">영입</div></div>
      </div>
      <p class="small">파티 전투력 ${pv.recruit.before} → <b>${pv.recruit.after}</b></p></section>`;
    return { html: `<section class="card">${head}</section>${body}`, dock: `<div class="btn-row"><button class="btn primary" data-act="lootReplace" data-approve="1">교체 승인</button><button class="btn ghost" data-act="lootReplace" data-approve="0">취소</button></div>` };
  }
  body = `<section class="card">
    <div class="loot-grid">${loot.candidates.map((c, i) => `<button class="loot-card" data-ui="loot:${i}" aria-pressed="${i === sel}">${monImg(c.speciesId)}<b>${esc(getSpecies(c.speciesId).name)}</b><div class="small muted">Lv.${c.level} · score ${evaluatePokemon(c.speciesId, c.level).score}</div></button>`).join('')}</div>
    <h3>${esc(sp.name)} Lv.${cand.level} ${typeBadge(sp.gameType)}</h3>
    <table class="tbl"><tbody>
      <tr><th>D 가치 평가</th><td>기본 점수 ${pv.value.base} · power ${pv.value.power} · price ${won(pv.value.price)} · fame ${pv.value.fame}</td></tr>
      ${legend ? '' : `<tr><th>판매</th><td>+${won(pv.sell.money)} <span class="muted small">(price × 1.5)</span></td></tr>
      <tr><th>헌납</th><td>+${won(pv.donate.money)} · 공적 +${pv.donate.fame} · 헌납 ${state.donations} → ${state.donations + 1}회</td></tr>`}
      <tr><th>영입</th><td>${pv.recruit.full ? `정원 ${pv.recruit.capacity}마리 가득 · 교체 비교로 이동` : `파티 전투력 ${pv.recruit.before} → ${pv.recruit.after}`}</td></tr>
    </tbody></table></section>`;
  const dock = legend
    ? `<div class="btn-row"><button class="btn primary" data-act="lootDecide" data-index="${sel}" data-action="recruit">영입</button><button class="btn ghost" data-act="legendRelease">보내 주기</button></div>`
    : `<div class="btn-row three">
        <button class="btn col" data-act="lootDecide" data-index="${sel}" data-action="sell">판매<span class="sub">+${won(pv.sell.money)}</span></button>
        <button class="btn col" data-act="lootDecide" data-index="${sel}" data-action="donate">헌납<span class="sub">+${won(pv.donate.money)} · 공적 +${pv.donate.fame}</span></button>
        <button class="btn primary col" data-act="lootDecide" data-index="${sel}" data-action="recruit">영입<span class="sub">${pv.recruit.full ? '정원 가득 · 교체 비교' : `전투력 +${pv.value.power}`}</span></button></div>`;
  return { html: `<section class="card">${head}</section>${body}`, dock };
}

// ---------------- 사건 ----------------
export function renderEvent(state) {
  const ev = state.event;
  const def = EVENTS[ev.id];
  const act = state.lastActivity;
  const actCard = act && ev.stage === 'choice' && !ev.result
    ? `<section class="card"><p class="eyebrow">활동 ${state.yearActs}/${ACTS_PER_YEAR} 결과</p><h3>${esc(act.title)}</h3>${lines(act.lines)}</section>` : '';
  let drawInfo = '';
  if (ev.source === 'reserved') drawInfo = '<span class="chip warn">예약된 사건</span>';
  else if (ev.draw?.candidates?.length) {
    const me = ev.draw.candidates.find((c) => c.id === ev.id);
    drawInfo = `<span class="chip" title="${esc(ev.draw.candidates.map((c) => `${c.title} ${c.weight}`).join(' · '))}">랜덤 사건 · 확률 ${((me.weight / ev.draw.total) * 100).toFixed(1)}% (가중치 ${me.weight}/${ev.draw.total})</span>`;
  }
  const sprite = def.sprite ? `<div style="float:right">${trainerImg(def.sprite, 'height="88"')}</div>` : '';
  let body;
  let dock;
  if (ev.result) {
    body = lines(ev.result.lines);
    dock = `<button class="btn primary block" data-act="eventContinue">${state.yearActs >= ACTS_PER_YEAR ? '연말 승진 심사로' : '본부로 돌아가기'}</button>`;
  } else {
    const choices = def.choices(state, ev);
    body = `${ev.notice ? `<div class="notice info">${esc(ev.notice.join(' '))}</div>` : ''}<div class="choice-list">${choices.map((c) => {
      const lack = c.cost && state.money < c.cost ? c.cost - state.money : 0;
      return `<button class="choice" data-act="eventChoice" data-choice="${esc(c.id)}" ${lack ? 'disabled' : ''}><b>${esc(c.label)}</b><span>${esc(c.note ?? '')}${lack ? ` · <span class="lack">${won(lack)} 부족</span>` : ''}</span></button>`;
    }).join('')}</div>`;
    dock = '';
  }
  const html = `${actCard}<section class="card">${sprite}<div style="margin-bottom:6px">${drawInfo}</div>
    <p class="eyebrow">${esc(def.place)}</p><h2>${esc(def.title)}</h2>
    <p>${esc(def.text(state, ev))}</p>${body}<div style="clear:both"></div></section>`;
  return { html, dock };
}

// ---------------- 연말 심사 ----------------
export function renderReview(state) {
  const rv = state.review;
  const t = rv.trainerKey ? trainerSpec(rv.trainerKey) : null;
  const tried = state.promotionTriedYear === state.year;
  const pct = rv.required ? Math.min(100, Math.round((rv.power / rv.required) * 100)) : 100;
  const html = `<section class="card">
    <p class="eyebrow">${state.year}년 차 연말 · 알고리즘 G</p><h2>승진 심사</h2>
    <p class="muted small">${esc(RANKS[state.rank].name)} → ${esc(RANKS[state.rank + 1].name)} · 공적도와 자금은 심사에 들어가지 않아요.</p>
    <table class="tbl"><thead><tr><th>파티원</th><th class="num">Lv</th><th class="num">전투력</th></tr></thead><tbody>
      ${rv.contributions.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${c.level}</td><td class="num">${c.power}</td></tr>`).join('')}
      <tr><th>합계</th><td></td><th class="num">${rv.power}</th></tr></tbody></table>
    <div class="bar ${rv.eligible ? 'ok' : ''}" style="margin-top:10px"><i style="width:${pct}%"></i></div>
    <p>${rv.eligible ? `<b style="color:var(--green)">기준 ${rv.required}점 충족!</b> 승진전에서 이기면 승진합니다.` : `현재 ${rv.power} / 기준 ${rv.required} · <b style="color:var(--red)">${rv.shortfall}점 부족</b>. ${t ? esc(t.name) + '에게 도전하려면 ' + rv.shortfall + '점이 더 필요해.' : ''}`}</p>
  </section>
  ${t ? `<section class="card"><div style="float:right">${trainerImg(t.sprite, 'height="96"')}</div><p class="eyebrow">승진전 상대${t.ai === 'boss' ? ' · 보스형 AI' : ''}</p><h3>${esc(t.name)}</h3>
    <div class="mons" style="clear:none">${t.team.map(([s, l]) => monRow({ speciesId: s, level: l })).join('')}</div></section>` : ''}`;
  const canFight = rv.eligible && !tried;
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
    <p class="eyebrow">ENDING · ${rec.clearYear}년 차, ${state.age}세</p>
    <h2>로켓단 총수 취임!</h2>
    <p>${esc(rec.playerName)}은(는) 비주기를 쓰러뜨리고 로켓단의 새 총수가 되었다.</p>
    <div class="art">${trainerImg('player', 'height="112"')}${trainerImg('giovanni', 'height="96" style="opacity:.5;filter:grayscale(1)"')}</div>
    ${journey(5)}
  </section>
  <section class="card"><h3>최종 기록</h3><table class="tbl"><tbody>
    <tr><th>클리어 연차</th><td>${rec.clearYear}년 차</td></tr>
    <tr><th>최종 계급</th><td>${esc(rec.rankName)}</td></tr>
    <tr><th>최종 자금</th><td>${won(rec.money)}</td></tr>
    <tr><th>전설 포켓몬</th><td>${rec.legendCount}마리</td></tr>
    <tr><th>훈장</th><td>${rec.redMedal ? '🏅 레드 격파' : '없음'}</td></tr>
    <tr><th>명예의 전당</th><td>${place ? `${place}위 / ${sorted.length}건` : '-'}</td></tr>
  </tbody></table>
  <div class="mons" style="margin-top:10px">${state.party.map((m) => monRow(m)).join('')}</div></section>`;
  const dock = `<div class="btn-row"><button class="btn ghost" data-ui="view:ranking">명예의 전당</button><button class="btn primary" data-ui="newgame">새로 입단하기</button></div>`;
  return { html, dock };
}

// ---------------- 파티 보기 ----------------
export function renderParty(state) {
  const lowIdx = findLowestScoreIndex(state.party);
  const html = `<section class="card"><p class="eyebrow">파티 ${state.party.length}/${capacityFor(state.rank)} · 전투력 ${calculatePartyPower(state.party)}</p><h2>파티</h2>
    <p class="small muted">주황 테두리: 최솟값 탐색(E)이 고른 교체 추천 대상. 전투에서는 첫 번째 타입만 계산에 씁니다.</p></section>
    ${state.party.map((m, i) => {
      const sp = getSpecies(m.speciesId);
      const st = calcStats(sp.base, m.level);
      const v = evaluatePokemon(m.speciesId, m.level);
      return `<section class="card">
        <div class="mon ${i === lowIdx && state.party.length > 1 ? 'low' : ''}" style="background:none;padding:0">${monImg(m.speciesId)}
          <div><div class="nm">${i === 0 ? '<span class="chip warn" style="padding:0 8px">선두</span> ' : ''}${esc(sp.name)} <span class="muted small">Lv.${m.level} · #${String(sp.id).padStart(3, '0')}</span></div>
          <div class="meta">${sp.gen2Types.map(typeBadge).join(' ')} <span class="small">주 타입 ${esc(typeName(sp.gameType))}${sp.apiTypes.join() !== sp.gen2Types.join() ? ` · 현재 API 타입 ${esc(sp.apiTypes.map(typeName).join('/'))}` : ''}</span></div></div>
          <div class="pw">${v.power}<small>score · ${won(v.price)}</small></div></div>
        <div class="stat-grid"><div class="stat"><small>HP</small><b>${st.maxHp}</b></div><div class="stat"><small>공격</small><b>${st.atk}</b></div><div class="stat"><small>방어</small><b>${st.def}</b></div><div class="stat"><small>스피드</small><b>${st.spe}</b></div></div>
        <ul class="lines small">${m.moves.map(moveLine).join('')}</ul></section>`;
    }).join('')}`;
  return { html, dock: '' };
}

// ---------------- 명예의 전당 ----------------
export function renderRanking(ranking, state) {
  const sorted = sortRecords(ranking.records);
  const html = `<section class="card"><p class="eyebrow">알고리즘 H · 클리어 연차↑ → 전설 수↓ → 자금↓ → 완료 순서↑</p><h2>명예의 전당</h2>
    ${sorted.length === 0 ? '<p class="muted">아직 비주기를 쓰러뜨린 기록이 없어요.</p>' : `<table class="tbl"><thead><tr><th>#</th><th>이름</th><th class="num">연차</th><th class="num">전설</th><th class="num">자금</th><th>파티</th></tr></thead><tbody>
    ${sorted.map((r, i) => `<tr ${state?.runId === r.runId ? 'style="background:var(--red-soft)"' : ''}><td>${i + 1}</td><td>${esc(r.playerName)}${r.redMedal ? ' 🏅' : ''}<div class="small muted">${esc(r.clearedAt ?? '')}</div></td><td class="num">${r.clearYear}</td><td class="num">${r.legendCount}</td><td class="num">${won(r.money)}</td><td class="small">${r.party.map((p) => `${esc(p.name)} ${p.level}`).join(', ')}</td></tr>`).join('')}
    </tbody></table>`}</section>`;
  return { html, dock: '' };
}
