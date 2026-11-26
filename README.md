# 로켓단: 말단에서 보스까지 — 수행평가 미니판

10세에 로켓단 D급 조무래기로 입단해 비주기를 쓰러뜨리고 총수가 될 때까지 진행하는 턴제 커리어 웹게임입니다.
학교 알고리즘 수행평가용으로, 설계서(GDD v3)의 알고리즘 A~I가 실제 게임 결과를 정합니다.
이전에 만든 완성형 게임과는 **별개의 독립 프로젝트**이며, 원본 게임의 파일은 사용하거나 수정하지 않았습니다.

- 포켓몬 1·2세대 251종, 기술 카탈로그 938개(전투 장착 가능 494개), 4세대 HGSS 도트 스프라이트
- 연 4회 활동 → 랜덤 사건 → 연말 승진전, D급 → C → B → A → S → 총수
- 레벨 진화 113종: 원작 레벨 진화는 그대로, 돌·교환·친밀도 진화는 Lv.15/30/36으로 바꿈, 이브이 등 갈래 진화는 무작위
- 특별 사건: 나옹 열기구와 지우, 실프주식회사 2연전, 불탄탑과 전설의 세 마리, 수사관 핸섬, 은빛산의 레드
- 한 판에 약 6~7년(활동 약 26회). 시뮬레이션 기준이며, 사람이 플레이하면 10~20분 정도로 추정합니다.

## 실행 방법

ES 모듈과 JSON을 쓰므로 `index.html`을 더블클릭하지 말고 **정적 서버**로 여세요.

```bash
cd rocket-mini
npm start                     # = node tools/serve.mjs 8000 (설치할 패키지 없음)
# 또는
python -m http.server 8000
```

브라우저에서 <http://localhost:8000>을 엽니다.

- 지원 브라우저: Chrome·Edge 123+, Firefox 138+, Safari 17.2+ (JSON 모듈 `import ... with { type: 'json' }` 사용)
- 게임 실행 중에는 외부 요청이 없습니다. 데이터와 이미지는 모두 프로젝트 안에 있어 오프라인에서도 동작합니다.

### 개발자 명령 (Node.js 22 이상)

| 명령 | 하는 일 |
|---|---|
| `npm test` | 알고리즘 A~I + 보고서 기준 + 전체 흐름 + 진화 자동 테스트 (87개) |
| `npm run validate` | 251종·기술·상성·스프라이트·출현표 데이터 검증 |
| `npm run simulate` | 시드 1~100 자동 게임 100판 + 전투 통계 |
| `npm run fetch-data` | PokéAPI에서 데이터·스프라이트를 다시 받고 출현표 재생성 (`.cache/`에 응답 보관) |

`.cache/`(약 115MB)는 데이터 수집용 캐시이므로 지워도 게임에는 영향이 없습니다. 다시 받을 때만 필요합니다.

## GitHub Pages 배포 (보고서 5쪽 "배포 예정")

이 폴더는 빌드 과정 없는 정적 사이트라서, 저장소 루트에 그대로 올리면 GitHub Pages에서 동작합니다.

1. 이 폴더를 GitHub 저장소로 push
2. Settings → Pages → Source: `Deploy from a branch`, Branch: `main` / `(root)`
3. `https://<계정>.github.io/<저장소>/`로 접속

- `.nojekyll`이 들어 있어 Jekyll 변환을 건너뜁니다.
- 경로가 모두 상대 경로라 `/<저장소>/` 하위 경로에서도 동작합니다. 로컬에서 하위 경로(`/rocket-mini/`)로 열어 처음부터 엔딩까지 플레이해 확인했습니다.
- **아직 실제로 배포하지 않았습니다.** 배포하면 포켓몬 스프라이트가 공개 배포되므로, 아래 저작권 안내를 먼저 확인하세요.

## 조작

- 마우스·터치 또는 키보드(Tab으로 이동, Enter/Space로 선택)
- 하단 메뉴: **본부**(진행) · **파티**(능력치·기술) · **명예의 전당** · **알고리즘**(A~I 입력값 넣어 보기)
- 배틀: 기술 버튼에 타입·위력·상성·예상 피해가 표시됩니다.
  - **교체**: 이번 턴을 소모합니다.
  - **자동 전투**: 승진전·레드전 이외의 배틀에서만 쓸 수 있습니다.
  - **연출 속도**: 보통/빠르게 전환
- 자동 저장: 행동 하나마다 저장되며, 새로고침 후 "이어하기"로 같은 장면(배틀 턴, 교체 대기, 전리품 후보)에서 이어집니다.
  - 저장 키: `rocket-mini:save:v1`(현재 판), `rocket-mini:ranking:v1`(명예의 전당)
  - 원본 게임 저장(`rocket-career-v2`)과 섞이지 않습니다.

