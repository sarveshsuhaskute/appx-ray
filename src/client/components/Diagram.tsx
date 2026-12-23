import cytoscape, { type Core, type StylesheetJson } from "cytoscape";
import { useEffect, useRef, useState } from "react";
import type { ReplayStep } from "../../bugfinder/findBug.ts";
import type { LearningStep } from "../../core/lstar.ts";
import { buildElements, type Size } from "../diagramElements.ts";

/** Below this size the drawing is scaled down instead of squeezed. */
const SMALLEST: Size = { width: 600, height: 380 };

const INK = "#17202e";
const LINE = "#5d6b80";
const BLUE = "#1a4fa3";
const GREEN = "#0b7a4b";
const RED = "#c4161c";

const STYLE: StylesheetJson = [
  {
    selector: "node",
    style: {
      width: 54,
      height: 54,
      "background-color": "#ffffff",
      "border-width": 3,
      "border-color": BLUE,
      label: "data(label)",
      color: INK,
      "font-size": 21,
      "font-weight": "bold",
      "font-family": "system-ui, sans-serif",
      "text-valign": "center",
      "text-halign": "center",
    },
  },
  {
    selector: "edge",
    style: {
      width: 2,
      "line-color": LINE,
      "target-arrow-color": LINE,
      "target-arrow-shape": "triangle",
      "arrow-scale": 1.3,
      "curve-style": "bezier",
      "control-point-step-size": 70,
      "source-label": "data(label)",
      "source-text-offset": "data(offset)" as never,
      color: INK,
      "font-size": 15,
      "font-family": "system-ui, sans-serif",
      "text-wrap": "wrap",
      "line-height": 1.2,
      "text-max-width": "400px",
      "text-background-color": "#ffffff",
      "text-background-opacity": 0.92,
      "text-background-padding": "3px",
    },
  },
  {
    selector: "edge.loop",
    style: {
      "source-label": "",
      label: "data(label)",
      "loop-direction": "data(loop)" as never,
      "loop-sweep": "50deg",
      "control-point-step-size": 58,
      "text-margin-y": "data(shift)" as never,
    },
  },
  { selector: "edge.faded", style: { opacity: 0.35 } },
  { selector: "node.current", style: { "background-color": "#d6f2e4", "border-color": GREEN, "border-width": 6 } },
  {
    selector: "edge.current",
    style: { width: 5, "line-color": GREEN, "target-arrow-color": GREEN, color: GREEN, "font-weight": "bold", "z-index": 10 },
  },
  { selector: "node.bug", style: { "background-color": "#fde4e4", "border-color": RED, "border-width": 5 } },
  {
    selector: "edge.bug, edge.bug-end",
    style: { width: 4, "line-color": RED, "target-arrow-color": RED, color: RED, "font-weight": "bold", "font-size": 16, "z-index": 10, "z-index-compare": "manual" },
  },
  { selector: "edge.bug-end", style: { width: 6 } },
  { selector: "node.start", style: { width: 1, height: 1, "border-width": 0, "background-opacity": 0, label: "" } },
  { selector: "edge.start-edge", style: { "source-label": "", "line-color": INK, "target-arrow-color": INK, width: 3 } },
];

interface Props {
  readonly step: LearningStep;
  readonly finalCount: number;
  readonly bugPath: readonly ReplayStep[];
  readonly showLoops: boolean;
}

export function Diagram({ step, finalCount, bugPath, showLoops }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const graph = useRef<Core | null>(null);
  const [size, setSize] = useState<Size>(SMALLEST);

  useEffect(() => {
    const cy = cytoscape({
      container: holder.current,
      style: STYLE,
      userZoomingEnabled: false,
      userPanningEnabled: false,
      boxSelectionEnabled: false,
      autoungrabify: true,
      autounselectify: true,
    });
    graph.current = cy;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ width, height });
    });
    observer.observe(holder.current!);
    return () => {
      observer.disconnect();
      cy.destroy();
      graph.current = null;
    };
  }, []);

  useEffect(() => {
    const cy = graph.current;
    if (!cy || size.width === 0) return;
    const space = {
      width: Math.max(size.width, SMALLEST.width),
      height: Math.max(size.height, SMALLEST.height),
    };
    cy.resize();
    cy.batch(() => {
      cy.elements().remove();
      cy.add(buildElements(step, finalCount, bugPath, showLoops, space));
    });
    // One unit is one pixel on a normal screen, so labels keep a readable size.
    cy.viewport({
      zoom: Math.min(1, size.width / space.width, size.height / space.height),
      pan: { x: size.width / 2, y: size.height / 2 },
    });
  }, [step, finalCount, bugPath, showLoops, size]);

  const description =
    `State diagram with ${step.diagram.states.length} states and ` +
    `${step.diagram.edges.filter((edge) => edge.to !== null).length} transitions.`;
  return <div ref={holder} className="diagram" role="img" aria-label={description} />;
}
