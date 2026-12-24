import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion, type BlackBoxApp } from "../src/apps/index.ts";
import { findBug, type BugReport } from "../src/bugfinder/findBug.ts";
import { learn } from "../src/core/lstar.ts";
import { outputsOf, statesOf, type MealyMachine } from "../src/core/mealy.ts";
import { minimise } from "../src/core/minimise.ts";
import {
  createTester,
  DEFAULT_RANDOM,
  DEFAULT_W_METHOD,
  guaranteeOf,
  type TestingOptions,
} from "../src/core/testing.ts";
import { defineSpec } from "../src/specs/define.ts";
import { specOf } from "../src/specs/index.ts";
import {
  appFrom,
  countDistinctStates,
  difference,
  enoughFor,
  randomMachine,
  realMealy,
} from "./helpers/machines.ts";

/** The whole pipeline, as the interface will use it. */
function check(
  app: BlackBoxApp,
  spec: MealyMachine,
  options: TestingOptions = DEFAULT_W_METHOD,
): BugReport {
  const { machine } = learn(app, createTester(options));
  return findBug(app, machine, spec, guaranteeOf(options, machine));
}
const checkApp = (id: string, version: AppVersion, options?: TestingOptions) =>
  check(createApp(id, version), specOf(id), options);

function confirmed(report: BugReport) {
  if (report.status !== "confirmed") throw new Error(`Expected a bug, got: ${report.explanation}`);
  return report;
}

function wordsOfLength(actions: readonly string[], length: number): string[][] {
  if (length === 0) return [[]];
  return wordsOfLength(actions, length - 1).flatMap((w) => actions.map((a) => [...w, a]));
}

describe.each(APPS.map(({ id }) => id))("the specification of %s", (id) => {
  it("describes the correct app exactly and is minimal", () => {
    expect(difference(specOf(id), realMealy(id, "correct"))).toBeNull();
    expect(statesOf(minimise(specOf(id)))).toHaveLength(statesOf(specOf(id)).length);
  });
});

describe.each([DEFAULT_W_METHOD, DEFAULT_RANDOM])("bug finding with $method", (options) => {
  it.each(APPS.map(({ id }) => id))("reports no bug in the correct version of %s", (id) => {
    const report = checkApp(id, "correct", options);
    expect(report.status).toBe("none");
  });

  it.each([
    { id: "otp", word: "request wrong wrong wrong resend", expected: "locked", actual: "OTP resent" },
    { id: "vending", word: "coin5 refund coin5", expected: "balance 5", actual: "balance 10" },
    {
      id: "cart",
      word: "add coupon remove add coupon",
      expected: "coupon applied",
      actual: "coupon already used",
    },
  ])("finds the bug in $id: $word", ({ id, word, expected, actual }) => {
    const { steps } = confirmed(checkApp(id, "buggy", options));
    expect(steps.map((s) => s.action).join(" ")).toBe(word);
    expect(steps.at(-1)).toMatchObject({ expected, actual, learned: actual });
    expect(steps.slice(0, -1).every((s) => s.expected === s.actual)).toBe(true);
  });
});

describe("the reported sequence", () => {
  it.each(APPS.map(({ id }) => id))("is a shortest one for %s, by brute force", (id) => {
    const { steps } = confirmed(checkApp(id, "buggy", enoughFor(id)));
    const app = createApp(id, "buggy");
    for (let length = 1; length < steps.length; length++) {
      for (const word of wordsOfLength(app.actions, length)) {
        app.reset();
        expect(word.map((a) => app.perform(a))).toEqual(outputsOf(specOf(id), word));
      }
    }
  });

  it("follows a connected path in both machines", () => {
    const { steps } = confirmed(checkApp("otp", "buggy"));
    expect(steps[0]).toMatchObject({ learnedFrom: "q0", specFrom: "Start" });
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]!.learnedFrom).toBe(steps[i - 1]!.learnedTo);
      expect(steps[i]!.specFrom).toBe(steps[i - 1]!.specTo);
    }
    expect(steps.at(-1)!.specFrom).toBe("Locked");
  });

  it("is explained in plain English", () => {
    expect(confirmed(checkApp("otp", "buggy")).explanation).toBe(
      'Start with a fresh app and do "request", then "wrong" (3 times). Every answer so far is ' +
        "correct, and by the specification the app is now in state Locked. " +
        'Then do "resend". The app should answer "locked", but it answered "OTP resent". ' +
        "Confirmed by replaying the sequence on the real app.",
    );
  });
});

