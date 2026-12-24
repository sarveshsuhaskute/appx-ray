import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion, type BlackBoxApp } from "../src/apps/index.ts";
import { learn } from "../src/core/lstar.ts";
import { outputsOf, statesOf, step, type MealyMachine, type Transition } from "../src/core/mealy.ts";
import { minimise } from "../src/core/minimise.ts";
import { QueryOracle } from "../src/core/oracle.ts";
import { seededRandom } from "../src/core/random.ts";
import {
  createTester,
  DEFAULT_RANDOM,
  DEFAULT_W_METHOD,
  guaranteeOf,
  type TestingOptions,
} from "../src/core/testing.ts";
import { characterisingSet, wMethodTester } from "../src/core/wmethod.ts";
import { appFrom, countDistinctStates, difference, randomMachine, realMealy } from "./helpers/machines.ts";

const VERSIONS: AppVersion[] = ["correct", "buggy"];
const ALL = APPS.flatMap(({ id }) => VERSIONS.map((version) => ({ id, version })));
const wMethod = (extraStates: number): TestingOptions => ({ method: "w-method", extraStates });

const learnWith = (app: BlackBoxApp, options: TestingOptions) => learn(app, createTester(options));

describe.each([
  { name: "W-method, 1 extra state (default)", options: DEFAULT_W_METHOD },
  { name: "W-method, 2 extra states", options: wMethod(2) },
  { name: "random testing (default)", options: DEFAULT_RANDOM },
])("learning without any answer key: $name", ({ options }) => {
  // One extra state is really not enough here: tests/realPackage.test.ts checks what happens.
  const covered = ALL.filter(
    ({ id, version }) =>
      !(id === "lru-cache" && version === "buggy" && options === DEFAULT_W_METHOD),
  );
  it.each(covered)("$id ($version) equals the real machine and is minimal", ({ id, version }) => {
    const real = realMealy(id, version);
    const { machine } = learnWith(createApp(id, version), options);
    expect(difference(machine, real)).toBeNull();
    expect(statesOf(machine)).toHaveLength(countDistinctStates(real));
    // Partition refinement works on the finished machine, not on the table.
    expect(statesOf(minimise(machine))).toHaveLength(statesOf(machine).length);
  });
});

describe("OTP login", () => {
  it.each(VERSIONS)("learns exactly 6 states with the default settings (%s)", (version) => {
    const { machine } = learnWith(createApp("otp", version), DEFAULT_W_METHOD);
    expect(statesOf(machine)).toHaveLength(6);
  });

  it("with 0 extra states stops at a wrong 3-state machine, and does not hide the limit", () => {
    const { machine } = learnWith(createApp("otp", "correct"), wMethod(0));
    expect(statesOf(machine)).toHaveLength(3);
    expect(difference(machine, realMealy("otp", "correct"))).not.toBeNull();
    expect(guaranteeOf(wMethod(0), machine).maxStates).toBe(3);
  });
});

