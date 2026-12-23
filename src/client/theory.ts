import type { LearningStep } from "../core/lstar.ts";
import { showWord, type Word } from "../core/mealy.ts";
import type { TableSnapshot } from "../core/table.ts";

export type TopicId = "mealy" | "classes" | "suffixes" | "testing" | "minimality" | "product";

export interface Topic {
  readonly title: string;
  readonly idea: string;
  readonly example: string;
}

export const TOPICS: Readonly<Record<TopicId, Topic>> = {
  mealy: {
    title: "Mealy machine",
    idea:
      "A finite automaton that gives an output on every action, instead of accepting or " +
      "rejecting at the end. The label “action / output” on an arrow means: on this action, " +
      "answer with this output.",
    example:
      "In OTP login, “wrong” answers “wrong OTP” at first and “locked” the third time. " +
      "Same action, different output, so the app must be in a different state.",
  },
  classes: {
    title: "Myhill-Nerode classes",
    idea:
      "Two histories are in the same class if no future sequence of actions makes the app answer " +
      "differently. Each class is one state. The table can only try the futures in E, so rows " +
      "that match now may still be separated by a later column.",
    example:
      "After “request” and after “request, wrong”, every single action gets the same answer. " +
      "They look like one class until a longer suffix is tried.",
  },
  suffixes: {
    title: "Distinguishing suffixes",
    idea:
      "A sequence of actions that makes two states answer differently. One such suffix proves " +
      "that they are two states. Every column of the table is a suffix.",
    example:
      "“wrong, wrong” separates Sent0 (wrong OTP, wrong OTP) from Sent1 (wrong OTP, locked).",
  },
  testing: {
    title: "Equivalence testing",
    idea:
      "A real app cannot answer “is my guess right?”, so the guess is tested. The W-method " +
      "reaches every transition, walks up to k steps further, then checks which state it is in. " +
      "Passing proves the guess only for apps with at most n + k states.",
    example: "With 6 learned states and k = 1, the promise covers apps with at most 7 states.",
  },
  minimality: {
    title: "Minimality",
    idea:
      "A machine is minimal if every two of its states have a distinguishing suffix. L* gives a " +
      "state only to a row that differs from all others, so its result is always minimal. " +
      "Partition refinement checks this in a separate way.",
    example:
      "Partition refinement groups states by their outputs, then splits any group whose members " +
      "move to different groups. If every group ends with one state, nothing can be merged.",
  },
  product: {
    title: "Product construction",
    idea:
      "Run two machines side by side on the same actions. Each product state is a pair (learned " +
      "state, specification state). Breadth-first search visits near pairs first, so the first " +
      "difference it meets is a shortest one.",
    example:
      "With 6 states in each machine there are at most 36 pairs, and none is visited twice.",
  },
};

export interface Separation {
  /** The known state this row is compared with. */
  readonly state: string;
  readonly suffix: Word;
  readonly here: string;
  readonly there: string;
}

/** For each other state, the first column that tells it apart from this row. */
export function separations(table: TableSnapshot, prefix: Word): Separation[] {
  const same = (a: Word, b: Word) => JSON.stringify(a) === JSON.stringify(b);
  const row = table.rows.find((candidate) => same(candidate.prefix, prefix));
  if (!row) return [];
  return table.rows
    .filter((other) => other.inS && other !== row)
    .flatMap((other) => {
      const column = row.cells.findIndex((cell, i) => !same(cell, other.cells[i]!));
      if (column === -1) return [];
      return [
        {
          state: other.state!,
          suffix: table.suffixes[column]!,
          here: row.cells[column]!.join(", "),
          there: other.cells[column]!.join(", "),
        },
      ];
    });
}

export interface StepNote {
  readonly topic: TopicId;
  readonly text: string;
  readonly separations: readonly Separation[];
}

/** What the theory says about one recorded step, using that step's own data. */
export function noteFor(step: LearningStep, minimalStates: number): StepNote {
  const states = step.diagram.states.length;
  const row = step.row ?? [];
  const stateOfRow = step.table.rows.find(
    (candidate) => JSON.stringify(candidate.prefix) === JSON.stringify(row),
  )?.state;
  const note = (topic: TopicId, text: string, list: readonly Separation[] = []): StepNote => ({
    topic,
    text,
    separations: list,
  });

  switch (step.kind) {
    case "start":
      return note(
        "mealy",
        "The empty word ε is the history in which nothing has happened yet. " +
          "Trying each action once gives the outputs on the arrows that leave q0.",
      );
    case "row-filled":
      return stateOfRow
        ? note(
            "classes",
            `After ${showWord(row)}, every suffix in E gets the same answer as in ${stateOfRow}. ` +
              `So far they are in the same class, and the arrow goes to ${stateOfRow}.`,
          )
        : note(
            "suffixes",
            `After ${showWord(row)}, the answers match no known state. The table is not closed: ` +
              "this row belongs to a new class.",
            separations(step.table, row),
          );
    case "new-state":
      return note(
        "suffixes",
        `${showWord(row)} becomes ${stateOfRow}, because each older state has a suffix that ` +
          "tells the two apart.",
        separations(step.table, row),
      );
    case "hypothesis":
      return note(
        "testing",
        `Every row now matches a state, so the table is closed and describes a machine with ` +
          `${states} states. It is only a guess, and it must be tested.`,
      );
    case "counterexample":
      return note(
        "testing",
        "This sequence proves that the guess is wrong. At least two different states of the app " +
          "were merged into one.",
      );
    case "columns-added":
      return note(
        "suffixes",
        "Every suffix of the counterexample becomes a column. At least one of them separates " +
          "states that were wrongly merged, so a new state must appear.",
      );
    case "finished":
      return note(
        "minimality",
        `L* found ${states} states. Partition refinement, run separately on the result, finds ` +
          `${minimalStates} classes` +
          (minimalStates === states ? ", so no two states can be merged." : ". They should be equal."),
      );
  }
}