describe("replay on the real app", () => {
  it("resets the app and performs exactly the reported sequence", () => {
    const { machine } = learn(createApp("otp", "buggy"), createTester(DEFAULT_W_METHOD));
    const log: string[] = [];
    const app = createApp("otp", "buggy");
    app.perform("request"); // Left in a used state on purpose.
    const spy: BlackBoxApp = {
      actions: app.actions,
      reset: () => {
        log.push("RESET");
        app.reset();
      },
      perform: (action) => {
        log.push(action);
        return app.perform(action);
      },
    };
    confirmed(findBug(spy, machine, specOf("otp"), guaranteeOf(DEFAULT_W_METHOD, machine)));
    expect(log).toEqual(["RESET", "request", "wrong", "wrong", "wrong", "resend"]);
  });

  it("does not blame a correct app when the learned machine is incomplete", () => {
    const report = checkApp("otp", "correct", { method: "w-method", extraStates: 0 });
    expect(report.status).toBe("false-alarm");
    expect(report.explanation).toContain('the real app correctly answered "locked"');
    expect(report.explanation).toContain("the app may still have a bug");
  });

  it("does not trust a machine that was learned from a different app", () => {
    const { machine } = learn(createApp("otp", "buggy"), createTester(DEFAULT_W_METHOD));
    const guarantee = guaranteeOf(DEFAULT_W_METHOD, machine);
    const report = findBug(createApp("otp", "correct"), machine, specOf("otp"), guarantee);
    expect(report.status).toBe("false-alarm");
  });
});

it("with 0 extra states misses the cart bug, but says how little that proves", () => {
  const report = checkApp("cart", "buggy", { method: "w-method", extraStates: 0 });
  expect(report.status).toBe("none");
  expect(report.explanation).toContain("only if the real app has at most 6 states");
});

it("finds a shortest bug, or correctly none, in 300 random app and specification pairs", () => {
  const options: TestingOptions = { method: "w-method", extraStates: 3 };
  const outsideBound: number[] = [];
  let bugs = 0;
  let clean = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const real = randomMachine(seed);
    const other = randomMachine(seed + 5000);
    const spec = seed % 3 === 0 ? minimise(real) : other;
    if (spec.actions.length !== real.actions.length) continue;

    const app = appFrom(real);
    const { machine } = learn(app, createTester(options));
    const guarantee = guaranteeOf(options, machine);
    if (difference(machine, real) !== null) {
      // Learning may only be wrong when the real app is larger than the bound.
      expect(countDistinctStates(real), `seed ${seed}`).toBeGreaterThan(guarantee.maxStates!);
      outsideBound.push(seed);
      continue;
    }
    const report = findBug(app, machine, spec, guarantee);
    const truth = difference(real, spec);
    if (truth === null) {
      expect(report.status, `seed ${seed}`).toBe("none");
      clean += 1;
    } else {
      expect(confirmed(report).steps.length, `seed ${seed}`).toBe(truth.length);
      bugs += 1;
    }
  }
  expect(bugs).toBeGreaterThan(50);
  expect(clean).toBeGreaterThan(90);
  // Machine 81 has 7 states but looks like 1, and 1 + 3 extra covers only 4.
  expect(outsideBound).toEqual([81]);
});

describe("handwritten specifications are checked for mistakes", () => {
  it.each([
    ["a missing action", { A: { x: ["A", "ok"] } }, "says nothing about y"],
    ["an unknown state", { A: { x: ["B", "ok"], y: ["A", "ok"] } }, "unknown state B"],
    ["an unknown action", { A: { x: ["A", "ok"], y: ["A", "ok"], z: ["A", "ok"] } }, "unknown actions: z"],
  ] as const)("catches %s", (_, table, message) => {
    expect(() => defineSpec(["x", "y"], "A", table as never)).toThrow(message);
  });

  it("refuses to compare an app with a specification for other actions", () => {
    expect(() => check(createApp("otp", "correct"), specOf("cart"))).toThrow("specification covers");
  });

  it("refuses an unknown app", () => {
    expect(() => specOf("toString")).toThrow("No specification");
  });
});
