import type { EquivalenceTester } from "./lstar.ts";
import { statesOf, type MealyMachine } from "./mealy.ts";
import { randomTester } from "./randomTest.ts";
import { wMethodTester } from "./wmethod.ts";

export type TestingOptions =
  | { readonly method: "w-method"; readonly extraStates: number }
  | {
      readonly method: "random";
      readonly seed: number;
      readonly tests: number;
      readonly maxLength: number;
    };

/** The W-method suite grows like |A|^k, so larger bounds are refused. */
export const MAX_EXTRA_STATES = 3;

export const DEFAULT_W_METHOD: TestingOptions = { method: "w-method", extraStates: 1 };
export const DEFAULT_RANDOM: TestingOptions = {
  method: "random",
  seed: 1,
  tests: 1000,
  maxLength: 15,
};

/** What a finished run is allowed to claim. */
export interface Guarantee {
  /** The result is exact if the real app has at most this many states. */
  readonly maxStates: number | null;
  readonly text: string;
}

export function createTester(options: TestingOptions): EquivalenceTester {
  if (options.method === "w-method") {
    requireInteger("Extra states", options.extraStates, 0, MAX_EXTRA_STATES);
    return wMethodTester(options.extraStates);
  }
  requireInteger("Seed", options.seed, 0, 2 ** 32 - 1);
  requireInteger("Number of tests", options.tests, 1, 100_000);
  requireInteger("Longest test", options.maxLength, 1, 100);
  return randomTester(options.seed, options.tests, options.maxLength);
}

export function guaranteeOf(options: TestingOptions, learned: MealyMachine): Guarantee {
  const states = statesOf(learned).length;
  if (options.method === "random") {
    return {
      maxStates: null,
      text:
        `No difference found in ${options.tests} random tests. ` +
        "This is evidence only. It guarantees nothing, whatever the size of the real app.",
    };
  }
  const maxStates = states + options.extraStates;
  return {
    maxStates,
    text:
      `Guaranteed correct only if the real app has at most ${maxStates} states ` +
      `(${states} learned + ${options.extraStates} extra). ` +
      "If it has more, a difference could still be hidden.",
  };
}

function requireInteger(name: string, value: number, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a whole number from ${min} to ${max}`);
  }
}
