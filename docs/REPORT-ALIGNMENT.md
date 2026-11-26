# 제출 보고서 기준 정렬 기록

> 이 문서는 정렬 작업(커밋 `3435e89`) 당시의 기록입니다.
> - 이후 프로젝트 정리에서 `src/game/`·`src/ui/`의 코드는 `js/`로, `src/data/`는 `data/`로 옮겼습니다. `steal.js`·`disposal.js`는 `js/rewards.js`로 합쳤습니다.
> - 같은 정리에서 `D-report`·`F-report`·`G-report` 테스트는 `D-rules`·`F-events`·`G-promotion`으로 합치고, 중복 검사 4개를 뺐습니다.
> - 보고서의 함수 이름과 호출 관계는 그대로입니다. 현재 경로는 README를 보세요.

- 작업일: 2026-11-26
- 작업자: AI (Claude Code). 학생이 직접 수정한 부분은 없습니다.
- 수정 전 기준점: Git 커밋 `05549c5` (2026-11-24 AI 생성본)
- 수정 후: 이 문서가 포함된 다음 커밋

**기준 문서 우선순위**

1. 「20506김태민 - [양식] 알고리즘 설계 프로젝트 보고서.pdf」(이하 보고서, 4쪽)
2. 「로켓단_말단에서_보스까지_GDD_v3.pdf」(이하 GDD)
3. 기존 구현

## 0. 요약

수정 전 코드도 보고서의 **공식·판단 조건·결과**(D 49·60·109·98, F 6.25%·25%·예약 우선·열기구→지우, G 99 불가·100 해금·승리 시에만 승진)를 이미 그대로 냈습니다.
달랐던 것은 **보고서에 적힌 파일과 함수가 실제 코드에 없었다는 점**입니다. 아래 세 가지를 고쳤습니다.

| # | 차이 | 분류 | 조치 |
|---|---|---|---|
| 1 | 보고서의 `js/rules.js`, `js/events.js`와 다섯 함수가 없음 (D·G는 `src/game/value.js`·`promotion.js`, F는 `src/game/events.js`의 다른 이름 함수) | 구조 차이 | D·G를 `js/rules.js`, F를 `js/events.js`로 옮기고 보고서의 함수 이름으로 바꿈. 옛 파일은 삭제해 계산 경로를 하나로 통일 |
| 2 | 보고서의 `applyPromotionResult()`에 해당하는 함수가 없고, 승패에 따른 계급 갱신이 `state.js` 안에 직접 쓰여 있었음 | 구조 차이 | `js/rules.js`에 `applyPromotionResult()`를 만들고 `state.js`가 호출하도록 변경 |
| 3 | F에서 "조건이 충족된 연속 사건 예약 등록"이 예약 확인보다 **먼저** 실행돼, 보고서의 처리 순서와 코드 순서가 다름 | 순서 차이 (결과 동일) | `selectEvent()` 안에서 보고서 순서(예약 확인 → 후보 → 가중치 → 추첨)를 먼저 하고, 다음 활동용 예약 등록은 마지막에 하도록 옮김 |

- **버그 수정: 0건 · 의도적 규칙 변경: 0건.**
- 같은 시드로 돌린 자동 게임 200판(시드 1~100, 1001~1100)의 결과가 수정 전과 **한 글자도 다르지 않습니다**. 게임 동작이 보존됐다는 근거입니다.

## 1. 알고리즘 D — 포켓몬 전투력 평가 (보고서 2쪽 3-가-1, 3-나, 3-다)

