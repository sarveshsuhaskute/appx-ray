import type { ElementDefinition } from "cytoscape";
import type { ReplayStep } from "../bugfinder/findBug.ts";
import type { LearningStep } from "../core/lstar.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Room kept free around the states for loops and their labels. */
const MARGIN = { x: 95, y: 108 };
/** Shorter arrows join two neighbours on a crowded ellipse. */
const SHORT_ARROW = 180;
/** Longer arrows run across the middle, where they cross each other. */
const LONG_ARROW = 320;
/** Label distances are measured from the edge of the state, not from its centre. */
const STATE_RADIUS = 27;

/**
 * Place the states on an ellipse around (0, 0). On an ellipse no arrow can run
 * through a third state. The places come from the final number of states, so
 * nothing jumps around while the diagram grows.
 */
export function placeOnEllipse(count: number, { width, height }: Size): Point[] {
  if (count === 1) return [{ x: 0, y: 0 }];
  const rx = width / 2 - MARGIN.x;
  const ry = height / 2 - MARGIN.y;
  // Turned by half a step, so that most states sit in an upper and a lower row.
  const turn = count > 2 ? Math.PI / count : 0;
  return Array.from({ length: count }, (_, i) => {
    const angle = Math.PI + turn + (2 * Math.PI * i) / count;
    return { x: rx * Math.cos(angle), y: ry * Math.sin(angle) };
  });
}

type Kind = "plain" | "current" | "bug" | "bug-end";

interface Group {
  readonly from: string;
  readonly to: string;
  readonly kind: Kind;
  readonly lines: Map<string, string[]>;
}

/** Everything Cytoscape needs to draw one step, with an optional failing path. */
export function buildElements(
  step: LearningStep,
  finalCount: number,
  bugPath: readonly ReplayStep[],
  showLoops: boolean,
  size: Size,
): ElementDefinition[] {
  const places = placeOnEllipse(finalCount, size);
  const placeOf = (state: string) => places[Number(state.slice(1))]!;
  const visited = new Set(bugPath.flatMap((s) => [s.learnedFrom, s.learnedTo]));
  const currentState = currentNode(step);
  const actions = step.table.suffixes.filter((suffix) => suffix.length === 1).length;

  const nodes: ElementDefinition[] = step.diagram.states.map(({ id }) => ({
    data: { id, label: id },
    position: { ...placeOf(id) },
    classes: [
      bugPath.length > 0 && visited.has(id) ? "bug" : "",
      bugPath.length === 0 && id === currentState ? "current" : "",
    ].join(" "),
  }));

  // Arrows between the same two states are merged into one with several lines.
  const known = step.diagram.edges.filter((edge) => edge.to !== null);
  const groups = new Map<string, Group>();
  for (const { from, to, action, output } of known) {
    const uses = bugPath.flatMap((s, i) =>
      s.learnedFrom === from && s.action === action ? [i + 1] : [],
    );
    const isEnd = uses.includes(bugPath.length);
    const isCurrent = bugPath.length === 0 && isCurrentEdge(step, from, action);
    if (from === to && !showLoops && uses.length === 0 && !isCurrent) continue;

    const kind = isEnd ? "bug-end" : uses.length > 0 ? "bug" : isCurrent ? "current" : "plain";
    const key = `${from}>${to}:${kind}`;
    const group = groups.get(key) ?? { from, to: to!, kind, lines: new Map<string, string[]>() };
    const name = uses.length > 0 ? `${uses.join(" & ")}. ${action}` : action;
    group.lines.set(output, [...(group.lines.get(output) ?? []), name]);
    groups.set(key, group);
  }

  const edges: ElementDefinition[] = [...groups].map(([id, { from, to, kind, lines }]) => {
    const complete = known.filter((edge) => edge.from === from).length === actions;
    const [a, b] = [placeOf(from), placeOf(to)];
    const text = writeLines(lines, actions, complete && kind === "plain" && from === to);
    // Loops point away from the middle. A highlighted loop points the other way if
    // that place is already taken by the ordinary loop of the same state.
    const taken = kind !== "plain" && groups.has(`${from}>${to}:plain`);
    const hasReturn = known.some((edge) => edge.from === to && edge.to === from);
    const length = Math.hypot(a.x - b.x, a.y - b.y);
    const isUp = a.y <= 1 !== taken;
    return {
      data: {
        id,
        source: from,
        target: to,
        // Two short lines fit between two states better than a long one.
        label: from === to && kind === "plain" ? text : text.replaceAll(" / ", " /\n"),
        loop: isUp ? "0deg" : "180deg",
        shift: (isUp ? -1 : 1) * (kind === "plain" ? 12 : 20),
        offset: labelOffset(length, hasReturn),
      },
      classes: [
        kind,
        from === to ? "loop" : "",
        kind === "plain" && bugPath.length > 0 ? "faded" : "",
      ].join(" "),
    };
  });

  const start = places[0]!;
  return [
    { data: { id: "start" }, position: { x: start.x - 85, y: start.y }, classes: "start" },
    ...nodes,
    { data: { id: "start-edge", source: "start", target: "q0" }, classes: "start-edge" },
    ...edges,
  ];
}

/**
 * How far along an arrow its label starts. Labels sit nearer the source, so that
 * crossing arrows do not share a spot. A short single arrow has room for its label
 * only halfway between the two states.
 */
function labelOffset(length: number, hasReturn: boolean): number {
  if (hasReturn || length > LONG_ARROW) return length * 0.3;
  return length < SHORT_ARROW ? length / 2 - STATE_RADIUS : length * 0.4;
}

/**
 * One line per output. On a loop, three or more actions with the same output are
 * written as "others": every action of that state with no label of its own.
 */
function writeLines(lines: Map<string, string[]>, actions: number, mayShorten: boolean): string {
  let shortened = false;
  return [...lines]
    .sort(([, a], [, b]) => b.length - a.length)
    .map(([output, names]) => {
      if (names.length === actions) return `any action / ${output}`;
      if (mayShorten && !shortened && names.length >= 3) {
        shortened = true;
        return `others / ${output}`;
      }
      return `${names.join(", ")} / ${output}`;
    })
    .join("\n");
}

function currentNode(step: LearningStep): string | null {
  if (step.kind !== "start" && step.kind !== "new-state") return null;
  return step.diagram.states.at(-1)!.id;
}

function isCurrentEdge(step: LearningStep, from: string, action: string): boolean {
  if (step.kind !== "row-filled" || !step.row) return false;
  const source = step.diagram.states.find(({ id }) => id === from)!;
  return JSON.stringify([...source.access, action]) === JSON.stringify(step.row);
}
