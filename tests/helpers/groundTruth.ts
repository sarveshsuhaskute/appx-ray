import { LruCacheApp } from "../../src/apps/external/lruCache.ts";
import { CartApp } from "../../src/apps/internal/cart.ts";
import type { InspectableApp } from "../../src/apps/internal/inspectable.ts";
import { OtpApp } from "../../src/apps/internal/otp.ts";
import { VendingApp } from "../../src/apps/internal/vending.ts";
import type { AppVersion } from "../../src/apps/types.ts";

/** The real machine of an app: state -> action -> [next state, output]. */
export interface RealMachine {
  initial: string;
  actions: readonly string[];
  table: Record<string, Record<string, [next: string, output: string]>>;
}

const BUILDERS: Record<string, (version: AppVersion) => InspectableApp> = {
  otp: (version) => new OtpApp(version),
  vending: (version) => new VendingApp(version),
  cart: (version) => new CartApp(version),
  "lru-cache": (version) => new LruCacheApp(version),
};

/**
 * Walk every reachable state of an app by looking inside it. Only tests may do
 * this: it is the answer key that learned machines are marked against.
 */
export function realMachine(id: string, version: AppVersion): RealMachine {
  const app = BUILDERS[id]!(version);
  app.reset();
  const initial = app.peekState();
  const table: RealMachine["table"] = {};
  const queue: { state: string; path: string[] }[] = [{ state: initial, path: [] }];
  const seen = new Set([initial]);

  for (const { state, path } of queue) {
    const row: RealMachine["table"][string] = {};
    for (const action of app.actions) {
      app.reset();
      for (const step of path) app.perform(step);
      const output = app.perform(action);
      const next = app.peekState();
      row[action] = [next, output];
      if (!seen.has(next)) {
        seen.add(next);
        queue.push({ state: next, path: [...path, action] });
      }
    }
    table[state] = row;
  }
  return { initial, actions: app.actions, table };
}
