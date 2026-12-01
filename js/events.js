// ============================================================
// js/events.js — 알고리즘 F · 가중 랜덤 이벤트 (룰렛 휠 선택 + 예약 사건)
// 설계: 사용자(GDD 14·15쪽, 제출 보고서 2쪽) · 진입 함수: selectEvent()
// ------------------------------------------------------------
// 입력: 현재 게임 상태(계급·수배도·사건 진행 기록·예약 목록), 난수 상태
// 처리: 1) 등장 가능한 예약이 있으면 가장 먼저 등록된 예약 하나를 꺼낸다.
//       2) 없으면 등장 조건을 만족하는 사건만 후보로 만들고,
//          가중치 합 W, 0 ≤ r < W 인 난수 r을 뽑아 누적합이 처음 r보다 커지는 사건을 고른다.
// 출력: { eventId, source, candidates, total, target }
// 활동 하나당 한 번만 호출된다. 사건 속 배틀이나 보상은 F를 다시 호출하지 않는다.
// ============================================================
import { nextRandom } from './rng.js';
import { getSpecies } from './data.js';
import { teamFrom, patrolLevel, RAID_LEVEL_BOOST } from './encounter.js';
import { levelUp, growthLines } from './party.js';

// ---------- 예약 큐 ----------

/** 예약 등록. 같은 사건의 대기 중 예약이 있으면 중복 등록하지 않는다. */
export function reserve(draft, eventId, availableAct) {
  if (draft.reservations.some((r) => r.eventId === eventId)) return false;
  draft.reservations.push({ eventId, availableAct, order: draft.nextReservationOrder++ });
  return true;
}

export function hasReservation(state, eventId) {
  return state.reservations.some((r) => r.eventId === eventId);
}

/** 지금 꺼낼 수 있는 예약 중 가장 먼저 등록된 것 하나를 꺼낸다 */
export function takeReservation(draft) {
  let bestIndex = -1;
  for (let i = 0; i < draft.reservations.length; i++) {
    const r = draft.reservations[i];
    if (r.availableAct > draft.actNo) continue;
    if (bestIndex === -1 || r.order < draft.reservations[bestIndex].order) bestIndex = i;
  }
  if (bestIndex === -1) return null;
  return draft.reservations.splice(bestIndex, 1)[0];
}

// ---------- 룰렛 휠 선택 ----------

/**
 * candidates: [{ id, weight }], r01: 0 이상 1 미만 난수
 * 가중치 합 W를 구하고 target = r01 × W (0 ≤ target < W).
 * 앞에서부터 누적합을 더해 가다가 누적합이 처음 target보다 커지는 항목을 고른다.
 */
export function rouletteSelect(candidates, r01) {
  let total = 0;
  for (const c of candidates) total += c.weight;
  if (total <= 0) return { index: -1, total, target: 0 };
  const target = r01 * total;
  let cumulative = 0;
  for (let i = 0; i < candidates.length; i++) {
    cumulative += candidates[i].weight;
    if (cumulative > target) return { index: i, total, target };
  }
  return { index: candidates.length - 1, total, target }; // 부동소수 안전장치
}

// ---------- 사건 정의 ----------

const clampWanted = (v) => Math.max(0, Math.min(100, v));
const lead = (s) => s.party[0];
const payFine = (draft, max) => {
  const fine = Math.min(max, draft.money);
  draft.money -= fine;
  return fine;
};

export const LEGEND_TIP_COST = 200;

export function canBuyLegendTip(state) {
  return state.rank >= 3 && state.flags.legend.status === 'none';
}

export function buyLegendTip(draft) {
  draft.money -= LEGEND_TIP_COST;
  draft.flags.legend.status = 'info';
  reserve(draft, 'burnedTower', draft.actNo + 1);
}

export function canResumeLegendTrail(state) {
  return state.flags.legend.status === 'missed' && !hasReservation(state, 'legendBattle') && !hasReservation(state, 'legendRematch');
}

