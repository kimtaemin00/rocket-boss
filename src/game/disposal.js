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
import { evaluatePokemon, calculatePokemonPower, calculatePartyPower } from '../../js/rules.js';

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
