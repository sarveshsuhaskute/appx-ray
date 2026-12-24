import type { AppInfo, AppVersion } from "../apps/types.ts";
import type { BugReport } from "../bugfinder/findBug.ts";
import type { CounterexampleMethod } from "../core/counterexample.ts";
import type { LearningResult } from "../core/lstar.ts";
import type { Guarantee, TestingOptions } from "../core/testing.ts";

/** What the server and the interface say to each other. */
export interface AppsResponse {
  readonly apps: readonly AppInfo[];
  readonly defaults: { readonly wMethod: TestingOptions; readonly random: TestingOptions };
  readonly maxExtraStates: number;
}

export interface LearnRequest {
  readonly appId: string;
  readonly version: AppVersion;
  readonly testing: TestingOptions;
  readonly counterexamples: CounterexampleMethod;
}

/** An app that would have given every answer of this run and still be different. */
export interface Impostor {
  /** It behaves like the learned machine for this many actions after a reset. */
  readonly honestFor: number;
  readonly states: number;
}

export interface LearnResponse extends LearningResult {
  readonly runId: string;
  readonly guarantee: Guarantee;
  /** Number of classes found by the separate partition-refinement minimiser. */
  readonly minimalStates: number;
  readonly counterexamples: CounterexampleMethod;
  readonly impostor: Impostor;
}

export interface CompareRequest {
  readonly testing: TestingOptions;
}

/** The cost of one complete learning run. */
export interface MethodCost {
  readonly learning: number;
  readonly testing: number;
  readonly states: number;
  readonly rounds: number;
  readonly columns: number;
}

export interface CompareRow {
  readonly appId: string;
  readonly version: AppVersion;
  readonly costs: Readonly<Record<CounterexampleMethod, MethodCost>>;
}

export interface CompareResponse {
  readonly rows: readonly CompareRow[];
}

export interface BugRequest {
  readonly runId: string;
}

export type BugResponse = BugReport;

export interface ErrorResponse {
  readonly error: string;
}
