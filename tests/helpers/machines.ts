import type { BlackBoxApp, AppVersion } from "../../src/apps/types.ts";
import type { EquivalenceTester } from "../../src/core/lstar.ts";
import { DEFAULT_W_METHOD, type TestingOptions } from "../../src/core/testing.ts";
import { statesOf, step, type MealyMachine, type Word } from "../../src/core/mealy.ts";
import { seededRandom } from "../../src/core/random.ts";
import { realMachine } from "./groundTruth.ts";

/**
 * W-method settings that are enough to learn both versions of an app. The real
 * package needs 2 extra states: tests/realPackage.test.ts shows that 1 is too few.
 */
export const enoughFor = (id: string): TestingOptions =>
  id === "lru-cache" ? { method: "w-method", extraStates: 2 } : DEFAULT_W_METHOD;

/** The answer key of an app, in the same format as a learned machine. */
export function realMealy(id: string, version: AppVersion): MealyMachine {
  const { initial, actions, table } = realMachine(id, version);
  return {
    actions,
    initial,
    transitions: Object.fromEntries(
      Object.entries(table).map(([state, row]) => [
        state,
        Object.fromEntries(Object.entries(row).map(([a, [to, output]]) => [a, { to, output }])),
      ]),
    ),
  };
}

/** Shortest word on which two machines differ, by walking both side by side. */
export function difference(a: MealyMachine, b: MealyMachine): Word | null {
  const queue: { x: string; y: string; path: string[] }[] = [
    { x: a.initial, y: b.initial, path: [] },
  ];
  const seen = new Set([`${a.initial}/${b.initial}`]);
  for (const { x, y, path } of queue) {
    for (const action of a.actions) {
      const p = step(a, x, action);
      const q = step(b, y, action);
      if (p.output !== q.output) return [...path, action];
      const pair = `${p.to}/${q.to}`;
      if (!seen.has(pair)) {
        seen.add(pair);
        queue.push({ x: p.to, y: q.to, path: [...path, action] });
      }
    }
  }
  return null;
}

/**
 * A teacher that has seen the answer key. Impossible for a real black box and
 * used only here, to test the learner on its own.
 */
export const perfectTeacher =
  (answer: MealyMachine): EquivalenceTester =>
  (hypothesis) =>
    difference(hypothesis, answer);

/** Turn a machine into an app, so that made-up machines can be learned too. */
export function appFrom(machine: MealyMachine): BlackBoxApp {
  let state = machine.initial;
  return {
    actions: machine.actions,
    reset: () => {
      state = machine.initial;
    },
    perform: (action) => {
      const { to, output } = step(machine, state, action);
      state = to;
      return output;
    },
  };
}

export function randomMachine(seed: number): MealyMachine {
  const random = seededRandom(seed);
  const actions = ["a", "b", "c"].slice(0, 2 + random(2));
  const size = 1 + random(10);
  const transitions = Object.fromEntries(
    Array.from({ length: size }, (_, i) => [
      `s${i}`,
      Object.fromEntries(
        actions.map((a) => [a, { to: `s${random(size)}`, output: `${random(2)}` }]),
      ),
    ]),
  );
  return { actions, initial: "s0", transitions };
}

/** How many reachable states behave differently: the true minimum size. */
export function countDistinctStates(machine: MealyMachine): number {
  const reachable = new Set([machine.initial]);
  for (const state of reachable) {
    for (const action of machine.actions) reachable.add(step(machine, state, action).to);
  }
  const distinct: string[] = [];
  for (const state of statesOf(machine).filter((s) => reachable.has(s))) {
    const from = (initial: string) => ({ ...machine, initial });
    if (!distinct.some((other) => difference(from(other), from(state)) === null)) {
      distinct.push(state);
    }
  }
  return distinct.length;
}
