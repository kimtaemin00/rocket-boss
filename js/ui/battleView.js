// 배틀 화면 그리기와 턴 연출
// 계산은 이미 state.js → battle.js(A)/battleAI.js(B)에서 끝났다. 여기서는 lastEvents를 순서대로 보여줄 뿐이다.
import { getMove, getSpecies, typeMultiplier, typeName, STRUGGLE_MOVE_ID } from '../data.js';
import { expectedDamage } from '../battleAI.js';
import { activeOf, battleMoveIds, MAX_TURNS } from '../battle.js';
import { esc, typeBadge, monImg, hpClass, lines, TYPE_COLORS } from './components.js';

const KIND_LABEL = { field: '현장 작전', event: '사건 배틀', promotion: '승진전' };
const OUTCOME_LABEL = { win: '승리!', lose: '패배…', draw: '무승부', retreat: '작전에서 철수했어요' };

/** 표시용 스냅샷: 각 개체의 HP와 출전 중인 개체 */
export function displayOf(battle) {
  const hp = {};
  const forms = {};
  for (const c of [...battle.player.team, ...battle.enemy.team]) {
    hp[c.uid] = c.hp;
    forms[c.uid] = c.formSpeciesId ?? c.speciesId;
  }
  return { hp, forms, player: activeOf(battle.player).uid, enemy: activeOf(battle.enemy).uid, turn: battle.turn, log: battle.log.slice(-6) };
}

const find = (battle, uid) => battle.player.team.find((c) => c.uid === uid) || battle.enemy.team.find((c) => c.uid === uid);

function hpBox(battle, side, c, hp, type = c.type) {
  const team = battle[side].team;
  const pct = Math.round((hp / c.stats.maxHp) * 100);
  const balls = team.map((m) => `<span title="${esc(m.name)}" style="color:${m.hp > 0 || m.uid === c.uid ? 'var(--red)' : '#c9ced6'}">●</span>`).join('');
  return `<div class="row"><span>${esc(c.name)}</span><span class="small">Lv.${c.level}</span></div>
    <div class="small">${typeBadge(type)} <span aria-hidden="true">${balls}</span></div>
    <div class="hp" aria-hidden="true"><i data-hpbar="${side}" class="${hpClass(hp, c.stats.maxHp)}" style="width:${pct}%"></i></div>
    <div class="num" data-hptext="${side}">HP ${hp}/${c.stats.maxHp}</div>`;
}

