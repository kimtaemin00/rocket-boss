// 개발자 테스트 화면: A~I 알고리즘에 값을 넣고 실제 게임 함수의 결과를 확인한다.
// (설명용 가짜 함수 없음 — 모두 src/game/ 의 함수를 그대로 호출)
import { SPECIES, MOVES, getSpecies, getMove, typeName, defaultMoves } from '../game/data.js';
import { calcStats, baseDamage, calcDamage, makeCombatant } from '../game/battle.js';
import { scoreMoves, chooseMove } from '../game/battleAI.js';
import { stealProbability } from '../game/steal.js';
import { evaluatePokemon, calculatePartyPower, RANKS, meetsRequirement, checkPromotion } from '../../js/rules.js';
import { findLowestScoreIndex, capacityFor } from '../game/disposal.js';
import { eventCandidates, rouletteSelect } from '../../js/events.js';
import { sortRecords, compareRecords } from '../game/ranking.js';
import { ALLOWED_ACTIONS, createNewGame } from '../game/state.js';
import { createRng, nextRandom } from '../game/rng.js';
import { esc } from './components.js';

const speciesOptions = (sel) => [...SPECIES.values()].map((s) => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>#${String(s.id).padStart(3, '0')} ${esc(s.name)}</option>`).join('');
const usableMoves = Object.values(MOVES).filter((m) => m.usable).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
const moveOptions = (sel) => usableMoves.map((m) => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)} (${esc(typeName(m.type))} ${m.power})</option>`).join('');
const sel = (name, opts) => `<select name="${name}">${opts}</select>`;
const num = (name, value, attrs = '') => `<input type="number" name="${name}" value="${value}" ${attrs}>`;
const field = (label, input) => `<label>${label}${input}</label>`;

export function renderDev(state) {
  const html = `<div class="dev">
  <section class="card"><p class="eyebrow">개발자 테스트 · 학교 수행평가용</p><h2>알고리즘 A~I 확인</h2>
  <p class="small muted">각 항목은 실제 게임이 호출하는 함수를 그대로 실행합니다. 자동 테스트는 <code>npm test</code>, 시뮬레이션은 <code>npm run simulate</code>.</p></section>

  <details open data-dev="A"><summary>A · 턴제 배틀 피해 계산 <span class="muted small">(src/game/battle.js · 친구 담당)</span></summary>
    <div class="form">${field('공격 포켓몬', sel('atk', speciesOptions(4)))}${field('레벨', num('atkLv', 24, 'min=1 max=100'))}${field('기술', sel('move', moveOptions(53)))}
    ${field('방어 포켓몬', sel('def', speciesOptions(1)))}${field('레벨', num('defLv', 24, 'min=1 max=100'))}</div><pre data-out="A"></pre></details>

  <details data-dev="B"><summary>B · 전투 AI 기술 선택 <span class="muted small">(src/game/battleAI.js · 친구 담당)</span></summary>
    <div class="form">${field('적 포켓몬', sel('atk', speciesOptions(25)))}${field('레벨', num('atkLv', 30, 'min=1 max=100'))}${field('상대', sel('def', speciesOptions(7)))}${field('레벨', num('defLv', 30, 'min=1 max=100'))}
    ${field('AI', `<select name="ai"><option value="normal">일반(80%)</option><option value="boss">보스(100%)</option></select>`)}</div><pre data-out="B"></pre></details>

  <details data-dev="C"><summary>C · 강탈 성공 확률 <span class="muted small">(src/game/steal.js · 친구 담당)</span></summary>
    <div class="form">${field('아군 잔여 HP 비율 x (0~1)', num('x', 0.5, 'step=0.01 min=0 max=1'))}</div><pre data-out="C"></pre></details>

  <details data-dev="D"><summary>D · 포켓몬 가치 평가 <span class="muted small">(js/rules.js · calculatePokemonPower · 사용자 담당)</span></summary>
    <div class="form">${field('포켓몬', sel('sp', speciesOptions(19)))}${field('레벨', num('lv', 10, 'min=1 max=100'))}</div><pre data-out="D"></pre></details>

  <details data-dev="E"><summary>E · 판매·헌납·영입 / 최솟값 탐색 <span class="muted small">(src/game/disposal.js · 친구 담당)</span></summary>
    <div class="form">${field('파티 (종번호:레벨, 쉼표로 구분)', `<input name="party" value="${esc(state?.party?.length ? state.party.map((m) => `${m.speciesId}:${m.level}`).join(',') : '19:10,52:10')}" size="28">`)}
    ${field('새 후보', `<input name="cand" value="109:10" size="8">`)}${field('계급', `<select name="rank">${RANKS.slice(0, 5).map((r, i) => `<option value="${i}">${esc(r.short)} (정원 ${capacityFor(i)})</option>`).join('')}</select>`)}</div><pre data-out="E"></pre></details>

  <details data-dev="F"><summary>F · 가중 랜덤 이벤트 (룰렛 휠) <span class="muted small">(js/events.js · selectEvent · 사용자 담당)</span></summary>
    <div class="form">${field('수배도', num('wanted', state?.wanted ?? 0, 'min=0 max=100'))}${field('계급', `<select name="rank">${RANKS.slice(0, 5).map((r, i) => `<option value="${i}" ${i === (state?.rank ?? 0) ? 'selected' : ''}>${esc(r.short)}</option>`).join('')}</select>`)}${field('추첨 횟수', num('n', 10000, 'min=100 max=200000'))}</div><pre data-out="F"></pre></details>

  <details data-dev="G"><summary>G · 승진 판정 <span class="muted small">(js/rules.js · checkPromotion · 사용자 담당)</span></summary>
    <div class="form">${field('현재 계급', `<select name="rank">${RANKS.slice(0, 5).map((r, i) => `<option value="${i}">${esc(r.name)}</option>`).join('')}</select>`)}${field('파티 전투력', num('power', 99, 'min=0'))}</div><pre data-out="G"></pre></details>

  <details data-dev="H"><summary>H · 랭킹 정렬 <span class="muted small">(src/game/ranking.js · 사용자 담당)</span></summary>
    <div class="form">${field('기록 (연차/전설/자금 한 줄에 하나)', `<textarea name="recs" rows="4" cols="24">7 1 5000\n6 0 1000\n6 1 300\n6 0 1000</textarea>`)}</div><pre data-out="H"></pre></details>

  <details data-dev="I"><summary>I · 상태 관리 <span class="muted small">(src/game/state.js · 사용자 담당)</span></summary><pre data-out="I"></pre></details>
  </div>`;
  return { html, dock: '' };
}

const val = (box, name) => box.querySelector(`[name="${name}"]`)?.value;
const parsePairs = (text) => text.split(',').map((t) => t.trim()).filter(Boolean).map((t, i) => {
  const [sp, lv] = t.split(':').map(Number);
  return { uid: `d${i}`, speciesId: sp, level: lv, moves: [] };
}).filter((m) => SPECIES.has(m.speciesId) && m.level >= 1 && m.level <= 100);

const COMPUTE = {
  A(box) {
    const atkSp = getSpecies(val(box, 'atk'));
    const defSp = getSpecies(val(box, 'def'));
    const move = getMove(val(box, 'move'));
    const atk = makeCombatant({ uid: 'a', speciesId: atkSp.id, level: Number(val(box, 'atkLv')), moves: [move.id] });
    const def = makeCombatant({ uid: 'd', speciesId: defSp.id, level: Number(val(box, 'defLv')), moves: [] });
    const lo = calcDamage(atk, def, move, 85);
    const hi = calcDamage(atk, def, move, 100);
    return [
      `공격: ${atkSp.name} Lv.${atk.level} (주 타입 ${typeName(atk.type)}) 실능력치 ${JSON.stringify(atk.stats)}`,
      `방어: ${defSp.name} Lv.${def.level} (주 타입 ${typeName(def.type)}) 실능력치 ${JSON.stringify(def.stats)}`,
      `기술: ${move.name} (${typeName(move.type)}, 위력 ${move.power})`,
      `기본 피해 = 내림((2×${atk.level}÷5+2) × ${move.power} × ${atk.stats.atk} ÷ ${def.stats.def} ÷ 50) + 2 = ${baseDamage(atk.level, move.power, atk.stats.atk, def.stats.def)}`,
      `자속 ${lo.stab} · 상성 ${lo.effectiveness}`,
      `최종 피해: 난수 0.85 → ${lo.damage} / 난수 1.00 → ${hi.damage}  (범위 ${lo.damage}~${hi.damage})`,
    ].join('\n');
  },
  B(box) {
    const a = makeCombatant({ uid: 'a', speciesId: Number(val(box, 'atk')), level: Number(val(box, 'atkLv')), moves: defaultMoves(Number(val(box, 'atk')), Number(val(box, 'atkLv'))) });
    const d = makeCombatant({ uid: 'd', speciesId: Number(val(box, 'def')), level: Number(val(box, 'defLv')), moves: [] });
    const scores = scoreMoves(a, d);
    const ai = val(box, 'ai');
    const rng = createRng(12345);
    const counts = {};
    for (let i = 0; i < 1000; i++) { const s = chooseMove(a, d, ai, rng); counts[s] = (counts[s] || 0) + 1; }
    return [
      `${a.name} Lv.${a.level} → ${d.name} Lv.${d.level} (상대 주 타입 ${typeName(d.type)})`,
      ...scores.map((s) => `슬롯 ${s.slot}: ${s.name.padEnd(8)} 예상 피해 ${s.expected.toFixed(3)}`),
      `1위(그리디): 슬롯 ${chooseMove(a, d, 'boss', null)}`,
      `1000번 선택 결과(${ai}): ${Object.entries(counts).map(([k, v]) => `슬롯${k} ${v}회`).join(', ')}`,
    ].join('\n');
  },
  C(box) {
    const x = Math.max(0, Math.min(1, Number(val(box, 'x'))));
    const p = stealProbability(x);
    return [`x = ${x}`, `P = ${(p * 100).toFixed(4)}%`, `규칙: x ≤ 0.10 → 25% · 0.10 < x < 0.90 → 0.25 + (x − 0.10) ÷ 0.80 × 0.60 · x ≥ 0.90 → 85%`, `판정: 난수 r < P 이면 성공`].join('\n');
  },
  D(box) {
    const sp = getSpecies(val(box, 'sp'));
    const lv = Number(val(box, 'lv'));
    const v = evaluatePokemon(sp.id, lv);
    return [`${sp.name} Lv.${lv}  종족값 HP ${sp.base.hp} / 공격 ${sp.base.atk} / 방어 ${sp.base.def} / 스피드 ${sp.base.spe}`,
      `기본 점수 = ${sp.base.hp} + ${sp.base.atk}×2 + ${sp.base.def} + ${sp.base.spe} = ${v.base}`,
      `power = 내림(${v.base} × ${lv} ÷ 50) = ${v.power}`, `score ${v.score} · price ${v.price}원 · fame ${v.fame}`].join('\n');
  },
  E(box) {
    const party = parsePairs(val(box, 'party'));
    const [cand] = parsePairs(val(box, 'cand'));
    const rank = Number(val(box, 'rank'));
    if (!party.length || !cand) return '입력 형식: 19:10,52:10';
    const idx = findLowestScoreIndex(party);
    const v = evaluatePokemon(cand.speciesId, cand.level);
    const cap = capacityFor(rank);
    const out = party.map((m, i) => `${i === idx ? '▶' : ' '} 슬롯 ${i}: ${getSpecies(m.speciesId).name} Lv.${m.level} score ${evaluatePokemon(m.speciesId, m.level).score}`);
    out.push(`최솟값 탐색 결과: 슬롯 ${idx}`);
    out.push(`후보 ${getSpecies(cand.speciesId).name} Lv.${cand.level}: score ${v.score} · 판매 ${Math.floor(v.price * 1.5)}원 · 헌납 ${v.price}원+공적 ${v.fame}`);
    if (party.length >= cap) {
      const old = party[idx];
      const ov = evaluatePokemon(old.speciesId, old.level);
      out.push(`정원 ${cap} 가득 → 교체 시 파티 ${calculatePartyPower(party)} → ${calculatePartyPower(party) - ov.power + v.power}, 환급 ${Math.floor(ov.price * 0.5)}원`);
    } else out.push(`빈자리 있음(정원 ${cap}) → 영입 시 파티 ${calculatePartyPower(party)} → ${calculatePartyPower(party) + v.power}`);
    return out.join('\n');
  },
  F(box, state) {
    const base = state && state.screen !== 'start' ? structuredClone(state) : createNewGame(1);
    base.wanted = Number(val(box, 'wanted'));
    base.rank = Number(val(box, 'rank'));
    const cands = eventCandidates(base);
    const n = Math.min(200000, Math.max(100, Number(val(box, 'n'))));
    const rng = createRng(2024);
    const counts = new Array(cands.length).fill(0);
    for (let i = 0; i < n; i++) counts[rouletteSelect(cands, nextRandom(rng)).index]++;
    const total = cands.reduce((a, c) => a + c.weight, 0);
    return [`후보 ${cands.length}개 · 가중치 합 W = ${total}`, ...cands.map((c, i) => `${c.title.padEnd(8)} 가중치 ${String(c.weight).padStart(3)} · 이론 ${(c.weight / total * 100).toFixed(2)}% · 실제 ${(counts[i] / n * 100).toFixed(2)}%`)].join('\n');
  },
  G(box, state) {
    const rank = Number(val(box, 'rank'));
    const power = Number(val(box, 'power'));
    const r = meetsRequirement(rank, power);
    const out = [`${RANKS[rank].name} → ${RANKS[rank + 1].name}`, `기준 ${r.required}점 · 현재 ${power}점`, r.eligible ? `도전 가능 (상대: ${RANKS[rank].trainer})` : `${r.shortfall}점 부족 → 다음 해`];
    if (state?.party?.length && state.rank < RANKS.length - 1) {
      const c = checkPromotion(state.rank, state.party);
      out.push('', `현재 판 checkPromotion(): ${c.contributions.map((m) => `${m.name} ${m.power}`).join(' + ')} = ${c.power} / 기준 ${c.required} → ${c.eligible ? '승진전 해금' : `${c.shortfall}점 부족`}`);
    }
    return out.join('\n');
  },
  H(box) {
    const recs = val(box, 'recs').split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
      const [clearYear, legendCount, money] = l.split(/\s+/).map(Number);
      return { runId: `r${i}`, playerName: `기록${i + 1}`, clearYear, legendCount, money, completionOrder: i + 1 };
    });
    const sorted = sortRecords(recs);
    return ['입력 순서 = 완료 순서', ...sorted.map((r, i) => `${i + 1}위  ${r.playerName}: ${r.clearYear}년 차 · 전설 ${r.legendCount} · ${r.money}원 · 완료 ${r.completionOrder}번째`),
      `compareRecords(기록1, 기록2) = ${recs.length > 1 ? compareRecords(recs[0], recs[1]) : '-'}`].join('\n');
  },
  I(box, state) {
    const lines = Object.entries(ALLOWED_ACTIONS).map(([k, v]) => `${k.padEnd(7)} → ${v.join(', ') || '(없음)'}`);
    if (!state) return ['현재 진행 중인 판 없음', '', '화면 상태별 허용 행동', ...lines].join('\n');
    const summary = {
      screen: state.screen, year: state.year, age: state.age, rank: RANKS[state.rank].name, money: state.money, fame: state.fame,
      wanted: state.wanted, actNo: state.actNo, yearActs: state.yearActs, donations: state.donations, items: state.items,
      party: state.party.map((m) => `${getSpecies(m.speciesId).name} Lv.${m.level}`),
      event: state.event && { id: state.event.id, stage: state.event.stage, done: !!state.event.result },
      reservations: state.reservations, flags: state.flags, completedEvents: state.completedEvents.length,
      battle: state.battle && { kind: state.battle.kind, turn: state.battle.turn, phase: state.battle.phase },
      loot: state.loot && { mode: state.loot.mode, resolved: state.loot.resolved, steal: state.loot.steal },
      rngState: state.rng.s, ended: state.ended,
    };
    return [`현재 화면: ${state.screen} → 허용 행동: ${ALLOWED_ACTIONS[state.screen].join(', ') || '(없음)'}`, '', JSON.stringify(summary, null, 1), '', '화면 상태별 허용 행동', ...lines].join('\n');
  },
};

export function bindDev(root, state) {
  const run = (box) => {
    const out = box.querySelector('pre[data-out]');
    try { out.textContent = COMPUTE[box.dataset.dev](box, state); } catch (e) { out.textContent = `입력 오류: ${e.message}`; }
  };
  root.querySelectorAll('[data-dev]').forEach((box) => {
    run(box);
    box.addEventListener('input', () => run(box));
    box.addEventListener('change', () => run(box));
  });
}
