import { describe, expect, it } from "vitest";
import { statesOf, type MealyMachine } from "../src/core/mealy.ts";
import { equivalenceClasses, minimise } from "../src/core/minimise.ts";
import { shortestDifference } from "../src/core/product.ts";
import { countDistinctStates, difference, randomMachine } from "./helpers/machines.ts";

/** A light switch written wastefully: Off and Off2 behave alike, Lost is unreachable. */
const wasteful: MealyMachine = {
  actions: ["press"],
  initial: "Off",
  transitions: {
    Off: { press: { to: "On", output: "on" } },
    On: { press: { to: "Off2", output: "off" } },
    Off2: { press: { to: "On", output: "on" } },
    Lost: { press: { to: "Lost", output: "?" } },
  },
};

describe("partition refinement", () => {
  it("merges states that behave alike and drops unreachable ones", () => {
    expect(equivalenceClasses(wasteful)).toEqual([["Off", "Off2"], ["On"]]);
    const small = minimise(wasteful);
    expect(statesOf(small)).toEqual(["Off", "On"]);
    expect(difference(small, wasteful)).toBeNull();
  });

  it("keeps behaviour and reaches the true minimum on 500 random machines", () => {
    for (let seed = 1; seed <= 500; seed++) {
      const machine = randomMachine(seed);
      const small = minimise(machine);
      expect(difference(small, machine), `seed ${seed}`).toBeNull();
      expect(statesOf(small).length, `seed ${seed}`).toBe(countDistinctStates(machine));
    }
  });
});

describe("shortest difference", () => {
  it("agrees with a separate implementation on 500 pairs of random machines", () => {
    for (let seed = 1; seed <= 500; seed++) {
      const a = randomMachine(seed);
      const b = randomMachine(seed + 1000);
      if (a.actions.length !== b.actions.length) continue;
      expect(shortestDifference(a, b), `seed ${seed}`).toEqual(difference(a, b));
    }
  });
});