## 게임 흐름

```
입단(꼬렛·아보·또가스·나옹 중 Lv.8 한 마리, 300원)
→ 본부: 현장 작전(배틀) 또는 합동 훈련(전원 Lv+2) — 활동 1회
→ 현장 승리: +100원, 수배도 +8, 파티 Lv+1 → C 강탈 판정 → 성공 시 D·E 판매/헌납/영입
→ F 사건 1개(예약 사건 우선, 없으면 룰렛)
→ 4회 뒤 G 연말 심사 → 기준 충족 시 승진전 → 승리하면 한 계급 상승
→ 비주기 격파 → 엔딩 → H 명예의 전당
```

## 알고리즘 A~I와 파일 위치

자세한 입력·처리·출력·테스트는 **[ALGORITHMS.md](ALGORITHMS.md)**에 있습니다.

| | 알고리즘 | 파일 | 설계 담당 (GDD 4·29쪽) |
|---|---|---|---|
| A | 턴제 배틀 | `src/game/battle.js` | 친구 |
| B | 전투 AI (그리디) | `src/game/battleAI.js` | 친구 |
| C | 강탈 성공 확률 | `src/game/steal.js` | 친구 |
| D | 포켓몬 전투력 평가 | `js/rules.js` — `calculatePokemonPower()`, `calculatePartyPower()` | 사용자 |
| E | 판매·헌납·영입 / 최솟값 탐색 | `src/game/disposal.js` | 친구 (판매 분기는 사용자 요청으로 추가) |
| F | 가중 랜덤 이벤트 | `js/events.js` — `selectEvent()` | 사용자 |
| G | 연말 승진 판정 | `js/rules.js` — `checkPromotion()`, `applyPromotionResult()` | 사용자 |
| H | 랭킹 정렬 | `src/game/ranking.js` | 사용자 |
| I | 게임 상태 관리 | `src/game/state.js`, `src/game/storage.js` | 사용자 |

### 코드 작성 주체 (정직 표기)

위 표의 "담당"은 GDD에 적힌 **알고리즘 설계 분담**입니다. 코드를 누가 작성했는지와는 다릅니다.

- **이 저장소의 코드·데이터 수집 도구·테스트·문서는 모두 AI(Claude Code)가 2026-11-24~26에 생성했습니다.** 팀의 GDD와 작업 지시서가 그 기준입니다.
- 학생이 직접 작성하거나 수정한 부분은 아직 없습니다. 앞으로 수정하면 아래 표에 실제 내역대로 기록하세요.

