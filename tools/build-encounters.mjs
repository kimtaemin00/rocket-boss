// 출현표(src/data/encounters.json) 생성 도구
// - 현장 작전: 계급별로 "기본 점수(D 알고리즘의 기본 점수)" 구간에 드는 종을 출현 후보로 둔다.
//   PDF 23쪽 예시 종(꼬렛·아보·또가스·나옹·주뱃 / 레트라·골뱃·또가스·아보)은 해당 계급에 반드시 포함한다.
// - 전설·환상 포켓몬은 현장에 나오지 않고 전용 사건에서만 등장한다.
// - 1·2세대 습득 기록에 구현된 피해 기술이 하나도 없는 종은 전투가 불가능하므로 제외한다.
// - 트레이너 편성은 PDF 16·23쪽 표를 그대로 옮겼다.
// 실행: node tools/build-encounters.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/pokemon.json'), 'utf8'));
const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/moves.json'), 'utf8'));

const score = (p) => p.base.hp + 2 * p.base.atk + p.base.def + p.base.spe;
const canBattle = (p) => p.levelUpMoves.some(([m]) => M[m].usable) || p.machineMoves.some((m) => M[m].usable);
const eligible = P.filter((p) => !p.isLegendary && !p.isMythical && canBattle(p));
const excluded = P.filter((p) => !canBattle(p)).map((p) => ({ id: p.id, name: p.name }));

const BANDS = [
  { rank: 'D', min: 0, max: 270, must: [19, 23, 109, 52, 41] },
  { rank: 'C', min: 220, max: 320, must: [19, 23, 109, 52, 41] },
  { rank: 'B', min: 280, max: 380, must: [20, 42, 109, 23] },
  { rank: 'A', min: 330, max: 430, must: [20, 42, 109, 23] },
  { rank: 'S', min: 380, max: 480, must: [20, 42, 109, 23] },
];
const RARE = [
  { min: 300, max: 380 }, { min: 350, max: 430 }, { min: 400, max: 470 }, { min: 440, max: 500 }, { min: 480, max: 540 },
];

const field = BANDS.map((b, i) => {
  const common = new Set(b.must);
  for (const p of eligible) if (score(p) >= b.min && score(p) <= b.max) common.add(p.id);
  const rare = eligible.filter((p) => score(p) >= RARE[i].min && score(p) <= RARE[i].max && !common.has(p.id)).map((p) => p.id);
  return { rank: b.rank, scoreRange: [b.min, b.max], common: [...common].sort((a, c) => a - c), rare };
});

const encounters = {
  note: '현장 출현표는 tools/build-encounters.mjs 로 생성. 트레이너 편성은 GDD 16·23쪽.',
  field: {
    rareChance: 0.1,
    // PDF 23쪽: 선두 레벨 = 최소(65, 5 + 내림(누적 활동 번호 × 0.9) + 현재 계급 번호)
    levelCap: 65,
    // 밸런스 조정(알고리즘 변경 아님): PDF 23쪽 "특정 계급이 오래 막히면 해당 계급 적 레벨부터 조정" 규칙에 따라
    // 계급별 상한을 둔다. 공식 값이 상한보다 낮으면 공식 값을 그대로 쓴다. 시뮬레이션 결과는 docs/TEST_REPORT.md
    levelCapByRank: [9, 14, 19, 24, 30],
    // 경찰·핸섬(꼬렛/골뱃 Lv.6+활동번호, 최대 55)에도 같은 취지로 계급별 상한 + 3을 적용
    eventLevelBonus: 3,
    twoMonFromRank: 2, // B급(번호 2)부터 2마리, 둘째는 선두와 다른 종 · 선두보다 2레벨 낮음
    trainerClasses: ['반바지 꼬마', '짧은치마', '곤충채집소년', '등산가', '낚시꾼', '아가씨', '이과계 남자', '태권왕'],
    ranks: field,
  },
  excludedFromBattle: excluded,
  trainers: {
    seniorGrunt: { name: '선임 대원', sprite: 'senior', ai: 'normal', team: [[19, 10]] },
    fieldLeader: { name: '현장 조장', sprite: 'leader', ai: 'normal', team: [[20, 15]] },
    petrel: { name: '람다', sprite: 'petrel', ai: 'normal', team: [[42, 20], [41, 18]] },
    archer: { name: '아폴로', sprite: 'archer', ai: 'boss', team: [[109, 30], [20, 28]] },
    // 밸런스 조정: GDD 23쪽 원안 니드킹 Lv.40 → 레트라 Lv.38 → 골뱃 Lv.38 (시뮬레이션 승률 42%로 너무 높은 벽)
    giovanni: { name: '비주기', sprite: 'giovanni', ai: 'boss', team: [[34, 37], [20, 35], [42, 35]], original: [[34, 40], [20, 38], [42, 38]] },
    police: { name: '경찰관', sprite: 'police', ai: 'normal', species: 19 },
    looker: { name: '수사관 핸섬', sprite: 'looker', ai: 'normal', species: 42 },
    ash: { name: '지우', sprite: 'ash', ai: 'normal', species: 25 },
    red: { name: '레드', sprite: 'red', ai: 'boss', team: [[25, 48], [20, 46]] },
    silphGuard: { name: '실프 경비원', sprite: 'scientist', ai: 'normal', team: [[109, 18]] },
    silphVeteran: { name: '실프 베테랑 경비원', sprite: 'scientist', ai: 'normal', team: [[42, 23]] },
  },
  legends: { candidates: [243, 244, 245], level: 32 },
};

fs.writeFileSync(path.join(ROOT, 'src/data/encounters.json'), JSON.stringify(encounters, null, 1));
for (const r of field) console.log(r.rank, 'common', r.common.length, 'rare', r.rare.length);
console.log('전투 제외:', excluded.map((e) => e.id + e.name).join(', '));
