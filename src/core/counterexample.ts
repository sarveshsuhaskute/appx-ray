import { step, type MealyMachine, type Word } from "./mealy.ts";
import type { QueryOracle } from "./oracle.ts";
import type { ObservationTable } from "./table.ts";

/**
 * What to learn from a counterexample.
 *   all-suffixes  every suffix becomes a column (Maler and Pnueli, 1995)
 *   one-suffix    binary search finds one suffix that is enough (Rivest and Schapire, 1993)
 */
export const COUNTEREXAMPLE_METHODS = ["all-suffixes", "one-suffix"] as const;
export type CounterexampleMethod = (typeof COUNTEREXAMPLE_METHODS)[number];

/** Every non-empty suffix of a word, shortest first. */
export function suffixesOf(word: Word): Word[] {
  return word.map((_, i) => word.slice(word.length - 1 - i));
}

/**
 * Rivest and Schapire's search. `word` must end at the first wrong prediction.
 *
 * For each cut i, replace the first i actions by the access word of the state the
 * guess has reached by then, and ask the app for the last output. With i = 0
 * nothing is replaced and the app contradicts the guess. Just before the last
 * action, the table itself supplies the predicted answer, so they agree. Somewhere
 * in between the answer flips. There, two words that the table treats as the same
 * state are told apart by the rest of the word, and that rest is the new column.
 *
 * It takes about log2 of the word's length in queries, not one per suffix and row.
 */
export function splittingSuffix(
  word: Word,
  predicted: string,
  machine: MealyMachine,
  table: ObservationTable,
  oracle: QueryOracle,
): Word {
  const visited = [machine.initial];
  for (const action of word) visited.push(step(machine, visited.at(-1)!, action).to);
  const agrees = (cut: number): boolean => {
    const asked = [...table.accessOf(visited[cut]!), ...word.slice(cut)];
    return oracle.query(asked, "learning").at(-1) === predicted;
  };

  let wrong = 0;
  let right = word.length - 1;
  while (right - wrong > 1) {
    const middle = Math.floor((wrong + right) / 2);
    if (agrees(middle)) right = middle;
    else wrong = middle;
  }
  return word.slice(right);
}
