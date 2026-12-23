import type { BlackBoxApp } from "../apps/types.ts";
import { outputsOf, showWord, type MealyMachine, type Word } from "./mealy.ts";
import { QueryOracle, type QueryStats } from "./oracle.ts";
import { ObservationTable, type PartialDiagram, type TableSnapshot } from "./table.ts";

/**
 * Stands in for Angluin's equivalence query. It returns a word on which the app
 * and the hypothesis differ, or null if it could not find one. Null does not
 * prove that they are equal.
 */
export type EquivalenceTester = (hypothesis: MealyMachine, oracle: QueryOracle) => Word | null;

export type StepKind =
  | "start"
  | "row-filled"
  | "new-state"
  | "hypothesis"
  | "counterexample"
  | "columns-added"
  | "finished";

/** One recorded moment of a real run. The interface replays these in order. */
export interface LearningStep {
  readonly kind: StepKind;
  readonly message: string;
  readonly round: number;
  /** The table row this step is about, if any. */
  readonly row: Word | null;
  readonly counterexample: Word | null;
  readonly newSuffixes: readonly Word[];
  readonly table: TableSnapshot;
  readonly diagram: PartialDiagram;
  readonly stats: QueryStats;
}

export interface LearningResult {
  readonly machine: MealyMachine;
  readonly rounds: number;
  readonly stats: QueryStats;
  readonly steps: readonly LearningStep[];
}

/** Every non-empty suffix of a word, shortest first. */
export function suffixesOf(word: Word): Word[] {
  return word.map((_, i) => word.slice(word.length - 1 - i));
}

/**
 * L* for Mealy machines. It touches the app only through `QueryOracle`.
 * `maxStates` stops the run if the app turns out not to be a small finite one.
 */
export function learn(
  app: BlackBoxApp,
  findCounterexample: EquivalenceTester,
  maxStates = 100,
): LearningResult {
  const oracle = new QueryOracle(app);
  const table = new ObservationTable(oracle);
  const steps: LearningStep[] = [];
  let round = 1;

  const record = (
    kind: StepKind,
    message: string,
    extra: Partial<Pick<LearningStep, "row" | "counterexample" | "newSuffixes">> = {},
  ): void => {
    steps.push({
      kind,
      message,
      round,
      row: null,
      counterexample: null,
      newSuffixes: [],
      ...extra,
      table: table.snapshot(),
      diagram: table.diagram(),
      stats: oracle.stats(),
    });
  };

  record("start", "Reset the app and try every action once. This row is the start state q0.", {
    row: [],
  });

  for (;;) {
    closeTable();

    const machine = table.toMachine();
    const size = table.prefixes.length;
    record("hypothesis", `The table is closed. It describes a machine with ${size} states.`);

    const found = findCounterexample(machine, oracle);
    if (found === null) {
      record("finished", `Testing found no difference between the guess and the app. Learned ${size} states.`);
      return { machine, rounds: round, stats: oracle.stats(), steps };
    }

    const { word: counterexample, predicted, actual } = trim(found, machine, oracle);
    record(
      "counterexample",
      `The guess is wrong. On ${showWord(counterexample)} it predicts "${predicted}", ` +
        `but the app answers "${actual}".`,
      { counterexample },
    );

    round += 1;
    const newSuffixes = table.addSuffixes(suffixesOf(counterexample));
    record("columns-added", `Added ${newSuffixes.length} suffixes as new columns.`, {
      counterexample,
      newSuffixes,
    });
  }

  function closeTable(): void {
    for (;;) {
      const unfilled = table.nextUnfilled();
      if (unfilled) {
        table.fillRow(unfilled);
        const state = table.stateOf(unfilled);
        record(
          "row-filled",
          `Row ${showWord(unfilled)} ${state ? `looks like ${state}.` : "matches no known state."}`,
          { row: unfilled },
        );
        continue;
      }
      const unclosed = table.findUnclosed();
      if (!unclosed) return;
      if (table.prefixes.length >= maxStates) {
        throw new Error(`Stopped after ${maxStates} states: the app may not be finite`);
      }
      const state = table.promote(unclosed);
      record("new-state", `Row ${showWord(unclosed)} is new, so it becomes state ${state}.`, {
        row: unclosed,
      });
    }
  }
}

/** Cut a counterexample right after the first output that differs. */
function trim(
  found: Word,
  hypothesis: MealyMachine,
  oracle: QueryOracle,
): { word: Word; predicted: string; actual: string } {
  const actual = oracle.query(found, "testing");
  const predicted = outputsOf(hypothesis, found);
  const index = actual.findIndex((output, i) => output !== predicted[i]);
  if (index === -1) throw new Error(`Not a counterexample: ${showWord(found)}`);
  return {
    word: found.slice(0, index + 1),
    predicted: predicted[index]!,
    actual: actual[index]!,
  };
}
