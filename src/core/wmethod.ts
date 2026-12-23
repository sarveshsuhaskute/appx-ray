import type { EquivalenceTester } from "./lstar.ts";
import { outputsOf, type MealyMachine, type Word } from "./mealy.ts";
import { accessWords } from "./minimise.ts";
import { shortestDifference } from "./product.ts";

/**
 * W: a set of words that tells every two states of the machine apart. Single
 * actions go in first. A longer word is added only for a pair they cannot split.
 */
export function characterisingSet(machine: MealyMachine): Word[] {
  const words: Word[] = machine.actions.map((action) => [action]);
  const states = [...accessWords(machine).keys()];
  const split = (p: string, q: string, word: Word): boolean =>
    outputsOf(machine, word, p).join("\n") !== outputsOf(machine, word, q).join("\n");

  states.forEach((p, i) => {
    for (const q of states.slice(i + 1)) {
      if (words.some((word) => split(p, q, word))) continue;
      const word = shortestDifference(machine, machine, p, q);
      if (word) words.push(word);
    }
  });
  return words;
}

/** Every word over the alphabet with exactly `length` actions. */
function* wordsOfLength(actions: readonly string[], length: number): Generator<Word> {
  if (length === 0) {
    yield [];
    return;
  }
  for (const word of wordsOfLength(actions, length - 1)) {
    for (const action of actions) yield [...word, action];
  }
}

/**
 * The test suite of the W-method (Chow, 1978): P · A^0..k · W, where
 *   P      reaches every state and then takes every transition,
 *   A^0..k walks through up to k states the guess may have missed,
 *   W      identifies the state that was reached.
 *
 * If the guess has n states and passes, it is equivalent to every machine with
 * at most n + k states that also passes. The suite grows like |A|^k.
 */
export function* wMethodSuite(machine: MealyMachine, extraStates: number): Generator<Word> {
  const access = [...accessWords(machine).values()];
  const cover: Word[] = [
    [],
    ...access.flatMap((word) => machine.actions.map((action) => [...word, action])),
  ];
  const identify = characterisingSet(machine);

  for (let length = 0; length <= extraStates; length++) {
    for (const start of cover) {
      for (const middle of wordsOfLength(machine.actions, length)) {
        for (const end of identify) yield [...start, ...middle, ...end];
      }
    }
  }
}

export function wMethodTester(extraStates: number): EquivalenceTester {
  return (hypothesis, oracle) => {
    for (const word of wMethodSuite(hypothesis, extraStates)) {
      const actual = oracle.query(word, "testing");
      const predicted = outputsOf(hypothesis, word);
      if (actual.some((output, i) => output !== predicted[i])) return word;
    }
    return null;
  };
}