export function renderBattle(state, ui, display) {
  const b = state.battle;
  const d = display || displayOf(b);
  const me = find(b, d.player);
  const foe = find(b, d.enemy);
  const over = b.phase === 'over';
  const forced = b.phase === 'forceSwitch';
  const afterKnockout = b.phase === 'afterKnockout';
  const canAuto = b.kind !== 'promotion' && b.eventId !== 'red';
  const canSwitch = b.player.team.some((c, i) => i !== b.player.active && c.hp > 0);
  const needsSwitch = canSwitch && me.moves.every((id) => {
    const move = getMove(id);
    return move.power != null && typeMultiplier(move.type, foe.type) === 0;
  });
  const retreat = b.kind === 'field'
    ? `<button class="btn ghost${forced || ui.switchOpen ? ' block' : ''}" data-act="retreat">작전 철수</button>` : '';
  const logLines = (display ? d.log : b.log.slice(-6)).map((l) => `<p class="${l.startsWith('──') ? 'turn' : ''}">${esc(l)}</p>`).join('');

  let controls = '';
  if (over) {
    const cls = b.outcome === 'win' ? 'win' : b.outcome === 'lose' ? 'lose' : '';
    controls = `<div class="result ${cls}" role="status"><h3>${OUTCOME_LABEL[b.outcome]}</h3>${lines(b.result?.lines)}</div>`;
  } else if (forced || afterKnockout || ui.switchOpen) {
    const next = afterKnockout ? b.enemy.team.find((mon) => mon.hp > 0) : null;
    const prompt = next ? `상대가 ${esc(next.name)} Lv.${next.level}을(를) 내보내려 해요.`
      : forced ? '다음 포켓몬을 고르세요' : '누구로 교체할까요?';
    const note = forced || afterKnockout ? '이번 교체는 턴을 소모하지 않아요.' : '교체하는 동안 새 포켓몬이 상대 공격을 받아요.';
    controls = `<div class="switch-list" role="group" aria-label="교체할 포켓몬">
      <p class="small" style="margin:0"><b>${prompt}</b> <span class="muted">${note}</span></p>
      ${b.player.team.map((c, i) => {
        const disabled = c.hp <= 0 || i === b.player.active;
        return `<button class="switch-item" data-act="${forced ? 'forceSwitch' : 'switch'}" data-index="${i}" ${disabled ? 'disabled' : ''}>${monImg(c.speciesId)}<span><b>${esc(c.name)}</b> Lv.${c.level} ${typeBadge(c.type)}</span><span class="small">${c.hp <= 0 ? '기절' : i === b.player.active ? '출전 중' : `HP ${c.hp}/${c.stats.maxHp}`}</span></button>`;
      }).join('')}
      ${forced || afterKnockout ? '' : '<button class="btn ghost" data-ui="switch:close">취소</button>'}</div>`;
  } else {
    const myMon = activeOf(b.player);
    const foeMon = activeOf(b.enemy);
    controls = `<div class="moves" role="group" aria-label="기술">${battleMoveIds(myMon).map((id, slot) => {
      const m = getMove(id);
      if (id === STRUGGLE_MOVE_ID) return `<button class="move lockable" data-act="move" data-slot="${slot}"><b>${esc(m.name)}</b><small>사용할 기술 없음 · 반동 피해</small></button>`;
      if (m.power == null) return `<button class="move lockable" data-act="move" data-slot="${slot}"><b>${esc(m.name)}</b><small>상대의 모습·타입·기술 복사</small></button>`;
      const eff = typeMultiplier(m.type, foeMon.type);
      const effTxt = eff === 0 ? '효과 없음' : eff >= 2 ? `효과 굉장 ×${eff}` : eff <= 0.5 ? `효과 별로 ×${eff}` : '';
      const damage = eff === 0 ? '' : ` · 예상 피해 ${expectedDamage(myMon, foeMon, m).toFixed(1)}`;
      return `<button class="move lockable" style="--c:${TYPE_COLORS[m.type]}" data-act="move" data-slot="${slot}"><b>${esc(m.name)}</b><small>${esc(typeName(m.type))} · 위력 ${m.power}${m.priority > 0 ? ' · 선제' : ''}${m.drain > 0 ? ' · 흡수' : m.drain < 0 ? ' · 반동' : ''}${effTxt ? ` · <b>${effTxt}</b>` : ''}${damage}</small></button>`;
    }).join('')}</div>`;
  }

  const html = `<section class="card">
    <div class="battle-head"><div><p class="eyebrow">${esc(b.title || KIND_LABEL[b.kind] || '배틀')}</p>
      <h2>vs ${esc(b.opponent.name)}${b.opponent.rare ? ' <span class="chip warn">희귀</span>' : ''}</h2></div><span class="chip" data-turn>턴 ${Math.min(d.turn, MAX_TURNS)}</span></div>
    <div class="arena" id="arena" aria-label="배틀 화면">
      <div class="hpbox enemy" data-box="enemy">${hpBox(b, 'enemy', foe, d.hp[foe.uid], getSpecies(d.forms[foe.uid]).gen2Types)}</div>
      <img class="spr enemy pixel ${d.hp[foe.uid] <= 0 ? 'faint' : ''}" data-spr="enemy" src="${spriteSrc(d.forms[foe.uid], 'front')}" alt="상대 ${esc(foe.name)}" onerror="this.onerror=null;this.src='assets/ui/placeholder.svg'">
      <img class="spr player pixel ${d.hp[me.uid] <= 0 ? 'faint' : ''}" data-spr="player" src="${spriteSrc(d.forms[me.uid], 'back')}" alt="내 ${esc(me.name)}" onerror="this.onerror=null;this.src='assets/ui/placeholder.svg'">
      <div class="hpbox player" data-box="player">${hpBox(b, 'player', me, d.hp[me.uid], getSpecies(d.forms[me.uid]).gen2Types)}</div>
    </div>
    <div class="log" id="log" aria-live="polite">${logLines}</div>
    ${controls}
  </section>`;

  let dock = '';
  if (over) dock = `<button class="btn primary block" data-act="battleContinue">계속</button>`;
  else if (afterKnockout) {
    const keep = `<button class="btn primary${retreat ? '' : ' block'}" data-act="keepPokemon">그대로 싸우기</button>`;
    dock = retreat ? `<div class="btn-row">${keep}${retreat}</div>` : keep;
  }
  else if (forced || ui.switchOpen) dock = retreat;
  else {
    dock = `<div class="btn-row ${retreat ? 'field-controls' : canAuto ? 'three' : ''}">
      <button class="btn white lockable" data-ui="switch:open" ${canSwitch ? '' : 'disabled'}>${needsSwitch ? '교체 권장' : '포켓몬 교체'}</button>
      ${canAuto ? `<button class="btn ${ui.auto ? 'primary' : 'ghost'}" data-ui="auto">${ui.auto ? '자동 중지' : '자동 전투'}</button>` : ''}
      <button class="btn ghost" data-ui="speed">${ui.fast ? '빠른 연출' : '보통 연출'}</button>${retreat}</div>`;
  }
  return { html, dock };
}