export function scheduleLegendRematch(draft) {
  draft.flags.legend.status = 'missed';
  reserve(draft, 'legendRematch', draft.actNo + 2);
}

/** 모든 사건. weight/condition이 있는 것만 룰렛 후보가 되고, 나머지는 예약으로만 등장한다. */
function abandonSilph(draft) {
  draft.flags.silph = { status: 'wait', retryYear: draft.year + 1 };
  return { lines: ['1층 경비원과 동시에 쓰러져 작전을 중단했다.', '내년에 다시 도전할 수 있다.'] };
}

export const EVENTS = {
  mewEncounter: {
    title: '달빛 아래 나타난 뮤', place: '숲 가장자리', pokemonId: 151,
    text: () => '분홍빛 포켓몬이 나뭇가지 사이로 떠올랐다. 뮤를 본 건가? 풀숲에 내려앉은 순간 꼬리가 사라졌다.',
    choices: () => [
      { id: 'follow', label: '조용히 따라가 본다' },
      { id: 'leave', label: '놀라지 않게 자리를 비켜 준다' },
    ],
    choose(d, ev, choice) {
      if (choice === 'follow') return { recruit: { speciesId: 132, level: 8 } };
      return { lines: ['풀숲이 한 번 흔들리더니 분홍빛 포켓몬이 모습을 감췄다.'] };
    },
  },

  ordinary: {
    title: '뒷골목의 제보', place: '폐쇄된 물류 창고', weight: () => 40, condition: () => true,
    text: (s) => s.raidIntel
      ? '급습할 장소는 이미 확보했다. 연락책이 남은 정보를 사 가겠다고 한다.'
      : '희귀 포켓몬을 데리고 다니는 트레이너의 이동 경로가 들어왔다. 가까운 골목엔 경찰도 돌고 있다.',
    choices(s) {
      const options = [
        { id: 'report', label: '제보를 본부에 넘긴다', note: '정보료 +80원' },
        { id: 'hide', label: '잠복해서 순찰을 피한다', note: '수배도 최대 −10' },
      ];
      if (!s.raidIntel) options.unshift({ id: 'raid', label: '희귀 포켓몬을 노리고 급습한다', note: `다음 작전 상대 Lv.+${RAID_LEVEL_BOOST} · 승리 시 자금과 수배도 증가 두 배` });
      return options;
    },
    choose(d, ev, c) {
      if (c === 'raid') {
        d.raidIntel = true;
        return { lines: ['급습 지점을 확보했다. 다음 현장 작전에서 희귀 포켓몬을 만난다.'] };
      }
      if (c === 'report') { d.money += 80; return { lines: ['본부에 제보를 넘겼다. 정보료 +80원'] }; }
      const reduction = Math.min(d.wanted, 10);
      d.wanted -= reduction;
      return { lines: [reduction ? `순찰이 지나갈 때까지 기다렸다. 수배도 −${reduction}` : '순찰이 지나갔다. 수배도 0 유지'] };
    },
  },

  blackMarket: {
    title: '암시장', place: '골든볼 브리지 뒷골목', weight: () => 15, condition: () => true,
    text: (s) => '수상한 상인이 손짓한다. "좋은 물건 있어."' + (canBuyLegendTip(s) ? ' 상인이 불탄탑 이야기를 슬쩍 꺼낸다.' : ''),
    choices(s) {
      const list = [{ id: 'potion', label: '회복약을 산다', note: '100원 · 실프 연전 사이에 사용', cost: 100 }];
      if (canBuyLegendTip(s)) {
        list.push({ id: 'info', label: '전설 목격 정보를 산다', note: `${LEGEND_TIP_COST}원 · 다음 활동 뒤 불탄탑 조사`, cost: LEGEND_TIP_COST });
      }
      list.push({ id: 'pass', label: '그냥 지나간다', note: '변화 없음' });
      return list;
    },
    choose(d, ev, c) {
      if (c === 'potion') { d.money -= 100; d.items.potion += 1; return { lines: ['회복약 1개를 샀다. (−100원)'] }; }
      if (c === 'info') {
        buyLegendTip(d);
        return { lines: [`"인주시티 불탄탑에서 무언가가 목격됐어." (−${LEGEND_TIP_COST}원)`, '불탄탑 조사 예약'] };
      }
      return { lines: ['괜히 엮이지 않기로 했다.'] };
    },
  },

  coworker: {
    title: '동료의 부탁', place: '본부 휴게실', weight: () => 12,
    condition: (s) => !hasReservation(s, 'coworkerTraining'),
    text: () => '동료 조무래기가 포켓몬 약값이 모자란다며 50원만 빌려 달라고 한다.',
    choices: () => [
      { id: 'help', label: '약값을 보태 준다', note: '50원 · 다음 활동 뒤 선두 포켓몬 레벨 +1', cost: 50 },
      { id: 'refuse', label: '거절한다', note: '변화 없음' },
    ],
    choose(d, ev, c) {
      if (c === 'help') {
        d.money -= 50;
        reserve(d, 'coworkerTraining', d.actNo + 1);
        return { lines: ['"고마워! 다음에 훈련 같이 하자." (−50원)', '다음 활동 뒤 연락 예정'] };
      }
      return { lines: ['동료는 아쉬운 얼굴로 돌아갔다.'] };
    },
  },

  coworkerTraining: {
    title: '동료의 훈련', place: '훈련장',
    text: (s) => `지난번에 도와준 동료가 ${getSpecies(lead(s).speciesId).name}의 특훈을 도와주겠다고 한다.`,
    choices: () => [{ id: 'ok', label: '함께 훈련한다', note: '선두 포켓몬 레벨 +1' }],
    choose(d) {
      const mon = lead(d);
      const name = getSpecies(mon.speciesId).name;
      const grown = levelUp(mon, 1, d.rng);
      return { lines: [`${name} Lv.${mon.level}!`, ...growthLines(grown).map((l) => l.trim())] };
    },
  },

  police: {
    title: '경찰 수색', place: '골목길', weight: (s) => 5 + Math.floor(s.wanted / 5), condition: () => true,
    sprite: 'police',
    text: (s) => `경찰관이 길을 막았다! "로켓단이지? 거기 서!" (수배도 ${s.wanted})`,
    choices: () => [
      { id: 'fight', label: '맞서 싸운다', note: '패배 시 벌금 최대 50원' },
      { id: 'bribe', label: '입막음 비용을 건넨다', note: '80원 · 수배도 −10', cost: 80 },
    ],
    choose(d, ev, c) {
      if (c === 'bribe') { d.money -= 80; d.wanted = clampWanted(d.wanted - 10); return { lines: ['경찰관은 못 본 척 지나갔다. (−80원, 수배도 −10)'] }; }
      return { battle: { trainerKey: 'police', team: teamFrom([[19, patrolLevel(d.actNo, d.rank)]]) } };
    },
    afterBattle(d, ev, outcome) {
      if (outcome === 'win') {
        const lines = ['경찰관을 따돌렸다. 벌금 없음.'];
        if (d.wanted >= 60 && d.flags.handsome === 'none') {
          d.flags.handsome = 'reserved';
          reserve(d, 'handsome', d.actNo + 1);
          lines.push('누군가 뒤를 밟는 느낌이 든다… (다음 활동 뒤 수사관 등장)');
        }
        return { lines };
      }
      if (outcome === 'lose') return { lines: [`붙잡혀 벌금을 냈다. (−${payFine(d, 50)}원)`] };
      return { lines: ['승부가 나지 않았다. 아무 일도 없었다.'] };
    },
  },

  handsome: {
    title: '수사관 핸섬', place: '항구 창고', sprite: 'looker',
    text: () => '국제경찰 수사관 핸섬이 나타났다. "드디어 꼬리를 잡았군!"',
    choices: () => [{ id: 'fight', label: '배틀로 돌파한다', note: '승리 공적 +80 · 패배 벌금 최대 100원, 수배도 −20' }],
    choose(d) {
      return { battle: { trainerKey: 'looker', team: teamFrom([[42, patrolLevel(d.actNo, d.rank)]]) } };
    },
    afterBattle(d, ev, outcome) {
      d.flags.handsome = 'done';
      if (outcome === 'win') { d.fame += 80; return { lines: ['핸섬을 따돌리고 본부에 보고했다. 공적 +80'] }; }
      if (outcome === 'lose') {
        const fine = payFine(d, 100);
        d.wanted = clampWanted(d.wanted - 20);
        return { lines: [`조사를 받고 풀려났다. (−${fine}원, 수배도 −20)`] };
      }
      return { lines: ['핸섬은 다음을 기약하며 사라졌다.'] };
    },
  },

  meowthBalloon: {
    title: '나옹 열기구', place: '들판 상공', weight: () => 8,
    condition: (s) => s.flags.ash === 'none',
    text: () => '나옹 모양 열기구가 나무에 걸려 있다. 안에서 낯익은 로켓단 3인조가 도와달라고 외친다.',
    choices: () => [
      { id: 'help', label: '수리를 돕는다', note: '다음 활동 뒤 지우와 조우' },
      { id: 'pass', label: '못 본 척한다', note: '나중에 다시 만날 수도 있다' },
    ],
    choose(d, ev, c) {
      if (c === 'help') {
        d.flags.ash = 'reserved';
        reserve(d, 'ash', d.actNo + 1);
        return { lines: ['"고맙다냥! 피카츄 데리고 다니는 꼬마를 조심해라냥!"', '다음 활동 뒤 연락 예정'] };
      }
      return { lines: ['열기구는 바람에 흔들리며 멀어졌다.'] };
    },
  },

  ash: {
    title: '지우와의 조우', place: '태초마을 길목', sprite: 'ash',
    text: (s) => `피카츄를 데리고 다니는 소년이 앞을 막았다. "로켓단이다! 피카츄, 가자!" (피카츄 Lv.${Math.min(50, lead(s).level + 2)})`,
    choices: () => [
      { id: 'fight', label: '배틀한다', note: '승리 200원' },
      { id: 'retreat', label: '동료와 철수한다', note: '회복약 1개' },
    ],
    choose(d, ev, c) {
      if (c === 'retreat') { d.flags.ash = 'done'; d.items.potion += 1; return { lines: ['동료가 회복약을 챙겨 주며 함께 도망쳤다. 회복약 +1'] }; }
      return { battle: { trainerKey: 'ash', team: teamFrom([[25, Math.min(50, lead(d).level + 2)]]) } };
    },
    afterBattle(d, ev, outcome) {
      d.flags.ash = 'done';
      if (outcome === 'win') { d.money += 200; return { lines: ['피카츄를 쓰러뜨렸다! 지우가 떨어뜨린 돈을 주웠다. +200원'] }; }
      if (outcome === 'lose') return { lines: ['"또 졌다아아…" 로켓단답게 날아가 버렸다.'] };
      return { lines: ['승부가 나지 않았다.'] };
    },
  },

  warehouse: {
    title: '지하 창고', place: '게임코너 지하', weight: () => 10,
    condition: (s) => s.rank >= 2,
    text: () => '복도에 보급 상자 하나가 놓여 있다. 안쪽 금고에는 더 좋은 물자가 있지만 경비가 돌아올 시간이 다 됐다.',
    choices: () => [
      { id: 'send', label: '복도의 상자를 본부에 보낸다', note: '공적 +40' },
      { id: 'open', label: '복도의 상자만 챙겨 빠져나간다', note: '활동비 +100원' },
      { id: 'vault', label: '경비를 돌파하고 금고를 노린다', note: '헬가·레어코일 · 승리 300원과 회복약 1개 · 패배 최대 100원 손실' },
    ],
    choose(d, ev, c) {
      if (c === 'vault') {
        const level = patrolLevel(d.actNo, d.rank);
        return { battle: { opponentName: '창고 경비', team: teamFrom([[229, level], [82, level - 2]]) } };
      }
      if (c === 'send') { d.fame += 40; return { lines: ['상자를 본부로 보냈다. 공적 +40 (포켓몬 헌납 횟수에는 포함되지 않음)'] }; }
      d.money += 100;
      return { lines: ['상자 안에 활동비가 들어 있었다. +100원'] };
    },
    afterBattle(d, ev, outcome) {
      if (outcome === 'lose') return { lines: [`경비에게 들켜 챙긴 돈을 놓치고 빠져나왔다. −${payFine(d, 100)}원`] };
      if (outcome !== 'win') return { lines: ['금고를 열기 전에 후퇴했다.'] };
      d.money += 300;
      d.items.potion += 1;
      return { lines: ['경비를 따돌리고 금고를 털었다. +300원 · 회복약 +1'] };
    },
  },

  silph: {
    title: '실프주식회사 작전', place: '노랑시티 실프 본사', sprite: 'scientist',
    text: (s, ev) => ev.stage === 'break'
      ? '1층 경비원을 쓰러뜨렸다! 다음 층에서는 베테랑 경비원이 기다린다. 체력은 이어진다.'
      : '간부의 지시가 내려왔다. 실프 본사에 잠입해 경비원 두 명을 연달아 쓰러뜨려라. (두 전투 사이 HP 유지)',
    choices(s, ev) {
      if (ev.stage === 'break') {
        if (!s.party.some((m) => ev.data.hp[m.uid] > 0)) {
          return [{ id: 'go', label: '작전을 중단한다' }];
        }
        const list = [];
        if (s.items.potion > 0) {
          for (const m of s.party) {
            const hp = ev.data.hp[m.uid];
            const max = ev.data.maxHp[m.uid];
            if (hp > 0 && hp < max) list.push({ id: `potion:${m.uid}`, label: `회복약 사용: ${getSpecies(m.speciesId).name}`, note: `HP ${hp}/${max} → ${Math.min(max, hp + 20)}/${max}` });
          }
        }
        list.push({ id: 'go', label: '그대로 다음 층으로', note: `회복약 ${s.items.potion}개 보유` });
        return list;
      }
      return [
        { id: 'go', label: '작전을 시작한다', note: '또가스 Lv.18 → 골뱃 Lv.23 연전' },
        { id: 'later', label: '다음에 도전한다', note: '내년에 다시 연락' },
      ];
    },
    choose(d, ev, c) {
      if (ev.stage === 'break') {
        if (!d.party.some((m) => ev.data.hp[m.uid] > 0)) return abandonSilph(d);
        if (c.startsWith('potion:')) {
          const uid = c.slice(7);
          if (d.items.potion <= 0) throw new Error('회복약이 없다');
          const hp = ev.data.hp[uid];
          if (!(hp > 0)) throw new Error('기절한 포켓몬에게는 쓸 수 없다');
          d.items.potion -= 1;
          ev.data.hp[uid] = Math.min(ev.data.maxHp[uid], hp + 20);
          return { stay: true, lines: [`회복약으로 HP를 회복했다. (${hp} → ${ev.data.hp[uid]})`] };
        }
        return { battle: { trainerKey: 'silphVeteran', hpOverride: ev.data.hp } };
      }
      if (c === 'later') {
        d.flags.silph = { status: 'wait', retryYear: d.year + 1 };
        return { lines: ['작전을 미뤘다. 내년 첫 활동 뒤 다시 연락이 온다.'] };
      }
      return { battle: { trainerKey: 'silphGuard' } };
    },
    afterBattle(d, ev, outcome, battle) {
      if (outcome === 'win' && ev.stage !== 'break') {
        if (!battle.player.team.some((c) => c.hp > 0)) return abandonSilph(d);
        ev.stage = 'break';
        ev.data.hp = Object.fromEntries(battle.player.team.map((c) => [c.uid, c.hp]));
        ev.data.maxHp = Object.fromEntries(battle.player.team.map((c) => [c.uid, c.stats.maxHp]));
        return { stage: 'break' };
      }
      if (outcome === 'win') {
        d.flags.silph = { status: 'done', retryYear: null };
        d.money += 300; d.fame += 100; d.items.potion += 1;
        return { lines: ['실프 작전 성공! +300원, 공적 +100, 회복약 +1', '이 소식이 은빛산까지 퍼졌다는 소문이 있다…'] };
      }
      d.flags.silph = { status: 'wait', retryYear: d.year + 1 };
      return { lines: [outcome === 'lose' ? '작전 실패. 경비원에게 쫓겨났다.' : '작전이 흐지부지 끝났다.', '내년 첫 활동 뒤 다시 도전할 수 있다.'] };
    },
  },

  burnedTower: {
    title: '불탄탑 조사', place: '인주시티 불탄탑',
    text: () => '불탄탑 지하에서 세 마리의 포켓몬이 뛰쳐나갔다! 어느 쪽을 추적할까?',
    choices: () => [243, 244, 245].map((id) => ({ id: String(id), label: `${getSpecies(id).name} 추적`, note: '다음 활동 뒤 Lv.32와 배틀' })),
    choose(d, ev, c) {
      const id = Number(c);
      if (![243, 244, 245].includes(id)) throw new Error('잘못된 추적 대상');
      d.flags.legend = { status: 'tracking', target: id };
      reserve(d, 'legendBattle', d.actNo + 1);
      return { lines: [`${getSpecies(id).name}의 흔적을 쫓기 시작했다.`, '다음 활동 뒤 조우 예정'] };
    },
  },

  legendBattle: {
    title: '전설의 포켓몬 조우', place: '성도 지방 들판',
    text: (s) => `추적하던 ${getSpecies(s.flags.legend.target).name}이(가) 눈앞에 나타났다! (Lv.32)`,
    choices: () => [
      { id: 'fight', label: '배틀한다', note: '승리 시 영입 기회' },
      { id: 'leave', label: '이번엔 보내 준다', note: '두 활동 뒤부터 재도전 가능' },
    ],
    choose(d, ev, c) {
      if (c === 'leave') {
        scheduleLegendRematch(d);
        return { lines: ['전설의 포켓몬은 바람처럼 사라졌다. 두 활동 뒤부터 다시 추적한다.'] };
      }
      const t = d.flags.legend.target;
      return { battle: { opponentName: `야생 ${getSpecies(t).name}`, sprite: null, aiType: 'normal', team: teamFrom([[t, 32]]) } };
    },
    afterBattle(d, ev, outcome) {
      if (outcome === 'win') return { legendCapture: true };
      scheduleLegendRematch(d);
      return { lines: ['전설의 포켓몬을 놓쳤다. 두 활동 뒤부터 다시 추적한다.'] };
    },
  },

  legendRematch: {
    title: '전설 재조우', place: '성도 지방 들판', weight: () => 4,
    condition: canResumeLegendTrail,
    text: (s) => `놓쳤던 ${getSpecies(s.flags.legend.target).name}의 기척이 느껴진다! (Lv.32)`,
    choices: (s, ev) => EVENTS.legendBattle.choices(s, ev),
    choose: (d, ev, c) => EVENTS.legendBattle.choose(d, ev, c),
    afterBattle: (d, ev, o) => EVENTS.legendBattle.afterBattle(d, ev, o),
  },

  red: {
    title: '은빛산의 레드', place: '은빛산 정상', sprite: 'red',
    text: () => '실프 사건의 소문을 들은 전설의 트레이너 레드가 말없이 몬스터볼을 꺼낸다. (피카츄 Lv.48 · 레트라 Lv.46)',
    choices: () => [
      { id: 'accept', label: '도전을 받아들인다', note: '승리 시 "레드 격파" 훈장' },
      { id: 'later', label: '다음에 도전한다', note: '내년에 다시 등장' },
    ],
    choose(d, ev, c) {
      if (c === 'later') { d.flags.red = { status: 'wait', retryYear: d.year + 1 }; return { lines: ['레드는 고개를 끄덕이고 눈보라 속으로 사라졌다.'] }; }
      return { battle: { trainerKey: 'red' } };
    },
    afterBattle(d, ev, outcome) {
      if (outcome === 'win') { d.flags.red = { status: 'done', retryYear: null }; d.flags.redMedal = true; return { lines: ['레드를 이겼다! "레드 격파" 훈장을 얻었다.'] }; }
      d.flags.red = { status: 'wait', retryYear: d.year + 1 };
      return { lines: ['레드는 너무 강했다… 내년에 다시 도전할 수 있다.'] };
    },
  },
};

