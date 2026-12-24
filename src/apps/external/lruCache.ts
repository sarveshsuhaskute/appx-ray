import LruCacheBuggy from "lru-cache-buggy";
import LruCacheFixed from "lru-cache-fixed";
import { unknownAction, type InspectableApp } from "../internal/inspectable.ts";
import type { AppVersion } from "../types.ts";

const ACTIONS = ["set A", "set B", "get A", "delete A"] as const;

/**
 * Adapter for lru-cache, an npm package that was not written for this project.
 * It only passes each action on and turns the result into a message: the bug in
 * the older release is the package's own. Every key is stored with its own name
 * as the value, so a wrong value is easy to see.
 */
export class LruCacheApp implements InspectableApp {
  readonly actions = ACTIONS;
  readonly #Cache: typeof LruCacheFixed;
  #cache: InstanceType<typeof LruCacheFixed>;

  constructor(version: AppVersion) {
    this.#Cache = version === "correct" ? LruCacheFixed : LruCacheBuggy;
    this.#cache = new this.#Cache({ max: 2 });
  }

  reset(): void {
    this.#cache = new this.#Cache({ max: 2 });
  }

  perform(action: string): string {
    if (!(ACTIONS as readonly string[]).includes(action)) unknownAction(action);
    const [operation, key] = action.split(" ") as ["set" | "get" | "delete", string];
    if (operation === "get") {
      const value = this.#cache.get(key);
      return value === undefined ? "not found" : `value ${value}`;
    }
    if (operation === "set") this.#cache.set(key, key);
    else this.#cache.delete(key);
    return `size ${this.#cache.size}`;
  }

  /** All of the library's own bookkeeping. Many of these states behave the same. */
  peekState(): string {
    const c = this.#cache;
    return JSON.stringify({
      keyMap: [...c.keyMap],
      keyList: c.keyList,
      valList: c.valList,
      next: Array.from(c.next),
      prev: Array.from(c.prev),
      free: Array.from(c.free.heap).slice(0, c.free.length),
      rest: [c.head, c.tail, c.initialFill, c.size],
    });
  }
}