| 항목 | 내용 |
|---|---|
| 보고서 설명 | 기본 점수 = HP + 공격×2 + 방어 + 스피드. 기본 점수 × 현재 레벨 ÷ 50의 소수점을 버린다. `js/rules.js`의 `calculatePokemonPower()`가 한 마리, `calculatePartyPower()`가 파티 합산 |
| 수정 전 코드 | 같은 공식이 `src/game/value.js`의 `evaluate(speciesId, level).power`와 `partyPower(party)`에 있었음 |
| 차이 | 공식·결과는 일치. 파일 경로와 함수 이름이 보고서와 다름 |
| 플레이 영향 | 없음 (같은 값) |
| 수정 | `js/rules.js` 새로 작성: `baseScore`, `calculatePokemonPower`, `calculatePartyPower`, `evaluatePokemon`(가격·공적 환산). `src/game/value.js` 삭제 |
| 호출 연결 | 가치 평가 `evaluatePokemon` → `calculatePokemonPower` / 파티 전투력 표시 `screens.js` → `calculatePartyPower`, `checkPromotion` / 영입·교체 판단 `disposal.js`의 `findLowestScoreIndex` → `calculatePokemonPower`, `previewLoot` → `calculatePartyPower` / 승진 자격 `checkPromotion` → `calculatePartyPower` |

**계산 사례 (수정 전 `evaluate`/`partyPower` 실행값 → 수정 후 보고서 함수 실행값)**

| 사례 | 계산 | 수정 전 | 수정 후 | 보고서 |
|---|---|---|---|---|
| Lv.10 꼬렛 | ⌊249 × 10 ÷ 50⌋ = ⌊49.8⌋ | 49 | 49 | 49 |
| Lv.10 또가스 | ⌊300 × 10 ÷ 50⌋ | 60 | 60 | 60 |
| 꼬렛 + 또가스 | 49 + 60 | 109 | 109 | 109 (D급 기준 100 이상) |
| 꼬렛 + 꼬렛 | 49 + 49 (일괄 내림이면 99) | 98 | 98 | 98 (도전 불가) |

**브라우저 확인**: 알고리즘 화면 D에 "꼬렛 Lv.10 … 기본 점수 = 30 + 56×2 + 35 + 72 = 249 | power = 내림(249 × 10 ÷ 50) = 49"가 표시됐습니다.

## 2. 알고리즘 F — 활동 후 이벤트 선택 (보고서 2쪽, 4쪽 4-다)

| 항목 | 내용 |
|---|---|
| 보고서 설명 | 활동이 끝나면 실행 가능한 예약 사건을 먼저 처리. 예약이 없으면 계급과 완료 기록을 확인해 후보를 고르고 가중치에 비례해 하나를 뽑음. 열기구 수리를 도우면 다음 활동 뒤 지우 사건 예약. `js/events.js`의 `selectEvent()` |
| 수정 전 코드 | `src/game/events.js`의 `drawEvent()`: ① `refreshUnlocks`(실프·레드를 다음 활동용으로 예약 등록) ② `takeReservation` ③ `eventCandidates` ④ `rouletteSelect`. 열기구 → 지우 예약은 이미 있었음 |
| 차이 | (a) 파일·함수 이름 다름 (b) 예약 등록(①)이 예약 확인 앞에 있어 보고서 순서와 다름. 다만 ①은 `가능 활동 = 다음 활동`으로만 등록하므로, 이번 선택 결과에는 영향이 없었음 |
| 플레이 영향 | 없음 (시뮬레이션 200판 동일) |
| 수정 | `js/events.js`로 이동, `drawEvent` → `selectEvent`. 본문을 보고서 순서 1~8로 재배치하고 주석으로 단계 번호를 붙임. `refreshUnlocks`는 마지막으로 이동 |
| 호출 연결 | `state.js`의 `startEvent()`가 활동 1회 종료마다 `selectEvent()` 호출 |

**계산 사례**

| 조건 | 후보와 가중치 | 경찰 수색 확률 | 수정 전 | 수정 후 |
|---|---|---|---|---|
| 초반 5개 균등 추첨 (비교 방법) | 5개 × 1 | 1 ÷ 5 | 20% | 20% |
| 가중, 수배도 0 | 평범 40 · 암시장 15 · 동료 12 · 경찰 5 · 열기구 8 = 80 | 5 ÷ 80 | 6.25% | 6.25% |
| 가중, 수배도 100 | 40 · 15 · 12 · 경찰 5+⌊100÷5⌋=25 · 8 = 100 | 25 ÷ 100 | 25% | 25% |
| `selectEvent` 4만 회 실측 (예약 없음) | — | 수배도 0 / 100 | — | ±1%p 이내 (테스트 F-R2) |

