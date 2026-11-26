// 시뮬레이션·테스트용 자동 플레이어(봇)
// 실제 플레이어가 누를 수 있는 행동만 고른다. 게임 규칙은 전부 state.js(dispatch)가 판정한다.
import { lootPreview } from '../src/game/state.js';
import { autoPlayerAction } from '../src/game/battle.js';
import { EVENTS } from '../src/game/events.js';
import { STARTER_IDS } from '../src/game/data.js';
import { partyPower } from '../src/game/value.js';
import { capacityFor } from '../src/game/disposal.js';
import { RANKS } from '../src/game/promotion.js';

const PREFER = ['info', 'fight', 'accept', 'go', 'help', 'send', 'report', 'ok', '243', '244', '245', 'potion'];

export function botAction(s) {
  switch (s.screen) {
    case 'start': return { type: 'chooseStarter', speciesId: STARTER_IDS[s.seed % 4] };
    case 'base': {
      const cap = capacityFor(s.rank);
      const need = RANKS[s.rank].required ?? 0;
      if (s.party.length < cap) return { type: 'field' };
      // 정원이 찼으면 기준의 120%가 될 때까지 훈련, 그 뒤에는 현장 작전(돈·강탈)
      return partyPower(s.party) < need * 1.2 ? { type: 'train' } : { type: 'field' };
    }
    case 'battle':
      if (s.battle.phase === 'over') return { type: 'battleContinue' };
      return autoPlayerAction(s.battle);
    case 'switch': return { type: 'forceSwitch', index: autoPlayerAction(s.battle).index };
    case 'loot': {
      if (s.loot.pendingReplace) {
        const pv = lootPreview(s, s.loot.pendingReplace.index);
        return { type: 'lootReplace', approve: pv.value.score > pv.recruit.oldValue.score || s.loot.mode === 'legend' };
      }
      // 가장 점수가 높은 후보 선택
      let best = 0;
      s.loot.candidates.forEach((c, i) => { if (lootPreview(s, i).value.score > lootPreview(s, best).value.score) best = i; });
      if (s.loot.mode === 'legend') return { type: 'lootDecide', index: best, action: 'recruit' };
      const pv = lootPreview(s, best);
      if (!pv.recruit.full || pv.value.score > pv.recruit.oldValue.score) return { type: 'lootDecide', index: best, action: 'recruit' };
      return { type: 'lootDecide', index: best, action: s.donations < 3 ? 'donate' : 'sell' };
    }
    case 'event': {
      if (s.event.result) return { type: 'eventContinue' };
      const choices = EVENTS[s.event.id].choices(s, s.event).filter((c) => !c.cost || c.cost <= s.money);
      if (s.event.stage === 'break') return { type: 'eventChoice', choiceId: choices[0].id };
      for (const p of PREFER) { const c = choices.find((x) => x.id === p); if (c) return { type: 'eventChoice', choiceId: c.id }; }
      return { type: 'eventChoice', choiceId: choices[0].id };
    }
    case 'review': return s.review.eligible && s.promotionTriedYear !== s.year ? { type: 'promotionBattle' } : { type: 'nextYear' };
    default: return null;
  }
}

