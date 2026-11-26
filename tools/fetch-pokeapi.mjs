// 개발용 데이터 수집기 (게임 실행 중에는 사용하지 않음)
// PokéAPI v2에서 1~251번 포켓몬, 전체 기술, 타입 상성을 받아
// src/data/*.json 으로 정리하고, 스프라이트를 public/assets 에 내려받는다.
//
// 실행: node tools/fetch-pokeapi.mjs        (데이터 + 스프라이트)
//       node tools/fetch-pokeapi.mjs --no-sprites
//
// 받은 응답은 .cache/ 에 보관하므로 두 번째 실행부터는 네트워크를 거의 쓰지 않는다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://pokeapi.co/api/v2/';
const CACHE = path.join(ROOT, '.cache', 'pokeapi');
const DATA = path.join(ROOT, 'src', 'data');
const ASSETS = path.join(ROOT, 'public', 'assets');
const WITH_SPRITES = !process.argv.includes('--no-sprites');
const TODAY = new Date().toISOString().slice(0, 10);

// 1·2세대 버전 그룹: 장착 가능한 기술은 이 버전들의 습득 기록에서만 고른다.
const GEN12_VERSION_GROUPS = ['red-blue', 'yellow', 'gold-silver', 'crystal'];

// 피해 기술이지만 A 공식만으로는 원작과 다르게 동작하는 기술.
// (충전/반동 턴, 자폭, 연속 턴 고정, 위력 변동, 고정 피해, 조임 등)
// 이 기술들은 카탈로그에는 남기고 전투 장착 후보에서는 제외한다.
const SPECIAL_MECHANIC = {
  'hyper-beam': '다음 턴 반동(행동 불가)', 'solar-beam': '1턴 충전', 'sky-attack': '1턴 충전',
  'razor-wind': '1턴 충전', 'skull-bash': '1턴 충전', 'fly': '1턴 공중 대기', 'dig': '1턴 땅속 대기',
  'self-destruct': '사용자 기절', 'explosion': '사용자 기절', 'thrash': '여러 턴 고정 후 혼란',
  'outrage': '여러 턴 고정 후 혼란', 'petal-dance': '여러 턴 고정 후 혼란', 'rollout': '연속 사용 시 위력 증가',
  'fury-cutter': '연속 사용 시 위력 증가', 'rage': '분노 상태', 'false-swipe': 'HP 1 남김',
  'future-sight': '2턴 뒤 공격', 'beat-up': '파티 수만큼 공격', 'pursuit': '교체 시 2배',
  'present': '무작위 위력/회복', 'magnitude': '무작위 위력', 'return': '친밀도 위력',
  'frustration': '친밀도 위력', 'hidden-power': '개체값 타입·위력', 'triple-kick': '3회 증가 공격',
  'rapid-spin': '장판 제거', 'thief': '도구 훔치기', 'dream-eater': '잠든 상대에게만',
  'snore': '잠든 상태에서만', 'struggle': '기술이 없을 때만', 'wrap': '여러 턴 조임',
  'bind': '여러 턴 조임', 'fire-spin': '여러 턴 조임', 'clamp': '여러 턴 조임', 'whirlpool': '여러 턴 조임',
  'jump-kick': '빗나가면 반동', 'high-jump-kick': '빗나가면 반동', 'low-kick': '몸무게 위력',
  'swift': '반드시 명중(명중 판정 없음과 동일하나 원작 효과 표기)', 'sonic-boom': '고정 피해',
  'dragon-rage': '고정 피해', 'seismic-toss': '레벨 고정 피해', 'night-shade': '레벨 고정 피해',
  'super-fang': 'HP 절반', 'psywave': '무작위 고정 피해', 'counter': '받은 피해 반사',
  'mirror-coat': '받은 피해 반사', 'bide': '참았다가 반사', 'flail': 'HP 비례 위력',
  'reversal': 'HP 비례 위력', 'spit-up': '비축 비례', 'endeavor': 'HP 맞춤', 'pay-day': '돈 획득(미구현)',
  'mirror-move': '상대 기술 복사', 'metronome': '무작위 기술', 'sky-uppercut': '공중 상대 명중',
  'twister': '공중 상대 2배', 'gust': '공중 상대 2배', 'earthquake': '땅속 상대 2배',
  'stomp': '작아진 상대 2배', 'smelling-salts': '마비 상대 2배',
};
// swift/gust/twister/earthquake/stomp: 위치·상태 조건부 배율만 다르고 기본 피해는 일반 기술과 같다.
// 이번 버전에는 공중/땅속 상태가 없어서 조건이 절대 발생하지 않으므로 일반 피해 기술로 허용한다.
const HARMLESS_CONDITIONAL = new Set(['swift', 'gust', 'twister', 'earthquake', 'stomp', 'smelling-salts', 'sky-uppercut']);

