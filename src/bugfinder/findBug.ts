import type { BlackBoxApp } from "../apps/types.ts";
import { step, type MealyMachine, type Word } from "../core/mealy.ts";
import { shortestDifference } from "../core/product.ts";
import type { Guarantee } from "../core/testing.ts";

/** One action of the sequence, followed in both machines and in the real app. */
export interface ReplayStep {
  readonly action: string;
  /** What the specification says the app should answer. */
  readonly expected: string;
  /** What the real app answered when the sequence was replayed. */
  readonly actual: string;
  /** What the learned machine says the app will answer. */
  readonly learned: string;
  readonly learnedFrom: string;
  readonly learnedTo: string;
  readonly specFrom: string;
  readonly specTo: string;
}

export type BugReport =
  /** The learned machine and the specification are equivalent. */
  | { readonly status: "none"; readonly explanation: string }
  /** The real app broke the specification during the replay. */
  | { readonly status: "confirmed"; readonly steps: readonly ReplayStep[]; readonly explanation: string }
  /** The machines differ, but the real app followed the specification. */
  | { readonly status: "false-alarm"; readonly steps: readonly ReplayStep[]; readonly explanation: string };

/**
 * Search the product of the learned machine and the specification for the
 * shortest sequence on which they differ, then replay it on the real app. A bug
 * is reported only if the real app itself gives a wrong answer.
 */
export function findBug(
  app: BlackBoxApp,
  learned: MealyMachine,
  spec: MealyMachine,
  guarantee: Guarantee,
): BugReport {
  requireSameActions(learned, spec);

  const word = shortestDifference(learned, spec);
  if (word === null) {
    return {
      status: "none",
      explanation:
        "The learned machine and the specification answer every sequence " +
        `in the same way. ${guarantee.text}`,
    };
  }

  const steps = replay(app, learned, spec, word);
  const wrongAt = steps.findIndex(({ expected, actual }) => expected !== actual);
  if (wrongAt === -1) {
    const last = steps.at(-1)!;
    return {
      status: "false-alarm",
      steps,
      explanation:
        `This sequence is not a bug. After ${describeSteps(word)}, the learned machine ` +
        `predicts "${last.learned}", but the real app correctly answered "${last.actual}". ` +
        "So the learned machine is incomplete, and the app may still have a bug that it does not " +
        "show. Learn again with more extra states or more tests.",
    };
  }
  const shown = steps.slice(0, wrongAt + 1);
  return { status: "confirmed", steps: shown, explanation: explain(shown) };
}

function replay(
  app: BlackBoxApp,
  learned: MealyMachine,
  spec: MealyMachine,
  word: Word,
): ReplayStep[] {
  app.reset();
  let learnedFrom = learned.initial;
  let specFrom = spec.initial;
  return word.map((action) => {
    const inLearned = step(learned, learnedFrom, action);
    const inSpec = step(spec, specFrom, action);
    const result: ReplayStep = {
      action,
      expected: inSpec.output,
      actual: app.perform(action),
      learned: inLearned.output,
      learnedFrom,
      learnedTo: inLearned.to,
      specFrom,
      specTo: inSpec.to,
    };
    learnedFrom = inLearned.to;
    specFrom = inSpec.to;
    return result;
  });
}

function explain(steps: readonly ReplayStep[]): string {
  const last = steps.at(-1)!;
  const before = steps.slice(0, -1);
  const lead =
    before.length === 0
      ? "Start with a fresh app."
      : `Start with a fresh app and do ${describeSteps(before.map((s) => s.action))}. ` +
        "Every answer so far is correct, and by the specification the app is now in state " +
        `${last.specFrom}.`;
  return (
    `${lead} Then do "${last.action}". The app should answer "${last.expected}", ` +
    `but it answered "${last.actual}". ` +
    "Confirmed by replaying the sequence on the real app."
  );
}

/** For example: "request", "wrong" (3 times). */
function describeSteps(word: Word): string {
  const groups: { action: string; count: number }[] = [];
  for (const action of word) {
    const last = groups.at(-1);
    if (last?.action === action) last.count += 1;
    else groups.push({ action, count: 1 });
  }
  return groups
    .map(({ action, count }) => `"${action}"${count > 1 ? ` (${count} times)` : ""}`)
    .join(", then ");
}

function requireSameActions(learned: MealyMachine, spec: MealyMachine): void {
  const a = [...learned.actions].sort().join(", ");
  const b = [...spec.actions].sort().join(", ");
  if (a !== b) throw new Error(`The app accepts [${a}] but the specification covers [${b}]`);
}
