/** A word: a finite sequence of actions. The empty array is the empty word. */
export type Word = readonly string[];

export interface Transition {
  readonly to: string;
  readonly output: string;
}

/** A complete, deterministic Mealy machine. States are identified by name. */
export interface MealyMachine {
  readonly actions: readonly string[];
  readonly initial: string;
  /** state -> action -> where it goes and what it outputs */
  readonly transitions: Readonly<Record<string, Readonly<Record<string, Transition>>>>;
}

export function statesOf(machine: MealyMachine): string[] {
  return Object.keys(machine.transitions);
}

export function step(machine: MealyMachine, state: string, action: string): Transition {
  const transition = machine.transitions[state]?.[action];
  if (!transition) throw new Error(`No transition from ${state} on ${action}`);
  return transition;
}

/** Outputs produced by reading `word`, starting from `from`. */
export function outputsOf(machine: MealyMachine, word: Word, from = machine.initial): string[] {
  let state = from;
  return word.map((action) => {
    const { to, output } = step(machine, state, action);
    state = to;
    return output;
  });
}

export function showWord(word: Word): string {
  return word.length === 0 ? "ε" : word.join(" · ");
}