- 위 수치는 계급 D·C, 지우 사건 미완료, 동료 훈련 미예약이라 후보가 5개인 조건에서만 성립합니다.
- B급 이상(지하 창고 +10), 열기구 완료 후(−8), 전설을 놓친 뒤(재조우 +4)에는 합계 W가 달라집니다. 테스트도 이 조건을 구분합니다.

**브라우저 확인 (수정 후)**: 첫 사건에서 수배도 8(경찰 6), 후보 5개 합 81, 뽑힌 값 55.59. 누적합이 40 → 55 → 67이므로 처음 55.59를 넘는 "동료의 부탁"이 선택됐습니다.

**열기구 → 지우**: 테스트 F-R4에서 활동 1의 열기구 "수리를 돕는다" → `ash` 예약(가능 활동 2) → 활동 2 종료 시 `source: 'reserved'`로 지우 사건 실행 → 완료 후 열기구는 후보에서 제외됐습니다.

**완료 사건 재발생 방지**: 봇 60판 전체를 추적한 결과(테스트 F-R5), 완료 후 지우·열기구·핸섬·실프·레드·전설 관련 사건의 재발생은 0건이었습니다.

## 3. 알고리즘 G — 연말 승진 판정 (보고서 2쪽, 3쪽 5-나)

| 항목 | 내용 |
|---|---|
| 보고서 설명 | 한 해 활동 4회를 마치면 파티원별 D 점수를 합산, 현재 계급 기준 이상이면 승진전 버튼이 열림, 승진전에서 이기면 한 계급 상승. 네 번째 활동의 이벤트까지 마치면 연말 심사 화면. `js/rules.js`의 `checkPromotion()`, `applyPromotionResult()` |
| 수정 전 코드 | `src/game/promotion.js`의 `reviewPromotion()`(합산·비교)과 `promotionCheck()`. 계급 갱신은 `state.js`의 `onBattleOver()` 안에서 `d.rank += 1` 등으로 직접 처리 |
| 차이 | 판단 조건·결과는 일치. `applyPromotionResult()`가 없었고 이름이 다름 |
| 플레이 영향 | 없음 |
| 수정 | `js/rules.js`에 `RANKS`, `meetsRequirement`, `checkPromotion`, `applyPromotionResult` 작성. `src/game/promotion.js` 삭제. `state.js`의 `onBattleOver()`는 `applyPromotionResult()` 결과로 화면 문구와 엔딩 기록(H)만 만듦 |
| 호출 연결 | `state.js`의 `finishActivity()`(네 번째 사건 완료 시) → `checkPromotion()` → 연말 심사 화면의 '승진전 시작' 버튼 / `onBattleOver()` → `applyPromotionResult()` |

**계산 사례**

| 사례 | 수정 전 | 수정 후 |
|---|---|---|
| D급, 전투력 99 | 1점 부족, 버튼 없음 | 1점 부족, 버튼 없음 |
| D급, 전투력 100 | 승진전 해금 | 승진전 해금 |
| 꼬렛 49 + 또가스 60 = 109 | 해금 | 해금 |
| 꼬렛 49 + 꼬렛 49 = 98 | 미달 | 미달 |
| 승진전 승리 / 패배 / 무승부 | +1계급 / 유지 / 유지 | `applyPromotionResult`: +1 / 유지 / 유지 |
| S급에서 비주기 승리 | 총수, 엔딩, 클리어 연차 고정 | 같음 (테스트 G-R3·G-R4) |
| 기준 표 | 100 · 225 · 400 · 750 · 1200 | 같음 |

**브라우저 확인 (수정 후)**: 1년 차 연말 심사에서 꼬렛 Lv.17 = ⌊249×17÷50⌋ = 84, 네이티 Lv.11 = ⌊255×11÷50⌋ = 56, 합계 140 ≥ 100 → '승진전 시작' 버튼이 표시됐습니다.

## 4. 그 밖의 보고서 항목

