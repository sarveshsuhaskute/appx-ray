import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion } from "../src/apps/index.ts";
import { findBug } from "../src/bugfinder/findBug.ts";
import { buildElements, placeOnEllipse } from "../src/client/diagramElements.ts";
import { difference, testingDominates } from "../src/client/comparison.ts";
import { describeImpostor, noteFor, separations } from "../src/client/theory.ts";
import type { CompareRow, MethodCost } from "../src/server/contract.ts";
import { learn } from "../src/core/lstar.ts";
import { outputsOf, statesOf } from "../src/core/mealy.ts";
import { createTester, guaranteeOf } from "../src/core/testing.ts";
import { specOf } from "../src/specs/index.ts";
import { enoughFor } from "./helpers/machines.ts";

const SIZE = { width: 700, height: 420 };

const learnApp = (id: string, version: AppVersion) =>
  learn(createApp(id, version), createTester(enoughFor(id)));

describe("theory notes", () => {
  it("claims only separations that the learned machine really shows", () => {
    for (const { id } of APPS) {
      const { machine, steps } = learnApp(id, "buggy");
      for (const step of steps.filter((s) => s.kind === "new-state")) {
        const list = separations(step.table, step.row!);
        // One reason for every older state.
        expect(list).toHaveLength(step.diagram.states.length - 1);
        const here = step.diagram.states.at(-1)!.id;
        for (const { state, suffix, here: a, there: b } of list) {
          expect(outputsOf(machine, suffix, here).join(", ")).toBe(a);
          expect(outputsOf(machine, suffix, state).join(", ")).toBe(b);
          expect(a).not.toBe(b);
        }
      }
    }
  });

  it("has a note for every step of a run", () => {
    const { steps, machine } = learnApp("otp", "buggy");
    for (const step of steps) {
      expect(noteFor(step, statesOf(machine).length).text).not.toMatch(/undefined|null/);
    }
  });
});

it("states the gap that is left after a run", () => {
  expect(describeImpostor({ honestFor: 7, states: 30 })).toContain("wrong from action 8 on");
});

describe("comparison in words", () => {
  const cost = (learning: number, testing: number): MethodCost => ({
    learning, testing, states: 1, rounds: 1, columns: 1,
  });
  const rows = (all: MethodCost, one: MethodCost): CompareRow[] => [
    { appId: "otp", version: "correct", costs: { "all-suffixes": all, "one-suffix": one } },
  ];
  it.each([
    [cost(200, 800), cost(100, 800), "50% fewer", "10% fewer"],
    [cost(200, 800), cost(100, 1000), "50% fewer", "10% more"],
    [cost(200, 800), cost(200, 800), "the same number of", "the same number of"],
    [cost(1000, 0), cost(1001, 0), "almost the same number of", "almost the same number of"],
  ])("case %#", (all, one, learning, total) => {
    expect(difference(rows(all, one), "learning")).toBe(learning);
    expect(difference(rows(all, one), "total")).toBe(total);
  });

  it("blames testing only when testing really asks most queries", () => {
    expect(testingDominates(rows(cost(200, 800), cost(100, 800)))).toBe(true);
    expect(testingDominates(rows(cost(200, 0), cost(100, 5)))).toBe(false);
  });
});

describe("diagram", () => {
  it("draws every transition of the final machine exactly once", () => {
    const { machine, steps } = learnApp("cart", "buggy");
    const elements = buildElements(steps.at(-1)!, 7, [], true, SIZE);
    const labels = elements.flatMap(({ data }) =>
      typeof data["label"] === "string" && data["source"]
        ? data["label"].replaceAll(" /\n", " / ").split("\n").map((line) => {
            const [names, output] = line.split(" / ") as [string, string];
            return { from: data["source"], to: data["target"], output, names: names.split(", ") };
          })
        : [],
    );
    // "others" stands for the actions of that state without a label of their own.
    const lines = labels.flatMap(({ from, to, output, names }) => {
      const named = labels.filter((l) => l.from === from).flatMap((l) => l.names);
      const meant =
        names[0] === "others" ? machine.actions.filter((a) => !named.includes(a)) : names;
      return meant.map((a) => `${from} ${a} ${output} ${to}`);
    });
    expect(labels.some(({ names }) => names[0] === "others")).toBe(true);
    const expected = statesOf(machine).flatMap((state) =>
      machine.actions.map((a) => {
        const { to, output } = machine.transitions[state]![a]!;
        return `${state} ${a} ${output} ${to}`;
      }),
    );
    expect(lines.sort()).toEqual(expected.sort());
  });

  it("marks exactly the failing path, even when loops are hidden", () => {
    for (const { id } of APPS) {
      const { machine, steps } = learnApp(id, "buggy");
      const guarantee = guaranteeOf(enoughFor(id), machine);
      const report = findBug(createApp(id, "buggy"), machine, specOf(id), guarantee);
      if (report.status !== "confirmed") throw new Error("Expected a bug");
      const elements = buildElements(steps.at(-1)!, statesOf(machine).length, report.steps, false, SIZE);
      const labels = elements
        .filter(({ classes }) => /\bbug/.test(String(classes)))
        .map(({ data }) => String(data["label"]).replaceAll(" /\n", " / "))
        .join("\n");
      report.steps.forEach((s, i) => {
        expect(labels).toMatch(new RegExp(`\\b${i + 1}\\b[^/]*${s.action} / `));
      });
      expect(elements.filter(({ classes }) => /bug-end/.test(String(classes)))).toHaveLength(1);
    }
  });

  it("never puts two states in the same place", () => {
    for (let count = 1; count <= 10; count++) {
      const places = placeOnEllipse(count, SIZE).map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`);
      expect(new Set(places).size).toBe(count);
    }
  });
});
