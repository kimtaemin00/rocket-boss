# 로켓단: 말단에서 보스까지

10세에 로켓단 D급 조무래기로 입단해, 포켓몬을 강탈·육성하며 매년 승진전에 도전하고 마지막에 비주기를 쓰러뜨려 총수가 되는 턴제 커리어 웹게임입니다.
학교 알고리즘 수행평가용으로 만들었고, 설계서의 알고리즘 A~I가 게임 결과를 정합니다.

**게임 주소**: https://kimtaemin00.github.io/rocket-boss/

## 실행 방법

HTML·CSS·순수 JavaScript(ES 모듈)로 된 정적 웹게임이라 빌드가 필요 없습니다.
다만 JSON 모듈을 쓰기 때문에 `index.html`을 더블클릭하면 열리지 않고, 웹 서버로 열어야 합니다.

```bash
npm start                  # node tools/serve.mjs → http://localhost:8000
python -m http.server 8000 # 또는 이 명령
```

- 지원 브라우저: Chrome·Edge 123+, Firefox 138+, Safari 17.2+
- 게임 실행 중에는 외부 요청이 없습니다.

개발용 명령(Node.js 22 이상):

| 명령 | 하는 일 |
|---|---|
| `npm test` | 자동 테스트 |
| `npm run validate` | 데이터 검증 |
| `npm run simulate` | 자동 게임 100판 시뮬레이션 |
| `npm run fetch-data` | PokéAPI에서 데이터·스프라이트 다시 받기 |

## 주요 기능

- 1·2세대 포켓몬 251종과 실제 기술 데이터, 4세대 하트골드·소울실버 도트 스프라이트
- 원작풍 턴제 배틀: 기술 선택, 교체, 타입 상성, 자동 전투
- 1년에 활동 4회(현장 작전 / 합동 훈련) → 활동 뒤 사건 1개 → 연말 승진 심사
- 강탈한 포켓몬의 판매·헌납·영입, 계급별 파티 정원
- 레벨 진화(보고서 제출 후 추가): 돌·교환·친밀도 진화도 레벨 진화로 바꾸고, 이브이 등 갈래 진화는 무작위
- 특별 사건: 나옹 열기구와 지우, 실프주식회사 2연전, 전설의 세 마리, 수사관 핸섬, 은빛산의 레드
- D급 → C → B → A → S → 총수, 비주기 엔딩, 명예의 전당
- 자동 저장과 이어하기 (저장 키 `rocket-mini:save:v1`, `rocket-mini:ranking:v1`)
- "알고리즘" 메뉴: A~I에 값을 넣어 실제 계산 결과를 확인

## 알고리즘 A~I

설계 담당은 GDD에 적힌 분담입니다. 입력·처리·출력과 테스트는 [ALGORITHMS.md](ALGORITHMS.md)에 있습니다.

| | 알고리즘 | 파일 · 함수 | 설계 담당 |
|---|---|---|---|
| A | 턴제 배틀 | `js/battle.js` | 친구 |
| B | 전투 AI (그리디) | `js/battleAI.js` | 친구 |
| C | 강탈 성공 확률 | `js/rewards.js` | 친구 |
| D | 포켓몬 전투력 평가 | `js/rules.js` — `calculatePokemonPower()`, `calculatePartyPower()` | 사용자 |
| E | 판매·헌납·영입 / 최솟값 탐색 | `js/rewards.js` | 친구 |
| F | 가중 랜덤 이벤트 | `js/events.js` — `selectEvent()` | 사용자 |
| G | 연말 승진 판정 | `js/rules.js` — `checkPromotion()`, `applyPromotionResult()` | 사용자 |
| H | 랭킹 정렬 | `js/ranking.js` | 사용자 |
| I | 게임 상태 관리 | `js/state.js` (`dispatch`), `js/storage.js` | 사용자 |

나머지 파일:
- 화면: `js/app.js`(입력 → `dispatch` → 저장 → 화면), `js/ui/`
- 게임 보조: `js/data.js`, `js/rng.js`(시드 난수), `js/party.js`(성장·진화), `js/encounter.js`(상대 편성)
- 데이터·자원: `data/`, `css/`, `assets/`
- 개발 도구: `tests/`, `tools/`

문서:
- 설계서와 다르게 처리한 부분, 밸런스 조정, 테스트 기록 → [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- 제출 보고서와 코드의 비교 → [docs/REPORT-ALIGNMENT.md](docs/REPORT-ALIGNMENT.md)

## 생성형 AI 활용 기록

위 표의 "설계 담당"은 알고리즘 설계 분담이고, 코드 작성 주체는 아래와 같습니다. 학생이 직접 수정한 내용이 생기면 이 표에 이어서 기록합니다.

| 날짜 | 작성 | 내용 |
|---|---|---|
| 2026-11-24 | AI (Claude Code) | GDD와 작업 지시서를 기준으로 코드·데이터 수집 도구·테스트·문서 전체 생성 |
| 2026-11-26 | AI (Claude Code) | 제출 보고서 기준 정렬: D·G를 `js/rules.js`, F를 `js/events.js`의 보고서 함수 이름으로 통일 |
| 2026-11-26 | AI (Claude Code) | 레벨 진화 추가 (보고서 제출 후 추가 기능) |
| 2026-11-26 | AI (Claude Code) | 프로젝트 정리: 폴더 구조 단순화, 중복 테스트·문서·임시 파일 정리 |

제출 보고서 6항에는 "D·F·G는 직접 설계하고 구현했다"고 적혀 있습니다. 하지만 이 저장소의 D·F·G **코드**는 위 표처럼 AI가 작성했습니다.

## 데이터와 에셋 출처

- 포켓몬·기술·타입 데이터: [PokéAPI](https://pokeapi.co/) v2 (2026-11-24 수집)
- 포켓몬 스프라이트: [PokeAPI/sprites](https://github.com/PokeAPI/sprites) (4세대 하트골드·소울실버)
- 트레이너 스프라이트: [Pokémon Showdown](https://play.pokemonshowdown.com/sprites/trainers/)
- 자체 제작: `assets/ui/placeholder.svg`, `assets/ui/icon.svg`
- 화면 구성 참고: [kickru.com](https://kickru.com/) (레이아웃 아이디어만 참고, 코드·이미지 미사용)
- 파일별 원본 URL: `assets/sources.json`

비영리 학교 수행평가용 팬 프로젝트이며, 닌텐도·포켓몬 컴퍼니와 관련이 없습니다.
포켓몬과 관련 이미지·명칭의 저작권은 Nintendo / Creatures Inc. / GAME FREAK inc.에 있습니다.
