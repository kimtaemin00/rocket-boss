// 저장 (알고리즘 I의 일부 · H 기록 보관)
// 원본 게임(rocket-career-v2)과 섞이지 않도록 미니판 전용 키를 쓴다.
import { repairSavedBattle, validateSave } from './state.js';
import { emptyRanking } from './ranking.js';
import { repairSavedMoveSet } from './party.js';

export const SAVE_KEY = 'rocket-mini:save:v1';
export const RANKING_KEY = 'rocket-mini:ranking:v1';

function store(custom) {
  if (custom) return custom;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // 사생활 보호 모드 등에서 접근 자체가 막힌 경우
  }
}

export function saveGame(state, custom) {
  const s = store(custom);
  if (!s) return { ok: false, error: '저장소를 쓸 수 없는 환경' };
  try {
    s.setItem(SAVE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/** { status: 'none' | 'ok' | 'corrupt', state?, problems? } */
export function loadGame(custom) {
  const s = store(custom);
  if (!s) return { status: 'none' };
  try {
    const raw = s.getItem(SAVE_KEY);
    if (!raw) return { status: 'none' };
    const obj = JSON.parse(raw);
    const problems = validateSave(obj);
    if (problems.length) return { status: 'corrupt', problems };
    if (obj.worldVersion !== 2) {
      obj.worldVersion = 2;
      obj.flags.red = { status: 'locked', retryYear: null };
      obj.reservations = obj.reservations.filter((item) => item.eventId !== 'red');
      if (obj.event?.id === 'red' && obj.ended) obj.event.source = 'postgame';
    }
    for (const mon of obj.party) repairSavedMoveSet(mon);
    repairSavedBattle(obj);
    return { status: 'ok', state: obj };
  } catch (e) {
    return { status: 'corrupt', problems: [e.message] };
  }
}

export function clearGame(custom) {
  store(custom)?.removeItem(SAVE_KEY);
}

export function loadRanking(custom) {
  const s = store(custom);
  try {
    const obj = JSON.parse(s?.getItem(RANKING_KEY) ?? 'null');
    if (obj && Array.isArray(obj.records)) return obj;
  } catch { /* 손상된 기록은 새로 시작 */ }
  return emptyRanking();
}

export function saveRanking(ranking, custom) {
  try {
    store(custom)?.setItem(RANKING_KEY, JSON.stringify(ranking));
    return true;
  } catch {
    return false;
  }
}

/** 테스트용 메모리 저장소 */
export function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}
