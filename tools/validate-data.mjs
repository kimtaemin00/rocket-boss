// 게임 데이터 검증 (GDD 25·27쪽 검증 규칙)
// 실행: node tools/validate-data.mjs   → 문제가 있으면 종료 코드 1
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPECIES, MOVES, TYPES, ENCOUNTERS, defaultMoves } from '../src/game/data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const learnsets = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/learnsets.json'), 'utf8'));
const sources = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/sources.json'), 'utf8'));

// 1) 종 ID는 정확히 1~251
const ids = [...SPECIES.keys()].sort((a, b) => a - b);
if (ids.length !== 251 || ids.some((id, i) => id !== i + 1)) problems.push('종 ID가 1~251의 정확한 집합이 아님');

// 2) 종 데이터: 이름·타입·4종족값·기술 참조·스프라이트 파일
let spriteSets = {};
let fullLearnEntries = 0;
for (const sp of SPECIES.values()) {
  if (!sp.name || !sp.nameEn) problems.push(`#${sp.id} 이름 누락`);
  if (!TYPES.chart[sp.gameType]) problems.push(`#${sp.id} 주 타입 ${sp.gameType} 상성표에 없음`);
  for (const k of ['hp', 'atk', 'def', 'spe']) if (!Number.isInteger(sp.base[k]) || sp.base[k] <= 0) problems.push(`#${sp.id} 종족값 ${k} 이상`);
  for (const [m] of sp.levelUpMoves) if (!MOVES[m]) problems.push(`#${sp.id} 레벨업 기술 참조 누락 ${m}`);
  for (const m of sp.machineMoves) if (!MOVES[m]) problems.push(`#${sp.id} 기술머신 참조 누락 ${m}`);
  const full = learnsets[sp.id] || [];
  fullLearnEntries += full.length;
  for (const [m] of full) if (!MOVES[m]) problems.push(`#${sp.id} 전체 습득 기록 참조 누락 ${m}`);
  for (const side of ['front', 'back']) {
    const rel = sp.sprite?.[side];
    if (!rel) problems.push(`#${sp.id} ${side} 스프라이트 경로 없음`);
    else if (!fs.existsSync(path.join(ROOT, 'public', rel))) problems.push(`#${sp.id} ${side} 파일 없음 ${rel}`);
  }
  spriteSets[sp.sprite?.set] = (spriteSets[sp.sprite?.set] || 0) + 1;
}

// 2-1) 진화(레벨 진화): 대상은 1~251, 레벨 1~100, 대상 종이 실제로 존재
let evoCount = 0;
let branchCount = 0;
for (const sp of SPECIES.values()) {
  const e = sp.evolution;
  if (e === undefined) { problems.push(`#${sp.id} evolution 필드 없음 (tools/build-evolutions.mjs 실행 필요)`); continue; }
  if (!e) continue;
  evoCount++;
  if (e.targets.length > 1) branchCount++;
  if (!(e.level >= 1 && e.level <= 100)) problems.push(`#${sp.id} 진화 레벨 이상 ${e.level}`);
  for (const t of e.targets) if (!SPECIES.has(t) || t > 251) problems.push(`#${sp.id} 진화 대상 ${t} 없음`);
}

// 3) 기술: 전체 카탈로그와 장착 가능 기술
const moveList = Object.values(MOVES);
const usable = moveList.filter((m) => m.usable);
for (const m of usable) {
  if (!(m.power > 0)) problems.push(`장착 가능 기술 ${m.key} 위력 없음`);
  if (!TYPES.chart[m.type]) problems.push(`장착 가능 기술 ${m.key} 타입 없음`);
}
if (sources.data.moveCount !== sources.data.moveListCount) problems.push(`기술 수 ${sources.data.moveCount} ≠ 목록 count ${sources.data.moveListCount}`);

// 4) 상성표: 17×17, 값은 0/0.5/1/2
const types = Object.keys(TYPES.chart);
for (const a of types) for (const d of types) if (![0, 0.5, 1, 2].includes(TYPES.chart[a][d])) problems.push(`상성 ${a}→${d} 값 이상`);

// 5) 출현표·트레이너: 종이 존재하고 전투 가능한 기술이 있어야 함
const canBattle = (id, lv) => defaultMoves(id, lv).length > 0;
for (const r of ENCOUNTERS.field.ranks) for (const id of [...r.common, ...r.rare]) {
  if (!SPECIES.has(id)) problems.push(`출현표 ${r.rank} 없는 종 ${id}`);
  else if (!canBattle(id, 5)) problems.push(`출현표 ${r.rank} #${id} 기술 없음`);
}
for (const [key, t] of Object.entries(ENCOUNTERS.trainers)) {
  const team = t.team ?? [[t.species, 30]];
  for (const [id, lv] of team) if (!canBattle(id, lv)) problems.push(`트레이너 ${key} #${id} 기술 없음`);
}
const noMoves = [...SPECIES.values()].filter((s) => !canBattle(s.id, 50)).map((s) => `#${s.id} ${s.name}`);

console.log(`포켓몬 ${SPECIES.size}종 (ID 1~251) · 스프라이트 세트 ${JSON.stringify(spriteSets)}`);
console.log(`기술 카탈로그 ${moveList.length}개 (PokéAPI 목록 count ${sources.data.moveListCount}) · 전투 장착 가능 ${usable.length}개 · 제외 ${moveList.length - usable.length}개`);
console.log(`레벨 진화 ${evoCount}종 (갈래 진화 ${branchCount}종)`);
console.log(`전체 습득 기록 ${fullLearnEntries}건 · 타입 ${types.length}종 상성표`);
console.log(`현장 출현표: ${ENCOUNTERS.field.ranks.map((r) => `${r.rank} ${r.common.length}+희귀${r.rare.length}`).join(' · ')}`);
console.log(`구현 기술이 없어 전투에 나오지 않는 종: ${noMoves.join(', ') || '없음'}`);
if (problems.length) {
  console.log(`\n문제 ${problems.length}건`);
  console.log(problems.slice(0, 50).join('\n'));
  process.exit(1);
}
console.log('\n검증 통과: 문제 0건');