describe("the W-method", () => {
  it("builds a set W that separates every pair of states", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const machine = minimise(randomMachine(seed));
      const words = characterisingSet(machine);
      const signatures = statesOf(machine).map((state) =>
        JSON.stringify(words.map((word) => outputsOf(machine, word, state))),
      );
      expect(new Set(signatures).size, `seed ${seed}`).toBe(signatures.length);
    }
  });

  /**
   * Hide extra states inside a machine: copy some states, send some transitions
   * to the copies, then change one transition of the last copy.
   */
  function hideFault(base: MealyMachine, copies: number, seed: number): MealyMachine {
    const random = seededRandom(seed);
    const pick = <T>(items: readonly T[]): T => items[random(items.length)]!;
    const transitions: Record<string, Record<string, Transition>> = structuredClone(
      base.transitions,
    ) as Record<string, Record<string, Transition>>;
    let last = pick(statesOf(base));
    for (let i = 0; i < copies; i++) {
      const original = pick(statesOf(base));
      const copy = `copy${i}`;
      transitions[copy] = structuredClone(base.transitions[original]!);
      const incoming = Object.entries(transitions).flatMap(([from, row]) =>
        Object.entries(row)
          .filter(([, t]) => t.to === original)
          .map(([action]) => ({ from, action })),
      );
      if (incoming.length > 0) {
        const { from, action } = pick(incoming);
        transitions[from]![action] = { ...transitions[from]![action]!, to: copy };
      }
      last = copy;
    }
    const action = pick(base.actions);
    const old = transitions[last]![action]!;
    transitions[last]![action] =
      random(2) === 0
        ? { ...old, output: `${old.output}!` }
        : { ...old, to: pick(Object.keys(transitions)) };
    return { ...base, transitions };
  }

  it.each([0, 1, 2])("never misses a fault inside its bound (%i extra states)", (extra) => {
    let faulty = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const guess = minimise(randomMachine(seed));
      const real = hideFault(guess, extra, seed);
      expect(statesOf(real).length).toBeLessThanOrEqual(statesOf(guess).length + extra);
      const differs = difference(guess, real) !== null;
      const found = wMethodTester(extra)(guess, new QueryOracle(appFrom(real))) !== null;
      expect(found, `seed ${seed}`).toBe(differs);
      if (differs) faulty += 1;
    }
    // Make sure the loop above really tested something.
    expect(faulty).toBeGreaterThan(200);
  });

  it("can miss a fault outside its bound", () => {
    /** Says "ok" to everything, except that the fifth press gives "boom". */
    const chain = (length: number): MealyMachine => ({
      actions: ["press"],
      initial: "p0",
      transitions: Object.fromEntries(
        Array.from({ length }, (_, i) => [
          `p${i}`,
          { press: { to: `p${(i + 1) % length}`, output: i === length - 1 ? "boom" : "ok" } },
        ]),
      ),
    });
    const { machine } = learnWith(appFrom(chain(5)), DEFAULT_W_METHOD);
    expect(statesOf(machine)).toHaveLength(1);
    expect(guaranteeOf(DEFAULT_W_METHOD, machine).maxStates).toBe(2);
    expect(statesOf(learnWith(appFrom(chain(5)), wMethod(3)).machine)).toHaveLength(5);
  });
});

describe("random testing", () => {
  it("gives the same run for the same seed", () => {
    const run = () => learnWith(createApp("cart", "buggy"), DEFAULT_RANDOM);
    expect(run()).toEqual(run());
  });

  it("can miss a bug when there are too few tests", () => {
    const few: TestingOptions = { method: "random", seed: 1, tests: 3, maxLength: 5 };
    const { machine } = learnWith(createApp("cart", "buggy"), few);
    expect(difference(machine, realMealy("cart", "buggy"))).not.toBeNull();
  });
});

describe("what a result may claim", () => {
  it("W-method: only up to learned states plus the bound", () => {
    const { machine } = learnWith(createApp("otp", "correct"), DEFAULT_W_METHOD);
    const { maxStates, text } = guaranteeOf(DEFAULT_W_METHOD, machine);
    expect(maxStates).toBe(7);
    expect(text).toContain("only if the real app has at most 7 states (6 learned + 1 extra)");
  });

  it("random testing: no guarantee at all", () => {
    const { machine } = learnWith(createApp("otp", "correct"), DEFAULT_RANDOM);
    const { maxStates, text } = guaranteeOf(DEFAULT_RANDOM, machine);
    expect(maxStates).toBeNull();
    expect(text).toContain("guarantees nothing");
  });
});

it.each([
  wMethod(-1),
  wMethod(4),
  wMethod(0.5),
  wMethod(Number.NaN),
  { ...DEFAULT_RANDOM, tests: 0 } as TestingOptions,
])("refuses invalid settings: %o", (options) => {
  expect(() => createTester(options)).toThrow(RangeError);
});

it("the learned machine predicts the app on long unseen words", () => {
  const app = createApp("vending", "buggy");
  const { machine } = learnWith(app, DEFAULT_W_METHOD);
  const random = seededRandom(99);
  app.reset();
  let state = machine.initial;
  for (let i = 0; i < 5000; i++) {
    const action = machine.actions[random(machine.actions.length)]!;
    const { to, output } = step(machine, state, action);
    expect(app.perform(action)).toBe(output);
    state = to;
  }
});