| 보고서 | 내용 | 수정 전 코드 | 결과 |
|---|---|---|---|
| 1쪽 2-가 | 현장 작전이나 훈련 선택, 강탈한 포켓몬 판매·헌납·영입 | 본부의 두 버튼, 전리품 화면 세 버튼 | **일치** (브라우저에서 판매 +3,630원, 헌납 +2,420원·공적 +24·헌납 1회, 영입·교체 승인/거절 확인) |
| 1쪽 2-다 | D급에서 Lv.8 스타터 한 마리 선택. 종족값·레벨·계급·수배도·예약 사건을 읽고 파티 전투력·발생 사건·승진 가능 여부 표시 | `START_LEVEL = 8`, rank 0, 본부에 파티 전투력·예약·다음 승진 표시 | **일치** |
| 3쪽 5-가 | HTML·CSS·순수 JavaScript, 시작 파일 `index.html` | 프레임워크·빌드 없음, `index.html` | **일치**. 다만 ES 모듈과 JSON 모듈(`import … with { type: 'json' }`)을 쓰므로 파일 더블클릭(`file://`)으로는 열리지 않고 웹 서버가 필요함 |
| 3쪽 5-가·나 | GitHub Pages에 배포할 예정 | 배포 설정 없음 | `.nojekyll` 추가, README에 배포 절차 작성. 로컬에서 하위 경로 `/rocket-mini/`(Pages와 같은 형태)로 열어 처음부터 엔딩까지 확인. **실제 배포는 하지 않았음** |
| 3쪽 5-나 | 네 번째 활동의 이벤트까지 마치면 연말 심사 화면, '승진전 시작' 버튼 | 같음 | **일치** |
| 3쪽 6-가 | 웹페이지 디자인과 PokéAPI 데이터·스프라이트를 불러오는 코드는 생성형 AI가 작성 | `tools/fetch-pokeapi.mjs`(개발 시 수집), UI 전부 AI 작성 | 일치 |
| 3쪽 6-가 | D·F·G는 학생이 직접 설계하고 JavaScript로 구현 | 이 저장소의 D·F·G 코드는 2026-11-24 AI가 생성했고, 이번 정렬도 AI가 수행함 | **기록상 차이**. 코드 작성 주체를 바꿔 적지 않았음(README "코드 작성 주체" 참고) |

폴더 구조: 보고서는 `js/rules.js`, `js/events.js` 두 파일만 언급합니다. 그래서 이 두 파일만 보고서 위치에 두고, 나머지(배틀·UI·데이터)는 정상 동작하던 `src/` 구조를 그대로 유지했습니다.

## 5. 수정한 파일

| 파일 | 변경 |
|---|---|
| `js/rules.js` | **신규**. D(`baseScore`, `calculatePokemonPower`, `calculatePartyPower`, `evaluatePokemon`), G(`RANKS`, `FINAL_RANK`, `meetsRequirement`, `checkPromotion`, `applyPromotionResult`) |
| `js/events.js` | `src/game/events.js`에서 이동. `drawEvent` → `selectEvent`(보고서 순서로 재배치), import 경로 수정. 사건 내용·가중치·조건은 변경 없음 |
| `src/game/value.js`, `src/game/promotion.js` | **삭제** (중복 제거, `js/rules.js`로 통합) |
| `src/game/state.js` | `selectEvent`, `checkPromotion`, `applyPromotionResult`, `calculatePokemonPower` 호출로 변경 |
| `src/game/disposal.js` | 최솟값 탐색이 `calculatePokemonPower`를 직접 사용, 함수 이름 변경 반영 |
| `src/ui/screens.js`, `components.js`, `devView.js` | import 경로·함수 이름. 알고리즘 화면 G에 현재 판 `checkPromotion()` 결과 추가. **디자인 변경 없음** |
| `tools/bot.mjs`, `tools/simulate.mjs` | import 경로·함수 이름 |
| `tests/D-value.test.mjs` → `tests/D-rules.test.mjs` | 이름 변경, 함수 이름 반영 (검사 내용 동일) |
| `tests/E·F·G-*.test.mjs` | 함수 이름 반영 (검사 내용 동일) |
| `tests/D-report`, `F-report`, `G-report`, `flow.test.mjs` | **신규** 16개 테스트 |
| `.nojekyll`, `.gitignore` | GitHub Pages / 수집 캐시 제외 |
| `README.md`, `ALGORITHMS.md`, `docs/TEST_REPORT.md` | 새 경로·함수, 배포 절차, 작업 이력 |