const ALLOWED_META = new Set(['damage', 'damage-ailment', 'damage-lower', 'damage-raise', 'damage-heal']);

const AILMENT_KO = {
  paralysis: '마비', burn: '화상', freeze: '얼음', poison: '독', sleep: '잠듦', confusion: '혼란',
  trap: '조임', 'leech-seed': '씨뿌리기', infatuation: '헤롱헤롱', nightmare: '악몽', 'no-type-immunity': '면역 무시',
};

fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(DATA, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  const rel = url.replace(API, '').replace(/[/?=&]+/g, '_').replace(/_$/, '') || 'root';
  const file = path.join(CACHE, rel + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'rocket-mini-school-project/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      fs.writeFileSync(file, JSON.stringify(json));
      return json;
    } catch (e) {
      lastErr = e;
      await sleep(500 * attempt);
    }
  }
  throw new Error(`요청 실패 ${url}: ${lastErr?.message}`);
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  const failures = [];
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      try { out[idx] = await fn(items[idx], idx); } catch (e) { failures.push({ item: items[idx], error: e.message }); }
    }
  }
  await Promise.all(Array.from({ length: size }, worker));
  return { out, failures };
}

async function listAll(resource) {
  let url = `${API}${resource}/?limit=100&offset=0`;
  const results = [];
  let count = 0;
  while (url) {
    const page = await getJson(url);
    count = page.count;
    results.push(...page.results);
    url = page.next;
  }
  const unique = [...new Map(results.map((r) => [r.url, r])).values()];
  return { count, results: unique };
}

const idFromUrl = (u) => Number(u.split('/').filter(Boolean).pop());
const nameIn = (names, lang) => names?.find((n) => n.language.name === lang)?.name ?? null;

function gen2Types(pokemon) {
  // past_types 항목은 "해당 세대까지는 이 타입이었다"는 뜻이다.
  // 2세대 이상을 덮는 항목 중 가장 이른 세대를 고르면 2세대 당시 타입이 된다.
  const genNum = (g) => ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix'].indexOf(g.split('-')[1]) + 1;
  const candidates = (pokemon.past_types || [])
    .map((p) => ({ gen: genNum(p.generation.name), types: p.types }))
    .filter((p) => p.gen >= 2)
    .sort((a, b) => a.gen - b.gen);
  const src = candidates.length ? candidates[0].types : pokemon.types;
  return [...src].sort((a, b) => a.slot - b.slot).map((t) => t.type.name);
}

async function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return true;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 404) return false;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 50 || buf[0] !== 0x89) throw new Error('PNG 아님');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      return true;
    } catch (e) {
      if (attempt === 3) return false;
      await sleep(400 * attempt);
    }
  }
  return false;
}

