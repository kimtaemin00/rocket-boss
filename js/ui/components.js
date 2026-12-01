// 화면 공용 부품
import { getSpecies, getMove, typeName } from '../data.js';
import { RANKS, evaluatePokemon } from '../rules.js';

export const TYPE_COLORS = {
  normal: '#9a9a7c', fire: '#ee7f30', water: '#5d8de9', electric: '#e8c11d', grass: '#6cbd46', ice: '#79cfcf',
  fighting: '#c03028', poison: '#a040a0', ground: '#d8b85e', flying: '#9b87e8', psychic: '#f25889', bug: '#99ad1f',
  rock: '#b49b39', ghost: '#705898', dragon: '#6f39f2', dark: '#705848', steel: '#a3a3c2',
};
const PLACEHOLDER = 'assets/ui/placeholder.svg';

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;

export function typeBadge(type) {
  if (Array.isArray(type)) return type.map(typeBadge).join(' ');
  return `<span class="type" style="background:${TYPE_COLORS[type] ?? '#888'}">${esc(typeName(type))}</span>`;
}

/** 포켓몬 스프라이트. 이미지가 없거나 실패하면 자체 제작 대체 이미지 + 이름(alt) */
export function monImg(speciesId, side = 'front', attrs = '') {
  const sp = getSpecies(speciesId);
  const path = side === 'back' ? sp.sprite?.back : sp.sprite?.front;
  const src = path ? `${path}` : PLACEHOLDER;
  return `<img class="pixel" src="${src}" alt="${esc(sp.name)}" width="96" height="96" ${attrs} onerror="this.onerror=null;this.src='${PLACEHOLDER}'">`;
}

export function trainerImg(key, attrs = '') {
  if (!key) return '';
  return `<img class="pixel" src="assets/trainers/${esc(key)}.png" alt="" ${attrs} onerror="this.remove()">`;
}

export function hpClass(hp, max) {
  const r = max ? hp / max : 0;
  return r > 0.5 ? '' : r > 0.2 ? 'mid' : 'low';
}

export function journey(rank) {
  return `<div class="journey" aria-label="계급 진행: 현재 ${esc(RANKS[rank].name)}">${RANKS.map((r, i) => `
    <div class="step ${i < rank ? 'done' : i === rank ? 'now' : ''}"><div class="dot"></div>${esc(r.short)}</div>`).join('')}</div>`;
}

export function monRow(mon) {
  const sp = getSpecies(mon.speciesId);
  const v = evaluatePokemon(mon.speciesId, mon.level);
  return `<div class="mon">
    ${monImg(mon.speciesId, 'front')}
    <div><div class="nm">${esc(sp.name)} <span class="muted small">Lv.${mon.level}</span></div>
      <div class="meta">${typeBadge(sp.gen2Types)}</div></div>
    <div class="pw">${v.power}<small>전투력</small></div>
  </div>`;
}

export function moveLine(moveId) {
  const m = getMove(moveId);
  if (!m) return '';
  if (m.power == null) return `<li><b>${esc(m.name)}</b> <span class="muted small">상대의 모습과 기술을 복사</span></li>`;
  const drain = m.drain > 0 ? ' · 흡수' : m.drain < 0 ? ' · 반동' : '';
  const pri = m.priority > 0 ? ' · 선제' : '';
  return `<li>${typeBadge(m.type)} <b>${esc(m.name)}</b> <span class="muted small">위력 ${m.power}${drain}${pri}</span></li>`;
}

export function lines(list) {
  // 이전 버전에서 저장한 결과에도 현재 문구를 사용한다.
  const visible = (list || []).map((l) => l
    .replace(/^아군 잔여 HP .* → (강탈 성공!|강탈 실패)$/, '$1')
    .replace('로켓단 총수에 취임했다!', '로켓단 보스에 취임했다!'));
  const cls = (l) => (l.includes('진화했다') ? 'evo' : l.startsWith('  ') ? 'indent' : '');
  return `<ul class="lines">${visible.map((l) => `<li class="${cls(l)}">${l.includes('진화했다') ? '✨ ' : ''}${esc(l.trim())}</li>`).join('')}</ul>`;
}

export function toast(message) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2700);
}
