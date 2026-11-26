// 전투 보상: 알고리즘 C(강탈 확률)와 E(판매·헌납·영입)
// 일반 현장전 승리 → C 판정 → 성공하면 E 처리 화면
import { nextRandom } from './rng.js';
import { evaluatePokemon, calculatePokemonPower, calculatePartyPower } from './rules.js';

// ============================================================
// 알고리즘 C · 강탈 성공 확률  (담당: 친구 설계 / GDD 11쪽)
// ------------------------------------------------------------
// 입력: 전투가 끝난 순간 아군 전체의 현재 HP·최대 HP, 난수 상태
// 처리: x = 아군 전체 현재 HP 합 ÷ 아군 전체 최대 HP 합
//       (기절한 포켓몬은 현재 HP 0, 출전하지 않은 포켓몬도 포함)
//       x ≤ 0.10 → P = 0.25 / 0.10 < x < 0.90 → P = 0.25 + (x − 0.10) ÷ 0.80 × 0.60 / x ≥ 0.90 → P = 0.85
//       0 ≤ r < 1 난수 r을 뽑아 r < P 이면 성공
// 출력: { x, p, r, success }
// 일반 현장 트레이너전 승리에서만 한 번 호출된다. (사건전·승진전·보스전 제외)
// ============================================================

export const MIN_P = 0.25;
export const MAX_P = 0.85;

export function remainingHpRatio(hpList) {
  let cur = 0;
  let max = 0;
  for (const m of hpList) {
    cur += Math.max(0, m.hp);
    max += m.maxHp;
  }
  return max === 0 ? 0 : cur / max;
}

export function stealProbability(x) {
  if (x <= 0.1) return MIN_P;
  if (x >= 0.9) return MAX_P;
  return MIN_P + ((x - 0.1) / 0.8) * 0.6;
}

export function rollSteal(hpList, rng) {
  const x = remainingHpRatio(hpList);
  const p = stealProbability(x);
  const r = nextRandom(rng);
  return { x, p, r, success: r < p };
}

// ============================================================
// 알고리즘 E · 판매·헌납·영입과 파티 교체  (담당: 친구 설계 + 판매 추가 / GDD 13쪽)
// ------------------------------------------------------------
// 입력: 현재 게임 상태(자금·공적·파티·계급), 강탈한 후보 한 마리, 처리 방법
// 처리: 판매  → 자금 + 내림(price × 1.5)
//       헌납  → 자금 + price, 공적 + fame, 포켓몬 헌납 횟수 + 1
//       영입  → 빈자리면 파티 끝에 추가
//               정원이 차면 최솟값 탐색으로 score가 가장 낮은 개체를 찾아 비교,
//               승인 시 같은 슬롯에 교체하고 기존 개체 price의 50% 환급, 거절 시 아무것도 바뀌지 않음
// 출력: 바뀐 상태와 화면에 보여줄 변화량
// 이 파일의 apply 함수들은 "복사된 상태(draft)"를 직접 고친다. 원본 보호는 state.js(I)가 맡는다.
// ============================================================

export const ABSOLUTE_MAX_PARTY = 6;
export const CAPACITY_BY_RANK = [2, 3, 4, 6, 6, 6]; // D, C, B, A, S, 총수

export function capacityFor(rankIndex) {
  return Math.min(ABSOLUTE_MAX_PARTY, CAPACITY_BY_RANK[rankIndex] ?? ABSOLUTE_MAX_PARTY);
}

/** 최솟값 탐색: 첫 파티원을 잠정 최저로 두고, 더 작은 score를 만났을 때만 위치를 갱신(동점이면 앞 슬롯) */
export function findLowestScoreIndex(party) {
  if (party.length === 0) return -1;
  let low = 0;
  // score = D 전투력 (js/rules.js의 calculatePokemonPower)
  let lowScore = calculatePokemonPower(party[0]);
  for (let i = 1; i < party.length; i++) {
    const s = calculatePokemonPower(party[i]);
    if (s < lowScore) {
      low = i;
      lowScore = s;
    }
  }
  return low;
}

/** 세 가지 처리 결과 미리보기 (화면 표시용, 상태를 바꾸지 않음) */
export function previewLoot(state, candidate) {
  const v = evaluatePokemon(candidate.speciesId, candidate.level);
  const cap = capacityFor(state.rank);
  const full = state.party.length >= cap;
  const before = calculatePartyPower(state.party);
  const preview = {
    value: v,
    sell: { money: Math.floor(v.price * 1.5) },
    donate: { money: v.price, fame: v.fame },
    recruit: { full, capacity: cap, before, after: before + v.power },
  };
  if (full) {
    const idx = findLowestScoreIndex(state.party);
    const old = state.party[idx];
    const ov = evaluatePokemon(old.speciesId, old.level);
    preview.recruit.replaceIndex = idx;
    preview.recruit.replaceUid = old.uid;
    preview.recruit.oldValue = ov;
    preview.recruit.after = before - ov.power + v.power;
    preview.recruit.refund = Math.floor(ov.price * 0.5);
  }
  return preview;
}

export function applySell(draft, candidate) {
  const money = Math.floor(evaluatePokemon(candidate.speciesId, candidate.level).price * 1.5);
  draft.money += money;
  return { money };
}

export function applyDonate(draft, candidate) {
  const v = evaluatePokemon(candidate.speciesId, candidate.level);
  draft.money += v.price;
  draft.fame += v.fame;
  draft.donations += 1;
  return { money: v.price, fame: v.fame };
}

/** 빈자리 영입. 정원이 차 있으면 null (교체 승인 절차로 가야 함) */
export function applyRecruitEmpty(draft, newMon) {
  if (draft.party.length >= capacityFor(draft.rank)) return null;
  draft.party.push(newMon);
  return { added: newMon.uid, power: calculatePartyPower(draft.party) };
}

/** 정원 도달 시 교체 승인: replaceIndex 위치의 개체를 방출하고 같은 슬롯에 새 개체 */
export function applyRecruitReplace(draft, newMon, replaceIndex) {
  const old = draft.party[replaceIndex];
  if (!old) throw new Error('교체할 슬롯이 없다');
  const refund = Math.floor(evaluatePokemon(old.speciesId, old.level).price * 0.5);
  draft.party[replaceIndex] = newMon;
  draft.money += refund;
  return { released: old, refund, power: calculatePartyPower(draft.party) };
}