/** 룰렛 후보: weight와 condition이 있는 사건 중 조건을 만족하는 것 */
export function eventCandidates(state) {
  const list = [];
  for (const [id, ev] of Object.entries(EVENTS)) {
    if (!ev.weight || !ev.condition) continue;
    if (!ev.condition(state)) continue;
    list.push({ id, title: ev.title, weight: ev.weight(state) });
  }
  return list;
}

/** 조건 충족으로 열리는 연속 사건(실프·레드)을 예약 목록에 올린다 */
export function refreshUnlocks(draft) {
  const s = draft.flags.silph;
  if (s.status === 'locked' && draft.rank >= 2 && draft.donations >= 3) {
    if (reserve(draft, 'silph', draft.actNo + 1)) draft.flags.silph = { status: 'reserved', retryYear: null };
  }
  const r = draft.flags.red;
  if (r.status === 'locked' && draft.flags.silph.status === 'done' && draft.rank >= 4) {
    if (reserve(draft, 'red', draft.actNo + 1)) draft.flags.red = { status: 'reserved', retryYear: null };
  }
}

/** 새해: 재도전 연차가 된 실프·레드를 첫 활동 뒤에 등장하도록 예약 */
export function registerRetries(draft) {
  for (const key of ['silph', 'red']) {
    const f = draft.flags[key];
    if (f.status === 'wait' && f.retryYear <= draft.year) {
      if (reserve(draft, key, draft.actNo + 1)) draft.flags[key] = { status: 'reserved', retryYear: null };
    }
  }
}

