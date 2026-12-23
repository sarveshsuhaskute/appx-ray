import type { MealyMachine } from "../core/mealy.ts";

/** state -> action -> [next state, output] */
type SpecTable = Record<string, Record<string, readonly [next: string, output: string]>>;

/** Check a handwritten table for gaps and typing mistakes, then use it as a machine. */
export function defineSpec(
  actions: readonly string[],
  initial: string,
  table: SpecTable,
): MealyMachine {
  if (!table[initial]) throw new Error(`Unknown initial state ${initial}`);
  const transitions = Object.fromEntries(
    Object.entries(table).map(([state, row]) => {
      const extra = Object.keys(row).filter((action) => !actions.includes(action));
      if (extra.length > 0) throw new Error(`${state} has unknown actions: ${extra.join(", ")}`);
      const cells = actions.map((action) => {
        const cell = row[action];
        if (!cell) throw new Error(`${state} says nothing about ${action}`);
        const [to, output] = cell;
        if (!table[to]) throw new Error(`${state} on ${action} goes to unknown state ${to}`);
        return [action, { to, output }];
      });
      return [state, Object.fromEntries(cells)];
    }),
  );
  return { actions, initial, transitions };
}
