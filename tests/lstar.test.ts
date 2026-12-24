import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion, type BlackBoxApp } from "../src/apps/index.ts";
import { suffixesOf } from "../src/core/counterexample.ts";
import { learn, type LearningResult } from "../src/core/lstar.ts";
import { statesOf } from "../src/core/mealy.ts";
import { QueryOracle } from "../src/core/oracle.ts";
import { ObservationTable } from "../src/core/table.ts";
import {
  appFrom,
  countDistinctStates,
  difference,
  perfectTeacher,
  randomMachine,
  realMealy,
} from "./helpers/machines.ts";

const VERSIONS: AppVersion[] = ["correct", "buggy"];
const ALL = APPS.flatMap(({ id }) => VERSIONS.map((version) => ({ id, version })));

const learnApp = (id: string, version: AppVersion): LearningResult =>
  learn(createApp(id, version), perfectTeacher(realMealy(id, version)));

describe.each(ALL)("learning $id ($version) with a perfect teacher", ({ id, version }) => {
  const real = realMealy(id, version);

  it("gives a machine equivalent to the real one, with no spare states", () => {
    const { machine } = learnApp(id, version);
    expect(difference(machine, real)).toBeNull();
    expect(statesOf(machine)).toHaveLength(countDistinctStates(real));
  });

  it("records steps that only ever grow and end at the final machine", () => {
    const { machine, steps } = learnApp(id, version);
    const sizes = steps.map((s) => s.diagram.states.length);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(steps[0]!.kind).toBe("start");
    const last = steps.at(-1)!;
    expect(last.kind).toBe("finished");
    expect(last.diagram.edges).toHaveLength(statesOf(machine).length * machine.actions.length);
    for (const { from, action, output, to } of last.diagram.edges) {
      expect(machine.transitions[from]![action]).toEqual({ to, output });
    }
  });

  it("adds one state for every new-state step", () => {
    const { machine, steps } = learnApp(id, version);
    const created = steps.filter((s) => s.kind === "new-state").length;
    expect(created + 1).toBe(statesOf(machine).length);
  });
});

describe("OTP login", () => {
  it.each(VERSIONS)("learns exactly 6 states (%s)", (version) => {
    expect(statesOf(learnApp("otp", version).machine)).toHaveLength(6);
  });

  it("first guesses only 3 states, because Sent0, Sent1 and Sent2 look alike", () => {
    const first = learnApp("otp", "correct").steps.find((s) => s.kind === "hypothesis")!;
    expect(first.diagram.states.map((s) => s.access)).toEqual([
      [],
      ["request"],
      ["request", "correct"],
    ]);
  });
});

describe("random machines", () => {
  it("learns 300 of them exactly, always with the minimum number of states", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const real = randomMachine(seed);
      const { machine } = learn(appFrom(real), perfectTeacher(real));
      expect(difference(machine, real), `seed ${seed}`).toBeNull();
      expect(statesOf(machine).length, `seed ${seed}`).toBe(countDistinctStates(real));
    }
  });
});

describe("observation table", () => {
  it("detects a row that is not closed and is closed after promoting it", () => {
    const table = new ObservationTable(new QueryOracle(createApp("otp", "correct")));
    for (let word = table.nextUnfilled(); word; word = table.nextUnfilled()) table.fillRow(word);
    expect(table.findUnclosed()).toEqual(["request"]);
    expect(() => table.toMachine()).toThrow("not closed");
    expect(table.promote(["request"])).toBe("q1");
    expect(table.findUnclosed()).toBeNull();
  });

  it("refuses to promote a row that is already a state", () => {
    const table = new ObservationTable(new QueryOracle(createApp("otp", "correct")));
    table.fillRow(["wrong"]);
    expect(() => table.promote(["wrong"])).toThrow("already a known state");
  });

  it("adds every suffix of a counterexample to E", () => {
    expect(suffixesOf(["a", "b", "c"])).toEqual([["c"], ["b", "c"], ["a", "b", "c"]]);
    for (const step of learnApp("otp", "buggy").steps) {
      if (step.kind !== "columns-added") continue;
      expect(step.table.suffixes).toEqual(
        expect.arrayContaining(suffixesOf(step.counterexample!) as string[][]),
      );
    }
  });
});

describe("query oracle", () => {
  /** Wrap an app and log every call that reaches it. */
  function spy(app: BlackBoxApp) {
    const runs: string[][] = [];
    const wrapped: BlackBoxApp = {
      actions: app.actions,
      reset: () => {
        runs.push([]);
        app.reset();
      },
      perform: (action) => {
        if (runs.length === 0) throw new Error("performed before any reset");
        runs.at(-1)!.push(action);
        return app.perform(action);
      },
    };
    return { wrapped, runs };
  }

  it("resets before every query, never repeats one, and counts correctly", () => {
    const { wrapped, runs } = spy(createApp("otp", "buggy"));
    const { stats } = learn(wrapped, perfectTeacher(realMealy("otp", "buggy")));
    const words = runs.map((run) => run.join(" "));
    expect(new Set(words).size).toBe(words.length);
    expect(stats.learning.asked + stats.testing.asked).toBe(runs.length);
    expect(stats.learning.cached).toBeGreaterThan(0);
  });

  it("answers a repeated word, or a prefix of it, from the cache", () => {
    const { wrapped, runs } = spy(createApp("otp", "correct"));
    const oracle = new QueryOracle(wrapped);
    oracle.query(["request", "wrong"], "learning");
    expect(oracle.query(["request", "wrong"], "learning")).toEqual(["OTP sent", "wrong OTP"]);
    expect(oracle.query(["request"], "learning")).toEqual(["OTP sent"]);
    expect(runs).toHaveLength(1);
    expect(oracle.stats().learning).toEqual({ asked: 1, cached: 2 });
  });

  it("stops if the app is not deterministic", () => {
    let calls = 0;
    const oracle = new QueryOracle({
      actions: ["a", "b"],
      reset: () => {},
      perform: () => `${calls++}`,
    });
    oracle.query(["a"], "learning");
    expect(() => oracle.query(["a", "b"], "learning")).toThrow("not deterministic");
  });
});

it("rejects a false counterexample", () => {
  expect(() => learn(createApp("otp", "correct"), () => ["request"])).toThrow(
    "Not a counterexample",
  );
});

it("gives up on an app with unlimited states", () => {
  let count = 0;
  const counter: BlackBoxApp = {
    actions: ["add"],
    reset: () => {
      count = 0;
    },
    perform: () => `${++count}`,
  };
  expect(() => learn(counter, () => null, { maxStates: 20 })).toThrow("may not be finite");
});
