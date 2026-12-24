import { outputsOf, type MealyMachine, type Transition, type Word } from "./mealy.ts";
import type { QueryOracle } from "./oracle.ts";

const keyOf = (word: Word): string => JSON.stringify(word);

export interface TableRow {
  readonly prefix: Word;
  /** True for a row of S, false for a one-action extension. */
  readonly inS: boolean;
  /** One entry per suffix: the outputs seen while reading that suffix. */
  readonly cells: readonly (readonly string[])[];
  /** The state whose row equals this one, or null if there is none yet. */
  readonly state: string | null;
}

export interface TableSnapshot {
  readonly suffixes: readonly Word[];
  readonly rows: readonly TableRow[];
}

export interface PartialDiagram {
  readonly states: readonly { id: string; access: Word }[];
  /** `to` is null while the target row matches no known state. */
  readonly edges: readonly { from: string; action: string; output: string; to: string | null }[];
}

/**
 * Angluin's observation table, adapted to Mealy machines.
 *
 * Rows are access words: S (one per state found) and S.A (S plus one action).
 * Columns are suffixes E. The cell (p, e) holds the outputs the app gives while
 * reading e after p. For a DFA it would hold a single accept/reject bit.
 *
 * S only ever receives a row that differs from every row already in S. The rows
 * of S are therefore always distinct, and the consistency check of the original
 * algorithm can never fail, so it is not needed.
 */
export class ObservationTable {
  readonly #oracle: QueryOracle;
  readonly #prefixes: Word[] = [[]];
  readonly #suffixes: Word[];
  readonly #cells = new Map<string, string[][]>();

  constructor(oracle: QueryOracle) {
    this.#oracle = oracle;
    // Single actions come first, so each row directly holds the outputs of its
    // own outgoing transitions.
    this.#suffixes = oracle.actions.map((action) => [action]);
    this.fillRow([]);
  }

  get prefixes(): readonly Word[] {
    return this.#prefixes;
  }

  get suffixes(): readonly Word[] {
    return this.#suffixes;
  }

  /** Ask the app for whatever this row is still missing. */
  fillRow(prefix: Word): void {
    const key = keyOf(prefix);
    const cells = this.#cells.get(key) ?? [];
    for (const suffix of this.#suffixes.slice(cells.length)) {
      const outputs = this.#oracle.query([...prefix, ...suffix], "learning");
      cells.push(outputs.slice(prefix.length));
    }
    this.#cells.set(key, cells);
  }

  /** The first one-action extension that has not been asked about yet. */
  nextUnfilled(): Word | null {
    return this.#extensions().find((word) => !this.#cells.has(keyOf(word))) ?? null;
  }

  /** Closedness: every extension must look like some row of S. */
  findUnclosed(): Word | null {
    return (
      this.#extensions().find(
        (word) => this.#cells.has(keyOf(word)) && this.stateOf(word) === null,
      ) ?? null
    );
  }

  /** Move an extension into S. Its row is new, so this is a new state. */
  promote(prefix: Word): string {
    if (this.stateOf(prefix) !== null) throw new Error("That row is already a known state");
    this.#prefixes.push(prefix);
    return this.stateOf(prefix)!;
  }

  /** The access word that stands for a state in the table. */
  accessOf(state: string): Word {
    return this.#prefixes[Number(state.slice(1))]!;
  }

  /**
   * A word on which the machine disagrees with the table it was built from, or
   * null. Impossible while E contains every suffix of its own words, but adding
   * one suffix at a time (Rivest and Schapire) gives up that property.
   */
  contradiction(machine: MealyMachine): Word | null {
    for (const [i, prefix] of this.#prefixes.entries()) {
      const cells = this.#cells.get(keyOf(prefix))!;
      for (const [column, suffix] of this.#suffixes.entries()) {
        const predicted = outputsOf(machine, suffix, `q${i}`);
        if (cells[column]!.some((output, j) => output !== predicted[j])) {
          return [...prefix, ...suffix];
        }
      }
    }
    return null;
  }

  /** Add new columns and complete every row. Returns the columns really added. */
  addSuffixes(suffixes: readonly Word[]): Word[] {
    const known = new Set(this.#suffixes.map(keyOf));
    const added = suffixes.filter((suffix) => suffix.length > 0 && !known.has(keyOf(suffix)));
    this.#suffixes.push(...added);
    for (const word of [...this.#prefixes, ...this.#extensions()]) {
      if (this.#cells.has(keyOf(word))) this.fillRow(word);
    }
    return added;
  }

  /** Name of the state whose row equals the row of `prefix`. */
  stateOf(prefix: Word): string | null {
    const row = this.#rowKey(prefix);
    const index = this.#prefixes.findIndex((candidate) => this.#rowKey(candidate) === row);
    return index === -1 ? null : `q${index}`;
  }

  /** Turn a closed table into a machine: one state per distinct row. */
  toMachine(): MealyMachine {
    const transitions: Record<string, Record<string, Transition>> = {};
    for (const { from, action, output, to } of this.diagram().edges) {
      if (to === null) throw new Error("The table is not closed");
      (transitions[from] ??= {})[action] = { to, output };
    }
    return { actions: this.#oracle.actions, initial: "q0", transitions };
  }

  /** The part of the machine that the table already determines. */
  diagram(): PartialDiagram {
    return {
      states: this.#prefixes.map((access, i) => ({ id: `q${i}`, access })),
      edges: this.#prefixes.flatMap((prefix, i) =>
        this.#oracle.actions.flatMap((action, a) => {
          const target = [...prefix, action];
          if (!this.#cells.has(keyOf(target))) return [];
          const output = this.#cells.get(keyOf(prefix))![a]![0]!;
          return [{ from: `q${i}`, action, output, to: this.stateOf(target) }];
        }),
      ),
    };
  }

  snapshot(): TableSnapshot {
    const inS = new Set(this.#prefixes.map(keyOf));
    const extensions = this.#extensions().filter(
      (word) => this.#cells.has(keyOf(word)) && !inS.has(keyOf(word)),
    );
    const toRow = (prefix: Word, isState: boolean): TableRow => ({
      prefix,
      inS: isState,
      cells: this.#cells.get(keyOf(prefix))!.map((cell) => [...cell]),
      state: this.stateOf(prefix),
    });
    return {
      suffixes: [...this.#suffixes],
      rows: [
        ...this.#prefixes.map((prefix) => toRow(prefix, true)),
        ...extensions.map((prefix) => toRow(prefix, false)),
      ],
    };
  }

  /** S.A: every access word followed by every action. */
  #extensions(): Word[] {
    return this.#prefixes.flatMap((prefix) =>
      this.#oracle.actions.map((action) => [...prefix, action]),
    );
  }

  #rowKey(prefix: Word): string {
    const cells = this.#cells.get(keyOf(prefix));
    if (!cells) throw new Error(`Row not filled: ${keyOf(prefix)}`);
    return JSON.stringify(cells);
  }
}
