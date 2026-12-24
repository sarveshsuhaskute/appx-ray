import { step, type MealyMachine, type Transition } from "./mealy.ts";

/**
 * An app that no finite set of tests can catch.
 *
 * It answers exactly like `machine` for the first `honestFor` actions after a
 * reset, and gives a wrong answer to every action after that. It only has to
 * count that far, so it is itself a finite Mealy machine. A tester whose queries
 * are at most `honestFor` actions long sees no difference at all.
 *
 * This is why a black box can never be proved correct by testing alone, and why
 * every guarantee in this project names a largest number of states.
 */
export function impostorOf(machine: MealyMachine, honestFor: number): MealyMachine {
  if (!Number.isInteger(honestFor) || honestFor < 0) {
    throw new RangeError("honestFor must be a whole number, 0 or more");
  }
  const name = (state: string, count: number): string => `${state} after ${count}`;
  const initial = name(machine.initial, 0);
  const transitions: Record<string, Record<string, Transition>> = {};
  const queue: { state: string; count: number }[] = [{ state: machine.initial, count: 0 }];
  const seen = new Set([initial]);

  for (const { state, count } of queue) {
    const row: Record<string, Transition> = {};
    for (const action of machine.actions) {
      const { to, output } = step(machine, state, action);
      const honest = count < honestFor;
      const next = { state: to, count: honest ? count + 1 : count };
      const id = name(next.state, next.count);
      row[action] = { to: id, output: honest ? output : `not ${output}` };
      if (!seen.has(id)) {
        seen.add(id);
        queue.push(next);
      }
    }
    transitions[name(state, count)] = row;
  }
  return { actions: machine.actions, initial, transitions };
}
