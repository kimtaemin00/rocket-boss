// ============================================================
// 알고리즘 H · 명예의 전당 랭킹 정렬  (담당: 사용자 설계 / GDD 17쪽)
// ------------------------------------------------------------
// 입력: 클리어 기록 목록
// 처리: ① 클리어 연차 오름차순 ② 전설 포켓몬 수 내림차순 ③ 최종 자금 내림차순 ④ 완료 순서 오름차순
//       비교 함수를 직접 작성하고, 삽입 정렬로 정렬한다.
// 출력: 정렬된 새 배열
// 비주기를 이긴 판만 등록하며, 같은 판(runId)은 한 번만 등록된다.
// ============================================================

export function compareRecords(a, b) {
  if (a.clearYear !== b.clearYear) return a.clearYear - b.clearYear; // 빠른 클리어가 위
  if (a.legendCount !== b.legendCount) return b.legendCount - a.legendCount; // 전설이 많을수록 위
  if (a.money !== b.money) return b.money - a.money; // 자금이 많을수록 위
  return a.completionOrder - b.completionOrder; // 먼저 완료한 기록이 위
}

/** 삽입 정렬 (원본 배열은 바꾸지 않는다) */
export function sortRecords(records) {
  const out = records.slice();
  for (let i = 1; i < out.length; i++) {
    const cur = out[i];
    let j = i - 1;
    while (j >= 0 && compareRecords(out[j], cur) > 0) {
      out[j + 1] = out[j];
      j--;
    }
    out[j + 1] = cur;
  }
  return out;
}

export function emptyRanking() {
  return { schemaVersion: 1, nextOrder: 1, records: [] };
}

/** 기록 추가. 같은 runId가 이미 있으면 추가하지 않는다. */
export function addRecord(ranking, record) {
  const existing = ranking.records.find((r) => r.runId === record.runId);
  if (existing) {
    const ashMedal = Boolean(existing.ashMedal || record.ashMedal);
    const redMedal = Boolean(existing.redMedal || record.redMedal);
    if (ashMedal === Boolean(existing.ashMedal) && redMedal === Boolean(existing.redMedal)) return { ranking, added: false };
    return {
      ranking: { ...ranking, records: ranking.records.map((r) => r === existing ? { ...r, ashMedal, redMedal } : r) },
      added: false,
      updated: true,
    };
  }
  const next = {
    ...ranking,
    nextOrder: ranking.nextOrder + 1,
    records: sortRecords([...ranking.records, { ...record, completionOrder: ranking.nextOrder }]),
  };
  return { ranking: next, added: true };
}
