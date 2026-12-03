// 앱 시작 · 입력 처리 · 저장 · 화면 갱신
// 모든 게임 상태 변경은 dispatch() (알고리즘 I) 한 곳을 통한다.
// 순서: 입력 검증 → 결과 계산 → 상태 변경 (dispatch) → 저장 (saveGame) → 화면 갱신 (render)
import { createNewGame, dispatch } from './state.js';
import { autoPlayerAction } from './battle.js';
import { randomSeed } from './rng.js';
import { addRecord } from './ranking.js';
import { saveGame, loadGame, clearGame, loadRanking, saveRanking } from './storage.js';
import { chrome, nav, renderTitle, renderStart, renderBase, renderTraining, renderMarket, renderMoveLesson, renderLoot, renderEvent, renderReview, renderEnding, renderParty, renderRanking } from './ui/screens.js';
import { renderBattle, animateEvents, displayOf } from './ui/battleView.js';
import { toast } from './ui/components.js';

const root = document.getElementById('app');
const dockEl = document.getElementById('dock');

let state = null; // 현재 판 (없으면 타이틀)
let ranking = loadRanking();
let saveStatus = null; // 'ok' | 'fail'
let busy = false;
let retreatQueued = false;
let autoTimer;
const ui = {
  view: 'title', starterSel: 19, nameInput: '로켓단원', lootSel: 0,
  trainingOpen: false, marketOpen: false, switchOpen: false, auto: false, fast: false, promotionLead: 0, movePrep: null, partyMovePrep: null,
};

const titleCtx = () => {
  const l = loadGame();
  return { saveStatus: l.status, saved: l.state };
};

function persist() {
  const r = saveGame(state);
  saveStatus = r.ok ? 'ok' : 'fail';
  if (state?.endingRecord) {
    const res = addRecord(ranking, state.endingRecord); // 같은 runId는 한 번만 등록 (H)
    if (res.added || res.updated) { ranking = res.ranking; saveRanking(ranking); }
  }
}

function screenView() {
  if (!state) return renderTitle(titleCtx());
  switch (state.screen) {
    case 'start': return renderStart(state, ui);
    case 'base':
      if (ui.trainingOpen) return renderTraining(state);
      if (ui.marketOpen) return renderMarket(state, ui);
      return renderBase(state);
    case 'learn': return renderMoveLesson(state);
    case 'battle':
    case 'switch': return renderBattle(state, ui);
    case 'loot': return renderLoot(state, ui);
    case 'event': return renderEvent(state);
    case 'review': return renderReview(state, ui);
    case 'ending': return renderEnding(state, ranking);
    default: return { html: `<section class="card">알 수 없는 화면 ${state.screen}</section>`, dock: '' };
  }
}

function render(display) {
  let view;
  if (state?.screen === 'learn' && ui.view !== 'title') view = renderMoveLesson(state);
  else if (ui.view === 'party' && state?.party.length) view = renderParty(state, ui);
  else if (ui.view === 'ranking') view = renderRanking(ranking, state);
  else if (display && state?.battle) view = renderBattle(state, ui, display);
  else view = screenView();
  const inBattle = state && ['battle', 'switch'].includes(state.screen) && state.battle?.phase !== 'over';
  root.innerHTML = chrome(state && ui.view !== 'title' ? state : null, state ? saveStatus : null) + view.html;
  const showDock = ui.view === 'game' || ui.view === 'title';
  dockEl.innerHTML = `<div class="dock-inner">${showDock ? view.dock : ''}${ui.view === 'title' ? '' : nav(ui.view, state, inBattle || state?.screen === 'learn')}</div>`;
  document.body.classList.toggle('busy', busy);
  root.querySelectorAll('.log').forEach((l) => { l.scrollTop = l.scrollHeight; });
}

function setBusy(v) {
  busy = v;
  document.body.classList.toggle('busy', v);
  if (v) document.querySelectorAll('[data-act], [data-ui]').forEach((b) => {
    if (b.dataset.act !== 'retreat' && !(ui.auto && b.dataset.ui === 'auto')) b.disabled = true;
  });
}

/** 게임 행동 하나 처리 */
async function act(action) {
  if (busy || !state) return;
  try {
    await applyAction(action);
  } catch (err) {
    console.error('게임 행동 처리 오류', action.type, err);
    clearTimeout(autoTimer);
    ui.auto = false;
    retreatQueued = false;
    setBusy(false);
    render();
    toast('진행 중 오류가 발생했어요. 다시 시도해 주세요.');
  }
}

