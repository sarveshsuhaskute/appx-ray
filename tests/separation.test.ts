import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion, type BlackBoxApp } from "../src/apps/index.ts";
import { learn } from "../src/core/lstar.ts";
import { difference, perfectTeacher, realMealy } from "./helpers/machines.ts";

const ROOT = resolve(import.meta.dirname, "..");
const CORE = resolve(ROOT, "src/core");
/** Folders that must work without knowing how an app is built. */
const GUARDED = ["src/core", "src/specs", "src/bugfinder"];
const PUBLIC_TYPES = "src/apps/types.ts";

/**
 * Everything a source file imports or re-exports. Loading code at run time, with
 * import() or require, is reported whatever its argument is, because a computed
 * path could point anywhere.
 */
function importsOf(source: string): string[] {
  const fixed = /\b(?:from|import)\s*["']([^"']+)["']/g;
  const loadedAtRunTime = /\bimport\s*\(|\brequire\b|\bcreateRequire\b/g;
  return [
    ...[...source.matchAll(fixed)].map((match) => match[1]!),
    ...[...source.matchAll(loadedAtRunTime)].map(() => "<run-time import>"),
  ];
}

/** Why an import made by `file` is not allowed in a guarded folder, or null. */
function violation(file: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return `${file} imports outside code: ${specifier}`;
  const target = relative(ROOT, resolve(dirname(file), specifier));
  if (target === PUBLIC_TYPES) return null;
  // The learner may use only itself: not the specifications, and not the bug finder.
  const reachable = file.startsWith(`${CORE}/`) ? ["src/core"] : GUARDED;
  if (reachable.some((folder) => target.startsWith(`${folder}/`))) return null;
  return `${relative(ROOT, file)} imports ${target}`;
}

const filesIn = (folder: string): string[] =>
  readdirSync(resolve(ROOT, folder), { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => resolve(ROOT, folder, name));

describe("the learner cannot see inside an app", () => {
  it.each(GUARDED)("%s imports nothing from the apps except the public interface", (folder) => {
    const files = filesIn(folder);
    expect(files.length).toBeGreaterThan(0);
    const violations = files.flatMap((file) =>
      importsOf(readFileSync(file, "utf8")).flatMap((name) => violation(file, name) ?? []),
    );
    expect(violations).toEqual([]);
  });

  it("nothing in the whole program looks inside an app except src/apps itself", () => {
    const offenders = filesIn("src")
      .filter((file) => !file.startsWith(resolve(ROOT, "src/apps")))
      .filter((file) => /apps\/(internal|external)|lru-cache-(buggy|fixed)|peekState/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the public interface file contains types only and imports nothing", () => {
    const source = readFileSync(resolve(ROOT, PUBLIC_TYPES), "utf8");
    expect(importsOf(source)).toEqual([]);
    expect(source).not.toMatch(/^export (?!type |interface )/m);
  });

  it("the import check itself catches a cheating learner", () => {
    const file = resolve(CORE, "cheat.ts");
    const cheats = [
      `import { OtpApp } from "../apps/internal/otp.ts";`,
      `export * from "../apps/index.ts";`,
      `const m = await import("../apps/internal/cart.ts");`,
      `const n = await import(someVariable);`,
      `const r = require("../apps/internal/otp.ts");`,
      `import "../../tests/helpers/groundTruth.ts";`,
      `import { otpSpec } from "../specs/otp.ts";`,
      `import { readFileSync } from "node:fs";`,
      `import Cache from "lru-cache-buggy";`,
    ];
    for (const cheat of cheats) {
      const found = importsOf(cheat).flatMap((name) => violation(file, name) ?? []);
      expect(found, cheat).toHaveLength(1);
    }
  });

  const versions: AppVersion[] = ["correct", "buggy"];
  it.each(APPS.flatMap(({ id }) => versions.map((version) => ({ id, version }))))(
    "learns $id ($version) while every non-public access throws",
    ({ id, version }) => {
      const allowed = ["actions", "reset", "perform"];
      const deny = (what: string) => (): never => {
        throw new Error(`Learner tried to ${what} the app`);
      };
      // A plain copy as target: a Proxy may not guard a frozen object freely.
      const guarded = new Proxy<BlackBoxApp>(
        { ...createApp(id, version) },
        {
          get(target, property) {
            if (!allowed.includes(String(property))) {
              throw new Error(`Learner touched "${String(property)}"`);
            }
            return target[property as keyof BlackBoxApp];
          },
          set: deny("modify"),
          has: deny("probe"),
          ownKeys: deny("list the contents of"),
          getPrototypeOf: deny("inspect"),
          getOwnPropertyDescriptor: deny("inspect"),
        },
      );
      const real = realMealy(id, version);
      expect(difference(learn(guarded, perfectTeacher(real)).machine, real)).toBeNull();
    },
  );
});
