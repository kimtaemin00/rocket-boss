// 앱 시작 · 입력 처리 · 저장 · 화면 갱신
// 모든 게임 상태 변경은 dispatch() (알고리즘 I) 한 곳을 통한다.
// 순서: 입력 검증 → 결과 계산 → 상태 변경 (dispatch) → 저장 (saveGame) → 화면 갱신 (render)
import { createNewGame, dispatch } from './game/state.js';
import { autoPlayerAction } from './game/battle.js';
import { randomSeed } from './game/rng.js';
import { addRecord } from './game/ranking.js';
import { saveGame, loadGame, clearGame, loadRanking, saveRanking } from './game/storage.js';
import { chrome, nav, renderTitle, renderStart, renderBase, renderLoot, renderEvent, renderReview, renderEnding, renderParty, renderRanking } from './ui/screens.js';
import { renderBattle, animateEvents, displayOf } from './ui/battleView.js';
import { renderDev, bindDev } from './ui/devView.js';
import { toast } from './ui/components.js';

const root = document.getElementById('app');
const dockEl = document.getElementById('dock');

let state = null; // 현재 판 (없으면 타이틀)
let ranking = loadRanking();
let saveStatus = null; // 'ok' | 'fail'
let busy = false;
const ui = { view: 'title', starterSel: 19, nameInput: '로켓단원', lootSel: 0, switchOpen: false, auto: false, fast: false };

const loaded = loadGame();
const titleCtx = () => {
  const l = loadGame();
  return { saveStatus: l.status, saved: l.state, problems: l.problems || [] };
};

function persist() {
  const r = saveGame(state);
  saveStatus = r.ok ? 'ok' : 'fail';
  if (state?.endingRecord) {
    const res = addRecord(ranking, state.endingRecord); // 같은 runId는 한 번만 등록 (H)
    if (res.added) { ranking = res.ranking; saveRanking(ranking); }
  }
}

function screenView() {
  if (!state) return renderTitle(titleCtx());
  switch (state.screen) {
    case 'start': return renderStart(state, ui);
    case 'base': return renderBase(state);
    case 'battle':
    case 'switch': return renderBattle(state, ui);
    case 'loot': return renderLoot(state, ui);
    case 'event': return renderEvent(state);
    case 'review': return renderReview(state);
    case 'ending': return renderEnding(state, ranking);
    default: return { html: `<section class="card">알 수 없는 화면 ${state.screen}</section>`, dock: '' };
  }
}

function render(display) {
  let view;
  if (ui.view === 'party' && state?.party.length) view = renderParty(state);
  else if (ui.view === 'ranking') view = renderRanking(ranking, state);
  else if (ui.view === 'dev') view = renderDev(state);
  else if (display && state?.battle) view = renderBattle(state, ui, display);
  else view = screenView();
  const inBattle = state && ['battle', 'switch'].includes(state.screen) && state.battle?.phase !== 'over';
  root.innerHTML = chrome(state && ui.view !== 'title' ? state : null, state ? saveStatus : null) + view.html;
  const showDock = ui.view === 'game' || ui.view === 'title';
  dockEl.innerHTML = `<div class="dock-inner">${showDock ? view.dock : ''}${ui.view === 'title' ? '' : nav(ui.view, state, inBattle)}</div>`;
  if (ui.view === 'dev') bindDev(root, state);
  document.body.classList.toggle('busy', busy);
  root.querySelectorAll('.log').forEach((l) => { l.scrollTop = l.scrollHeight; });
}

function setBusy(v) {
  busy = v;
  document.body.classList.toggle('busy', v);
  document.querySelectorAll('[data-act], .lockable').forEach((b) => { if (v) b.setAttribute('disabled', ''); });
}

/** 게임 행동 하나 처리 */
async function act(action) {
  if (busy || !state) return;
  const prevBattle = state.battle;
  const res = dispatch(state, action);
  if (!res.ok) { toast(res.error); return; }
  state = res.state;
  persist();
  if (action.type === 'lootDecide' || action.type === 'lootReplace') ui.lootSel = 0;
  if (['move', 'switch'].includes(action.type)) ui.switchOpen = false;
  const b = state.battle;
  if (b && prevBattle && b.lastEvents?.length && ['move', 'switch', 'forceSwitch'].includes(action.type)) {
    setBusy(true);
    const display = displayOf(prevBattle);
    render(display);
    setBusy(true);
    await animateEvents(root, b, display, ui.fast || ui.auto ? 260 : 700);
    setBusy(false);
  }
  if (b?.phase === 'over' || !b) ui.auto = false;
  render();
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  if (ui.auto) setTimeout(autoStep, 120);
}

async function autoStep() {
  if (!ui.auto || !state?.battle || state.battle.phase === 'over' || busy) { ui.auto = false; render(); return; }
  const a = autoPlayerAction(state.battle);
  await act(state.battle.phase === 'forceSwitch' ? { type: 'forceSwitch', index: a.index } : a);
}

function startNew() {
  if (state && !state.ended && state.screen !== 'start') {
    if (!confirm('진행 중인 판을 지우고 새로 입단할까요? (명예의 전당 기록은 남습니다)')) return;
  } else if (!state && loadGame().status === 'ok') {
    if (!confirm('저장된 판이 있어요. 덮어쓰고 새로 입단할까요?')) return;
  }
  clearGame();
  state = createNewGame(randomSeed(), ui.nameInput);
  ui.view = 'game';
  ui.starterSel = 19;
  render();
}

function onUi(cmd) {
  const [k, v] = cmd.split(':');
  if (k === 'view') {
    if (v === 'game' && !state) ui.view = 'title';
    else ui.view = v;
  } else if (k === 'newgame') return startNew();
  else if (k === 'continue') {
    const l = loadGame();
    if (l.status !== 'ok') { toast('불러올 저장이 없어요'); return render(); }
    state = l.state;
    saveStatus = 'ok';
    ui.view = 'game';
  } else if (k === 'starter') ui.starterSel = Number(v);
  else if (k === 'loot') ui.lootSel = Number(v);
  else if (k === 'switch') ui.switchOpen = v === 'open';
  else if (k === 'auto') { ui.auto = !ui.auto; if (ui.auto) { render(); return autoStep(); } }
  else if (k === 'speed') ui.fast = !ui.fast;
  render();
}

document.addEventListener('click', (e) => {
  const uiBtn = e.target.closest('[data-ui]');
  if (uiBtn && !uiBtn.disabled) { onUi(uiBtn.dataset.ui); return; }
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled || busy) return;
  const d = btn.dataset;
  const action = { type: d.act };
  if (d.slot != null) action.slot = Number(d.slot);
  if (d.index != null) action.index = Number(d.index);
  if (d.choice != null) action.choiceId = d.choice;
  if (d.action != null) action.action = d.action;
  if (d.approve != null) action.approve = d.approve === '1';
  if (d.species != null) { action.speciesId = Number(d.species); action.playerName = ui.nameInput; }
  btn.disabled = true; // 연속 클릭 방지 (dispatch도 다시 검증한다)
  act(action);
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'pname') ui.nameInput = e.target.value;
});

// 시작: 손상된 저장이면 타이틀에서 안내, 정상이면 이어하기 버튼 제공
if (loaded.status === 'ok' && new URLSearchParams(location.search).has('continue')) {
  state = loaded.state;
  saveStatus = 'ok';
  ui.view = 'game';
}
render();
window.__rocket = { get state() { return state; }, get ranking() { return ranking; } }; // 브라우저 테스트·디버깅용 읽기 전용 창구
