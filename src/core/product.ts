import { step, type MealyMachine, type Word } from "./mealy.ts";

/**
 * Shortest word on which two machines give different outputs, or null if they
 * are equivalent.
 *
 * This is a breadth-first search of the product machine, whose states are pairs
 * (state of a, state of b). BFS visits pairs in order of distance, so the first
 * difference it meets is a shortest one.
 */
export function shortestDifference(
  a: MealyMachine,
  b: MealyMachine,
  fromA = a.initial,
  fromB = b.initial,
): Word | null {
  const queue: { x: string; y: string; path: Word }[] = [{ x: fromA, y: fromB, path: [] }];
  const seen = new Set([JSON.stringify([fromA, fromB])]);

  for (const { x, y, path } of queue) {
    for (const action of a.actions) {
      const inA = step(a, x, action);
      const inB = step(b, y, action);
      const word = [...path, action];
      if (inA.output !== inB.output) return word;

      const pair = JSON.stringify([inA.to, inB.to]);
      if (!seen.has(pair)) {
        seen.add(pair);
        queue.push({ x: inA.to, y: inB.to, path: word });
      }
    }
  }
  return null;
}
