import type { BlackBoxApp } from "../apps/types.ts";
import type { Word } from "./mealy.ts";

/** Learning queries fill the table; testing queries check a guess. */
export type Purpose = "learning" | "testing";

export interface QueryCount {
  /** Queries that really ran on the app. */
  asked: number;
  /** Queries answered from memory. */
  cached: number;
}

export type QueryStats = Record<Purpose, QueryCount>;

interface CacheNode {
  readonly children: Map<string, { output: string; node: CacheNode }>;
}

/**
 * The single gateway to the app. It resets the app before every query and never
 * asks the same thing twice.
 *
 * The cache is a tree of actions. The answer to a word contains the answer to
 * each of its prefixes, so those count as already known too.
 */
export class QueryOracle {
  readonly actions: readonly string[];
  readonly #app: BlackBoxApp;
  readonly #cache: CacheNode = { children: new Map() };
  readonly #stats: QueryStats = {
    learning: { asked: 0, cached: 0 },
    testing: { asked: 0, cached: 0 },
  };

  #longest = 0;

  constructor(app: BlackBoxApp) {
    this.#app = app;
    this.actions = [...app.actions];
  }

  /** The outputs the app gives for `word`, starting from a fresh reset. */
  query(word: Word, purpose: Purpose): string[] {
    if (word.length === 0) return [];
    const known = this.#lookup(word);
    if (known) {
      this.#stats[purpose].cached += 1;
      return known;
    }
    this.#stats[purpose].asked += 1;
    this.#longest = Math.max(this.#longest, word.length);
    this.#app.reset();
    const outputs = word.map((action) => this.#app.perform(action));
    this.#remember(word, outputs);
    return outputs;
  }

  /** Number of actions in the longest query that ran on the app. */
  get longest(): number {
    return this.#longest;
  }

  stats(): QueryStats {
    return { learning: { ...this.#stats.learning }, testing: { ...this.#stats.testing } };
  }

  #lookup(word: Word): string[] | null {
    const outputs: string[] = [];
    let node = this.#cache;
    for (const action of word) {
      const child = node.children.get(action);
      if (!child) return null;
      outputs.push(child.output);
      node = child.node;
    }
    return outputs;
  }

  #remember(word: Word, outputs: readonly string[]): void {
    let node = this.#cache;
    word.forEach((action, i) => {
      const output = outputs[i]!;
      let child = node.children.get(action);
      if (!child) {
        child = { output, node: { children: new Map() } };
        node.children.set(action, child);
      } else if (child.output !== output) {
        // L* is only sound for deterministic apps, so stop instead of guessing.
        throw new Error(
          `The app is not deterministic: "${word.slice(0, i + 1).join(", ")}" ` +
            `gave "${child.output}" before and "${output}" now`,
        );
      }
      node = child.node;
    });
  }
}
