import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion } from "../src/apps/index.ts";
import { impostorOf } from "../src/core/impostor.ts";
import { learn } from "../src/core/lstar.ts";
import { outputsOf } from "../src/core/mealy.ts";
import { shortestDifference } from "../src/core/product.ts";
import { createTester, DEFAULT_RANDOM, DEFAULT_W_METHOD, guaranteeOf } from "../src/core/testing.ts";
import { specOf } from "../src/specs/index.ts";
import { appFrom, countDistinctStates } from "./helpers/machines.ts";

const VERSIONS: AppVersion[] = ["correct", "buggy"];
const ALL = APPS.flatMap(({ id }) => VERSIONS.map((version) => ({ id, version })));

describe("no finite set of tests is enough", () => {
  describe.each([DEFAULT_W_METHOD, DEFAULT_RANDOM])("with $method", (options) => {
    it.each(ALL)("an impostor of $id ($version) passes the whole run", ({ id, version }) => {
      const run = learn(createApp(id, version), createTester(options));
      const impostor = impostorOf(run.machine, run.longestQuery);

      // Exactly the same questions and answers, so exactly the same result.
      const fooled = learn(appFrom(impostor), createTester(options));
      expect(fooled.machine).toEqual(run.machine);
      expect(fooled.stats).toEqual(run.stats);

      // And yet it is a different app: it goes wrong one action later.
      expect(shortestDifference(impostor, run.machine)).toHaveLength(run.longestQuery + 1);

      // The guarantee is not broken, because the impostor is larger than the bound.
      const { maxStates } = guaranteeOf(options, run.machine);
      if (maxStates !== null) expect(countDistinctStates(impostor)).toBeGreaterThan(maxStates);
    });
  });

  it("is wrong on every action after its honest part", () => {
    const spec = specOf("otp");
    const word = ["request", "wrong", "wrong", "wrong", "resend"];
    const answers = outputsOf(impostorOf(spec, 3), word);
    const correct = outputsOf(spec, word);
    expect(answers.slice(0, 3)).toEqual(correct.slice(0, 3));
    expect(answers.slice(3)).toEqual(["not locked", "not locked"]);
  });

  it.each([-1, 1.5, Number.NaN])("refuses %s honest actions", (honestFor) => {
    expect(() => impostorOf(specOf("otp"), honestFor)).toThrow(RangeError);
  });
});
