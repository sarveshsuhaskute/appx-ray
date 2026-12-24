import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion } from "../src/apps/index.ts";
import { splittingSuffix } from "../src/core/counterexample.ts";
import { learn, type EquivalenceTester } from "../src/core/lstar.ts";
import { outputsOf, statesOf } from "../src/core/mealy.ts";
import { QueryOracle } from "../src/core/oracle.ts";
import { ObservationTable } from "../src/core/table.ts";
import { createTester, DEFAULT_RANDOM } from "../src/core/testing.ts";
import {
  appFrom,
  countDistinctStates,
  difference,
  enoughFor,
  perfectTeacher,
  randomMachine,
  realMealy,
} from "./helpers/machines.ts";

const VERSIONS: AppVersion[] = ["correct", "buggy"];
const ALL = APPS.flatMap(({ id }) => VERSIONS.map((version) => ({ id, version })));
const ONE = { counterexamples: "one-suffix" } as const;

describe("one suffix per counterexample (Rivest and Schapire)", () => {
  describe.each(ALL)("$id ($version)", ({ id, version }) => {
    const real = realMealy(id, version);
    it.each([enoughFor(id), DEFAULT_RANDOM])("learns the exact minimal machine with $method", (options) => {
      const { machine } = learn(createApp(id, version), createTester(options), ONE);
      expect(difference(machine, real)).toBeNull();
      expect(statesOf(machine)).toHaveLength(countDistinctStates(real));
    });

    it("never asks more learning queries than adding all suffixes", () => {
      const cost = (counterexamples: "all-suffixes" | "one-suffix") =>
        learn(createApp(id, version), createTester(enoughFor(id)), { counterexamples }).stats.learning
          .asked;
      expect(cost("one-suffix")).toBeLessThanOrEqual(cost("all-suffixes"));
    });
  });

  it("adds one column per counterexample, and each one creates a new state", () => {
    let checked = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const real = randomMachine(seed);
      const { steps } = learn(appFrom(real), perfectTeacher(real), ONE);
      steps.forEach((step, i) => {
        if (step.kind !== "columns-added") return;
        expect(step.newSuffixes, `seed ${seed}`).toHaveLength(1);
        const next = steps.slice(i).find((s) => s.kind === "hypothesis")!;
        expect(next.diagram.states.length).toBeGreaterThan(step.diagram.states.length);
        checked += 1;
      });
    }
    expect(checked).toBeGreaterThan(50);
  });

  it("learns 500 random machines exactly", () => {
    for (let seed = 1; seed <= 500; seed++) {
      const real = randomMachine(seed);
      const { machine } = learn(appFrom(real), perfectTeacher(real), ONE);
      expect(difference(machine, real), `seed ${seed}`).toBeNull();
      expect(statesOf(machine).length, `seed ${seed}`).toBe(countDistinctStates(real));
    }
  });

  it("finds the suffix with about log2 of the length in queries", () => {
    // The first OTP guess has 3 states. "resend" keeps its state, so it only adds length.
    const oracle = new QueryOracle(createApp("otp", "correct"));
    const table = new ObservationTable(oracle);
    for (;;) {
      const empty = table.nextUnfilled();
      const open = empty ?? table.findUnclosed();
      if (!open) break;
      if (empty) table.fillRow(empty);
      else table.promote(open);
    }
    const machine = table.toMachine();
    const word = ["request", ...Array<string>(27).fill("resend"), "wrong", "wrong", "wrong"];
    const before = oracle.stats().learning;
    const suffix = splittingSuffix(word, outputsOf(machine, word).at(-1)!, machine, table, oracle);
    const after = oracle.stats().learning;
    expect(after.asked + after.cached - before.asked - before.cached).toBeLessThanOrEqual(
      Math.ceil(Math.log2(word.length)),
    );
    // It must separate two histories that the first guess merged.
    expect(suffix).toEqual(["wrong", "wrong"]);
  });
});

describe("a guess that contradicts its own table", () => {
  /** How often the guess was refuted by the table, without asking the tester. */
  function refutedByTable(counterexamples: "all-suffixes" | "one-suffix"): number {
    let count = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const real = randomMachine(seed);
      let asked = 0;
      const teacher: EquivalenceTester = (guess) => {
        asked += 1;
        return difference(guess, real);
      };
      count += learn(appFrom(real), teacher, { counterexamples }).rounds - asked;
    }
    return count;
  }

  it("never happens when all suffixes are added, but does with one suffix", () => {
    expect(refutedByTable("all-suffixes")).toBe(0);
    expect(refutedByTable("one-suffix")).toBeGreaterThan(0);
  });
});