/**
 * F 본체 — 제출 보고서 2쪽의 순서 그대로 처리한다.
 *   1. 활동 종료 (state.js가 활동 1회가 끝날 때마다 한 번 호출)
 *   2. 실행 가능한 예약 사건 확인 (가능 활동 번호 ≤ 현재 활동 번호)
 *   3. 예약 사건이 있으면 그것을 먼저 실행
 *   4. 예약이 없으면 일반 후보 구성
 *   5. 계급·완료 기록 검사 (각 사건의 condition)
 *   6. 후보별 가중치 계산 (경찰 수색 = 5 + 내림(수배도 ÷ 5))
 *   7. 누적합 룰렛 휠로 가중 랜덤 추첨
 *   8. 선택된 사건을 돌려준다 → state.js가 사건 화면으로 실행
 * 마지막으로, 조건이 충족된 연속 사건(실프·레드)을 "다음 활동 뒤"로 예약해 둔다.
 * (이 예약은 가능 활동 번호가 다음 활동이므로 이번 선택에는 영향을 주지 않는다)
 */
export function selectEvent(state, rng) {
  let result;
  const reserved = takeReservation(state); // 2
  if (reserved) {
    result = { eventId: reserved.eventId, source: 'reserved', candidates: [], total: 0, target: null }; // 3
  } else {
    const candidates = eventCandidates(state); // 4·5·6
    const { index, total, target } = rouletteSelect(candidates, nextRandom(rng)); // 7
    result = { eventId: candidates[index].id, source: 'roulette', candidates, total, target };
  }
  refreshUnlocks(state);
  return result; // 8
}