## 6. 테스트 결과 (수정 후 실제 실행)

- `npm test`: **78개 중 78개 통과** (기존 62 + 신규 16)
  - D-report 3: 49 · 60 · 109 · 98, 같은 값이 가치·교체·승진에 쓰임
  - F-report 5: 균등 20%, 가중 6.25%·25%, `selectEvent` 실측 빈도, 예약 우선(난수 미소비), 열기구 → 지우 예약·실행, 봇 60판 완료 사건 재발생 0건
  - G-report 4: 활동 4회 후 심사, 99 불가·100 해금, `applyPromotionResult` 승·패·무·엔딩, 실제 비주기전 승리 → 엔딩
  - flow 4: 새 게임·Lv.8 스타터, 현장 배틀·훈련, 판매·헌납·영입 각각의 상태 반영, 랜덤 사건 → 승진전 → 엔딩(50단계마다 저장·불러오기)
- `npm run validate`: 문제 0건
- 시뮬레이션: 시드 1~100, 1001~1100 결과가 수정 전 저장본(`docs/sim-seeds-*.txt`)과 동일. 200판 모두 클리어, 평균 6.5년

**브라우저 (agent-browser, Chrome 158)**: Python 정적 서버로 상위 폴더를 띄워 `http://127.0.0.1:8124/rocket-mini/` 하위 경로에서 실행했습니다.

| 확인 항목 | 결과 |
|---|---|
| 1. 새 게임 시작 / 2. Lv.8 스타터 선택 | 통과 (이름 "보고서검증", 꼬렛 Lv.8) |
| 3·4. 현장 작전과 배틀 / 5. 강탈 | 통과 |
| 6. 판매 · 헌납 · 영입 | 판매 950 → 4,580원 / 헌납 950 → 3,370원·공적 48 → 72·헌납 0 → 1 / 영입·교체 |
| 7. 훈련 / 8. 랜덤 사건 | 통과 (F 사례 위 2장) |
| 9·10. 활동 4회 → 연말 심사 | 통과 (G 사례 위 3장, '승진전 시작' 버튼) |
| 11·12. 승진전 → 다음 연차 | 통과 |
| 13·14. 비주기 격파 → 엔딩 → 기록 | 두 판 모두 6년 차 클리어, 명예의 전당 2건(판마다 1건) |
| 15. 저장 후 이어하기 | 3년 차 전리품 화면에서 새로고침 → 이어하기 시 돈·난수 상태까지 동일 → 엔딩까지 진행. 엔딩에서 새로고침해도 기록 중복 없음 |
| 콘솔 오류 | 0건 |

## 7. 남은 주의 사항

- GitHub Pages에는 아직 배포하지 않았습니다. 공개 배포하면 포켓몬 스프라이트(저작권 Nintendo·Creatures·GAME FREAK, 재배포 권한 미확인)도 공개됩니다.
- Windows의 Python `http.server`는 `.mjs`를 `text/plain`으로 보냅니다. 게임 파일은 모두 `.js`라 영향이 없고, 영향을 받는 것은 개발 도구(`tools/*.mjs`)의 브라우저 로딩뿐입니다.
- 보고서 6항(코드 작성 주체)과 이 저장소의 실제 이력이 다릅니다(위 4장). 이 문서와 README는 실제 이력대로 기록했습니다.

## 8. 이 정렬 이후 추가한 기능

- **레벨 진화 (2026-11-26, 정렬 커밋 다음)**: 제출 보고서에 없는 기능입니다. 보고서 제출 당시에는 구현되어 있지 않았습니다.
- 진화하면 D 전투력 입력(종)이 바뀌지만, `calculatePokemonPower` 공식과 F·G 규칙은 그대로입니다.
- 자세한 내용은 [DEVELOPMENT.md 5장](DEVELOPMENT.md#5-레벨-진화-보고서-제출-후-추가-기능)에 있습니다.
