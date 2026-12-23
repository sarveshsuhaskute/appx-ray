import { step, type MealyMachine, type Transition, type Word } from "./mealy.ts";

/** Shortest access word of every reachable state, in breadth-first order. */
export function accessWords(machine: MealyMachine): Map<string, Word> {
  const access = new Map<string, Word>([[machine.initial, []]]);
  // A Map can be extended while it is being iterated, so it doubles as a queue.
  for (const [state, word] of access) {
    for (const action of machine.actions) {
      const { to } = step(machine, state, action);
      if (!access.has(to)) access.set(to, [...word, action]);
    }
  }
  return access;
}

/**
 * Moore's partition refinement. Start with states grouped by the outputs they
 * give for single actions. Then keep splitting any group whose members move to
 * different groups. When nothing splits, each group is one Myhill-Nerode class.
 */
export function equivalenceClasses(machine: MealyMachine): string[][] {
  const states = [...accessWords(machine).keys()];
  let blocks = groupBy(states, (state) =>
    machine.actions.map((action) => step(machine, state, action).output),
  );
  for (;;) {
    const blockOf = new Map(blocks.flatMap((block, i) => block.map((state) => [state, i])));
    const refined = groupBy(states, (state) => [
      blockOf.get(state),
      ...machine.actions.map((action) => blockOf.get(step(machine, state, action).to)),
    ]);
    if (refined.length === blocks.length) return blocks;
    blocks = refined;
  }
}

/** The smallest machine with the same behaviour. Unreachable states are dropped. */
export function minimise(machine: MealyMachine): MealyMachine {
  const blocks = equivalenceClasses(machine);
  // The first member of each block stands for the whole block.
  const leader = new Map(blocks.flatMap((block) => block.map((state) => [state, block[0]!])));
  const transitions: Record<string, Record<string, Transition>> = {};
  for (const block of blocks) {
    const state = block[0]!;
    transitions[state] = Object.fromEntries(
      machine.actions.map((action) => {
        const { to, output } = step(machine, state, action);
        return [action, { to: leader.get(to)!, output }];
      }),
    );
  }
  return { actions: machine.actions, initial: leader.get(machine.initial)!, transitions };
}

function groupBy(states: readonly string[], signature: (state: string) => unknown): string[][] {
  const groups = new Map<string, string[]>();
  for (const state of states) {
    const key = JSON.stringify(signature(state));
    const group = groups.get(key);
    if (group) group.push(state);
    else groups.set(key, [state]);
  }
  return [...groups.values()];
}
