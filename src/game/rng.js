// 시드 난수 (mulberry32)
// 난수 상태를 게임 상태(state.rng)에 함께 저장한다.
// 그래서 새로고침 후 같은 저장본에서 다시 시작해도 이미 뽑은 결과가 바뀌지 않고,
// 테스트·시뮬레이션에서 같은 시드로 같은 판을 재현할 수 있다.

export function createRng(seed) {
  return { s: seed >>> 0 };
}

/** 0 이상 1 미만의 난수 하나를 뽑고 rng.s를 다음 상태로 바꾼다. */
export function nextRandom(rng) {
  let t = (rng.s = (rng.s + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 0 이상 n 미만의 정수 */
export function randInt(rng, n) {
  return Math.floor(nextRandom(rng) * n);
}

export function pick(rng, list) {
  return list[randInt(rng, list.length)];
}

export function randomSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}
