import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion } from "../src/apps/index.ts";
import { findBug } from "../src/bugfinder/findBug.ts";
import { buildElements, placeOnEllipse } from "../src/client/diagramElements.ts";
import { noteFor, separations } from "../src/client/theory.ts";
import { learn } from "../src/core/lstar.ts";
import { outputsOf, statesOf } from "../src/core/mealy.ts";
import { createTester, DEFAULT_W_METHOD, guaranteeOf } from "../src/core/testing.ts";
import { specOf } from "../src/specs/index.ts";

const SIZE = { width: 700, height: 420 };

const learnApp = (id: string, version: AppVersion) =>
  learn(createApp(id, version), createTester(DEFAULT_W_METHOD));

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
      const guarantee = guaranteeOf(DEFAULT_W_METHOD, machine);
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
