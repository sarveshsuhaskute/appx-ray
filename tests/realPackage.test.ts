import LruCacheBuggy from "lru-cache-buggy";
import LruCacheFixed from "lru-cache-fixed";
import buggyInfo from "lru-cache-buggy/package.json" with { type: "json" };
import fixedInfo from "lru-cache-fixed/package.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion } from "../src/apps/index.ts";
import { findBug } from "../src/bugfinder/findBug.ts";
import { learn } from "../src/core/lstar.ts";
import { statesOf } from "../src/core/mealy.ts";
import {
  createTester,
  DEFAULT_RANDOM,
  DEFAULT_W_METHOD,
  guaranteeOf,
  type TestingOptions,
} from "../src/core/testing.ts";
import { specOf } from "../src/specs/index.ts";
import { countDistinctStates, difference, realMealy } from "./helpers/machines.ts";

/** lru-cache was not written for this project, so its bug was not planted. */
const ID = "lru-cache";
const BUG = ["set A", "delete A", "set A", "set B", "get A"];
const TWO_EXTRA: TestingOptions = { method: "w-method", extraStates: 2 };

function check(version: AppVersion, options: TestingOptions) {
  const { machine } = learn(createApp(ID, version), createTester(options));
  const guarantee = guaranteeOf(options, machine);
  return { machine, report: findBug(createApp(ID, version), machine, specOf(ID), guarantee) };
}

describe("the published package itself", () => {
  it("is the release that the interface names", () => {
    const { releases } = APPS.find(({ id }) => id === ID)!;
    expect(releases).toEqual({ correct: fixedInfo.version, buggy: buggyInfo.version });
    expect([fixedInfo.name, buggyInfo.name]).toEqual(["lru-cache", "lru-cache"]);
  });

  it.each([
    { release: "7.1.3", Cache: LruCacheBuggy, answer: "B" },
    { release: "7.2.3", Cache: LruCacheFixed, answer: "A" },
  ])("$release answers $answer for key A, without any code of this project", ({ Cache, answer }) => {
    const cache = new Cache({ max: 2 });
    cache.set("A", "A");
    cache.delete("A");
    cache.set("A", "A");
    cache.set("B", "B");
    expect(cache.get("A")).toBe(answer);
  });
});

describe("the real behaviour, found by walking the library's own bookkeeping", () => {
  it.each([
    { version: "correct", states: 4 },
    { version: "buggy", states: 9 },
  ] as const)("$version: $states states that behave differently", ({ version, states }) => {
    expect(countDistinctStates(realMealy(ID, version))).toBe(states);
  });
});

describe("AppX-Ray on the real package", () => {
  it.each([TWO_EXTRA, DEFAULT_RANDOM])("finds and confirms the bug with $method", (options) => {
    const { machine, report } = check("buggy", options);
    expect(statesOf(machine)).toHaveLength(9);
    expect(difference(machine, realMealy(ID, "buggy"))).toBeNull();
    if (report.status !== "confirmed") throw new Error(report.explanation);
    expect(report.steps.map((s) => s.action)).toEqual(BUG);
    expect(report.steps.at(-1)).toMatchObject({ expected: "value A", actual: "value B" });
  });

  it.each([TWO_EXTRA, DEFAULT_RANDOM])("reports no bug in the fixed release with $method", (options) => {
    expect(check("correct", options).report.status).toBe("none");
  });

  it("misses the bug with 1 extra state, and says how little that proves", () => {
    const { machine, report } = check("buggy", DEFAULT_W_METHOD);
    expect(statesOf(machine)).toHaveLength(4);
    expect(difference(machine, realMealy(ID, "buggy"))).not.toBeNull();
    expect(report.status).toBe("none");
    // The real app has 9 states, so the promise below is kept.
    expect(report.explanation).toContain("only if the real app has at most 5 states");
  });
});