async function applyAction(action) {
  const prevBattle = state.battle;
  const res = dispatch(state, action);
  if (!res.ok) { render(); toast(res.error); return; }
  clearTimeout(autoTimer);
  state = res.state;
  persist();
  if (state.screen !== 'base') {
    ui.trainingOpen = false;
    ui.marketOpen = false;
  }
  if (state.screen !== 'review') {
    ui.promotionLead = 0;
    if (!ui.marketOpen) ui.movePrep = null;
  }
  if (!state.loot) ui.lootSel = 0;
  if (['move', 'switch', 'retreat'].includes(action.type)) ui.switchOpen = false;
  const b = state.battle;
  if (b && prevBattle && b.lastEvents?.length && ['move', 'switch', 'forceSwitch', 'keepPokemon'].includes(action.type)) {
    setBusy(true);
    const display = displayOf(prevBattle);
    render(display);
    setBusy(true);
    await animateEvents(root, b, display, ui.fast || ui.auto ? 260 : 700);
    setBusy(false);
    if (retreatQueued) {
      retreatQueued = false;
      return act({ type: 'retreat' });
    }
  }
  if (!b || b.phase === 'over' || b.phase === 'afterKnockout') ui.auto = false;
  render();
  if (!['preparePromotionMove', 'equipMove', 'reorderParty'].includes(action.type)) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  if (ui.auto) autoTimer = setTimeout(autoStep, 120);
}

async function autoStep() {
  if (!ui.auto || !state?.battle || state.battle.phase === 'over' || busy) return;
  const a = autoPlayerAction(state.battle);
  await act(state.battle.phase === 'forceSwitch' ? { type: 'forceSwitch', index: a.index } : a);
}

function startNew() {
  if (state && state.screen !== 'start') {
    if (!confirm('진행 중인 판을 지우고 새로 입단할까요? (명예의 전당 기록은 남습니다)')) return;
  } else if (!state && loadGame().status === 'ok') {
    if (!confirm('저장된 판이 있어요. 덮어쓰고 새로 입단할까요?')) return;
  }
  clearGame();
  state = createNewGame(randomSeed(), ui.nameInput);
  ui.view = 'game';
  ui.starterSel = 19;
  ui.trainingOpen = false;
  ui.marketOpen = false;
  render();
}

function onUi(cmd) {
  const [k, v] = cmd.split(':');
  if (k === 'view') {
    if (v === 'game' && !state) ui.view = 'title';
    else ui.view = v;
    ui.trainingOpen = false;
    ui.marketOpen = false;
  } else if (k === 'newgame') return startNew();
  else if (k === 'continue') {
    const l = loadGame();
    if (l.status !== 'ok') { toast('불러올 저장이 없어요'); return render(); }
    state = l.state;
    saveStatus = 'ok';
    ui.view = 'game';
    ui.lootSel = state.loot?.pendingReplace?.index ?? 0;
  } else if (k === 'starter') ui.starterSel = Number(v);
  else if (k === 'loot') ui.lootSel = Number(v);
  else if (k === 'training') ui.trainingOpen = v === 'open';
  else if (k === 'market') ui.marketOpen = v === 'open';
  else if (k === 'switch') ui.switchOpen = v === 'open';
  else if (k === 'auto') {
    ui.auto = !ui.auto;
    if (ui.auto) { render(); return autoStep(); }
    clearTimeout(autoTimer);
  }
  else if (k === 'speed') ui.fast = !ui.fast;
  render();
}

document.addEventListener('click', (e) => {
  const uiBtn = e.target.closest('[data-ui]');
  if (uiBtn && !uiBtn.disabled) {
    if (!busy) onUi(uiBtn.dataset.ui);
    else if (uiBtn.dataset.ui === 'auto') {
      ui.auto = false;
      uiBtn.disabled = true;
    }
    return;
  }
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  const d = btn.dataset;
  if (busy) {
    if (d.act === 'retreat') {
      ui.auto = false;
      retreatQueued = true;
      btn.disabled = true;
    }
    return;
  }
  const action = { type: d.act };
  if (d.slot != null) action.slot = Number(d.slot);
  if (d.index != null) action.index = Number(d.index);
  if (d.to != null) action.to = Number(d.to);
  if (d.choice != null) action.choiceId = d.choice;
  if (d.action != null) action.action = d.action;
  if (d.approve != null) action.approve = d.approve === '1';
  if (d.species != null) { action.speciesId = Number(d.species); action.playerName = ui.nameInput; }
  if (d.act === 'promotionBattle') action.index = Number(root.querySelector('#promotion-lead').value);
  if (d.act === 'preparePromotionMove' || d.act === 'equipMove') {
    const panel = btn.closest('details');
    if (d.act === 'preparePromotionMove') {
      const lead = root.querySelector('#promotion-lead');
      if (lead) ui.promotionLead = Number(lead.value);
      ui.movePrep = action.index;
    } else {
      ui.partyMovePrep = action.index;
    }
    action.slot = Number(panel.querySelector('[data-prepare-slot]').value);
    action.moveId = Number(panel.querySelector('[data-prepare-move]').value);
  }
  btn.disabled = true; // 연속 클릭 방지 (dispatch도 다시 검증한다)
  act(action);
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'pname') ui.nameInput = e.target.value;
});

// 시작은 항상 타이틀 화면: 저장이 있으면 '이어하기', 손상됐으면 안내를 보여 준다.
render();
