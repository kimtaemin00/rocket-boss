import { pokemonHp } from './party.js';
import { evaluatePokemon } from './rules.js';
import { createRng, randInt } from './rng.js';

const MARKET_POOLS = [
  [25, 58, 66, 81, 92, 133, 147, 152, 155, 158, 170, 246],
  [24, 42, 64, 75, 82, 93, 105, 125, 126, 148, 195, 228, 247],
  [6, 9, 31, 62, 68, 73, 89, 94, 111, 123, 131, 143, 169, 196, 197, 214, 227, 229, 230],
  [3, 6, 9, 34, 59, 65, 76, 94, 112, 121, 127, 130, 131, 142, 143, 149, 160, 196, 208, 212, 214, 230, 232, 242, 248],
];

export function recoveryQuote(party) {
  let missing = 0;
  for (const mon of party) {
    const hp = pokemonHp(mon);
    missing += hp.max - hp.current;
  }
  const price = missing ? 35 + Math.ceil(missing * 0.8) : 0;
  return { missing, price };
}

export function marketOffers(state) {
  const pool = [...MARKET_POOLS[Math.min(state.rank, MARKET_POOLS.length - 1)]];
  const rng = createRng(state.seed ^ Math.imul(state.year, 0x9e3779b9) ^ state.rank);
  const highest = Math.max(...state.party.map((mon) => mon.level), 8);
  const level = Math.min(92, Math.max(7 + state.rank * 3, highest - 3));
  const offers = [];
  for (let slot = 0; slot < 3; slot++) {
    const [speciesId] = pool.splice(randInt(rng, pool.length), 1);
    const key = `${state.year}:${state.rank}:${slot}`;
    const price = Math.ceil((evaluatePokemon(speciesId, level).price * 1.15 + 200) / 50) * 50;
    offers.push({ key, speciesId, level, price, sold: state.marketBought?.includes(key) ?? false });
  }
  return offers;
}