| 날짜 | 수정한 사람 | 파일 / 함수 | 내용 |
|---|---|---|---|
| 2026-11-24 | AI (Claude Code) | 프로젝트 전체 | 최초 생성 (Git 커밋 `6cad796`) |
| 2026-11-26 | AI (Claude Code) | `src/game/party.js`, `tools/build-evolutions.mjs`, `src/data/pokemon.json` | **보고서 제출 후 추가 기능**: 레벨 진화 (사용자 요청, [DESIGN_NOTES 5장](docs/DESIGN_NOTES.md#5-보고서-제출-후-추가-기능--레벨-진화-2026-11-26)) |
| 2026-11-26 | AI (Claude Code) | `js/rules.js`, `js/events.js`, `src/game/state.js`, `src/game/disposal.js`, UI·테스트·문서 | 제출 보고서 기준 정렬: D·G를 `js/rules.js`, F를 `js/events.js`로 옮기고 보고서의 함수 이름으로 통일 ([docs/REPORT-ALIGNMENT.md](docs/REPORT-ALIGNMENT.md)) |

제출 보고서 6항에는 "D·F·G는 내가 직접 설계하고 JavaScript 코드로 구현했다"고 적혀 있습니다.
- 설계(공식·순서·기준)는 GDD에 학생 설계로 기록된 내용입니다.
- 이 저장소의 D·F·G **코드**는 위 표처럼 AI가 작성했습니다.
- 학생이 직접 작성한 코드가 다른 곳에 있다면, 그 사실은 이 저장소 기록과 별도로 관리하세요.

## 폴더 구조

```
rocket-mini/
├─ index.html                 진입 HTML
├─ js/                        보고서에 적힌 위치: rules.js(D 전투력 · G 승진 판정) · events.js(F 사건 선택)
├─ src/
│  ├─ main.js                 입력 처리 → dispatch → 저장 → 화면 갱신
│  ├─ game/                   게임 규칙 (DOM 없음, Node에서 테스트 가능)
│  │  ├─ battle.js  A   battleAI.js  B   steal.js  C
│  │  ├─ disposal.js  E   ranking.js  H
│  │  ├─ state.js  I   storage.js  I(저장)
│  │  └─ data.js · rng.js(시드 난수) · party.js(개체·성장) · encounter.js(상대 편성)
│  ├─ ui/                     screens.js · battleView.js · components.js · devView.js
│  ├─ data/                   pokemon.json · moves.json · types.json · encounters.json · learnsets.json(전체 습득 기록)
│  └─ styles/game.css
├─ public/assets/             pokemon/{1..251}/front.png·back.png · trainers/ · ui/ · sources.json
├─ tests/                     A~I 테스트 (node:test)
├─ tools/                     fetch-pokeapi · build-encounters · validate-data · simulate · bot · serve
└─ docs/                      TEST_REPORT.md · DESIGN_NOTES.md · 시뮬레이션 원본 출력
```

## 개발 단계 (6단계)

GSD 같은 별도 관리 도구를 쓰면 단계가 지나치게 늘어나서, 지시서의 6단계를 이 목록으로만 관리했습니다.

- [x] STEP 1 프로젝트 생성 및 기본 UI (Kickru풍: 800px 컬럼, 연회색 배경, 흰 카드, 계급 진행 표시, 하단 메뉴)
- [x] STEP 2 포켓몬 251종 데이터와 스프라이트 수집 (`npm run validate` 문제 0건)
- [x] STEP 3 알고리즘 A~E 구현 및 배틀 연결
- [x] STEP 4 알고리즘 F~I 구현 및 게임 전체 연결
- [x] STEP 5 승진전, 특별 사건, 비주기 엔딩
- [x] STEP 6 테스트(62/62, 2026-11-26 보고서 정렬 후 78/78), 시뮬레이션(200판 모두 클리어), 브라우저 플레이, 오류 수정 → [docs/TEST_REPORT.md](docs/TEST_REPORT.md)

## 설계서와 다르게 처리한 부분

오타 수정(예: 빠진 빼기 기호, "냐옹"→"나옹")과 밸런스 조정(계급별 적 레벨 상한, 비주기 레벨 −3)은 알고리즘 변경과 구분해 **[docs/DESIGN_NOTES.md](docs/DESIGN_NOTES.md)**에 기록했습니다.

## 알려진 한계

- 이번 버전 단순화
  - 명중·급소·PP·원작 부가효과(상태이상 등)는 계산하지 않습니다(화면에 "미적용"으로 표시).
  - 특수 규칙 기술 444개는 장착할 수 없습니다.
  - 진화는 레벨 진화만 있습니다(돌·교환·친밀도 진화도 레벨로 바꿈). 진화를 취소할 수는 없습니다.
- 데이터
  - 기술 수치는 현재 PokéAPI 값이고, 상성표는 현재 세대 기준입니다(강철의 고스트·악 반감 없음).
  - 단데기·딱충이·메타몽·안농·마자용·루브도는 구현 기술이 없어 전투에 나오지 않습니다.
  - 일부 포켓몬은 1·2세대 습득 기록상 구현 기술이 1~2개뿐입니다.
- 이미지
  - 핸섬 전용 이미지가 없어 경찰관 이미지를 씁니다.
  - 일반 현장 트레이너는 이미지 없이 이름만 표시합니다.
- 기타
  - 알고리즘 C는 비출전 포켓몬을 포함하므로, 파티가 클수록 강탈 확률이 높아집니다(설계대로 유지, 보고서에 영향 기록).
  - 사람의 실제 플레이 시간은 측정하지 않았습니다.

## 자료 출처와 저작권

- 데이터: [PokéAPI](https://pokeapi.co/) v2 (수집일 2026-11-24)
- 포켓몬 스프라이트: [PokeAPI/sprites](https://github.com/PokeAPI/sprites) — 4세대 하트골드·소울실버
- 트레이너 스프라이트: [Pokémon Showdown](https://play.pokemonshowdown.com/sprites/trainers/)
- 자체 제작: `public/assets/ui/placeholder.svg`(이미지 대체), `icon.svg`
- 화면 구성 참고: [kickru.com](https://kickru.com/)의 레이아웃 아이디어만 참고했고, 화면·코드·이미지는 가져오지 않았습니다.

포켓몬과 관련 이미지·명칭의 저작권은 Nintendo / Creatures Inc. / GAME FREAK inc.에 있습니다. 위 저장소들은 이미지를 모아 제공할 뿐 재배포 권한을 주지 않습니다.
이 프로젝트는 **학교 수행평가용 비상업 로컬 시연**만을 전제로 하며, 외부 배포 가능 여부는 확인하지 않았습니다. 웹에 공개 배포하지 마세요.
파일별 원본 URL은 `public/assets/sources.json`에 있습니다.