async function main() {
  console.log('1) 타입 수집');
  const typeList = await listAll('type');
  const { out: typeDetails } = await pool(typeList.results, 6, (t) => getJson(t.url));
  const GAME_TYPES = typeDetails.filter((t) => t && t.id <= 18 && t.name !== 'fairy').map((t) => t.name);
  const chart = {};
  const typeNames = {};
  for (const t of typeDetails) {
    if (!t || !GAME_TYPES.includes(t.name)) continue;
    typeNames[t.name] = nameIn(t.names, 'ko') || t.name;
    chart[t.name] = {};
    for (const d of GAME_TYPES) chart[t.name][d] = 1;
    for (const x of t.damage_relations.double_damage_to) if (chart[t.name][x.name] !== undefined) chart[t.name][x.name] = 2;
    for (const x of t.damage_relations.half_damage_to) if (chart[t.name][x.name] !== undefined) chart[t.name][x.name] = 0.5;
    for (const x of t.damage_relations.no_damage_to) if (chart[t.name][x.name] !== undefined) chart[t.name][x.name] = 0;
  }

  console.log('2) 포켓몬 1~251 수집');
  const ids = Array.from({ length: 251 }, (_, i) => i + 1);
  const { out: speciesList, failures: sf } = await pool(ids, 8, (id) => getJson(`${API}pokemon-species/${id}/`));
  if (sf.length) throw new Error('종 수집 실패: ' + JSON.stringify(sf));
  const { out: pokemonList, failures: pf } = await pool(speciesList, 8, (s) => {
    const def = s.varieties.find((v) => v.is_default);
    return getJson(def.pokemon.url);
  });
  if (pf.length) throw new Error('개체 수집 실패: ' + JSON.stringify(pf));

  console.log('3) 전체 기술 수집');
  const moveList = await listAll('move');
  const { out: moveDetails, failures: mf } = await pool(moveList.results, 10, (m) => getJson(m.url));
  if (mf.length) console.warn('기술 수집 실패:', mf);

  const moves = {};
  for (const m of moveDetails) {
    if (!m) continue;
    const meta = m.meta || {};
    const metaCat = meta.category?.name ?? null;
    let usable = true;
    let reason = null;
    if (!['physical', 'special'].includes(m.damage_class?.name)) { usable = false; reason = '변화 기술(피해 없음)'; }
    else if (m.power == null || m.power <= 0) { usable = false; reason = '위력 값 없음(특수 계산)'; }
    else if (!GAME_TYPES.includes(m.type.name)) { usable = false; reason = `게임에서 쓰지 않는 타입(${m.type.name})`; }
    else if (meta.min_hits != null) { usable = false; reason = `연속 공격 ${meta.min_hits}~${meta.max_hits}회`; }
    else if (SPECIAL_MECHANIC[m.name] && !HARMLESS_CONDITIONAL.has(m.name)) { usable = false; reason = SPECIAL_MECHANIC[m.name]; }
    else if (metaCat && !ALLOWED_META.has(metaCat)) { usable = false; reason = `특수 분류(${metaCat})`; }

    // 이번 버전에서 적용하지 않는 원작 부가 효과를 사용자에게 그대로 알린다.
    const ignored = [];
    if (usable) {
      if (meta.ailment && meta.ailment.name !== 'none' && meta.ailment_chance > 0) ignored.push(`${AILMENT_KO[meta.ailment.name] || meta.ailment.name} ${meta.ailment_chance}%`);
      else if (meta.ailment && meta.ailment.name !== 'none' && metaCat === 'damage-ailment') ignored.push(AILMENT_KO[meta.ailment.name] || meta.ailment.name);
      if (meta.flinch_chance > 0) ignored.push(`풀죽음 ${meta.flinch_chance}%`);
      if (m.stat_changes?.length && (meta.stat_chance > 0 || metaCat === 'damage-lower' || metaCat === 'damage-raise')) ignored.push(`능력치 변화${meta.stat_chance ? ' ' + meta.stat_chance + '%' : ''}`);
      if (meta.crit_rate > 0) ignored.push('급소율 증가');
      if (m.accuracy != null && m.accuracy < 100) ignored.push(`명중률 ${m.accuracy}%`);
      if (SPECIAL_MECHANIC[m.name] && HARMLESS_CONDITIONAL.has(m.name)) ignored.push(SPECIAL_MECHANIC[m.name]);
    }
    const flavorKo = [...(m.flavor_text_entries || [])].reverse().find((f) => f.language.name === 'ko')?.flavor_text?.replace(/\s+/g, ' ') ?? null;
    moves[m.id] = {
      id: m.id,
      key: m.name,
      name: nameIn(m.names, 'ko') || nameIn(m.names, 'en') || m.name,
      nameEn: nameIn(m.names, 'en') || m.name,
      type: m.type.name,
      category: m.damage_class?.name ?? null,
      power: m.power,
      accuracy: m.accuracy,
      pp: m.pp,
      priority: m.priority,
      generation: m.generation?.name ?? null,
      drain: meta.drain ?? 0,
      metaCategory: metaCat,
      effect: m.effect_entries?.find((e) => e.language.name === 'en')?.short_effect?.replace(/\$effect_chance/g, String(m.effect_chance ?? '')) ?? null,
      flavorKo,
      usable,
      reason,
      ignoredEffects: ignored,
    };
  }

  console.log('4) 포켓몬 데이터 정리');
  const species = [];
  const learnsets = {};
  const problems = [];
  for (let i = 0; i < 251; i++) {
    const s = speciesList[i];
    const p = pokemonList[i];
    const stat = (n) => p.stats.find((x) => x.stat.name === n)?.base_stat;
    const base = { hp: stat('hp'), atk: stat('attack'), def: stat('defense'), spe: stat('speed') };
    if (Object.values(base).some((v) => typeof v !== 'number')) problems.push(`#${s.id} 종족값 누락`);
    const full = [];
    const levelUp = new Map();
    const machine = new Set();
    for (const entry of p.moves) {
      const moveId = idFromUrl(entry.move.url);
      if (!moves[moveId]) problems.push(`#${s.id} 기술 참조 누락 ${entry.move.name}`);
      for (const v of entry.version_group_details) {
        full.push([moveId, v.version_group.name, v.move_learn_method.name, v.level_learned_at]);
        if (!GEN12_VERSION_GROUPS.includes(v.version_group.name)) continue;
        if (v.move_learn_method.name === 'level-up') {
          const prev = levelUp.get(moveId);
          if (prev == null || v.level_learned_at < prev) levelUp.set(moveId, v.level_learned_at);
        } else if (v.move_learn_method.name === 'machine') {
          machine.add(moveId);
        }
      }
    }
    learnsets[s.id] = full;
    const lu = [...levelUp.entries()].map(([m, l]) => [m, l]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const g2 = gen2Types(p);
    species.push({
      id: s.id,
      key: s.name,
      name: nameIn(s.names, 'ko') || s.name,
      nameEn: nameIn(s.names, 'en') || s.name,
      generation: s.generation.name,
      isLegendary: s.is_legendary,
      isMythical: s.is_mythical,
      apiTypes: p.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name),
      gen2Types: g2,
      gameType: g2[0],
      base,
      levelUpMoves: lu,
      machineMoves: [...machine].sort((a, b) => a - b),
      sprites: {
        hgssFront: p.sprites.versions?.['generation-iv']?.['heartgold-soulsilver']?.front_default ?? null,
        hgssBack: p.sprites.versions?.['generation-iv']?.['heartgold-soulsilver']?.back_default ?? null,
        front: p.sprites.front_default ?? null,
        back: p.sprites.back_default ?? null,
      },
    });
  }

  // 검증: 1~251 정확한 집합, 중복 없음
  const idSet = new Set(species.map((x) => x.id));
  if (idSet.size !== 251 || [...idSet].some((x) => x < 1 || x > 251)) problems.push('종 ID 집합 오류');

  console.log('5) 스프라이트');
  const sources = { generatedAt: TODAY, note: '', pokemon: [], trainers: [] };
  if (WITH_SPRITES) {
    const { out: spriteResults } = await pool(species, 8, async (sp) => {
      const dir = path.join(ASSETS, 'pokemon', String(sp.id));
      const rec = { id: sp.id, name: sp.name };
      // 1순위: HGSS 앞·뒤 세트
      let front = null, back = null, set = null;
      if (sp.sprites.hgssFront && sp.sprites.hgssBack) {
        const okF = await download(sp.sprites.hgssFront, path.join(dir, 'front.png'));
        const okB = okF && await download(sp.sprites.hgssBack, path.join(dir, 'back.png'));
        if (okF && okB) { front = sp.sprites.hgssFront; back = sp.sprites.hgssBack; set = 'heartgold-soulsilver'; }
      }
      // 2순위: 기본 앞·뒤
      if (!set) {
        if (fs.existsSync(path.join(dir, 'front.png'))) fs.rmSync(path.join(dir, 'front.png'));
        if (fs.existsSync(path.join(dir, 'back.png'))) fs.rmSync(path.join(dir, 'back.png'));
        if (sp.sprites.front && await download(sp.sprites.front, path.join(dir, 'front.png'))) front = sp.sprites.front;
        if (sp.sprites.back && await download(sp.sprites.back, path.join(dir, 'back.png'))) back = sp.sprites.back;
        set = front ? 'default' : null;
      }
      rec.set = set;
      rec.front = front ? { url: front, local: `assets/pokemon/${sp.id}/front.png` } : null;
      rec.back = back ? { url: back, local: `assets/pokemon/${sp.id}/back.png` } : null;
      return rec;
    });
    sources.pokemon = spriteResults.filter(Boolean);
    for (const sp of species) {
      const r = sources.pokemon.find((x) => x.id === sp.id);
      sp.sprite = {
        set: r?.set ?? null,
        front: r?.front?.local ?? null,
        // 뒷모습이 없으면 앞모습을 대신 사용(PDF 26쪽 규칙)
        back: r?.back?.local ?? r?.front?.local ?? null,
      };
      if (!r?.front) problems.push(`#${sp.id} 앞모습 스프라이트 없음`);
    }
  }
  for (const sp of species) delete sp.sprites;

  // 트레이너(인물) 스프라이트
  const TRAINERS = {
    player: ['rocketgrunt'], gruntF: ['rocketgruntf'], senior: ['rocketgrunt'], leader: ['rocketexecutive-gen2'],
    petrel: ['petrel'], archer: ['archer'], giovanni: ['giovanni'], red: ['red-gen2', 'red'],
    ash: ['ash'], police: ['policeman'], looker: ['looker-gen4', 'looker', 'policeman'], scientist: ['scientist'],
  };
  if (WITH_SPRITES) {
    for (const [key, candidates] of Object.entries(TRAINERS)) {
      for (const c of candidates) {
        const url = `https://play.pokemonshowdown.com/sprites/trainers/${c}.png`;
        const dest = path.join(ASSETS, 'trainers', `${key}.png`);
        if (await download(url, dest)) { sources.trainers.push({ key, url, local: `assets/trainers/${key}.png` }); break; }
      }
    }
  }
  sources.note = '포켓몬·트레이너 이미지의 저작권은 Nintendo / Creatures Inc. / GAME FREAK inc.에 있다. '
    + 'PokeAPI/sprites 저장소와 Pokémon Showdown은 이미지를 모아 제공할 뿐 재배포 권한을 부여하지 않는다. '
    + '이 프로젝트는 학교 수행평가용 비상업 로컬 시연에서만 사용하며, 외부 배포 가능 여부는 확인되지 않았다.';
  sources.data = { pokeapi: API, collectedAt: TODAY, speciesCount: species.length, moveCount: Object.keys(moves).length, moveListCount: moveList.count, typeCount: GAME_TYPES.length };

  fs.writeFileSync(path.join(DATA, 'pokemon.json'), JSON.stringify(species));
  fs.writeFileSync(path.join(DATA, 'moves.json'), JSON.stringify(moves));
  fs.writeFileSync(path.join(DATA, 'types.json'), JSON.stringify({ names: typeNames, chart }, null, 1));
  fs.writeFileSync(path.join(DATA, 'learnsets.json'), JSON.stringify(learnsets));
  fs.writeFileSync(path.join(ROOT, 'public', 'assets', 'sources.json'), JSON.stringify(sources, null, 1));

  const usableCount = Object.values(moves).filter((m) => m.usable).length;
  console.log(`완료: 포켓몬 ${species.length}종, 기술 ${Object.keys(moves).length}개(목록 count ${moveList.count}), 전투 사용 가능 ${usableCount}개, 타입 ${GAME_TYPES.length}개`);
  if (problems.length) { console.log('문제:', problems.length); console.log(problems.slice(0, 40).join('\n')); }
}

main().catch((e) => { console.error(e); process.exit(1); });
