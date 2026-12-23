import type { EquivalenceTester } from "./lstar.ts";
import { outputsOf } from "./mealy.ts";
import { seededRandom } from "./random.ts";

/**
 * Try random words of 1 to `maxLength` actions. Every round restarts from the
 * same seed, so the final guess has passed all `tests` words, not just the ones
 * left over from earlier rounds. Repeated words come from the cache.
 */
export function randomTester(seed: number, tests: number, maxLength: number): EquivalenceTester {
  return (hypothesis, oracle) => {
    const random = seededRandom(seed);
    const { actions } = hypothesis;
    for (let i = 0; i < tests; i++) {
      const word = Array.from(
        { length: 1 + random(maxLength) },
        () => actions[random(actions.length)]!,
      );
      const actual = oracle.query(word, "testing");
      const predicted = outputsOf(hypothesis, word);
      if (actual.some((output, j) => output !== predicted[j])) return word;
    }
    return null;
  };
}
