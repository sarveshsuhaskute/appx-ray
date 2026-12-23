/**
 * Small seeded generator (mulberry32). The same seed always gives the same
 * sequence, so a random test run can be repeated exactly.
 * Returns whole numbers from 0 up to, but not including, `limit`.
 */
export function seededRandom(seed: number): (limit: number) => number {
  let a = seed >>> 0;
  return (limit) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % limit;
  };
}
