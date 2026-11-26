// 진화 데이터 생성 도구 (2026-11-26 추가, 보고서 제출 후 추가 기능)
// PokéAPI evolution-chain을 읽어 src/data/pokemon.json 각 종에 evolution = { level, targets, kind } 를 붙인다.
//
// 이번 게임의 진화 규칙: 모든 진화를 "레벨 진화"로 통일한다.
//   1) 원작이 레벨 진화면 원작 레벨 (배루키처럼 레벨 + 다른 조건이면 그 레벨)
//   2) 돌·통신교환·친밀도 등 레벨이 없는 진화는 아래 레벨로 바꾼다
//        - 베이비 포켓몬(피츄·삐·삐삐삐·토게피 등)의 진화: Lv.15
//        - 첫 단계 포켓몬의 진화(피카츄→라이츄, 이브이, 롱스톤→강철톤 등): Lv.30
//        - 두 번째 단계 포켓몬의 진화(윤겔라→후딘, 골뱃→크로뱃 등): Lv.36
//      (베이비는 단계 수에 넣지 않는다. 예: 피츄→피카츄→라이츄 에서 피카츄는 첫 단계)
//   3) 진화 갈래가 여럿이면 같은 레벨에서 갈래 중 하나를 균등 확률로 무작위 선택
//        (이브이 5종 각 1/5, 배루키 3종 각 1/3, 냄새꼬·수륙챙이·야돈 각 1/2)
//      갈래 중 원작 레벨 진화가 있으면 그 레벨을 공통으로 쓴다(야돈 37).
//   4) 1~251번 사이의 진화만 쓴다(리피아·글레이시아·님피아 등 3세대 이후 진화체 제외).
// 실행: node tools/build-evolutions.mjs  (응답은 .cache/에 보관)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache', 'pokeapi');
const DATA = path.join(ROOT, 'src', 'data', 'pokemon.json');
export const CONVERTED_LEVEL = { baby: 15, first: 30, second: 36 };

const idFromUrl = (u) => Number(u.split('/').filter(Boolean).pop());

async function getJson(url) {
  const rel = url.replace('https://pokeapi.co/api/v2/', '').replace(/[/?=&]+/g, '_').replace(/_$/, '');
  const file = path.join(CACHE, rel + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let i = 1; i <= 4; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'rocket-mini-school-project/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      fs.writeFileSync(file, JSON.stringify(json));
      return json;
    } catch (e) {
      if (i === 4) throw e;
      await new Promise((r) => setTimeout(r, 500 * i));
    }
  }
}

/** 원작 진화 조건 요약 (레벨이면 숫자, 아니면 null) */
function originalLevel(details) {
  const levels = details.filter((d) => d.trigger?.name === 'level-up' && d.min_level).map((d) => d.min_level);
  return levels.length ? Math.min(...levels) : null;
}
function methodText(details) {
  const d = details[0] || {};
  if (d.trigger?.name === 'level-up' && d.min_level) return d.relative_physical_stats != null ? '레벨+능력치 비교' : '레벨';
  if (d.trigger?.name === 'use-item') return `돌(${d.item?.name})`;
  if (d.trigger?.name === 'trade') return d.held_item ? `통신교환(${d.held_item.name})` : '통신교환';
  if (d.min_happiness) return '친밀도';
  return d.trigger?.name ?? '?';
}

async function main() {
  const species = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const byId = new Map(species.map((s) => [s.id, s]));
  const chainUrls = new Set();
  const isBaby = new Map();
  for (const s of species) {
    const sp = JSON.parse(fs.readFileSync(path.join(CACHE, `pokemon-species_${s.id}.json`), 'utf8'));
    chainUrls.add(sp.evolution_chain.url);
    isBaby.set(s.id, sp.is_baby);
  }
  const rows = [];
  for (const url of chainUrls) {
    const chain = (await getJson(url)).chain;
    // 체인 시작이 252번 이후 종이면(핑복·마임주니어·꼬지지 등 4세대 베이비) 베이비로 본다
    const rootId = idFromUrl(chain.species.url);
    const rootBaby = rootId > 251 ? true : isBaby.get(rootId);
    const walk = (node, depth) => {
      const from = idFromUrl(node.species.url);
      const branches = node.evolves_to
        .map((e) => ({ to: idFromUrl(e.species.url), details: e.evolution_details }))
        .filter((b) => b.to <= 251 && from <= 251);
      if (branches.length) {
        const known = branches.map((b) => originalLevel(b.details)).filter((x) => x != null);
        let level;
        let kind;
        if (known.length) {
          level = Math.max(...known);
          kind = branches.every((b) => originalLevel(b.details) != null) && branches.length === 1 && methodText(branches[0].details) === '레벨' ? 'original' : 'converted';
        } else {
          const stage = depth - (rootBaby ? 1 : 0); // 베이비는 단계에서 제외
          level = isBaby.get(from) ? CONVERTED_LEVEL.baby : stage <= 0 ? CONVERTED_LEVEL.first : CONVERTED_LEVEL.second;
          kind = 'converted';
        }
        byId.get(from).evolution = { level, targets: branches.map((b) => b.to), kind };
        rows.push({ from, level, kind, branches: branches.map((b) => ({ to: b.to, original: methodText(b.details) })) });
      }
      for (const e of node.evolves_to) walk(e, depth + 1);
    };
    walk(chain, 0);
  }
  for (const s of species) if (!s.evolution) s.evolution = null;
  fs.writeFileSync(DATA, JSON.stringify(species));

  rows.sort((a, b) => a.from - b.from);
  const name = (id) => byId.get(id).name;
  const converted = rows.filter((r) => r.kind !== 'original');
  console.log(`진화 가능한 종 ${rows.length}종 (원작 레벨 그대로 ${rows.length - converted.length} · 규칙으로 바꿈 ${converted.length}) · 갈래 진화 ${rows.filter((r) => r.branches.length > 1).length}종`);
  for (const r of converted) {
    console.log(`  ${name(r.from)} Lv.${r.level} → ${r.branches.map((b) => `${name(b.to)}(원작: ${b.original})`).join(' / ')}${r.branches.length > 1 ? `  [무작위 1/${r.branches.length}]` : ''}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