function spriteSrc(speciesId, side) {
  const sp = getSpecies(speciesId);
  const p = side === 'back' ? sp.sprite?.back : sp.sprite?.front;
  return p ? `${p}` : 'assets/ui/placeholder.svg';
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function setBox(root, battle, side, uid, hp) {
  const c = find(battle, uid);
  const box = root.querySelector(`[data-box="${side}"]`);
  if (box) box.innerHTML = hpBox(battle, side, c, hp);
}

function setHp(root, side, c, hp) {
  const bar = root.querySelector(`[data-hpbar="${side}"]`);
  const txt = root.querySelector(`[data-hptext="${side}"]`);
  if (bar) { bar.style.width = `${Math.round((hp / c.stats.maxHp) * 100)}%`; bar.className = hpClass(hp, c.stats.maxHp); }
  if (txt) txt.textContent = `HP ${hp}/${c.stats.maxHp}`;
}

function pushLog(root, text) {
  const log = root.querySelector('#log');
  if (!log) return;
  const p = document.createElement('p');
  p.textContent = text;
  log.appendChild(p);
  log.scrollTop = log.scrollHeight;
}

/** lastEvents를 순서대로 연출. display는 연출 전 상태(이 함수가 갱신한다) */
export async function animateEvents(root, battle, display, speed) {
  const arena = root.querySelector('#arena');
  if (!arena) return;
  const step = speed;
  for (const ev of battle.lastEvents) {
    if (ev.type === 'move') {
      const atkSide = ev.side;
      const defSide = atkSide === 'player' ? 'enemy' : 'player';
      const atk = find(battle, ev.attacker);
      const def = find(battle, ev.defender);
      pushLog(root, `${atkSide === 'enemy' ? '상대 ' : ''}${atk.name}의 ${ev.moveName}!`);
      const sprA = arena.querySelector(`[data-spr="${atkSide}"]`);
      const sprD = arena.querySelector(`[data-spr="${defSide}"]`);
      sprA?.classList.add(`lunge-${atkSide}`);
      const fx = document.createElement('div');
      fx.className = `fx go-${defSide}`;
      fx.style.background = TYPE_COLORS[ev.moveType] || '#888';
      fx.style.boxShadow = `0 0 16px ${TYPE_COLORS[ev.moveType] || '#888'}`;
      fx.style.setProperty('--fxdur', `${Math.max(0.12, step / 2000)}s`);
      arena.appendChild(fx);
      await wait(step * 0.5);
      fx.remove();
      sprA?.classList.remove(`lunge-${atkSide}`);
      if (ev.damage > 0 && sprD) {
        sprD.classList.remove('hit');
        void sprD.offsetWidth;
        sprD.classList.add('hit');
        const burst = document.createElement('div');
        burst.className = 'burst';
        burst.style.background = `radial-gradient(circle, ${TYPE_COLORS[ev.moveType] || '#888'}, transparent 70%)`;
        const r = sprD.getBoundingClientRect();
        const ar = arena.getBoundingClientRect();
        burst.style.left = `${r.left - ar.left + r.width / 2 - 35}px`;
        burst.style.top = `${r.top - ar.top + r.height / 2 - 35}px`;
        arena.appendChild(burst);
        setTimeout(() => burst.remove(), 400);
      }
      display.hp[ev.defender] = ev.defenderHp;
      setHp(root, defSide, def, ev.defenderHp);
      const effTxt = ev.effectiveness === 0 ? '효과가 없는 것 같다…' : ev.effectiveness >= 2 ? '효과가 굉장했다!' : ev.effectiveness <= 0.5 ? '효과가 별로인 듯하다…' : '';
      pushLog(root, `${effTxt ? effTxt + ' ' : ''}${ev.damage} 피해`);
      if (ev.attackerHp !== display.hp[ev.attacker]) {
        display.hp[ev.attacker] = ev.attackerHp;
        setHp(root, atkSide, atk, ev.attackerHp);
      }
      await wait(step * 0.6);
    } else if (ev.type === 'transform') {
      if (ev.speciesId != null) {
        const spr = arena.querySelector(`[data-spr="${ev.side}"]`);
        if (spr) spr.src = spriteSrc(ev.speciesId, ev.side === 'enemy' ? 'front' : 'back');
        setBox(root, battle, ev.side, ev.uid, display.hp[ev.uid]);
      }
      pushLog(root, ev.text);
      await wait(step * 0.6);
    } else if (ev.type === 'faint') {
      arena.querySelector(`[data-spr="${ev.side}"]`)?.classList.add('faint');
      pushLog(root, `${ev.side === 'enemy' ? '상대 ' : ''}${find(battle, ev.uid).name}은(는) 쓰러졌다!`);
      await wait(step * 0.6);
    } else if (ev.type === 'enemySwitch' || ev.type === 'playerSwitch') {
      const side = ev.type === 'enemySwitch' ? 'enemy' : 'player';
      const c = find(battle, ev.uid);
      display[side] = ev.uid;
      const spr = arena.querySelector(`[data-spr="${side}"]`);
      if (spr) {
        spr.classList.add('faint');
        await wait(step * 0.25);
        spr.src = spriteSrc(c.speciesId, side === 'enemy' ? 'front' : 'back');
        spr.alt = c.name;
        spr.classList.remove('faint');
      }
      setBox(root, battle, side, ev.uid, display.hp[ev.uid]);
      pushLog(root, side === 'enemy' ? `상대는 ${c.name}을(를) 내보냈다!` : `가랏! ${c.name}!`);
      await wait(step * 0.4);
    }
  }
}
